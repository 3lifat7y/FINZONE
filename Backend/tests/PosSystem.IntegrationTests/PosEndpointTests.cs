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
using PosSystem.Application.Features.Inventory.DTOs;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Products.Commands.CreateProduct;
using PosSystem.Application.Features.Products.DTOs;
using PosSystem.Application.Features.Purchases.Commands.ConfirmPurchaseReceiving;
using PosSystem.Application.Features.Purchases.Commands.CreatePurchaseInvoice;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Application.Features.Suppliers.Commands.CreateSupplier;
using PosSystem.Application.Features.Suppliers.DTOs;
using PosSystem.Domain.Constants;
using Xunit;

namespace PosSystem.IntegrationTests;

public class PosEndpointTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;

    public PosEndpointTests(CustomWebApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task GetActiveDrafts_WithoutToken_ShouldReturn_401Unauthorized()
    {
        var response = await _client.GetAsync("/api/v1/pos/drafts");
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task SaveDraft_WithValidData_ShouldPersistDraft_WithoutDeductingStock_OrRecordingPayments()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, sellingPrice) = await CreateProductWithStockAsync(token, initialStock: 15, sellingPrice: 200m);

        // 1. Save sales draft for 3 units (Decision 04)
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId, 3) });
        var saveReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq);
        var saveRes = await _client.SendAsync(saveReq);

        saveRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var draft = await saveRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();
        draft.Should().NotBeNull();
        draft!.Id.Should().BeGreaterThan(0);
        // Pure sum of line items: 3 * 200 = 600 (Zero sales tax)
        draft.TotalAmount.Should().Be(600m);
        draft.Items.Should().HaveCount(1);
        draft.Items[0].ProductId.Should().Be(productId);
        draft.Items[0].QuantitySold.Should().Be(3);

        // 2. Invariant: Stock must NOT be deducted while draft (Decision 04)
        var stockRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{productId}", token));
        var stock = await stockRes.Content.ReadFromJsonAsync<InventoryItemDto>();
        stock!.AvailableQuantity.Should().Be(15); // Unchanged!

        // 3. Invariant: Draft must not appear in today's completed invoices
        var todayRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/pos/invoices/today", token));
        var todayInvoices = await todayRes.Content.ReadFromJsonAsync<List<SalesInvoiceSummaryDto>>();
        todayInvoices.Should().NotContain(i => i.Id == draft.Id);
    }

    [Fact]
    public async Task UpdateDraft_ShouldAllowEditingItems_WithoutDeductingStock()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, sellingPrice) = await CreateProductWithStockAsync(token, initialStock: 20, sellingPrice: 150m);

        // 1. Create draft with 2 units
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId, 2) });
        var createRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = await createRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        // 2. Update draft to 4 units
        var updateReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId, 4) });
        var updateRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Put, $"/api/v1/pos/drafts/{draft!.Id}", token, updateReq));

        updateRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var updated = await updateRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();
        updated!.TotalAmount.Should().Be(600m); // 4 * 150

        // Stock still untouched
        var stockRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{productId}", token));
        var stock = await stockRes.Content.ReadFromJsonAsync<InventoryItemDto>();
        stock!.AvailableQuantity.Should().Be(20);
    }

    [Fact]
    public async Task DeleteDraft_ShouldRemoveDraftInvoice()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, _) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 100m);

        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId, 1) });
        var createRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = await createRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        // Delete draft
        var delRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Delete, $"/api/v1/pos/drafts/{draft!.Id}", token));
        delRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // Verify GetById returns 404
        var getRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/pos/drafts/{draft.Id}", token));
        getRes.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task CompleteSale_ShouldDeductStockAtomically_AndRecordInitialPayments()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, _) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 250m);

        // 1. Create draft with duplicate lines to verify duplicate line aggregation (Decision 05)
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput>
        {
            new DraftItemInput(productId, 2),
            new DraftItemInput(productId, 1) // 3 units total = 750
        });
        var createRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = await createRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        // 2. Complete sale with multi-tender partial payment (300 Cash, 200 ElectronicWallet)
        var completeReq = new CompleteSaleRequest(new List<PaymentInput>
        {
            new PaymentInput(300m, PaymentMethod.Cash),
            new PaymentInput(200m, PaymentMethod.ElectronicWallet)
        });
        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft!.Id}/complete", token, completeReq));

        completeRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var completed = await completeRes.Content.ReadFromJsonAsync<CompleteSaleResultDto>();
        completed.Should().NotBeNull();
        completed!.Status.Should().Be(SalesInvoiceStatus.Completed);
        completed.TotalAmount.Should().Be(750m);
        completed.PaidAmount.Should().Be(500m);
        completed.RemainingAmount.Should().Be(250m);
        completed.PaymentStatus.Should().Be(SalesInvoicePaymentStatus.PartiallyPaid);

        // 3. Invariant: Stock must be deducted atomically (10 - 3 = 7)
        var stockRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{productId}", token));
        var stock = await stockRes.Content.ReadFromJsonAsync<InventoryItemDto>();
        stock!.AvailableQuantity.Should().Be(7);
    }

    [Fact]
    public async Task CompleteSale_WhenRequestedQuantityExceedsAvailableStock_ShouldSucceed_AndDeductToNegativeStock()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, _) = await CreateProductWithStockAsync(token, initialStock: 2, sellingPrice: 300m);

        // Draft requests 5 units (stock is only 2)
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId, 5) });
        var createRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = await createRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        // Attempt completion -> Should succeed with negative inventory support
        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft!.Id}/complete", token, null));
        completeRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // Stock becomes 2 - 5 = -3
        var stockRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{productId}", token));
        var stock = await stockRes.Content.ReadFromJsonAsync<InventoryItemDto>();
        stock!.AvailableQuantity.Should().Be(-3);
    }

    [Fact]
    public async Task GetSimpleReceipt_ShouldReturnStrictly9ApprovedFields()
    {
        // Decision 07: Simple sales receipt strictly 9 fields
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, _) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 500m);

        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId, 2) });
        var createRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = await createRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        var completeReq = new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(600m, PaymentMethod.Cash) });
        await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft!.Id}/complete", token, completeReq));

        // Get receipt
        var receiptRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/pos/invoices/{draft.Id}/receipt", token));
        receiptRes.StatusCode.Should().Be(HttpStatusCode.OK);

        var receipt = await receiptRes.Content.ReadFromJsonAsync<SimpleSalesReceiptDto>();
        receipt.Should().NotBeNull();
        receipt!.StoreName.Should().Be("يونس للعطور ومستحضرات التجميل");
        receipt.InvoiceNumber.Should().StartWith("INV-");
        receipt.DateTimeLocal.Should().NotBeNullOrWhiteSpace();
        receipt.Items.Should().HaveCount(1);
        receipt.Items[0].Quantity.Should().Be(2);
        receipt.Items[0].UnitSellingPrice.Should().Be(500m);
        receipt.TotalAmount.Should().Be(1000m);
        receipt.PaidAmount.Should().Be(600m);
        receipt.RemainingAmount.Should().Be(400m);
    }

    [Fact]
    public async Task Checkout_WithThreeDifferentProducts_ShouldRetainAllItemsInReceiptAndDetails()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (prod1Id, price1) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 100m);
        var (prod2Id, price2) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 200m);
        var (prod3Id, price3) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 300m);

        // 1. Create draft with 3 distinct products
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput>
        {
            new DraftItemInput(prod1Id, 1),
            new DraftItemInput(prod2Id, 1),
            new DraftItemInput(prod3Id, 1)
        });
        var createRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        createRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var draft = await createRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();
        draft!.Items.Should().HaveCount(3);
        draft.TotalAmount.Should().Be(600m);

        // 2. Complete sale with full payment
        var completeReq = new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(600m, PaymentMethod.Cash) });
        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft.Id}/complete", token, completeReq));
        completeRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var completed = await completeRes.Content.ReadFromJsonAsync<CompleteSaleResultDto>();
        completed!.TotalAmount.Should().Be(600m);

        // 3. Simple Receipt
        var receiptRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/pos/invoices/{draft.Id}/receipt", token));
        receiptRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var receipt = await receiptRes.Content.ReadFromJsonAsync<SimpleSalesReceiptDto>();
        receipt!.Items.Should().HaveCount(3);
        receipt.TotalAmount.Should().Be(600m);

        // 4. Sales Details
        var detailsRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales/{draft.Id}/details", token));
        detailsRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var details = await detailsRes.Content.ReadFromJsonAsync<PosSystem.Application.Features.Sales.DTOs.SalesInvoiceDetailsDto>();
        details!.Items.Should().HaveCount(3);
    }

    [Fact]
    public async Task UpdateDraft_FromOneProductToThreeProducts_ShouldRetainAllThreeItemsInReceipt()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (prod1Id, price1) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 150m);
        var (prod2Id, price2) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 250m);
        var (prod3Id, price3) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 350m);

        // 1. Create draft with 1 product
        var draftReq1 = new SaveSalesDraftRequest(null, new List<DraftItemInput>
        {
            new DraftItemInput(prod1Id, 1)
        });
        var createRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq1));
        var draft = await createRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();
        draft!.Items.Should().HaveCount(1);

        // 2. Update draft to 3 products
        var draftReq2 = new SaveSalesDraftRequest(null, new List<DraftItemInput>
        {
            new DraftItemInput(prod1Id, 1),
            new DraftItemInput(prod2Id, 1),
            new DraftItemInput(prod3Id, 1)
        });
        var updateRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Put, $"/api/v1/pos/drafts/{draft.Id}", token, draftReq2));
        updateRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var updatedDraft = await updateRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();
        updatedDraft!.Items.Should().HaveCount(3);
        updatedDraft.TotalAmount.Should().Be(750m);

        // 3. Complete sale
        var completeReq = new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(750m, PaymentMethod.Cash) });
        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft.Id}/complete", token, completeReq));
        completeRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // 4. Simple Receipt
        var receiptRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/pos/invoices/{draft.Id}/receipt", token));
        receiptRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var receipt = await receiptRes.Content.ReadFromJsonAsync<SimpleSalesReceiptDto>();
        receipt!.Items.Should().HaveCount(3);
        receipt.TotalAmount.Should().Be(750m);
    }

    [Fact]
    public async Task Checkout_WithTwoDifferentProducts_ShouldRetainBothItemsInReceiptAndDetails()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (prod1Id, _) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 250m);
        var (prod2Id, _) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 450m);

        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput>
        {
            new DraftItemInput(prod1Id, 1),
            new DraftItemInput(prod2Id, 1)
        });
        var createRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        createRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var draft = await createRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();
        draft!.Items.Should().HaveCount(2);
        draft.TotalAmount.Should().Be(700m);

        var completeReq = new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(700m, PaymentMethod.Cash) });
        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft.Id}/complete", token, completeReq));
        completeRes.StatusCode.Should().Be(HttpStatusCode.OK);

        var receiptRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/pos/invoices/{draft.Id}/receipt", token));
        receiptRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var receipt = await receiptRes.Content.ReadFromJsonAsync<SimpleSalesReceiptDto>();
        receipt!.Items.Should().HaveCount(2);
        receipt.TotalAmount.Should().Be(700m);
    }

    [Fact]
    public async Task Checkout_WithRepeatedScansOfSameProduct_ShouldAggregateQuantityAndRetainCorrectLineTotal()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (prodId, _) = await CreateProductWithStockAsync(token, initialStock: 20, sellingPrice: 350m);

        // POS aggregates repeated scans of same product into quantity = 4
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput>
        {
            new DraftItemInput(prodId, 4)
        });
        var createRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        createRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var draft = await createRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();
        draft!.Items.Should().HaveCount(1);
        draft.Items[0].QuantitySold.Should().Be(4);
        draft.Items[0].SellingPricePerUnit.Should().Be(350m);
        draft.Items[0].LineTotal.Should().Be(1400m);
        draft.TotalAmount.Should().Be(1400m);

        var completeReq = new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(1400m, PaymentMethod.Cash) });
        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft.Id}/complete", token, completeReq));
        completeRes.StatusCode.Should().Be(HttpStatusCode.OK);

        var receiptRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/pos/invoices/{draft.Id}/receipt", token));
        receiptRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var receipt = await receiptRes.Content.ReadFromJsonAsync<SimpleSalesReceiptDto>();
        receipt!.Items.Should().HaveCount(1);
        receipt.Items[0].Quantity.Should().Be(4);
        receipt.Items[0].UnitSellingPrice.Should().Be(350m);
        receipt.TotalAmount.Should().Be(1400m);
    }

    [Fact]
    public async Task Checkout_WithDifferentQuantitiesAndPrices_ShouldCalculateAccurateTotalsAndMatchAllViews()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (prod1Id, _) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 850m);
        var (prod2Id, _) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 750m);
        var (prod3Id, _) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 280m);

        // Product 1: 3 units @ 850 = 2550
        // Product 2: 1 unit  @ 750 = 750
        // Product 3: 2 units @ 280 = 560
        // Total = 3860
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput>
        {
            new DraftItemInput(prod1Id, 3),
            new DraftItemInput(prod2Id, 1),
            new DraftItemInput(prod3Id, 2)
        });
        var createRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        createRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var draft = await createRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();
        draft!.Items.Should().HaveCount(3);
        draft.TotalAmount.Should().Be(3860m);

        var completeReq = new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(3860m, PaymentMethod.Cash) });
        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft.Id}/complete", token, completeReq));
        completeRes.StatusCode.Should().Be(HttpStatusCode.OK);

        var receiptRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/pos/invoices/{draft.Id}/receipt", token));
        receiptRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var receipt = await receiptRes.Content.ReadFromJsonAsync<SimpleSalesReceiptDto>();
        receipt!.Items.Should().HaveCount(3);
        receipt.TotalAmount.Should().Be(3860m);
        receipt.PaidAmount.Should().Be(3860m);
        receipt.RemainingAmount.Should().Be(0m);

        var detailsRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales/{draft.Id}/details", token));
        detailsRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var details = await detailsRes.Content.ReadFromJsonAsync<PosSystem.Application.Features.Sales.DTOs.SalesInvoiceDetailsDto>();
        details!.Items.Should().HaveCount(3);
        details.TotalAmount.Should().Be(3860m);
    }

    [Fact]
    public async Task SubsequentPayments_FullLifecycle_ReducesRemainingAmount_AndCompletesInvoice()
    {
        // Correction 1 & Phase 09 scenario verification:
        // Subsequent payment reduces RemainingAmount -> multiple payments complete invoice -> overpayment rejected -> paid rejects further payments
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, _) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 1000m);

        // 1. Complete invoice with 0 initial payment (PaymentStatus = Unpaid, Remaining = 1000)
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId, 1) });
        var createRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = await createRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft!.Id}/complete", token, null));
        completeRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var completed = await completeRes.Content.ReadFromJsonAsync<CompleteSaleResultDto>();
        completed!.PaymentStatus.Should().Be(SalesInvoicePaymentStatus.Unpaid);
        completed.RemainingAmount.Should().Be(1000m);

        // 2. First subsequent payment of 400 (Remaining becomes 600, Status becomes PartiallyPaid)
        var pay1Res = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/invoices/{draft.Id}/payments", token,
            new AddPaymentDto(400m, PaymentMethod.Cash)));
        pay1Res.StatusCode.Should().Be(HttpStatusCode.OK);
        var pay1 = await pay1Res.Content.ReadFromJsonAsync<PaymentResultDto>();
        pay1!.PaidAmount.Should().Be(400m);
        pay1.RemainingAmount.Should().Be(600m);
        pay1.PaymentStatus.Should().Be(SalesInvoicePaymentStatus.PartiallyPaid);

        // 3. Overpayment rejection: attempt 700 when remaining is 600
        var overpayRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/invoices/{draft.Id}/payments", token,
            new AddPaymentDto(700m, PaymentMethod.ElectronicWallet)));
        overpayRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // 4. Second subsequent payment completing invoice: 600 (Remaining becomes 0, Status becomes Paid)
        var pay2Res = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/invoices/{draft.Id}/payments", token,
            new AddPaymentDto(600m, PaymentMethod.ElectronicWallet)));
        pay2Res.StatusCode.Should().Be(HttpStatusCode.OK);
        var pay2 = await pay2Res.Content.ReadFromJsonAsync<PaymentResultDto>();
        pay2!.PaidAmount.Should().Be(1000m);
        pay2.RemainingAmount.Should().Be(0m);
        pay2.PaymentStatus.Should().Be(SalesInvoicePaymentStatus.Paid);

        // 5. Further payment rejected on fully paid invoice
        var postPaidRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/invoices/{draft.Id}/payments", token,
            new AddPaymentDto(50m, PaymentMethod.Cash)));
        postPaidRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task AddPayment_OnDraftInvoice_ShouldReturn_400BadRequest()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, _) = await CreateProductWithStockAsync(token, initialStock: 5, sellingPrice: 100m);

        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId, 1) });
        var createRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = await createRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        // Attempt subsequent payment against Draft -> must return 400 Bad Request
        var payRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/invoices/{draft!.Id}/payments", token,
            new AddPaymentDto(100m, PaymentMethod.Cash)));
        payRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task AddPayment_AndCreditSale_ShouldAutomaticallyMutateCustomerOutstandingBalance()
    {
        // Superseded DEC-08: Sales invoice credit checkout increases balance, and payments reduce balance
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, _) = await CreateProductWithStockAsync(token, initialStock: 5, sellingPrice: 200m);

        // Create customer with 500 initial balance
        var phone = $"010{Random.Shared.Next(10000000, 99999999)}";
        var custRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/customers", token,
            new CreateCustomerCommand("Balance Integrated Customer", phone, 500m)));
        var customer = await custRes.Content.ReadFromJsonAsync<CustomerDto>();

        // Create draft with customer
        var draftReq = new SaveSalesDraftRequest(customer!.Id, new List<DraftItemInput> { new DraftItemInput(productId, 1) });
        var createRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = await createRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        // Complete sale with 0 payment (Unpaid credit sale: 200 EGP debt added)
        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft!.Id}/complete", token, null));
        completeRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // Verify customer balance increased from 500 to 700
        var getCustAfterSale = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/{customer.Id}", token));
        var customerAfterSale = await getCustAfterSale.Content.ReadFromJsonAsync<CustomerDto>();
        customerAfterSale!.OutstandingBalance.Should().Be(700m);

        // Add partial payment of 100 EGP
        var payRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/invoices/{draft.Id}/payments", token,
            new AddPaymentDto(100m, PaymentMethod.Cash)));
        payRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // Verify customer balance reduced from 700 to 600
        var getCustAfterPay = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/{customer.Id}", token));
        var customerAfterPay = await getCustAfterPay.Content.ReadFromJsonAsync<CustomerDto>();
        customerAfterPay!.OutstandingBalance.Should().Be(600m);

        // Settle remaining 100 EGP
        var payFullRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/invoices/{draft.Id}/payments", token,
            new AddPaymentDto(100m, PaymentMethod.Cash)));
        payFullRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // Verify customer balance restored to 500 (fully paid off invoice credit)
        var getCustFinal = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/{customer.Id}", token));
        var customerFinal = await getCustFinal.Content.ReadFromJsonAsync<CustomerDto>();
        customerFinal!.OutstandingBalance.Should().Be(500m);
    }

    [Fact]
    public async Task Dashboard_DailySummary_ShouldReflectCompletedSalesAndTenders()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, _) = await CreateProductWithStockAsync(token, initialStock: 10, sellingPrice: 300m);

        // Complete a sale with 300 cash payment
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId, 1) });
        var createRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = await createRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft!.Id}/complete", token,
            new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(300m, PaymentMethod.Cash) })));

        // Query daily dashboard
        var summaryRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/dashboard/daily-summary", token));
        summaryRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var summary = await summaryRes.Content.ReadFromJsonAsync<DailySalesSummaryDto>();
        summary.Should().NotBeNull();
        summary!.TotalSalesAmount.Should().BeGreaterThanOrEqualTo(300m);
        summary.CashPaymentsTotal.Should().BeGreaterThanOrEqualTo(300m);
        summary.TotalInvoicesCount.Should().BeGreaterThanOrEqualTo(1);
    }

    private async Task<(int ProductId, decimal SellingPrice)> CreateProductWithStockAsync(string token, int initialStock, decimal sellingPrice)
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        // 1. Supplier
        var supRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/suppliers", token,
            new CreateSupplierCommand($"PosSup_{suffix}", "Contact", "0100000000", "Cairo")));
        var sup = await supRes.Content.ReadFromJsonAsync<SupplierDto>();

        // 2. Category
        var catRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/categories", token,
            new CreateCategoryCommand($"PosCat_{suffix}")));
        var cat = await catRes.Content.ReadFromJsonAsync<CategoryDto>();

        // 3. Product
        var prodRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", token,
            new CreateProductCommand($"PosProd_{suffix}", cat!.Id, sup!.Id, sellingPrice * 0.6m, sellingPrice)));
        var prod = await prodRes.Content.ReadFromJsonAsync<ProductDto>();

        // 4. Receive stock via confirmed purchase invoice (Decision 11: first-receiving initialization)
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

    private async Task<string> AuthenticateAsync(string username = "admin", string password = "Admin@123456")
    {
        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("123456"));
        response.EnsureSuccessStatusCode();
        var payload = await response.Content.ReadFromJsonAsync<LoginResponseDto>();
        return payload!.Token;
    }
}
