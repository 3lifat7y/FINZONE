using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using PosSystem.Api.Controllers;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Categories.Commands.CreateCategory;
using PosSystem.Application.Features.Categories.DTOs;
using PosSystem.Application.Features.Customers.Commands.CreateCustomer;
using PosSystem.Application.Features.Customers.DTOs;
using PosSystem.Application.Features.Pos.Commands.CompleteSale;
using PosSystem.Application.Features.Pos.Commands.SaveSalesDraft;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Products.Commands.CreateProduct;
using PosSystem.Application.Features.Products.DTOs;
using PosSystem.Application.Features.Purchases.Commands.ConfirmPurchaseReceiving;
using PosSystem.Application.Features.Purchases.Commands.CreatePurchaseInvoice;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Application.Features.Returns.Commands;
using PosSystem.Application.Features.Returns.DTOs;
using PosSystem.Application.Features.Sales.DTOs;
using PosSystem.Application.Features.Suppliers.Commands.CreateSupplier;
using PosSystem.Application.Features.Suppliers.DTOs;
using PosSystem.Domain.Constants;
using Xunit;

namespace PosSystem.IntegrationTests;

public class CustomerCreditSalesIntegrationTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;

    public CustomerCreditSalesIntegrationTests(CustomWebApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    private async Task<(int ProductId, decimal SellingPrice)> CreateProductWithStockAsync(string token, int initialStock, decimal sellingPrice)
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var supRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/suppliers", token,
            new CreateSupplierCommand($"CreditSup_{suffix}", "Contact", "0100000000", "Cairo")));
        var sup = await supRes.Content.ReadFromJsonAsync<SupplierDto>();

        var catRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/categories", token,
            new CreateCategoryCommand($"CreditCat_{suffix}")));
        var cat = await catRes.Content.ReadFromJsonAsync<CategoryDto>();

        var prodRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", token,
            new CreateProductCommand($"CreditProd_{suffix}", cat!.Id, sup!.Id, sellingPrice * 0.6m, sellingPrice)));
        var prod = await prodRes.Content.ReadFromJsonAsync<ProductDto>();

        var invoiceNumber = $"PUR-{suffix}";
        var purRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", token,
            new CreatePurchaseInvoiceCommand(invoiceNumber, sup.Id, DateTime.UtcNow, new List<PurchaseItemInputDto>
            {
                new PurchaseItemInputDto(prod!.Id, initialStock, sellingPrice * 0.6m)
            })));
        var pur = await purRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>();

        await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/purchases/{pur!.Id}/confirm-receiving", token));

        return (prod.Id, sellingPrice);
    }

    private static HttpRequestMessage CreateAuthorizedRequest(HttpMethod method, string uri, string token, object? content = null)
    {
        var request = new HttpRequestMessage(method, uri);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (content != null)
        {
            request.Content = JsonContent.Create(content);
        }
        return request;
    }

    private async Task<string> AuthenticateAsync()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("123456"));
        response.EnsureSuccessStatusCode();
        var payload = await response.Content.ReadFromJsonAsync<LoginResponseDto>();
        return payload!.Token;
    }

    [Fact]
    public async Task CreditSale_CheckoutAndSubsequentPayments_ShouldAccuratelyUpdateCustomerProfileBalance()
    {
        var token = await AuthenticateAsync();
        var (productId, price) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 260m);

        // 1. Create a customer with 0 initial balance
        var phone = $"010{Random.Shared.Next(10000000, 99999999)}";
        var custRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/customers", token,
            new CreateCustomerCommand("Ali Credit Customer", phone, 0m)));
        custRes.StatusCode.Should().Be(HttpStatusCode.Created);
        var customer = await custRes.Content.ReadFromJsonAsync<CustomerDto>();
        customer!.OutstandingBalance.Should().Be(0m);

        // 2. Create draft invoice with this customer
        var draftReq = new SaveSalesDraftRequest(customer.Id, new List<DraftItemInput> { new(productId, 1) });
        var createDraftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        createDraftRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var draft = await createDraftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();
        draft!.TotalAmount.Should().Be(260m);

        // 3. Complete sale with partial payment: 200 Cash, remaining 60 credit
        var completeReq = new CompleteSaleRequest(new List<PaymentInput> { new(200m, PaymentMethod.Cash) });
        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft.Id}/complete", token, completeReq));
        completeRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var completed = await completeRes.Content.ReadFromJsonAsync<CompleteSaleResultDto>();
        completed!.TotalAmount.Should().Be(260m);
        completed.PaidAmount.Should().Be(200m);
        completed.RemainingAmount.Should().Be(60m);
        completed.PaymentStatus.Should().Be(SalesInvoicePaymentStatus.PartiallyPaid);

        // 4. Verify Customer Profile displays 60 EGP outstanding balance immediately
        var custProfileRes1 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/{customer.Id}", token));
        var custProfile1 = await custProfileRes1.Content.ReadFromJsonAsync<CustomerDto>();
        custProfile1!.OutstandingBalance.Should().Be(60m);

        // 5. Customer pays 40 EGP against the invoice
        var payRes1 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/invoices/{draft.Id}/payments", token,
            new AddPaymentDto(40m, PaymentMethod.Cash)));
        payRes1.StatusCode.Should().Be(HttpStatusCode.OK);
        var pResult1 = await payRes1.Content.ReadFromJsonAsync<PaymentResultDto>();
        pResult1!.RemainingAmount.Should().Be(20m);

        // 6. Verify Customer Profile now displays 20 EGP
        var custProfileRes2 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/{customer.Id}", token));
        var custProfile2 = await custProfileRes2.Content.ReadFromJsonAsync<CustomerDto>();
        custProfile2!.OutstandingBalance.Should().Be(20m);

        // 7. Customer pays remaining 20 EGP
        var payRes2 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/invoices/{draft.Id}/payments", token,
            new AddPaymentDto(20m, PaymentMethod.Cash)));
        payRes2.StatusCode.Should().Be(HttpStatusCode.OK);
        var pResult2 = await payRes2.Content.ReadFromJsonAsync<PaymentResultDto>();
        pResult2!.RemainingAmount.Should().Be(0m);
        pResult2.PaymentStatus.Should().Be(SalesInvoicePaymentStatus.Paid);

        // 8. Verify Customer Profile displays 0 EGP (full settlement)
        var custProfileRes3 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/{customer.Id}", token));
        var custProfile3 = await custProfileRes3.Content.ReadFromJsonAsync<CustomerDto>();
        custProfile3!.OutstandingBalance.Should().Be(0m);
    }

    [Fact]
    public async Task CreditSale_PartialReturn_ShouldAccuratelyReduceCustomerDebtAndRefundCash()
    {
        var token = await AuthenticateAsync();
        var (productId1, _) = await CreateProductWithStockAsync(token, initialStock: 5, sellingPrice: 100m);
        var (productId2, _) = await CreateProductWithStockAsync(token, initialStock: 5, sellingPrice: 160m);

        // Customer with 0 initial balance
        var phone = $"010{Random.Shared.Next(10000000, 99999999)}";
        var custRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/customers", token,
            new CreateCustomerCommand("Return Customer", phone, 0m)));
        var customer = await custRes.Content.ReadFromJsonAsync<CustomerDto>();

        // Invoice total = 100 + 160 = 260
        var draftReq = new SaveSalesDraftRequest(customer!.Id, new List<DraftItemInput>
        {
            new(productId1, 1),
            new(productId2, 1)
        });
        var createDraftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = await createDraftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        // Checkout with 200 Cash paid, 60 credit debt
        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft!.Id}/complete", token,
            new CompleteSaleRequest(new List<PaymentInput> { new(200m, PaymentMethod.Cash) })));
        completeRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // Customer owes 60 EGP
        var custAfterSale = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/{customer.Id}", token));
        var c1 = await custAfterSale.Content.ReadFromJsonAsync<CustomerDto>();
        c1!.OutstandingBalance.Should().Be(60m);

        // Get returnable invoice lookup to obtain SalesInvoiceItemId
        var lookupRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/returns/lookup-invoice/{draft.Id}", token));
        lookupRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var lookup = await lookupRes.Content.ReadFromJsonAsync<ReturnableInvoiceLookupDto>();
        var item100 = lookup!.Items.First(i => i.ProductId == productId1); // worth 100 EGP

        // Return product 1 (worth 100 EGP)
        // Since invoice remaining debt is 60 EGP:
        // BalanceReductionAmount = 60 EGP (cancels customer remaining debt to 0)
        // CashRefundAmount = 40 EGP (refunded in Cash to customer)
        var returnCmd = new ProcessSaleReturnCommand(
            SalesInvoiceId: draft.Id,
            RefundPaymentMethod: PaymentMethod.Cash,
            Reason: "Defective item return",
            Items: new List<ProcessReturnItemInput> { new(item100.SalesInvoiceItemId, 1) });

        var returnRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/returns", token, returnCmd));
        returnRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var retResult = await returnRes.Content.ReadFromJsonAsync<SaleReturnResultDto>();
        retResult!.TotalRefundAmount.Should().Be(100m);
        retResult.BalanceReductionAmount.Should().Be(60m);
        retResult.CashRefundAmount.Should().Be(40m);

        // Customer debt is now 0 (reduced by 60)
        var custAfterReturn = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/{customer.Id}", token));
        var c2 = await custAfterReturn.Content.ReadFromJsonAsync<CustomerDto>();
        c2!.OutstandingBalance.Should().Be(0m);
    }
}
