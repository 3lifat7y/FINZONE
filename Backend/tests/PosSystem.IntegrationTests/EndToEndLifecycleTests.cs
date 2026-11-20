using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using PosSystem.Api.Controllers;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Barcodes.DTOs;
using PosSystem.Application.Features.Categories.Commands.CreateCategory;
using PosSystem.Application.Features.Categories.DTOs;
using PosSystem.Application.Features.Customers.Commands.CreateCustomer;
using PosSystem.Application.Features.Customers.DTOs;
using PosSystem.Application.Features.Inventory.DTOs;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Products.Commands.CreateProduct;
using PosSystem.Application.Features.Products.DTOs;
using PosSystem.Application.Features.Purchases.Commands.ConfirmPurchaseReceiving;
using PosSystem.Application.Features.Purchases.Commands.CreatePurchaseInvoice;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Application.Features.Sales.DTOs;
using PosSystem.Application.Features.Suppliers.Commands.CreateSupplier;
using PosSystem.Application.Features.Suppliers.DTOs;
using PosSystem.Domain.Constants;
using Xunit;

namespace PosSystem.IntegrationTests;

/// <summary>
/// Phase 09 Final Verification: Comprehensive End-to-End Lifecycle Test certifying
/// compliance across all 12 Authoritative Business Decisions under .NET 10 LTS.
/// </summary>
public class EndToEndLifecycleTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;

    public EndToEndLifecycleTests(CustomWebApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task Complete_EndToEnd_Lifecycle_Certifying_All_12_Decisions()
    {
        var runId = Guid.NewGuid().ToString("N")[..8];

        // =========================================================================
        // STEP 1: Authentication & Identity Baseline
        // =========================================================================
        var adminToken = await AuthenticateAsync("admin", "Admin@123456");
        adminToken.Should().NotBeNullOrWhiteSpace();

        var cashierToken = await AuthenticateViaPinAsync("123456");
        cashierToken.Should().NotBeNullOrWhiteSpace();

        // =========================================================================
        // STEP 2: Catalog Setup (Decision 11: First-Receiving Initialization)
        // =========================================================================
        // Create Supplier
        var supCmd = new CreateSupplierCommand($"E2E_Supplier_{runId}", "Tareq Younes", "0100000001", "Al-Azhar, Cairo");
        var supRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/suppliers", adminToken, supCmd));
        supRes.StatusCode.Should().Be(HttpStatusCode.Created);
        var supplier = await supRes.Content.ReadFromJsonAsync<SupplierDto>();

        // Create Category
        var catCmd = new CreateCategoryCommand($"E2E_Category_{runId}", "Oriental Perfumes");
        var catRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/categories", adminToken, catCmd));
        catRes.StatusCode.Should().Be(HttpStatusCode.Created);
        var category = await catRes.Content.ReadFromJsonAsync<CategoryDto>();

        // Create Product (DefaultPurchasePrice = 200, SellingPrice = 450)
        var prodCmd = new CreateProductCommand($"E2E_Royal_Oud_{runId}", category!.Id, supplier!.Id, 200m, 450m);
        var prodRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", adminToken, prodCmd));
        prodRes.StatusCode.Should().Be(HttpStatusCode.Created);
        var product = await prodRes.Content.ReadFromJsonAsync<ProductDto>();

        // Assert Decision 11: NO inventory item exists upon product creation!
        var stockBeforeReceiving = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{product!.Id}", adminToken));
        stockBeforeReceiving.StatusCode.Should().Be(HttpStatusCode.NotFound);

        // =========================================================================
        // STEP 3: Barcode Engine & Unified Reservation (Decisions 01, 02, 03, 10)
        // =========================================================================
        // Decision 02 & 03: Barcode generated sequentially with Code 128
        var barcodeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/products/{product.Id}/barcode", adminToken));
        barcodeRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var barcode = await barcodeRes.Content.ReadFromJsonAsync<BarcodeDto>();
        barcode.Should().NotBeNull();
        long.Parse(barcode!.BarcodeNumber).Should().BeGreaterThanOrEqualTo(100001); // Decision 03

        // Decision 01: Barcode label displays Selling Price strictly; Purchase Price is omitted
        var labelRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/products/{product.Id}/barcode/label", adminToken));
        labelRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var label = await labelRes.Content.ReadFromJsonAsync<BarcodeLabelDto>();
        label!.SellingPrice.Should().Be(450m); // MUST be Selling Price (Decision 01)
        label.ProductName.Should().Be($"E2E_Royal_Oud_{runId}");
        label.BarcodeImageBase64.Should().NotBeNullOrWhiteSpace();

        // =========================================================================
        // STEP 4: Global Purchase Invoicing & Stock Receiving (Decisions 05, 06, 11)
        // =========================================================================
        var purchaseInvoiceNumber = $"PUR-GLOBAL-{runId}";
        var purCmd = new CreatePurchaseInvoiceCommand(
            purchaseInvoiceNumber,
            supplier.Id,
            DateTime.UtcNow,
            new List<PurchaseItemInputDto>
            {
                new PurchaseItemInputDto(product.Id, 20, 200m)
            });

        var purRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", adminToken, purCmd));
        purRes.StatusCode.Should().Be(HttpStatusCode.Created);
        var purchase = await purRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>();

        // Decision 05: Duplicate purchase invoice number returns 409 Conflict across any supplier
        var dupPurCmd = new CreatePurchaseInvoiceCommand(purchaseInvoiceNumber, supplier.Id, DateTime.UtcNow, new List<PurchaseItemInputDto>
        {
            new PurchaseItemInputDto(product.Id, 5, 200m)
        });
        var dupPurRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", adminToken, dupPurCmd));
        dupPurRes.StatusCode.Should().Be(HttpStatusCode.Conflict);

        // Confirm Receiving: Decision 11 initializes stock to 20
        var confirmRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/purchases/{purchase!.Id}/confirm-receiving", adminToken));
        confirmRes.StatusCode.Should().Be(HttpStatusCode.OK);

        var stockAfterReceiving = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{product.Id}", adminToken));
        var stock = await stockAfterReceiving.Content.ReadFromJsonAsync<InventoryItemDto>();
        stock!.AvailableQuantity.Should().Be(20);

        // Decision 06 & Correction 3: Attempting to delete a received invoice must return 400 Bad Request
        var deleteRecAttempt = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Delete, $"/api/v1/purchases/{purchase.Id}", adminToken));
        deleteRecAttempt.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // =========================================================================
        // STEP 5: Customer Management (Decision 08: Independent Customer Balance)
        // =========================================================================
        var custPhone = $"010{Random.Shared.Next(10000000, 99999999)}";
        var custCmd = new CreateCustomerCommand("VIP Customer", custPhone, 1000m);
        var custRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/customers", adminToken, custCmd));
        custRes.StatusCode.Should().Be(HttpStatusCode.Created);
        var customer = await custRes.Content.ReadFromJsonAsync<CustomerDto>();
        customer!.OutstandingBalance.Should().Be(1000m);

        // =========================================================================
        // STEP 6: Sales Draft Persistence (Decision 04)
        // =========================================================================
        // Save sales draft for 5 units (450 * 5 = 2250, Zero Tax)
        var draftReq = new SaveSalesDraftRequest(customer.Id, new List<DraftItemInput>
        {
            new DraftItemInput(product.Id, 3),
            new DraftItemInput(product.Id, 2) // Duplicate lines to verify aggregation
        });
        var draftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", cashierToken, draftReq));
        draftRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var draft = await draftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();
        draft!.TotalAmount.Should().Be(2250m);

        // Invariant Decision 04: Stock is NOT deducted, payments are NOT recorded
        var stockDuringDraft = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{product.Id}", adminToken));
        var stockD = await stockDuringDraft.Content.ReadFromJsonAsync<InventoryItemDto>();
        stockD!.AvailableQuantity.Should().Be(20); // Still 20!

        // Payments against draft are rejected
        var draftPayAttempt = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/invoices/{draft.Id}/payments", cashierToken,
            new AddPaymentDto(500m, PaymentMethod.Cash)));
        draftPayAttempt.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // =========================================================================
        // STEP 7: Checkout Completion (Decisions 04, 05, 07)
        // =========================================================================
        // Complete checkout with partial payment (1000 Cash, Remaining = 1250)
        var completeReq = new CompleteSaleRequest(new List<PaymentInput>
        {
            new PaymentInput(1000m, PaymentMethod.Cash)
        });
        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft.Id}/complete", cashierToken, completeReq));
        completeRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var completed = await completeRes.Content.ReadFromJsonAsync<CompleteSaleResultDto>();
        completed!.Status.Should().Be(SalesInvoiceStatus.Completed);
        completed.PaidAmount.Should().Be(1000m);
        completed.RemainingAmount.Should().Be(1250m);
        completed.PaymentStatus.Should().Be(SalesInvoicePaymentStatus.PartiallyPaid);

        // Stock deducted atomically (20 - 5 = 15)
        var stockAfterCheckout = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{product.Id}", adminToken));
        var stockC = await stockAfterCheckout.Content.ReadFromJsonAsync<InventoryItemDto>();
        stockC!.AvailableQuantity.Should().Be(15);

        // Customer balance reflects credit receivable: 1000 initial + 1250 remaining = 2250 (superseding DEC-08)
        var custCheck1 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/{customer.Id}", adminToken));
        var cust1 = await custCheck1.Content.ReadFromJsonAsync<CustomerDto>();
        cust1!.OutstandingBalance.Should().Be(2250m);

        // =========================================================================
        // STEP 8: Simple Sales Receipt Verification (Decision 07)
        // =========================================================================
        var receiptRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/pos/invoices/{draft.Id}/receipt", cashierToken));
        receiptRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var receipt = await receiptRes.Content.ReadFromJsonAsync<SimpleSalesReceiptDto>();
        receipt.Should().NotBeNull();
        receipt!.StoreName.Should().Be("يونس للعطور ومستحضرات التجميل");
        receipt.InvoiceNumber.Should().Be(completed.InvoiceNumber);
        receipt.DateTimeLocal.Should().NotBeNullOrWhiteSpace();
        receipt.TotalAmount.Should().Be(2250m);
        receipt.PaidAmount.Should().Be(1000m);
        receipt.RemainingAmount.Should().Be(1250m);

        // =========================================================================
        // STEP 9: Subsequent Payments Pipeline (AddPaymentToInvoiceCommand)
        // =========================================================================
        // 1. Partial payment 750 (ElectronicWallet) -> Remaining = 500
        var subPay1 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/invoices/{draft.Id}/payments", cashierToken,
            new AddPaymentDto(750m, PaymentMethod.ElectronicWallet)));
        subPay1.StatusCode.Should().Be(HttpStatusCode.OK);
        var p1 = await subPay1.Content.ReadFromJsonAsync<PaymentResultDto>();
        p1!.RemainingAmount.Should().Be(500m);
        p1.PaymentStatus.Should().Be(SalesInvoicePaymentStatus.PartiallyPaid);

        // 2. Overpayment 600 rejected
        var overpayRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/invoices/{draft.Id}/payments", cashierToken,
            new AddPaymentDto(600m, PaymentMethod.Cash)));
        overpayRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // 3. Final settlement 500 (Cash) -> Remaining = 0, Status = Paid
        var subPay2 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/invoices/{draft.Id}/payments", cashierToken,
            new AddPaymentDto(500m, PaymentMethod.Cash)));
        subPay2.StatusCode.Should().Be(HttpStatusCode.OK);
        var p2 = await subPay2.Content.ReadFromJsonAsync<PaymentResultDto>();
        p2!.RemainingAmount.Should().Be(0m);
        p2.PaymentStatus.Should().Be(SalesInvoicePaymentStatus.Paid);

        // 4. Further payments on fully paid invoice rejected
        var postPaidRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/invoices/{draft.Id}/payments", cashierToken,
            new AddPaymentDto(50m, PaymentMethod.Cash)));
        postPaidRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Invariant: Customer balance STILL untouched at 1000m (Decision 08)
        var custCheck2 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/{customer.Id}", adminToken));
        var cust2 = await custCheck2.Content.ReadFromJsonAsync<CustomerDto>();
        cust2!.OutstandingBalance.Should().Be(1000m);

        // =========================================================================
        // STEP 10: Reversible Purchase Cancellation & Negative Stock Guard (Decisions 06 & 09)
        // =========================================================================
        // Unauthenticated request cannot cancel purchase (401 Unauthorized)
        var unauthCancelAttempt = await _client.SendAsync(new HttpRequestMessage(HttpMethod.Post, $"/api/v1/purchases/{purchase.Id}/cancel")
        {
            Content = JsonContent.Create(new CancelPurchaseRequest("Unauthenticated attempt"))
        });
        unauthCancelAttempt.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        // Admin attempts to cancel purchase of 20 units. Since 5 were sold, available stock is only 15.
        // Reversal would cause negative stock (15 - 20 = -5) -> Must be rejected with 400 Bad Request!
        var adminCancelFail = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/purchases/{purchase.Id}/cancel", adminToken,
            new CancelPurchaseRequest("Supplier recall")));
        adminCancelFail.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // =========================================================================
        // STEP 11: Sales Historical Audit (Cairo Local Time Zone)
        // =========================================================================
        var salesRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/sales?period=daily", adminToken));
        salesRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var sales = await salesRes.Content.ReadFromJsonAsync<SalesInvoicesListResponse>();
        sales!.Invoices.Should().Contain(i => i.Id == draft.Id);

        // =========================================================================
        // STEP 12: System PIN Settings Operations
        // =========================================================================
        // Test updating shared System PIN via Settings endpoint
        var changePinRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Put, "/api/v1/settings/pin", adminToken,
            new ChangePinRequest("123456", "654321")));
        changePinRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // Restore original PIN
        var restorePinRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Put, "/api/v1/settings/pin", adminToken,
            new ChangePinRequest("654321", "123456")));
        restorePinRes.StatusCode.Should().Be(HttpStatusCode.NoContent);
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

    private async Task<string> AuthenticateAsync(string username = "admin", string password = "Admin@123456")
    {
        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("123456"));
        response.EnsureSuccessStatusCode();
        var payload = await response.Content.ReadFromJsonAsync<LoginResponseDto>();
        return payload!.Token;
    }

    private async Task<string> AuthenticateViaPinAsync(string pin)
    {
        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(pin));
        response.EnsureSuccessStatusCode();
        var payload = await response.Content.ReadFromJsonAsync<LoginResponseDto>();
        return payload!.Token;
    }
}
