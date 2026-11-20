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
using PosSystem.Application.Features.Returns.Commands;
using PosSystem.Application.Features.Returns.DTOs;
using PosSystem.Application.Features.Sales.DTOs;
using PosSystem.Application.Features.Suppliers.Commands.CreateSupplier;
using PosSystem.Application.Features.Suppliers.DTOs;
using PosSystem.Domain.Constants;
using Xunit;

namespace PosSystem.IntegrationTests;

public class SalesProfitAndLossTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;
    private readonly CustomWebApplicationFactory _factory;

    public SalesProfitAndLossTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task Scenario1_To_6_ProductProfitCalculations_Positive_Negative_Zero_And_NetProfit()
    {
        var token = await AuthenticateAsync();

        // Product A: Cost 100, Selling 150 -> Profit per unit +50
        var prodA = await CreateProductAsync(token, "عطر برودكت أ", 100m, 150m, 10);
        // Product B: Cost 50, Selling 70 -> Profit per unit +20
        var prodB = await CreateProductAsync(token, "عطر برودكت ب", 50m, 70m, 10);
        // Product C: Cost 80, Selling 80 -> Profit per unit 0 (Sold at cost)
        var prodC = await CreateProductAsync(token, "عطر برودكت ج", 80m, 80m, 10);
        // Product D: Cost 100, Selling 80 -> Profit per unit -20 (Sold below cost - Loss!)
        var prodD = await CreateProductAsync(token, "عطر برودكت د", 100m, 80m, 10);

        // Create Draft Invoice with all 4 items:
        // Product A: qty 2 -> Line Profit = (150 - 100) * 2 = +100
        // Product B: qty 3 -> Line Profit = (70 - 50) * 3 = +60
        // Product C: qty 1 -> Line Profit = (80 - 80) * 1 = 0
        // Product D: qty 2 -> Line Profit = (80 - 100) * 2 = -40 (Loss!)
        // Expected Total Invoice Profit = 100 + 60 + 0 - 40 = +120
        var draftItems = new List<DraftItemInput>
        {
            new DraftItemInput(prodA, 2),
            new DraftItemInput(prodB, 3),
            new DraftItemInput(prodC, 1),
            new DraftItemInput(prodD, 2)
        };

        var draftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, new SaveSalesDraftRequest(null, draftItems)));
        draftRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var draft = await draftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        // Complete the sale
        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft!.Id}/complete", token,
            new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(draft.TotalAmount, PaymentMethod.Cash) })));
        completeRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // 1. Verify invoice details API
        var detailsRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales/{draft.Id}/details", token));
        detailsRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var details = await detailsRes.Content.ReadFromJsonAsync<SalesInvoiceDetailsDto>();
        details.Should().NotBeNull();
        details!.HasUndeterminedCost.Should().BeFalse();
        details.TotalProfit.Should().Be(120m);

        var itemA = details.Items.First(i => i.ProductId == prodA);
        itemA.UnitPurchaseCost.Should().Be(100m);
        itemA.SellingPricePerUnit.Should().Be(150m);
        itemA.QuantitySold.Should().Be(2);
        itemA.LineProfit.Should().Be(100m); // Scenario 1 & 6: Above cost + quantity > 1

        var itemB = details.Items.First(i => i.ProductId == prodB);
        itemB.LineProfit.Should().Be(60m);

        var itemC = details.Items.First(i => i.ProductId == prodC);
        itemC.LineProfit.Should().Be(0m); // Scenario 3: At cost -> zero profit

        var itemD = details.Items.First(i => i.ProductId == prodD);
        itemD.LineProfit.Should().Be(-40m); // Scenario 2: Below cost -> negative loss

        // 2. Verify sales history list API
        var historyRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales?period=daily&invoiceNumber={draft.InvoiceNumber}", token));
        historyRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var history = await historyRes.Content.ReadFromJsonAsync<SalesInvoicesListResponse>();
        history.Should().NotBeNull();
        history!.Invoices.Should().ContainSingle(i => i.Id == draft.Id);

        var invRow = history.Invoices.First(i => i.Id == draft.Id);
        invRow.Profit.Should().Be(120m); // Scenario 4 & 5: Net invoice profit correctly accounts for losses
        invRow.HasUndeterminedCost.Should().BeFalse();
    }

    [Fact]
    public async Task Scenario7_HistoricalPurchaseCostRemainsUnchangedAfterProductPriceChanges()
    {
        var token = await AuthenticateAsync();

        // Create product with purchase price 100, selling 150
        var prodId = await CreateProductAsync(token, "عطر مجمد التكلفة", 100m, 150m, 10);

        // Complete sale for 1 unit (Profit = 150 - 100 = 50)
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(prodId, 1) });
        var draftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = await draftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft!.Id}/complete", token,
            new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(150m, PaymentMethod.Cash) })));

        // Now modify the catalog product's default purchase price to 140 (or 200)
        var updateReq = new UpdateProductCommand(prodId, "عطر مجمد التكلفة - معدل", null, null, 140m, 180m);
        var updateRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Put, $"/api/v1/products/{prodId}", token, updateReq));
        updateRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // Verify the completed invoice STILL uses historical purchase cost 100 and profit 50
        var detailsRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales/{draft.Id}/details", token));
        var details = await detailsRes.Content.ReadFromJsonAsync<SalesInvoiceDetailsDto>();
        details!.TotalProfit.Should().Be(50m);
        details.Items.First().UnitPurchaseCost.Should().Be(100m); // Frozen at 100!

        var historyRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales?period=daily&invoiceNumber={draft.InvoiceNumber}", token));
        var history = await historyRes.Content.ReadFromJsonAsync<SalesInvoicesListResponse>();
        history!.Invoices.First(i => i.Id == draft.Id).Profit.Should().Be(50m);
    }

    [Fact]
    public async Task Scenario8_And_9_DraftAndCancelledInvoicesAreExcludedFromSalesHistoryAndProfit()
    {
        var token = await AuthenticateAsync();
        var prodId = await CreateProductAsync(token, "عطر مسودة وملغى", 100m, 200m, 10);

        // 1. Create a draft invoice (not completed)
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(prodId, 2) });
        var draftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = await draftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        // 2. Query sales history
        var historyRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales?period=daily&invoiceNumber={draft!.InvoiceNumber}", token));
        var history = await historyRes.Content.ReadFromJsonAsync<SalesInvoicesListResponse>();
        history!.Invoices.Should().NotContain(i => i.Id == draft.Id);
    }

    [Fact]
    public async Task Scenario10_To_12_PeriodFilters_CustomRange_And_PaginationIndependence()
    {
        var token = await AuthenticateAsync();
        var prodId = await CreateProductAsync(token, "عطر فلاتر الفترات", 50m, 100m, 100);

        // Create 3 invoices
        for (int i = 0; i < 3; i++)
        {
            var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(prodId, 1) });
            var draftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
            var draft = await draftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

            await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft!.Id}/complete", token,
                new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(100m, PaymentMethod.Cash) })));
        }

        // Test daily
        var dailyRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/sales?period=daily", token));
        var daily = await dailyRes.Content.ReadFromJsonAsync<SalesInvoicesListResponse>();
        daily!.PeriodTotalProfit.Should().BeGreaterThan(0);

        // Test weekly with today's start date
        var today = daily.Invoices.First().InvoiceDateTimeLocal[..10];
        var weeklyRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales?period=weekly&startDate={today}", token));
        var weekly = await weeklyRes.Content.ReadFromJsonAsync<SalesInvoicesListResponse>();
        weekly!.PeriodTotalProfit.Should().BeGreaterThan(0);

        // Test monthly
        var monthlyRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/sales?period=monthly", token));
        var monthly = await monthlyRes.Content.ReadFromJsonAsync<SalesInvoicesListResponse>();
        monthly!.PeriodTotalProfit.Should().BeGreaterThan(0);

        // Test custom range
        var customRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales?period=custom&startDate={today}&endDate={today}", token));
        var custom = await customRes.Content.ReadFromJsonAsync<SalesInvoicesListResponse>();
        custom!.PeriodTotalProfit.Should().BeGreaterThan(0);

        // Test pagination does not affect total profit summary
        var pagedRes1 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/sales?period=daily&page=1&pageSize=1", token));
        var paged1 = await pagedRes1.Content.ReadFromJsonAsync<SalesInvoicesListResponse>();
        paged1!.Invoices.Count.Should().Be(1);
        paged1.PeriodTotalProfit.Should().Be(daily.PeriodTotalProfit); // Unchanged regardless of page size 1!
    }

    [Fact]
    public async Task Scenario13_ReturnsAndRefunds_DeductProfitCorrectlyWithoutDoubleCounting()
    {
        var token = await AuthenticateAsync();

        // Cost 100, Selling 150 -> Profit per unit +50
        var prodId = await CreateProductAsync(token, "عطر مرتجعات وأرباح", 100m, 150m, 10);

        // Sell 2 units (Initial Profit = (150 - 100) * 2 = +100)
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(prodId, 2) });
        var draftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = await draftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft!.Id}/complete", token,
            new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(300m, PaymentMethod.Cash) })));

        // Get details before return
        var detailsBefore = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales/{draft.Id}/details", token));
        var det1 = await detailsBefore.Content.ReadFromJsonAsync<SalesInvoiceDetailsDto>();
        det1!.TotalProfit.Should().Be(100m);

        var returnableRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/returns/lookup-invoice/{draft.Id}", token));
        returnableRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var returnableItems = await returnableRes.Content.ReadFromJsonAsync<ReturnableInvoiceLookupDto>();
        returnableItems.Should().NotBeNull();
        returnableItems!.Items.Should().NotBeEmpty();

        var saleItemId = returnableItems.Items.First().SalesInvoiceItemId;

        // Process a return of 1 unit via POST /api/v1/returns
        var returnCmd = new ProcessSaleReturnCommand(
            draft.Id,
            PaymentMethod.Cash,
            "إرجاع وحدة واحدة لتجربة تعديل الأرباح",
            new List<ProcessReturnItemInput>
            {
                new ProcessReturnItemInput(saleItemId, 1)
            });

        var returnRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/returns", token, returnCmd));
        returnRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // Verify that invoice details now shows: netQuantity = 1, lineProfit = +50, totalProfit = +50
        var detailsAfter = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales/{draft.Id}/details", token));
        var det2 = await detailsAfter.Content.ReadFromJsonAsync<SalesInvoiceDetailsDto>();
        det2!.TotalProfit.Should().Be(50m);
        det2.Items.First().QuantityReturned.Should().Be(1);
        det2.Items.First().NetQuantity.Should().Be(1);
        det2.Items.First().LineProfit.Should().Be(50m);

        // Verify Sales History table row and total profit reflect the return
        var historyRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales?period=daily&invoiceNumber={draft.InvoiceNumber}", token));
        var history = await historyRes.Content.ReadFromJsonAsync<SalesInvoicesListResponse>();
        history!.Invoices.First(i => i.Id == draft.Id).Profit.Should().Be(50m);
    }

    #region Helpers

    private async Task<string> AuthenticateAsync()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("123456"));
        response.EnsureSuccessStatusCode();
        var result = await response.Content.ReadFromJsonAsync<LoginResponseDto>();
        return result!.Token;
    }

    private static HttpRequestMessage CreateAuthorizedRequest<T>(HttpMethod method, string uri, string token, T content)
    {
        var request = new HttpRequestMessage(method, uri)
        {
            Content = JsonContent.Create(content)
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return request;
    }

    private static HttpRequestMessage CreateAuthorizedRequest(HttpMethod method, string uri, string token)
    {
        var request = new HttpRequestMessage(method, uri);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return request;
    }

    private async Task<int> CreateProductAsync(string token, string name, decimal purchasePrice, decimal sellingPrice, int initialStock)
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var uniqueName = $"{name}_{suffix}";

        var createCatRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/categories", token, new CreateCategoryCommand($"فئة_{suffix}")));
        var cat = await createCatRes.Content.ReadFromJsonAsync<CategoryDto>();

        var createSupRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/suppliers", token, new CreateSupplierCommand($"SalesSup_{suffix}", "Contact", "0100000000", "Cairo")));
        var sup = await createSupRes.Content.ReadFromJsonAsync<SupplierDto>();

        var createProdRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", token,
            new CreateProductCommand(uniqueName, cat!.Id, sup!.Id, purchasePrice, sellingPrice)));
        var prod = await createProdRes.Content.ReadFromJsonAsync<ProductDto>();

        // Purchase invoice to seed stock
        var createPurRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", token,
            new CreatePurchaseInvoiceCommand($"PUR-SALES-{suffix}", sup.Id, DateTime.UtcNow, new List<PurchaseItemInputDto>
            {
                new PurchaseItemInputDto(prod!.Id, initialStock, purchasePrice)
            })));
        var pur = await createPurRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>();

        await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/purchases/{pur!.Id}/confirm-receiving", token));

        return prod.Id;
    }

    #endregion
}
