using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using PosSystem.Api.Controllers;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Barcodes.DTOs;
using PosSystem.Application.Features.Categories.Commands.CreateCategory;
using PosSystem.Application.Features.Categories.DTOs;
using PosSystem.Application.Features.Pos.Commands.CompleteSale;
using PosSystem.Application.Features.Pos.Commands.SaveSalesDraft;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Products.Commands.CreateProduct;
using PosSystem.Application.Features.Products.DTOs;
using PosSystem.Application.Features.Purchases.Commands.CreatePurchaseInvoice;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Application.Features.Sales.DTOs;
using PosSystem.Application.Features.Suppliers.Commands.CreateSupplier;
using PosSystem.Application.Features.Suppliers.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;
using Xunit;

namespace PosSystem.IntegrationTests;

public class BarcodeReuseTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;
    private readonly CustomWebApplicationFactory _factory;

    public BarcodeReuseTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    /// <summary>
    /// Tests 1 to 6: Full barcode lifecycle and reuse verification.
    /// 1. Register a barcode for a new product: succeeds.
    /// 2. Register the same barcode for another active product: rejected.
    /// 3. Delete the original product: barcode becomes available.
    /// 4. Register the released barcode for another product: succeeds.
    /// 5. Register the same barcode again while the new product is active: rejected.
    /// 6. Delete the second product and reuse the barcode again: succeeds.
    /// </summary>
    [Fact]
    public async Task BarcodeReuseLifecycle_FollowsBusinessRules1Through6()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var barcode = $"REUSE_{Guid.NewGuid():N}"[..12];

        // 1. Register a barcode for a new product: succeeds.
        var product1Id = await CreateProductAsync(token, "Perfume Alpha");
        var regReq1 = CreateAuthorizedRequest(
            HttpMethod.Post,
            $"/api/v1/products/{product1Id}/barcode/manual",
            token,
            new RegisterManualBarcodeRequest(barcode));
        var regRes1 = await _client.SendAsync(regReq1);
        regRes1.StatusCode.Should().Be(HttpStatusCode.OK);
        var barcodeDto1 = await regRes1.Content.ReadFromJsonAsync<BarcodeDto>();
        barcodeDto1!.BarcodeNumber.Should().Be(barcode);
        barcodeDto1.ProductId.Should().Be(product1Id);
        barcodeDto1.IsNewlyAssigned.Should().BeTrue();

        // Verify lookup resolves Product 1
        var lookupReq1 = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/barcodes/lookup/{barcode}", token);
        var lookupRes1 = await _client.SendAsync(lookupReq1);
        lookupRes1.StatusCode.Should().Be(HttpStatusCode.OK);
        var lookupDto1 = await lookupRes1.Content.ReadFromJsonAsync<BarcodeLookupDto>();
        lookupDto1!.ProductId.Should().Be(product1Id);

        // 2. Register the same barcode for another active product: rejected.
        var product2Id = await CreateProductAsync(token, "Perfume Beta");
        var regReq2 = CreateAuthorizedRequest(
            HttpMethod.Post,
            $"/api/v1/products/{product2Id}/barcode/manual",
            token,
            new RegisterManualBarcodeRequest(barcode));
        var regRes2 = await _client.SendAsync(regReq2);
        regRes2.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var err2 = await regRes2.Content.ReadAsStringAsync();
        err2.Should().Contain("BARCODE_CONFLICT_ASSIGNED_TO_ANOTHER_PRODUCT");
        err2.Should().Contain(product1Id.ToString());

        // 3. Delete the original product: barcode becomes available.
        var delReq1 = CreateAuthorizedRequest(HttpMethod.Delete, $"/api/v1/products/{product1Id}", token);
        var delRes1 = await _client.SendAsync(delReq1);
        delRes1.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // Lookup while product is deleted returns 404 (not active)
        var lookupReqAfterDel = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/barcodes/lookup/{barcode}", token);
        var lookupResAfterDel = await _client.SendAsync(lookupReqAfterDel);
        lookupResAfterDel.StatusCode.Should().Be(HttpStatusCode.NotFound);

        // 4. Register the released barcode for another product: succeeds.
        var regReq2Retry = CreateAuthorizedRequest(
            HttpMethod.Post,
            $"/api/v1/products/{product2Id}/barcode/manual",
            token,
            new RegisterManualBarcodeRequest(barcode));
        var regRes2Retry = await _client.SendAsync(regReq2Retry);
        regRes2Retry.StatusCode.Should().Be(HttpStatusCode.OK);
        var barcodeDto2 = await regRes2Retry.Content.ReadFromJsonAsync<BarcodeDto>();
        barcodeDto2!.BarcodeNumber.Should().Be(barcode);
        barcodeDto2.ProductId.Should().Be(product2Id);
        barcodeDto2.IsNewlyAssigned.Should().BeTrue();

        // Verify lookup now resolves Product 2
        var lookupReq2 = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/barcodes/lookup/{barcode}", token);
        var lookupRes2 = await _client.SendAsync(lookupReq2);
        lookupRes2.StatusCode.Should().Be(HttpStatusCode.OK);
        var lookupDto2 = await lookupRes2.Content.ReadFromJsonAsync<BarcodeLookupDto>();
        lookupDto2!.ProductId.Should().Be(product2Id);

        // 5. Register the same barcode again while the new product is active: rejected.
        var product3Id = await CreateProductAsync(token, "Perfume Gamma");
        var regReq3 = CreateAuthorizedRequest(
            HttpMethod.Post,
            $"/api/v1/products/{product3Id}/barcode/manual",
            token,
            new RegisterManualBarcodeRequest(barcode));
        var regRes3 = await _client.SendAsync(regReq3);
        regRes3.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var err3 = await regRes3.Content.ReadAsStringAsync();
        err3.Should().Contain("BARCODE_CONFLICT_ASSIGNED_TO_ANOTHER_PRODUCT");
        err3.Should().Contain(product2Id.ToString());

        // 6. Delete the second product and reuse the barcode again: succeeds.
        var delReq2 = CreateAuthorizedRequest(HttpMethod.Delete, $"/api/v1/products/{product2Id}", token);
        var delRes2 = await _client.SendAsync(delReq2);
        delRes2.StatusCode.Should().Be(HttpStatusCode.NoContent);

        var regReq3Retry = CreateAuthorizedRequest(
            HttpMethod.Post,
            $"/api/v1/products/{product3Id}/barcode/manual",
            token,
            new RegisterManualBarcodeRequest(barcode));
        var regRes3Retry = await _client.SendAsync(regReq3Retry);
        regRes3Retry.StatusCode.Should().Be(HttpStatusCode.OK);
        var barcodeDto3 = await regRes3Retry.Content.ReadFromJsonAsync<BarcodeDto>();
        barcodeDto3!.BarcodeNumber.Should().Be(barcode);
        barcodeDto3.ProductId.Should().Be(product3Id);
        barcodeDto3.IsNewlyAssigned.Should().BeTrue();

        // Verify lookup now resolves Product 3
        var lookupReq3 = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/barcodes/lookup/{barcode}", token);
        var lookupRes3 = await _client.SendAsync(lookupReq3);
        lookupRes3.StatusCode.Should().Be(HttpStatusCode.OK);
        var lookupDto3 = await lookupRes3.Content.ReadFromJsonAsync<BarcodeLookupDto>();
        lookupDto3!.ProductId.Should().Be(product3Id);
    }

    /// <summary>
    /// Test 7: Verify historical invoices and inventory records remain intact after product deletion.
    /// </summary>
    [Fact]
    public async Task DeleteProduct_PreservesHistoricalInvoicesAndInventoryRecords()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var suffix = Guid.NewGuid().ToString("N")[..8];

        // 1. Create Supplier, Category, Product
        var supRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/suppliers", token,
            new CreateSupplierCommand($"Sup_{suffix}", "Contact", "0101111111", "Alex")));
        var sup = await supRes.Content.ReadFromJsonAsync<SupplierDto>();

        var catRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/categories", token,
            new CreateCategoryCommand($"Cat_{suffix}")));
        var cat = await catRes.Content.ReadFromJsonAsync<CategoryDto>();

        var prodRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", token,
            new CreateProductCommand($"AuditProd_{suffix}", cat!.Id, sup!.Id, 100m, 250m)));
        var prod = await prodRes.Content.ReadFromJsonAsync<ProductDto>();
        var productId = prod!.Id;

        // 2. Register Barcode
        var barcode = $"INV_{suffix}";
        var regRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post,
            $"/api/v1/products/{productId}/barcode/manual", token, new RegisterManualBarcodeRequest(barcode)));
        regRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // 3. Purchase stock (initial quantity = 25 units)
        var purRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/purchases", token,
            new CreatePurchaseInvoiceCommand($"PUR-HIST-{suffix}", sup.Id, DateTime.UtcNow, new List<PurchaseItemInputDto>
            {
                new PurchaseItemInputDto(productId, 25, 100m)
            })));
        var pur = await purRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>();
        await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/purchases/{pur!.Id}/confirm-receiving", token));

        // 4. Create and complete a Sales Invoice for 5 units
        var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput> { new DraftItemInput(productId, 5) });
        var draftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token, draftReq));
        var draft = await draftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();

        var completeReq = new CompleteSaleRequest(new List<PaymentInput> { new PaymentInput(1250m, "Cash") });
        var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft!.Id}/complete", token, completeReq));
        completeRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var receipt = await completeRes.Content.ReadFromJsonAsync<CompleteSaleResultDto>();
        var salesInvoiceId = receipt!.Id;

        // Verify sales report contains this invoice
        var salesGetRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales/{salesInvoiceId}/details", token));
        salesGetRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // 5. Delete the Product
        var delRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Delete, $"/api/v1/products/{productId}", token));
        delRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // Product is 404 in catalog
        var getProdRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/products/{productId}", token));
        getProdRes.StatusCode.Should().Be(HttpStatusCode.NotFound);

        // 6. Verify historical invoice record remains accessible and intact via API
        var salesAfterDelRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/sales/{salesInvoiceId}/details", token));
        salesAfterDelRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var salesDto = await salesAfterDelRes.Content.ReadFromJsonAsync<SalesInvoiceDetailsDto>();
        salesDto.Should().NotBeNull();
        salesDto!.Items.Should().ContainSingle(i => i.ProductId == productId && i.QuantitySold == 5 && i.SellingPricePerUnit == 250m);
        salesDto.Items[0].ProductName.Should().Be($"AuditProd_{suffix}");

        // 7. Verify directly in database via DbContext that Product, SalesInvoice, PurchaseInvoice, and InventoryItem exist
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

            var dbProduct = await db.Products.IgnoreQueryFilters().FirstOrDefaultAsync(p => p.Id == productId);
            dbProduct.Should().NotBeNull();
            dbProduct!.IsDeleted.Should().BeTrue();
            dbProduct.DeletedAtUtc.Should().NotBeNull();

            var dbInventory = await db.InventoryItems.FirstOrDefaultAsync(i => i.ProductId == productId);
            dbInventory.Should().NotBeNull();
            dbInventory!.AvailableQuantity.Should().Be(20); // 25 - 5

            var dbSaleItem = await db.SalesInvoiceItems.FirstOrDefaultAsync(i => i.ProductId == productId);
            dbSaleItem.Should().NotBeNull();
            dbSaleItem!.ProductNameSnapshot.Should().Be($"AuditProd_{suffix}");
            dbSaleItem.QuantitySold.Should().Be(5);
            dbSaleItem.LineTotal.Should().Be(1250m);

            var dbPurchaseItem = await db.PurchaseInvoiceItems.FirstOrDefaultAsync(i => i.ProductId == productId);
            dbPurchaseItem.Should().NotBeNull();
            dbPurchaseItem!.ProductNameSnapshot.Should().Be($"AuditProd_{suffix}");
            dbPurchaseItem.Quantity.Should().Be(25);
        }

        // 8. Verify the released barcode can now be reused by a new product
        var productNewId = await CreateProductAsync(token, "New Product Reusing Barcode");
        var regReuseRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post,
            $"/api/v1/products/{productNewId}/barcode/manual", token, new RegisterManualBarcodeRequest(barcode)));
        regReuseRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var reusedDto = await regReuseRes.Content.ReadFromJsonAsync<BarcodeDto>();
        reusedDto!.BarcodeNumber.Should().Be(barcode);
        reusedDto.ProductId.Should().Be(productNewId);
    }

    /// <summary>
    /// Test 8: Verify internal generated barcodes and manufacturer barcodes follow the same active-product uniqueness rule.
    /// </summary>
    [Fact]
    public async Task GeneratedBarcodes_FollowSameActiveProductUniquenessRule()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");

        // 1. Generate internal barcode for Product A
        var productAId = await CreateProductAsync(token, "Gen Product A");
        var genReqA = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/products/{productAId}/barcode", token, new GenerateBarcodeRequest());
        var genResA = await _client.SendAsync(genReqA);
        genResA.StatusCode.Should().Be(HttpStatusCode.OK);
        var genDtoA = await genResA.Content.ReadFromJsonAsync<BarcodeDto>();
        var generatedNumber = genDtoA!.BarcodeNumber;
        genDtoA.BarcodeFormat.Should().Be("CODE_128");
        genDtoA.BarcodeSource.Should().Be("Generated");

        // 2. Product B tries to register that generated barcode manually while Product A is active -> rejected
        var productBId = await CreateProductAsync(token, "Gen Product B");
        var regReqB = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/products/{productBId}/barcode/manual", token,
            new RegisterManualBarcodeRequest(generatedNumber));
        var regResB = await _client.SendAsync(regReqB);
        regResB.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var errB = await regResB.Content.ReadAsStringAsync();
        errB.Should().Contain("BARCODE_CONFLICT_ASSIGNED_TO_ANOTHER_PRODUCT");
        errB.Should().Contain(productAId.ToString());

        // 3. Delete Product A -> generated barcode becomes available
        var delResA = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Delete, $"/api/v1/products/{productAId}", token));
        delResA.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // 4. Product B registers the released generated barcode -> succeeds
        var regReqBRetry = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/products/{productBId}/barcode/manual", token,
            new RegisterManualBarcodeRequest(generatedNumber));
        var regResBRetry = await _client.SendAsync(regReqBRetry);
        regResBRetry.StatusCode.Should().Be(HttpStatusCode.OK);
        var regDtoB = await regResBRetry.Content.ReadFromJsonAsync<BarcodeDto>();
        regDtoB!.BarcodeNumber.Should().Be(generatedNumber);
        regDtoB.ProductId.Should().Be(productBId);

        // 5. Product C tries to register the barcode while Product B is active -> rejected
        var productCId = await CreateProductAsync(token, "Gen Product C");
        var regReqC = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/products/{productCId}/barcode/manual", token,
            new RegisterManualBarcodeRequest(generatedNumber));
        var regResC = await _client.SendAsync(regReqC);
        regResC.StatusCode.Should().Be(HttpStatusCode.Conflict);

        // 6. Delete Product B -> barcode available again -> Product C registers -> succeeds
        var delResB = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Delete, $"/api/v1/products/{productBId}", token));
        delResB.StatusCode.Should().Be(HttpStatusCode.NoContent);

        var regReqCRetry = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/products/{productCId}/barcode/manual", token,
            new RegisterManualBarcodeRequest(generatedNumber));
        var regResCRetry = await _client.SendAsync(regReqCRetry);
        regResCRetry.StatusCode.Should().Be(HttpStatusCode.OK);
        var regDtoC = await regResCRetry.Content.ReadFromJsonAsync<BarcodeDto>();
        regDtoC!.BarcodeNumber.Should().Be(generatedNumber);
        regDtoC.ProductId.Should().Be(productCId);
    }

    /// <summary>
    /// Verifies barcode with leading zeros is preserved accurately across deletion and reuse.
    /// </summary>
    [Fact]
    public async Task BarcodeReuse_PreservesLeadingZerosAcrossDeletionAndReassignment()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var barcodeWithLeadingZeros = "000987654321"; // UPC-A / EAN format with leading zeros

        // Product 1 registers leading-zero barcode
        var prod1Id = await CreateProductAsync(token, "LeadingZero Prod 1");
        var res1 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post,
            $"/api/v1/products/{prod1Id}/barcode/manual", token, new RegisterManualBarcodeRequest(barcodeWithLeadingZeros)));
        res1.StatusCode.Should().Be(HttpStatusCode.OK);
        var dto1 = await res1.Content.ReadFromJsonAsync<BarcodeDto>();
        dto1!.BarcodeNumber.Should().Be("000987654321");

        // Delete Product 1
        var delRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Delete, $"/api/v1/products/{prod1Id}", token));
        delRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // Product 2 reuses the leading-zero barcode
        var prod2Id = await CreateProductAsync(token, "LeadingZero Prod 2");
        var res2 = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post,
            $"/api/v1/products/{prod2Id}/barcode/manual", token, new RegisterManualBarcodeRequest(barcodeWithLeadingZeros)));
        res2.StatusCode.Should().Be(HttpStatusCode.OK);
        var dto2 = await res2.Content.ReadFromJsonAsync<BarcodeDto>();
        dto2!.BarcodeNumber.Should().Be("000987654321"); // Exact string preserved

        // Lookup verifies exact string
        var lookupRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/barcodes/lookup/{barcodeWithLeadingZeros}", token));
        lookupRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var lookup = await lookupRes.Content.ReadFromJsonAsync<BarcodeLookupDto>();
        lookup!.BarcodeNumber.Should().Be("000987654321");
        lookup.ProductId.Should().Be(prod2Id);
    }

    /// <summary>
    /// Verifies editing a product does NOT release or alter its barcode.
    /// </summary>
    [Fact]
    public async Task EditingProduct_DoesNotReleaseOrAlterBarcode()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var barcode = $"EDIT_{Guid.NewGuid():N}"[..12];

        var prodId = await CreateProductAsync(token, "Original Name");
        var regRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post,
            $"/api/v1/products/{prodId}/barcode/manual", token, new RegisterManualBarcodeRequest(barcode)));
        regRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // Update product name and prices (edit)
        var updateReq = new UpdateProductRequest("Updated Name", null, null, 120m, 300m);
        var updateRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Put, $"/api/v1/products/{prodId}", token, updateReq));
        updateRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var updatedProd = await updateRes.Content.ReadFromJsonAsync<ProductDto>();
        updatedProd!.BarcodeNumber.Should().Be(barcode); // Still attached

        // Another product cannot register this barcode (it is not released)
        var prod2Id = await CreateProductAsync(token, "Second Product");
        var conflictRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post,
            $"/api/v1/products/{prod2Id}/barcode/manual", token, new RegisterManualBarcodeRequest(barcode)));
        conflictRes.StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    /// <summary>
    /// Verifies that concurrent requests cannot assign the same barcode to two active products.
    /// Exactly one must succeed and the other must be rejected with conflict.
    /// </summary>
    [Fact]
    public async Task ConcurrentBarcodeRegistration_CannotAssignSameBarcodeToTwoActiveProducts()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var barcode = $"CONC_{Guid.NewGuid():N}"[..12];

        var prodAId = await CreateProductAsync(token, "Concurrent Prod A");
        var prodBId = await CreateProductAsync(token, "Concurrent Prod B");

        // Fire both registration requests simultaneously
        var task1 = _client.SendAsync(CreateAuthorizedRequest(
            HttpMethod.Post,
            $"/api/v1/products/{prodAId}/barcode/manual",
            token,
            new RegisterManualBarcodeRequest(barcode)));

        var task2 = _client.SendAsync(CreateAuthorizedRequest(
            HttpMethod.Post,
            $"/api/v1/products/{prodBId}/barcode/manual",
            token,
            new RegisterManualBarcodeRequest(barcode)));

        var responses = await Task.WhenAll(task1, task2);

        // Exactly one must succeed (200 OK) and one must be rejected (409 Conflict)
        var statusCodes = responses.Select(r => r.StatusCode).ToList();
        statusCodes.Should().Contain(HttpStatusCode.OK);
        statusCodes.Should().Contain(HttpStatusCode.Conflict);
    }

    private async Task<int> CreateProductAsync(string token, string namePrefix = "Prod", decimal sellingPrice = 250m)
    {
        var catId = await CreateCategoryAsync(token);
        var supId = await CreateSupplierAsync(token);
        var name = $"{namePrefix}_{Guid.NewGuid():N}"[..22];

        var cmd = new CreateProductCommand(name, catId, supId, 100m, sellingPrice);
        var req = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", token, cmd);
        var res = await _client.SendAsync(req);
        var payload = await res.Content.ReadFromJsonAsync<ProductDto>();
        return payload!.Id;
    }

    private async Task<int> CreateCategoryAsync(string token)
    {
        var name = $"Cat_{Guid.NewGuid():N}"[..18];
        var cmd = new CreateCategoryCommand(name);
        var req = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/categories", token, cmd);
        var res = await _client.SendAsync(req);
        var payload = await res.Content.ReadFromJsonAsync<CategoryDto>();
        return payload!.Id;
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
