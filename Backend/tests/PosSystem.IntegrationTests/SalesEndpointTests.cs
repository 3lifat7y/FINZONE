using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using PosSystem.Api.Controllers;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Categories.Commands.CreateCategory;
using PosSystem.Application.Features.Categories.DTOs;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Products.Commands.CreateProduct;
using PosSystem.Application.Features.Products.Commands.UpdateProduct;
using PosSystem.Application.Features.Products.DTOs;
using PosSystem.Application.Features.Purchases.Commands.ConfirmPurchaseReceiving;
using PosSystem.Application.Features.Purchases.Commands.CreatePurchaseInvoice;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Application.Features.Sales.DTOs;
using PosSystem.Application.Features.Suppliers.Commands.CreateSupplier;
using PosSystem.Application.Features.Suppliers.DTOs;
using PosSystem.Application.Features.Users.DTOs;
using Microsoft.Extensions.DependencyInjection;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;
using Xunit;

namespace PosSystem.IntegrationTests;

public class SalesEndpointTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;
    private readonly CustomWebApplicationFactory _factory;

    public SalesEndpointTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task GetSales_WithoutToken_ShouldReturn_401Unauthorized()
    {
        var response = await _client.GetAsync("/api/v1/sales");
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task GetSales_ShouldReturnCompletedInvoices_AndExcludeDraftInvoices()
    {
        // Strict Invariant: Draft invoices are excluded from sales reports (Decision 04)
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, price) = await CreateProductWithStockAsync(token, 20, 250m);

        // 1. Create a draft invoice
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId, 2) });
        var draftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = await draftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        // 2. Create and complete another invoice
        var completeDraftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId, 3) });
        var completeDraftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, completeDraftReq));
        var completeDraft = await completeDraftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{completeDraft!.Id}/complete", token,
            new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(750m, PaymentMethod.Cash) })));

        // 3. Query historical sales
        var salesRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/sales?period=daily", token));
        salesRes.StatusCode.Should().Be(HttpStatusCode.OK);

        var sales = await salesRes.Content.ReadFromJsonAsync<SalesInvoicesListResponse>();
        sales.Should().NotBeNull();
        sales!.Invoices.Should().Contain(i => i.Id == completeDraft.Id);
        sales.Invoices.Should().NotContain(i => i.Id == draft!.Id); // Draft is strictly excluded!
    }

    [Theory]
    [InlineData("daily")]
    [InlineData("weekly")]
    [InlineData("monthly")]
    public async Task GetSales_ChronologicalPeriods_ShouldReturn_200OK(string period)
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var res = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales?period={period}", token));
        res.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task GetSales_CustomPeriod_WithValidDates_ShouldReturn_200OK()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var startDate = DateTime.UtcNow.AddDays(-3).ToString("yyyy-MM-dd");
        var endDate = DateTime.UtcNow.ToString("yyyy-MM-dd");

        var res = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales?period=custom&startDate={startDate}&endDate={endDate}", token));
        res.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task SalesInvoice_CreatorAuditTrail_ShouldDisplayInDetailsAndHistory()
    {
        var adminToken = await AuthenticateAsync();
        var (productId, price) = await CreateProductWithStockAsync(adminToken, 10, 150m);

        // 1. Create a draft invoice
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId, 1) });
        var draftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", adminToken, draftReq));
        var draft = await draftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        // 2. Complete invoice
        await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft!.Id}/complete", adminToken,
            new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(150m, PaymentMethod.Cash) })));

        // 3. Get invoice details
        var detailsRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales/{draft.Id}/details", adminToken));
        detailsRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var details = await detailsRes.Content.ReadFromJsonAsync<SalesInvoiceDetailsDto>();
        details.Should().NotBeNull();
        details!.RecordedByUserName.Should().NotBeNullOrWhiteSpace();
        details.RecordedByUserName.Should().NotBe("غير معروف");

        // 4. Verify in historical sales list
        var salesRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/sales?period=daily", adminToken));
        var sales = await salesRes.Content.ReadFromJsonAsync<SalesInvoicesListResponse>();
        var listed = sales!.Invoices.FirstOrDefault(i => i.Id == draft.Id);
        listed.Should().NotBeNull();
        listed!.RecordedByUserName.Should().Be(details.RecordedByUserName);
    }

    [Fact]
    public async Task InvoiceAttribution_UserACreates_UserBOpens_DeactivateUserA_PreservesAttribution()
    {
        var adminToken = await AuthenticateAsync();

        // 1. Create User A (Cashier) with Sales section
        string phoneA = "01088776655";
        string passA = "PassA@123456";
        var createARes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/users", adminToken, new
        {
            fullName = "الكاشير الأول أحمد",
            phoneNumber = phoneA,
            password = passA,
            assignedSections = new[] { Sections.Sales }
        }));
        createARes.StatusCode.Should().Be(HttpStatusCode.Created);
        var userA = await createARes.Content.ReadFromJsonAsync<UserSummaryDto>();

        // 2. Create User B (Cashier) with Sales section
        string phoneB = "01088776644";
        string passB = "PassB@123456";
        var createBRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/users", adminToken, new
        {
            fullName = "الكاشير الثاني سامح",
            phoneNumber = phoneB,
            password = passB,
            assignedSections = new[] { Sections.Sales },
            salesVisibilityScope = SalesVisibilityScope.AllSales
        }));
        createBRes.StatusCode.Should().Be(HttpStatusCode.Created);

        // 3. Login as User A
        var tokenA = await GetUserTokenAsync(phoneA, passA);

        // 4. Create product with stock using admin
        var (productId, price) = await CreateProductWithStockAsync(adminToken, 15, 200m);

        // 5. User A creates and completes invoice
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId, 2) });
        var draftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", tokenA, draftReq));
        var draft = await draftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft!.Id}/complete", tokenA,
            new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(400m, PaymentMethod.Cash) })));
        completeRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // 6. User B logs in and opens the invoice details
        var tokenB = await GetUserTokenAsync(phoneB, passB);
        var detailsRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales/{draft.Id}/details", tokenB));
        detailsRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var details = await detailsRes.Content.ReadFromJsonAsync<SalesInvoiceDetailsDto>();

        details.Should().NotBeNull();
        details!.CreatedByUserId.Should().Be(userA!.Id);
        details.RecordedByUserName.Should().Be("الكاشير الأول أحمد");
        details.CompletedByUserId.Should().Be(userA.Id);
        details.CompletedByUserName.Should().Be("الكاشير الأول أحمد");

        // 7. Deactivate User A
        var deactRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Put, $"/api/v1/users/{userA.Id}/status", adminToken, new { isActive = false }));
        deactRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // 8. User B opens the invoice again - creator attribution must be PRESERVED!
        var afterDeactRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales/{draft.Id}/details", tokenB));
        afterDeactRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var afterDeactDetails = await afterDeactRes.Content.ReadFromJsonAsync<SalesInvoiceDetailsDto>();

        afterDeactDetails.Should().NotBeNull();
        afterDeactDetails!.RecordedByUserName.Should().Be("الكاشير الأول أحمد");
        afterDeactDetails.CreatedByUserId.Should().Be(userA.Id);
    }

    [Fact]
    public async Task InvoiceAttribution_DraftCreatedByUserA_ModifiedByUserB_CompletedByUserB_TracksCreatorAndModifierSeparately()
    {
        var adminToken = await AuthenticateAsync();

        // 1. Create User A
        string phoneA = "01033221199";
        string passA = "PassA@999888";
        var createARes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/users", adminToken, new
        {
            fullName = "المنشئ الأصلي كريم",
            phoneNumber = phoneA,
            password = passA,
            assignedSections = new[] { Sections.Sales }
        }));
        createARes.StatusCode.Should().Be(HttpStatusCode.Created);
        var userA = await createARes.Content.ReadFromJsonAsync<UserSummaryDto>();

        // 2. Create User B
        string phoneB = "01033221188";
        string passB = "PassB@999888";
        var createBRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/users", adminToken, new
        {
            fullName = "المعدل والمنفذ ماجد",
            phoneNumber = phoneB,
            password = passB,
            assignedSections = new[] { Sections.Sales }
        }));
        createBRes.StatusCode.Should().Be(HttpStatusCode.Created);
        var userB = await createBRes.Content.ReadFromJsonAsync<UserSummaryDto>();

        var tokenA = await GetUserTokenAsync(phoneA, passA);
        var tokenB = await GetUserTokenAsync(phoneB, passB);

        var (productId1, price1) = await CreateProductWithStockAsync(adminToken, 20, 100m);
        var (productId2, price2) = await CreateProductWithStockAsync(adminToken, 20, 150m);

        // 3. User A creates a draft invoice
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId1, 1) });
        var draftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", tokenA, draftReq));
        draftRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var draft = await draftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        // 4. User B modifies the existing draft invoice
        var updateDraftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput>
        {
            new DraftItemInput(productId1, 1),
            new DraftItemInput(productId2, 2)
        });
        var updateDraftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Put, $"/api/v1/pos/drafts/{draft!.Id}", tokenB, updateDraftReq));
        updateDraftRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // 5. User B completes the invoice
        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft.Id}/complete", tokenB,
            new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(400m, PaymentMethod.Cash) })));
        completeRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // 6. Verify invoice details displays User A as creator, User B as modifier, User B as completedBy
        var detailsRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales/{draft.Id}/details", adminToken));
        detailsRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var details = await detailsRes.Content.ReadFromJsonAsync<SalesInvoiceDetailsDto>();

        details.Should().NotBeNull();
        details!.CreatedByUserId.Should().Be(userA!.Id);
        details.RecordedByUserName.Should().Be("المنشئ الأصلي كريم");
        details.LastModifiedByUserId.Should().Be(userB!.Id);
        details.LastModifiedByUserName.Should().Be("المعدل والمنفذ ماجد");
        details.CompletedByUserId.Should().Be(userB.Id);
        details.CompletedByUserName.Should().Be("المعدل والمنفذ ماجد");
    }

    [Fact]
    public async Task InvoiceAttribution_HistoricalInvoiceWithUnknownCreator_DisplaysUnknown()
    {
        var adminToken = await AuthenticateAsync();

        int legacyInvoiceId;
        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

            var invoice = new SalesInvoice(
                $"LEGACY-{Guid.NewGuid():N}".Substring(0, 16),
                1,
                DateTime.UtcNow);

            var category = context.Categories.FirstOrDefault() ?? new Category("عطور موروثة");
            if (category.Id == 0) { context.Categories.Add(category); await context.SaveChangesAsync(); }

            var supplier = context.Suppliers.FirstOrDefault() ?? new Supplier("مورد موروث");
            if (supplier.Id == 0) { context.Suppliers.Add(supplier); await context.SaveChangesAsync(); }

            var product = new Product("عطر تاريخي قديم", category.Id, supplier.Id, 50m, 100m);
            context.Products.Add(product);
            await context.SaveChangesAsync();

            invoice.AddItem(product.Id, product.Name, 1, 100m);
            invoice.Complete(DateTime.UtcNow);
            invoice.AddPayment(100m, PaymentMethod.Cash, 1, DateTime.UtcNow);

            // Explicitly set CreatedByUserId to null to emulate historical untracked creator
            invoice.CreatedByUserId = null;

            context.SalesInvoices.Add(invoice);
            await context.SaveChangesAsync();
            legacyInvoiceId = invoice.Id;
        }

        var detailsRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales/{legacyInvoiceId}/details", adminToken));
        detailsRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var details = await detailsRes.Content.ReadFromJsonAsync<SalesInvoiceDetailsDto>();

        details.Should().NotBeNull();
        details!.RecordedByUserName.Should().Be("غير معروف");
        details.CreatedByUserId.Should().BeNull();
    }

    [Fact]
    public async Task GetSales_WithInvoiceNumberSearch_FullAndPartial_ShouldFilterResults()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, price) = await CreateProductWithStockAsync(token, 20, 250m);

        // Create and complete an invoice
        var completeDraftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId, 2) });
        var completeDraftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, completeDraftReq));
        var completeDraft = await completeDraftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{completeDraft!.Id}/complete", token,
            new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(500m, PaymentMethod.Cash) })));
        var completedSale = await completeRes.Content.ReadFromJsonAsync<CompleteSaleResultDto>();

        var fullInvoiceNumber = completedSale!.InvoiceNumber;
        fullInvoiceNumber.Should().NotBeNullOrWhiteSpace();

        // 1. Search with full invoice number
        var fullSearchRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales?period=daily&invoiceNumber={fullInvoiceNumber}", token));
        fullSearchRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var fullList = await fullSearchRes.Content.ReadFromJsonAsync<SalesInvoicesListResponse>();
        fullList!.Invoices.Should().Contain(i => i.InvoiceNumber == fullInvoiceNumber);

        // 2. Search with partial invoice number
        var partial = fullInvoiceNumber.Length > 6 ? fullInvoiceNumber.Substring(fullInvoiceNumber.Length - 4) : fullInvoiceNumber;
        var partialSearchRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales?period=daily&invoiceNumber={partial}", token));
        partialSearchRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var partialList = await partialSearchRes.Content.ReadFromJsonAsync<SalesInvoicesListResponse>();
        partialList!.Invoices.Should().Contain(i => i.InvoiceNumber == fullInvoiceNumber);

        // 3. Search with non-matching invoice number
        var nonMatchingRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales?period=daily&invoiceNumber=NONEXISTENT_99999", token));
        nonMatchingRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var nonMatchingList = await nonMatchingRes.Content.ReadFromJsonAsync<SalesInvoicesListResponse>();
        nonMatchingList!.Invoices.Should().BeEmpty();
    }

    [Fact]
    public async Task GetDetails_ShouldReturnItemBreakdown_AndPreserveHistoricalPrices()
    {
        // Historical Price Immutability Verification:
        // Updating product price in catalog must NEVER alter line item price snapshots of completed sales
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, originalPrice) = await CreateProductWithStockAsync(token, 10, 350m);

        // 1. Complete sale with original price (350)
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId, 2) });
        var createRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = await createRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft!.Id}/complete", token, null));

        // 2. Now update the product catalog selling price to 500
        var prodGetRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/products/{productId}", token));
        var prod = await prodGetRes.Content.ReadFromJsonAsync<ProductDto>();

        var updateProdReq = new UpdateProductRequest(
            prod!.Name,
            prod.CategoryId,
            prod.SupplierId,
            prod.DefaultPurchasePrice,
            500m); // New Selling Price
        await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Put, $"/api/v1/products/{productId}", token, updateProdReq));

        // 3. Query historical sales invoice details
        var detailsRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales/{draft.Id}/details", token));
        detailsRes.StatusCode.Should().Be(HttpStatusCode.OK);

        var details = await detailsRes.Content.ReadFromJsonAsync<SalesInvoiceDetailsDto>();
        details.Should().NotBeNull();
        details!.TotalAmount.Should().Be(700m); // 2 * 350, untouched!
        details.Items.Should().HaveCount(1);
        details.Items[0].SellingPricePerUnit.Should().Be(350m); // Frozen price preserved!
        details.Items[0].LineTotal.Should().Be(700m);
    }

    [Fact]
    public async Task PrintReceipt_ShouldReturnStrictly9ApprovedFields()
    {
        // Decision 07: Reprint simple receipt strictly 9 fields
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var (productId, _) = await CreateProductWithStockAsync(token, 10, 400m);

        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId, 1) });
        var createRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = await createRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft!.Id}/complete", token,
            new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(400m, PaymentMethod.Cash) })));

        var printRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales/{draft.Id}/print", token));
        printRes.StatusCode.Should().Be(HttpStatusCode.OK);

        var receipt = await printRes.Content.ReadFromJsonAsync<SimpleSalesReceiptDto>();
        receipt.Should().NotBeNull();
        receipt!.StoreName.Should().Be("متجر تجريبي");
        receipt.InvoiceNumber.Should().StartWith("INV-");
        receipt.DateTimeLocal.Should().NotBeNullOrWhiteSpace();
        receipt.Items.Should().HaveCount(1);
        receipt.Items[0].Quantity.Should().Be(1);
        receipt.Items[0].UnitSellingPrice.Should().Be(400m);
        receipt.TotalAmount.Should().Be(400m);
        receipt.PaidAmount.Should().Be(400m);
        receipt.RemainingAmount.Should().Be(0m);
    }

    private async Task<(int ProductId, decimal SellingPrice)> CreateProductWithStockAsync(string token, int initialStock, decimal sellingPrice)
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var supRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/suppliers", token,
            new CreateSupplierCommand($"SalesSup_{suffix}", "Contact", "0100000000", "Cairo")));
        var sup = await supRes.Content.ReadFromJsonAsync<SupplierDto>();

        var catRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/categories", token,
            new CreateCategoryCommand($"SalesCat_{suffix}")));
        var cat = await catRes.Content.ReadFromJsonAsync<CategoryDto>();

        var prodRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", token,
            new CreateProductCommand($"SalesProd_{suffix}", cat!.Id, sup!.Id, sellingPrice * 0.5m, sellingPrice)));
        var prod = await prodRes.Content.ReadFromJsonAsync<ProductDto>();

        var purRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", token,
            new CreatePurchaseInvoiceCommand($"PUR-SALES-{suffix}", sup.Id, DateTime.UtcNow, new List<PurchaseItemInputDto>
            {
                new PurchaseItemInputDto(prod!.Id, initialStock, sellingPrice * 0.5m)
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

    private async Task<string> GetUserTokenAsync(string phone, string password)
    {
        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(phone, password));
        response.EnsureSuccessStatusCode();
        var payload = await response.Content.ReadFromJsonAsync<LoginResponseDto>();
        return payload!.Token;
    }
}
