using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using PosSystem.Api.Controllers;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Categories.Commands.CreateCategory;
using PosSystem.Application.Features.Categories.DTOs;
using PosSystem.Application.Features.Inventory.DTOs;
using PosSystem.Application.Features.Pos.Commands.CompleteSale;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Products.Commands.CreateProduct;
using PosSystem.Application.Features.Products.DTOs;
using PosSystem.Application.Features.Purchases.Commands.CreatePurchaseInvoice;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Application.Features.Suppliers.Commands.CreateSupplier;
using PosSystem.Application.Features.Suppliers.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using Xunit;

namespace PosSystem.IntegrationTests;

public class NegativeInventoryTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;
    private readonly CustomWebApplicationFactory _factory;

    public NegativeInventoryTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    private static HttpRequestMessage CreateAuthorizedRequest(HttpMethod method, string uri, string token, object? body = null)
    {
        var request = new HttpRequestMessage(method, uri);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (body != null)
        {
            request.Content = JsonContent.Create(body);
        }
        return request;
    }

    private async Task<string> AuthenticateAsync(string username = "admin", string password = "Admin@123456")
    {
        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("123456"));
        response.EnsureSuccessStatusCode();
        var payload = await response.Content.ReadFromJsonAsync<LoginResponseDto>();
        return payload!.Token;
    }

    private async Task<int> CreateSupplierAsync(string token)
    {
        var cmd = new CreateSupplierCommand($"Sup_Neg_{Guid.NewGuid():N}"[..18], "01099998888");
        var res = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/suppliers", token, cmd));
        var dto = await res.Content.ReadFromJsonAsync<SupplierDto>();
        return dto!.Id;
    }

    private async Task<int> CreateCategoryAsync(string token)
    {
        var cmd = new CreateCategoryCommand($"Cat_Neg_{Guid.NewGuid():N}"[..18]);
        var res = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/categories", token, cmd));
        var dto = await res.Content.ReadFromJsonAsync<CategoryDto>();
        return dto!.Id;
    }

    private async Task<(int ProductId, decimal SellingPrice)> CreateProductWithStockAsync(string token, int initialStock, decimal sellingPrice = 500m)
    {
        var catId = await CreateCategoryAsync(token);
        var supId = await CreateSupplierAsync(token);

        var pName = $"Perfume_Neg_{Guid.NewGuid():N}"[..20];
        var createProductCmd = new CreateProductCommand(pName, catId, supId, 250m, sellingPrice);
        var prodRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", token, createProductCmd));
        var product = (await prodRes.Content.ReadFromJsonAsync<ProductDto>())!;

        if (initialStock > 0)
        {
            var invoiceNum = $"INV_NEG_{Guid.NewGuid():N}"[..20];
            var createPurchaseCmd = new CreatePurchaseInvoiceCommand(
                invoiceNum,
                supId,
                DateTime.UtcNow,
                new List<PurchaseItemInputDto> { new(product.Id, initialStock, 250m) });

            var pRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", token, createPurchaseCmd));
            var purchase = (await pRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>())!;

            var confirmRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/purchases/{purchase.Id}/confirm-receiving", token));
            confirmRes.EnsureSuccessStatusCode();
        }

        return (product.Id, sellingPrice);
    }

    [Fact]
    public async Task Scenario1_Stock4_Sell5_SaleSucceeds_StockBecomesNegative1()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, sellingPrice) = await CreateProductWithStockAsync(token, initialStock: 4, sellingPrice: 200m);

        // 1. Create draft for 5 units
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new(productId, 5) });
        var draftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = (await draftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>())!;

        // 2. Complete sale
        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft.Id}/complete", token, null));
        completeRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // 3. Stock becomes -1
        var stockRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{productId}", token));
        var stock = await stockRes.Content.ReadFromJsonAsync<ProductStockDto>();
        stock!.AvailableQuantity.Should().Be(-1);
    }

    [Fact]
    public async Task Scenario2_Stock0_Sell3_SaleSucceeds_StockBecomesNegative3()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        // Initial stock 0 (receive 1, sell 1 -> stock 0)
        var (productId, _) = await CreateProductWithStockAsync(token, initialStock: 1, sellingPrice: 150m);
        var d1Req = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new(productId, 1) });
        var d1Res = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, d1Req));
        var d1 = (await d1Res.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>())!;
        await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{d1.Id}/complete", token, null));

        // Verify stock is 0
        var s0Res = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{productId}", token));
        var s0 = await s0Res.Content.ReadFromJsonAsync<ProductStockDto>();
        s0!.AvailableQuantity.Should().Be(0);

        // Sell 3 units from 0 stock
        var d2Req = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new(productId, 3) });
        var d2Res = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, d2Req));
        var d2 = (await d2Res.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>())!;

        var compRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{d2.Id}/complete", token, null));
        compRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // Stock becomes -3
        var stockRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{productId}", token));
        var stock = await stockRes.Content.ReadFromJsonAsync<ProductStockDto>();
        stock!.AvailableQuantity.Should().Be(-3);
    }

    [Fact]
    public async Task Scenario3_StockNegative2_Sell2_SaleSucceeds_StockBecomesNegative4()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, _) = await CreateProductWithStockAsync(token, initialStock: 2, sellingPrice: 100m);

        // Step A: Sell 4 units from 2 stock -> stock becomes -2
        var d1Req = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new(productId, 4) });
        var d1Res = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, d1Req));
        var d1 = (await d1Res.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>())!;
        await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{d1.Id}/complete", token, null));

        var sNeg2 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{productId}", token));
        (await sNeg2.Content.ReadFromJsonAsync<ProductStockDto>())!.AvailableQuantity.Should().Be(-2);

        // Step B: Now sell 2 more units -> stock becomes -4
        var d2Req = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new(productId, 2) });
        var d2Res = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, d2Req));
        var d2 = (await d2Res.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>())!;
        var compRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{d2.Id}/complete", token, null));
        compRes.StatusCode.Should().Be(HttpStatusCode.OK);

        var stockRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{productId}", token));
        var stock = await stockRes.Content.ReadFromJsonAsync<ProductStockDto>();
        stock!.AvailableQuantity.Should().Be(-4);
    }

    [Fact]
    public async Task Scenario4_Stock10_Sell4_SaleSucceeds_StockBecomes6()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, _) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 250m);

        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new(productId, 4) });
        var draftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = (await draftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>())!;

        var compRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft.Id}/complete", token, null));
        compRes.StatusCode.Should().Be(HttpStatusCode.OK);

        var stockRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{productId}", token));
        var stock = await stockRes.Content.ReadFromJsonAsync<ProductStockDto>();
        stock!.AvailableQuantity.Should().Be(6);
    }

    [Fact]
    public async Task Scenario5_DraftInvoice_NoStockDeductionUntilCompletion()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, _) = await CreateProductWithStockAsync(token, initialStock: 5, sellingPrice: 200m);

        // Create draft for 3 units
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new(productId, 3) });
        var draftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        draftRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // Verify stock is STILL 5 while draft is open
        var stockRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{productId}", token));
        var stock = await stockRes.Content.ReadFromJsonAsync<ProductStockDto>();
        stock!.AvailableQuantity.Should().Be(5);
    }

    [Fact]
    public async Task Scenario6_RepeatedCompletionRequest_NoDuplicateStockDeduction()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, _) = await CreateProductWithStockAsync(token, initialStock: 5, sellingPrice: 200m);

        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new(productId, 3) });
        var draftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = (await draftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>())!;

        // 1. First completion
        var comp1 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft.Id}/complete", token, null));
        comp1.StatusCode.Should().Be(HttpStatusCode.OK);

        // Stock is now 5 - 3 = 2
        var stock1 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{productId}", token));
        (await stock1.Content.ReadFromJsonAsync<ProductStockDto>())!.AvailableQuantity.Should().Be(2);

        // 2. Second completion (retry) -> Must be rejected because invoice is already completed
        var comp2 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft.Id}/complete", token, null));
        comp2.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Stock remains exactly 2 (no duplicate deduction!)
        var stock2 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{productId}", token));
        (await stock2.Content.ReadFromJsonAsync<ProductStockDto>())!.AvailableQuantity.Should().Be(2);
    }

    [Fact]
    public async Task Scenario7_FailedPaymentOrTransaction_NoInconsistentStockDeduction()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, sellingPrice) = await CreateProductWithStockAsync(token, initialStock: 5, sellingPrice: 200m);

        // Total amount for 2 units = 400m
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new(productId, 2) });
        var draftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = (await draftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>())!;

        // Tender 500m (overpayment > 400m total), which violates business rule OVERPAYMENT_NOT_ALLOWED
        var invalidPayments = new CompleteSaleRequest(new List<PaymentInput> { new(500m, PaymentMethod.Cash) });
        var compRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft.Id}/complete", token, invalidPayments));
        compRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Stock remains 5 (no stock deducted due to transactional rollback)
        var stockRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{productId}", token));
        var stock = await stockRes.Content.ReadFromJsonAsync<ProductStockDto>();
        stock!.AvailableQuantity.Should().Be(5);
    }

    [Fact]
    public async Task Scenario8_PurchaseReceiving5Units_WhenStockIsNegative3_StockBecomes2()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var supId = await CreateSupplierAsync(token);
        var catId = await CreateCategoryAsync(token);

        // 1. Create product and receive 1 unit, then sell 4 units -> stock is -3
        var pName = $"Perfume_Scenario8_{Guid.NewGuid():N}"[..22];
        var createProdRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", token,
            new CreateProductCommand(pName, catId, supId, 100m, 200m)));
        var product = (await createProdRes.Content.ReadFromJsonAsync<ProductDto>())!;

        var p1Res = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", token,
            new CreatePurchaseInvoiceCommand($"INV_P1_{Guid.NewGuid():N}"[..20], supId, DateTime.UtcNow,
                new List<PurchaseItemInputDto> { new(product.Id, 1, 100m) })));
        var purchase1 = (await p1Res.Content.ReadFromJsonAsync<PurchaseInvoiceDto>())!;
        await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/purchases/{purchase1.Id}/confirm-receiving", token));

        // Sell 4 units -> stock = 1 - 4 = -3
        var dRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token,
            new SaveSalesDraftRequest(null, new List<DraftItemInput> { new(product.Id, 4) })));
        var draft = (await dRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>())!;
        await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft.Id}/complete", token, null));

        // Verify stock is -3
        var sNeg3Res = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{product.Id}", token));
        (await sNeg3Res.Content.ReadFromJsonAsync<ProductStockDto>())!.AvailableQuantity.Should().Be(-3);

        // 2. Receive purchase invoice of 5 units
        var p2Res = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", token,
            new CreatePurchaseInvoiceCommand($"INV_P2_{Guid.NewGuid():N}"[..20], supId, DateTime.UtcNow,
                new List<PurchaseItemInputDto> { new(product.Id, 5, 100m) })));
        var purchase2 = (await p2Res.Content.ReadFromJsonAsync<PurchaseInvoiceDto>())!;
        var confirm2Res = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/purchases/{purchase2.Id}/confirm-receiving", token));
        confirm2Res.StatusCode.Should().Be(HttpStatusCode.OK);

        // 3. Final stock becomes -3 + 5 = 2!
        var finalStockRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{product.Id}", token));
        var finalStock = await finalStockRes.Content.ReadFromJsonAsync<ProductStockDto>();
        finalStock!.AvailableQuantity.Should().Be(2);
    }
}
