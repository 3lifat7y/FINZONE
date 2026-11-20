using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using Microsoft.Extensions.DependencyInjection;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Api.Controllers;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Categories.Commands.CreateCategory;
using PosSystem.Application.Features.Categories.DTOs;
using PosSystem.Application.Features.Inventory.DTOs;
using PosSystem.Application.Features.Products.Commands.CreateProduct;
using PosSystem.Application.Features.Products.DTOs;
using PosSystem.Application.Features.Purchases.Commands.CreatePurchaseInvoice;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Application.Features.Suppliers.Commands.CreateSupplier;
using PosSystem.Application.Features.Suppliers.DTOs;
using PosSystem.Domain.Exceptions;
using Xunit;

namespace PosSystem.IntegrationTests;

public class InventoryEndpointTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;
    private readonly CustomWebApplicationFactory _factory;

    public InventoryEndpointTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task GetInventory_WithoutToken_ShouldReturn_401Unauthorized()
    {
        var response = await _client.GetAsync("/api/v1/inventory");
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task GetInventory_WhenProductNotReceived_ShouldExcludeProductFromList()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");

        // Create product (no purchase invoice or receiving)
        var supplierId = await CreateSupplierAsync(token);
        var productId = await CreateProductAsync(token, supplierId);

        // Fetch inventory list
        var req = CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/inventory", token);
        var res = await _client.SendAsync(req);

        res.StatusCode.Should().Be(HttpStatusCode.OK);
        var items = await res.Content.ReadFromJsonAsync<List<InventoryItemDto>>();
        items.Should().NotBeNull();
        // Invariant Decision 11: Products without confirmed purchase receiving must NOT appear in inventory listings
        items.Should().NotContain(x => x.ProductId == productId);
    }

    [Fact]
    public async Task GetStockByProductId_WhenProductNotReceived_ShouldReturn_404NotFound()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");

        var supplierId = await CreateSupplierAsync(token);
        var productId = await CreateProductAsync(token, supplierId);

        // Fetch stock by product ID for unreceived product
        var req = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{productId}", token);
        var res = await _client.SendAsync(req);

        res.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task GetInventory_AfterConfirmedReceiving_ShouldReturnItemWithCorrectStock()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");

        var supplierId = await CreateSupplierAsync(token);
        var productId = await CreateProductAsync(token, supplierId);

        // Create purchase invoice and confirm receiving for 45 units
        var invoiceNum = $"INV_STK_{Guid.NewGuid():N}"[..20];
        var createCmd = new CreatePurchaseInvoiceCommand(
            invoiceNum,
            supplierId,
            DateTime.UtcNow,
            new List<PurchaseItemInputDto> { new(productId, 45, 100m) });
        var createReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", token, createCmd);
        var createRes = await _client.SendAsync(createReq);
        var invoice = (await createRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>())!;

        var confirmReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/purchases/{invoice.Id}/confirm-receiving", token);
        await _client.SendAsync(confirmReq);

        // 1. Verify product now appears in inventory list with 45 units
        var invReq = CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/inventory", token);
        var invRes = await _client.SendAsync(invReq);
        var items = await invRes.Content.ReadFromJsonAsync<List<InventoryItemDto>>();
        var item = items!.FirstOrDefault(x => x.ProductId == productId);
        item.Should().NotBeNull();
        item!.AvailableQuantity.Should().Be(45);

        // 2. Verify stock by product ID returns 200 OK with 45 units
        var stockReq = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{productId}", token);
        var stockRes = await _client.SendAsync(stockReq);
        stockRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var stock = await stockRes.Content.ReadFromJsonAsync<ProductStockDto>();
        stock!.AvailableQuantity.Should().Be(45);
        stock.ProductId.Should().Be(productId);
    }

    [Fact]
    public async Task AtomicDeduction_WhenDemandExceedsAvailableStock_ShouldAllowNegativeInventory()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var supplierId = await CreateSupplierAsync(token);
        var productId = await CreateProductAsync(token, supplierId);

        // Receive 5 units
        var invoiceNum = $"INV_DEDUCT_{Guid.NewGuid():N}"[..22];
        var createCmd = new CreatePurchaseInvoiceCommand(
            invoiceNum,
            supplierId,
            DateTime.UtcNow,
            new List<PurchaseItemInputDto> { new(productId, 5, 100m) });
        var createReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", token, createCmd);
        var createRes = await _client.SendAsync(createReq);
        var invoice = (await createRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>())!;

        var confirmReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/purchases/{invoice.Id}/confirm-receiving", token);
        await _client.SendAsync(confirmReq);

        using var scope = _factory.Services.CreateScope();
        var inventoryService = scope.ServiceProvider.GetRequiredService<IInventoryService>();

        // 1. Deduct 3 units (with duplicate line aggregation: 2 + 1 = 3) -> should succeed
        var deduction1 = new List<StockDeductionItem>
        {
            new(productId, 2),
            new(productId, 1)
        };
        await inventoryService.DeductStockAtomicAsync(deduction1);

        var remaining = await inventoryService.GetAvailableStockAsync(productId);
        remaining.Should().Be(2);

        // 2. Deduct 3 units when only 2 remain -> should succeed with negative inventory support
        var deduction2 = new List<StockDeductionItem>
        {
            new(productId, 3)
        };
        await inventoryService.DeductStockAtomicAsync(deduction2);

        // Stock becomes 2 - 3 = -1
        var finalStock = await inventoryService.GetAvailableStockAsync(productId);
        finalStock.Should().Be(-1);
    }

    private async Task<int> CreateSupplierAsync(string token)
    {
        var name = $"Sup_{Guid.NewGuid():N}"[..18];
        var cmd = new CreateSupplierCommand(name);
        var req = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/suppliers", token, cmd);
        var res = await _client.SendAsync(req);
        var payload = await res.Content.ReadFromJsonAsync<SupplierDto>();
        return payload!.Id;
    }

    private async Task<int> CreateProductAsync(string token, int supplierId)
    {
        var catName = $"Cat_{Guid.NewGuid():N}"[..18];
        var catCmd = new CreateCategoryCommand(catName);
        var catReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/categories", token, catCmd);
        var catRes = await _client.SendAsync(catReq);
        var cat = await catRes.Content.ReadFromJsonAsync<CategoryDto>();

        var prodName = $"Prod_{Guid.NewGuid():N}"[..20];
        var prodCmd = new CreateProductCommand(prodName, cat!.Id, supplierId, 100m, 200m);
        var prodReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", token, prodCmd);
        var prodRes = await _client.SendAsync(prodReq);
        var prod = await prodRes.Content.ReadFromJsonAsync<ProductDto>();
        return prod!.Id;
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
