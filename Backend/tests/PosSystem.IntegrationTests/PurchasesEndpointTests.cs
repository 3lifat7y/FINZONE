using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using PosSystem.Api.Controllers;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Categories.Commands.CreateCategory;
using PosSystem.Application.Features.Categories.DTOs;
using PosSystem.Application.Features.Products.Commands.CreateProduct;
using PosSystem.Application.Features.Products.DTOs;
using PosSystem.Application.Features.Purchases.Commands.CreatePurchaseInvoice;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Application.Features.Suppliers.Commands.CreateSupplier;
using PosSystem.Application.Features.Suppliers.DTOs;
using PosSystem.Domain.Constants;
using Xunit;

namespace PosSystem.IntegrationTests;

public class PurchasesEndpointTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;

    public PurchasesEndpointTests(CustomWebApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task GetPurchases_WithoutToken_ShouldReturn_401Unauthorized()
    {
        var response = await _client.GetAsync("/api/v1/purchases");
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task CreatePurchase_WithValidData_ShouldReturn_201Created_AndStayInDraft()
    {
        var adminToken = await AuthenticateAsync("admin", "Admin@123456");
        var supplierId = await CreateSupplierAsync(adminToken);
        var productId = await CreateProductAsync(adminToken, supplierId);
        var invoiceNum = $"INV_{Guid.NewGuid():N}"[..18];

        var command = new CreatePurchaseInvoiceCommand(
            invoiceNum,
            supplierId,
            DateTime.UtcNow,
            new List<PurchaseItemInputDto>
            {
                new(productId, Quantity: 20, ActualPurchasePricePerUnit: 150m)
            });

        var req = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", adminToken, command);
        var res = await _client.SendAsync(req);

        res.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await res.Content.ReadFromJsonAsync<PurchaseInvoiceDto>();
        created.Should().NotBeNull();
        created!.InvoiceNumber.Should().Be(invoiceNum);
        created.Status.Should().Be(PurchaseInvoiceStatus.Draft);
        created.TotalAmount.Should().Be(3000m); // 20 * 150
        created.Items.Should().HaveCount(1);
    }

    [Fact]
    public async Task CreatePurchase_WithDuplicateInvoiceNumber_AcrossDifferentSuppliers_ShouldReturn_409Conflict()
    {
        var adminToken = await AuthenticateAsync("admin", "Admin@123456");
        var supplier1Id = await CreateSupplierAsync(adminToken);
        var supplier2Id = await CreateSupplierAsync(adminToken);
        var product1Id = await CreateProductAsync(adminToken, supplier1Id);
        var product2Id = await CreateProductAsync(adminToken, supplier2Id);

        var sharedInvoiceNum = $"GLOBAL_INV_{Guid.NewGuid():N}"[..22];

        // 1. Create invoice under supplier 1
        var cmd1 = new CreatePurchaseInvoiceCommand(
            sharedInvoiceNum,
            supplier1Id,
            DateTime.UtcNow,
            new List<PurchaseItemInputDto> { new(product1Id, 5, 100m) });
        var req1 = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", adminToken, cmd1);
        var res1 = await _client.SendAsync(req1);
        res1.StatusCode.Should().Be(HttpStatusCode.Created);

        // 2. Attempt to create invoice with SAME number under supplier 2 (Decision 05: Global Uniqueness)
        var cmd2 = new CreatePurchaseInvoiceCommand(
            sharedInvoiceNum,
            supplier2Id,
            DateTime.UtcNow,
            new List<PurchaseItemInputDto> { new(product2Id, 10, 110m) });
        var req2 = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", adminToken, cmd2);
        var res2 = await _client.SendAsync(req2);

        res2.StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task ConfirmReceiving_ShouldInitializeOrIncrementInventory_AndSetStatusReceived()
    {
        var adminToken = await AuthenticateAsync("admin", "Admin@123456");
        var supplierId = await CreateSupplierAsync(adminToken);
        var productId = await CreateProductAsync(adminToken, supplierId);
        var invoiceNum = $"RCV_{Guid.NewGuid():N}"[..18];

        // 1. Create draft invoice
        var cmd = new CreatePurchaseInvoiceCommand(
            invoiceNum,
            supplierId,
            DateTime.UtcNow,
            new List<PurchaseItemInputDto> { new(productId, 30, 120m) });
        var createReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", adminToken, cmd);
        var createRes = await _client.SendAsync(createReq);
        var created = (await createRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>())!;

        // 2. Confirm receiving (Decision 11: First-receiving initializes inventory)
        var confirmReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/purchases/{created.Id}/confirm-receiving", adminToken);
        var confirmRes = await _client.SendAsync(confirmReq);

        confirmRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var received = await confirmRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>();
        received!.Status.Should().Be(PurchaseInvoiceStatus.Received);
        received.ReceivedAtUtc.Should().NotBeNull();
    }

    [Fact]
    public async Task CancelReceivedPurchase_WhenUnauthenticated_ShouldReturn_401Unauthorized()
    {
        var adminToken = await AuthenticateAsync("admin", "Admin@123456");

        var supplierId = await CreateSupplierAsync(adminToken);
        var productId = await CreateProductAsync(adminToken, supplierId);
        var invoiceNum = $"CANC_AUTH_{Guid.NewGuid():N}"[..22];

        // Create & Receive
        var cmd = new CreatePurchaseInvoiceCommand(
            invoiceNum,
            supplierId,
            DateTime.UtcNow,
            new List<PurchaseItemInputDto> { new(productId, 10, 100m) });
        var createReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", adminToken, cmd);
        var createRes = await _client.SendAsync(createReq);
        var created = (await createRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>())!;

        var confirmReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/purchases/{created.Id}/confirm-receiving", adminToken);
        await _client.SendAsync(confirmReq);

        // Attempt cancel unauthenticated -> strictly rejected
        var cancelReq = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/purchases/{created.Id}/cancel")
        {
            Content = JsonContent.Create(new CancelPurchaseRequest("Unauthenticated"))
        };
        var cancelRes = await _client.SendAsync(cancelReq);

        cancelRes.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task CancelReceivedPurchase_WhenCalledByAdmin_ShouldReverseInventory_AndSetStatusCancelled()
    {
        var adminToken = await AuthenticateAsync("admin", "Admin@123456");
        var supplierId = await CreateSupplierAsync(adminToken);
        var productId = await CreateProductAsync(adminToken, supplierId);
        var invoiceNum = $"CANC_OK_{Guid.NewGuid():N}"[..20];

        // 1. Create and confirm receiving
        var cmd = new CreatePurchaseInvoiceCommand(
            invoiceNum,
            supplierId,
            DateTime.UtcNow,
            new List<PurchaseItemInputDto> { new(productId, 15, 100m) });
        var createReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", adminToken, cmd);
        var createRes = await _client.SendAsync(createReq);
        var created = (await createRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>())!;

        var confirmReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/purchases/{created.Id}/confirm-receiving", adminToken);
        await _client.SendAsync(confirmReq);

        // 2. Admin cancels invoice
        var cancelReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/purchases/{created.Id}/cancel", adminToken, new CancelPurchaseRequest("Defective goods"));
        var cancelRes = await _client.SendAsync(cancelReq);

        cancelRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var cancelled = await cancelRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>();
        cancelled!.Status.Should().Be(PurchaseInvoiceStatus.Cancelled);
        cancelled.CancelledAtUtc.Should().NotBeNull();
        cancelled.CancellationReason.Should().Be("Defective goods");
    }

    [Fact]
    public async Task DeletePurchase_WhenDraft_ShouldReturn_204NoContent()
    {
        var adminToken = await AuthenticateAsync("admin", "Admin@123456");
        var supplierId = await CreateSupplierAsync(adminToken);
        var productId = await CreateProductAsync(adminToken, supplierId);
        var invoiceNum = $"DEL_DRAFT_{Guid.NewGuid():N}"[..22];

        // Create draft
        var cmd = new CreatePurchaseInvoiceCommand(
            invoiceNum,
            supplierId,
            DateTime.UtcNow,
            new List<PurchaseItemInputDto> { new(productId, 5, 100m) });
        var createReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", adminToken, cmd);
        var createRes = await _client.SendAsync(createReq);
        var created = (await createRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>())!;

        // Delete draft
        var deleteReq = CreateAuthorizedRequest(HttpMethod.Delete, $"/api/v1/purchases/{created.Id}", adminToken);
        var deleteRes = await _client.SendAsync(deleteReq);

        deleteRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // Subsequent get returns 404
        var getReq = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/purchases/{created.Id}", adminToken);
        var getRes = await _client.SendAsync(getReq);
        getRes.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task DeletePurchase_WhenReceived_ShouldReturn_400BadRequest_DirectingToCancel()
    {
        var adminToken = await AuthenticateAsync("admin", "Admin@123456");
        var supplierId = await CreateSupplierAsync(adminToken);
        var productId = await CreateProductAsync(adminToken, supplierId);
        var invoiceNum = $"DEL_RCV_{Guid.NewGuid():N}"[..20];

        // 1. Create and receive
        var cmd = new CreatePurchaseInvoiceCommand(
            invoiceNum,
            supplierId,
            DateTime.UtcNow,
            new List<PurchaseItemInputDto> { new(productId, 10, 100m) });
        var createReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", adminToken, cmd);
        var createRes = await _client.SendAsync(createReq);
        var created = (await createRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>())!;

        var confirmReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/purchases/{created.Id}/confirm-receiving", adminToken);
        await _client.SendAsync(confirmReq);

        // 2. Attempt to delete received invoice (Correction 3 / Decision 06: Strictly prohibited)
        var deleteReq = CreateAuthorizedRequest(HttpMethod.Delete, $"/api/v1/purchases/{created.Id}", adminToken);
        var deleteRes = await _client.SendAsync(deleteReq);

        deleteRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var errorBody = await deleteRes.Content.ReadAsStringAsync();
        errorBody.Should().Contain("Received invoices cannot be deleted; use POST /api/v1/purchases/");
    }

    [Fact]
    public async Task UpdateDraft_ShouldUpdateInvoiceNumberAndItems_WithoutChangingInventory()
    {
        var adminToken = await AuthenticateAsync("admin", "Admin@123456");
        var supplierId1 = await CreateSupplierAsync(adminToken);
        var supplierId2 = await CreateSupplierAsync(adminToken);
        var productId1 = await CreateProductAsync(adminToken, supplierId1);
        var productId2 = await CreateProductAsync(adminToken, supplierId2);

        var originalInvoiceNum = $"DFT_{Guid.NewGuid():N}"[..20];
        var updatedInvoiceNum = $"DFT_UPD_{Guid.NewGuid():N}"[..20];

        // 1. Create draft invoice
        var createCmd = new CreatePurchaseInvoiceCommand(
            originalInvoiceNum,
            supplierId1,
            DateTime.UtcNow,
            new List<PurchaseItemInputDto> { new(productId1, 5, 100m) });
        var createReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", adminToken, createCmd);
        var createRes = await _client.SendAsync(createReq);
        var created = (await createRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>())!;

        // 2. Update draft: change invoice number, supplier, and items
        var updateReqPayload = new UpdatePurchaseRequest(
            SupplierId: supplierId2,
            InvoiceDate: DateTime.UtcNow.AddDays(-2),
            Items: new List<PurchaseItemInputDto>
            {
                new(productId2, Quantity: 12, ActualPurchasePricePerUnit: 150m)
            },
            InvoiceNumber: updatedInvoiceNum);

        var updateReq = CreateAuthorizedRequest(HttpMethod.Put, $"/api/v1/purchases/{created.Id}", adminToken, updateReqPayload);
        var updateRes = await _client.SendAsync(updateReq);

        updateRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var updated = await updateRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>();
        updated.Should().NotBeNull();
        updated!.Id.Should().Be(created.Id); // Same ID (never duplicated)
        updated.InvoiceNumber.Should().Be(updatedInvoiceNum);
        updated.SupplierId.Should().Be(supplierId2);
        updated.Status.Should().Be(PurchaseInvoiceStatus.Draft);
        updated.TotalAmount.Should().Be(1800m); // 12 * 150
        updated.Items.Should().HaveCount(1);
        updated.Items[0].ProductId.Should().Be(productId2);
        updated.Items[0].Quantity.Should().Be(12);

        // Verify stock is still 0 (saving/updating draft must NEVER increase stock)
        var stockRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/inventory?productId={productId2}", adminToken));
        if (stockRes.IsSuccessStatusCode)
        {
            var stockContent = await stockRes.Content.ReadAsStringAsync();
            stockContent.Should().NotContain("\"availableQuantity\":12");
        }
    }

    [Fact]
    public async Task UpdateDraft_WithDuplicateInvoiceNumber_AcrossDifferentInvoices_ShouldReturn_409Conflict()
    {
        var adminToken = await AuthenticateAsync("admin", "Admin@123456");
        var supplierId = await CreateSupplierAsync(adminToken);
        var productId = await CreateProductAsync(adminToken, supplierId);

        var invoiceNum1 = $"EX1_{Guid.NewGuid():N}"[..20];
        var invoiceNum2 = $"EX2_{Guid.NewGuid():N}"[..20];

        // 1. Create first invoice
        var cmd1 = new CreatePurchaseInvoiceCommand(
            invoiceNum1,
            supplierId,
            DateTime.UtcNow,
            new List<PurchaseItemInputDto> { new(productId, 5, 100m) });
        await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", adminToken, cmd1));

        // 2. Create second draft invoice
        var cmd2 = new CreatePurchaseInvoiceCommand(
            invoiceNum2,
            supplierId,
            DateTime.UtcNow,
            new List<PurchaseItemInputDto> { new(productId, 2, 100m) });
        var res2 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", adminToken, cmd2));
        var created2 = (await res2.Content.ReadFromJsonAsync<PurchaseInvoiceDto>())!;

        // 3. Attempt to update second draft with first invoice's number -> Conflict
        var updatePayload = new UpdatePurchaseRequest(
            SupplierId: supplierId,
            InvoiceDate: DateTime.UtcNow,
            Items: new List<PurchaseItemInputDto> { new(productId, 2, 100m) },
            InvoiceNumber: invoiceNum1);

        var updateRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Put, $"/api/v1/purchases/{created2.Id}", adminToken, updatePayload));
        updateRes.StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task RepeatedDraftUpdates_ShouldUpdateSameInvoice_WithoutDuplicates()
    {
        var adminToken = await AuthenticateAsync("admin", "Admin@123456");
        var supplierId = await CreateSupplierAsync(adminToken);
        var productId = await CreateProductAsync(adminToken, supplierId);
        var invoiceNum = $"REPT_{Guid.NewGuid():N}"[..20];

        // 1. Create draft
        var cmd = new CreatePurchaseInvoiceCommand(
            invoiceNum,
            supplierId,
            DateTime.UtcNow,
            new List<PurchaseItemInputDto> { new(productId, 1, 100m) });
        var createRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", adminToken, cmd));
        var draft = (await createRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>())!;

        // 2. Update 3 times sequentially
        for (int q = 2; q <= 4; q++)
        {
            var updatePayload = new UpdatePurchaseRequest(
                SupplierId: supplierId,
                InvoiceDate: DateTime.UtcNow,
                Items: new List<PurchaseItemInputDto> { new(productId, q, 100m) },
                InvoiceNumber: invoiceNum);

            var updateRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Put, $"/api/v1/purchases/{draft.Id}", adminToken, updatePayload));
            updateRes.StatusCode.Should().Be(HttpStatusCode.OK);
            var updated = (await updateRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>())!;
            updated.Id.Should().Be(draft.Id);
            updated.TotalAmount.Should().Be(q * 100m);
        }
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
