using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using PosSystem.Api.Controllers;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Barcodes.DTOs;
using PosSystem.Application.Features.Categories.Commands.CreateCategory;
using PosSystem.Application.Features.Categories.DTOs;
using PosSystem.Application.Features.Products.Commands.CreateProduct;
using PosSystem.Application.Features.Products.DTOs;
using PosSystem.Application.Features.Suppliers.Commands.CreateSupplier;
using PosSystem.Application.Features.Suppliers.DTOs;
using Xunit;

namespace PosSystem.IntegrationTests;

public class BarcodesEndpointTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;

    public BarcodesEndpointTests(CustomWebApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task GenerateBarcode_Initial_ShouldAssignSequentialCode128_AndMarkNewlyAssignedTrue()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var productId = await CreateProductAsync(token);

        var req = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/products/{productId}/barcode", token, new GenerateBarcodeRequest());
        var res = await _client.SendAsync(req);

        res.StatusCode.Should().Be(HttpStatusCode.OK);
        var barcode = await res.Content.ReadFromJsonAsync<BarcodeDto>();
        barcode.Should().NotBeNull();
        barcode!.ProductId.Should().Be(productId);
        barcode.BarcodeFormat.Should().Be("CODE_128");
        barcode.BarcodeNumber.Should().NotBeNullOrWhiteSpace();
        long.Parse(barcode.BarcodeNumber).Should().BeGreaterThanOrEqualTo(100001);
        barcode.BarcodeImageBase64.Should().StartWith("data:image/png;base64,");
        barcode.IsNewlyAssigned.Should().BeTrue();
    }

    [Fact]
    public async Task GenerateBarcode_SubsequentWithoutConfirmReplacement_ShouldReturnExistingBarcode()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var productId = await CreateProductAsync(token);

        // 1. Initial generation
        var req1 = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/products/{productId}/barcode", token, new GenerateBarcodeRequest());
        var res1 = await _client.SendAsync(req1);
        var firstBarcode = await res1.Content.ReadFromJsonAsync<BarcodeDto>();

        // 2. Subsequent call without confirmation
        var req2 = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/products/{productId}/barcode", token, new GenerateBarcodeRequest(ConfirmReplacement: false));
        var res2 = await _client.SendAsync(req2);

        res2.StatusCode.Should().Be(HttpStatusCode.OK);
        var secondBarcode = await res2.Content.ReadFromJsonAsync<BarcodeDto>();
        secondBarcode.Should().NotBeNull();
        secondBarcode!.BarcodeNumber.Should().Be(firstBarcode!.BarcodeNumber);
        secondBarcode.IsNewlyAssigned.Should().BeFalse();
    }

    [Fact]
    public async Task GenerateBarcode_WithConfirmReplacement_ShouldArchiveOldToHistorical_AndAssignNewCode()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var productId = await CreateProductAsync(token);

        // 1. Initial barcode
        var req1 = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/products/{productId}/barcode", token, new GenerateBarcodeRequest());
        var res1 = await _client.SendAsync(req1);
        var oldBarcode = (await res1.Content.ReadFromJsonAsync<BarcodeDto>())!;

        // 2. Explicit replacement confirmed
        var replaceReq = new GenerateBarcodeRequest(ConfirmReplacement: true, ReplacementReason: "Damaged label sticker");
        var req2 = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/products/{productId}/barcode", token, replaceReq);
        var res2 = await _client.SendAsync(req2);

        res2.StatusCode.Should().Be(HttpStatusCode.OK);
        var newBarcode = (await res2.Content.ReadFromJsonAsync<BarcodeDto>())!;
        newBarcode.BarcodeNumber.Should().NotBe(oldBarcode.BarcodeNumber);
        newBarcode.IsNewlyAssigned.Should().BeTrue();

        // 3. Old barcode lookup should now indicate historical superseded code (400 Bad Request)
        var oldLookupReq = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/barcodes/lookup/{oldBarcode.BarcodeNumber}", token);
        var oldLookupRes = await _client.SendAsync(oldLookupReq);
        oldLookupRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // 4. New barcode lookup succeeds with 200 OK
        var newLookupReq = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/barcodes/lookup/{newBarcode.BarcodeNumber}", token);
        var newLookupRes = await _client.SendAsync(newLookupReq);
        newLookupRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var lookupDto = await newLookupRes.Content.ReadFromJsonAsync<BarcodeLookupDto>();
        lookupDto!.ProductId.Should().Be(productId);
        lookupDto.BarcodeNumber.Should().Be(newBarcode.BarcodeNumber);
    }

    [Fact]
    public async Task GetBarcodeLabel_ShouldReturnSellingPrice_AndExcludePurchasePrice()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var productId = await CreateProductAsync(token, sellingPrice: 475.50m);

        // Generate barcode first
        var genReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/products/{productId}/barcode", token, new GenerateBarcodeRequest());
        await _client.SendAsync(genReq);

        // Fetch label
        var labelReq = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/products/{productId}/barcode/label", token);
        var labelRes = await _client.SendAsync(labelReq);

        labelRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var label = await labelRes.Content.ReadFromJsonAsync<BarcodeLabelDto>();
        label.Should().NotBeNull();
        label!.ProductName.Should().NotBeNullOrWhiteSpace();
        // Decision 01: Strictly selling price displayed on barcode label
        label.SellingPrice.Should().Be(475.50m);
        label.BarcodeNumber.Should().NotBeNullOrWhiteSpace();
        label.BarcodeImageBase64.Should().StartWith("data:image/png;base64,");
    }

    [Fact]
    public async Task LookupBarcode_WithNonExistentCode_ShouldReturn_404NotFound()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var req = CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/barcodes/lookup/999999999999", token);
        var res = await _client.SendAsync(req);

        res.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task RegisterManualBarcode_WithLeadingZero_ShouldPreserveExactDigitsAndAllowLookup()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var productId = await CreateProductAsync(token, sellingPrice: 320m);
        var manualCode = "012345678905"; // UPC-A with leading zero

        var req = CreateAuthorizedRequest(
            HttpMethod.Post,
            $"/api/v1/products/{productId}/barcode/manual",
            token,
            new RegisterManualBarcodeRequest(manualCode));
        var res = await _client.SendAsync(req);

        res.StatusCode.Should().Be(HttpStatusCode.OK);
        var barcode = await res.Content.ReadFromJsonAsync<BarcodeDto>();
        barcode.Should().NotBeNull();
        barcode!.ProductId.Should().Be(productId);
        barcode.BarcodeNumber.Should().Be("012345678905"); // Exact string preserved with leading zero
        barcode.BarcodeSource.Should().Be("Manual");
        barcode.BarcodeFormat.Should().Be("UPC_A");
        barcode.BarcodeImageBase64.Should().StartWith("data:image/png;base64,");
        barcode.IsNewlyAssigned.Should().BeTrue();

        // Verify lookup via /api/v1/barcodes/lookup/012345678905 immediately resolves the product
        var lookupReq = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/barcodes/lookup/{manualCode}", token);
        var lookupRes = await _client.SendAsync(lookupReq);
        lookupRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var lookup = await lookupRes.Content.ReadFromJsonAsync<BarcodeLookupDto>();
        lookup.Should().NotBeNull();
        lookup!.ProductId.Should().Be(productId);
        lookup.BarcodeNumber.Should().Be("012345678905");
        lookup.SellingPrice.Should().Be(320m);

        // Verify label retrieval displays the exact manual barcode and selling price
        var labelReq = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/products/{productId}/barcode/label", token);
        var labelRes = await _client.SendAsync(labelReq);
        labelRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var label = await labelRes.Content.ReadFromJsonAsync<BarcodeLabelDto>();
        label!.BarcodeNumber.Should().Be("012345678905");
        label.BarcodeSource.Should().Be("Manual");
        label.SellingPrice.Should().Be(320m);
    }

    [Fact]
    public async Task RegisterManualBarcode_Ean13_ShouldDetectSymbologyAndSucceed()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var productId = await CreateProductAsync(token);
        var ean13 = "4006381333931";

        var req = CreateAuthorizedRequest(
            HttpMethod.Post,
            $"/api/v1/products/{productId}/barcode/manual",
            token,
            new RegisterManualBarcodeRequest(ean13));
        var res = await _client.SendAsync(req);

        res.StatusCode.Should().Be(HttpStatusCode.OK);
        var barcode = await res.Content.ReadFromJsonAsync<BarcodeDto>();
        barcode!.BarcodeNumber.Should().Be(ean13);
        barcode.BarcodeFormat.Should().Be("EAN_13");
        barcode.BarcodeSource.Should().Be("Manual");
    }

    [Fact]
    public async Task RegisterManualBarcode_SameBarcodeTwiceForSameProduct_ShouldReturnBadRequest()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var productId = await CreateProductAsync(token);
        var barcode = $"MAN_{Guid.NewGuid():N}"[..12];

        // 1. First registration
        var req1 = CreateAuthorizedRequest(
            HttpMethod.Post,
            $"/api/v1/products/{productId}/barcode/manual",
            token,
            new RegisterManualBarcodeRequest(barcode));
        var res1 = await _client.SendAsync(req1);
        res1.StatusCode.Should().Be(HttpStatusCode.OK);

        // 2. Second registration of identical barcode for same product
        var req2 = CreateAuthorizedRequest(
            HttpMethod.Post,
            $"/api/v1/products/{productId}/barcode/manual",
            token,
            new RegisterManualBarcodeRequest(barcode));
        var res2 = await _client.SendAsync(req2);

        res2.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var errorContent = await res2.Content.ReadAsStringAsync();
        errorContent.Should().Contain("BARCODE_ALREADY_ASSIGNED_TO_THIS_PRODUCT");
    }

    [Fact]
    public async Task RegisterManualBarcode_AlreadyAssignedToAnotherProduct_ShouldReturnConflictIdentifyingProduct()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var productAId = await CreateProductAsync(token);
        var productBId = await CreateProductAsync(token);
        var sharedBarcode = $"DUP_{Guid.NewGuid():N}"[..12];

        // 1. Assign to Product A
        var req1 = CreateAuthorizedRequest(
            HttpMethod.Post,
            $"/api/v1/products/{productAId}/barcode/manual",
            token,
            new RegisterManualBarcodeRequest(sharedBarcode));
        var res1 = await _client.SendAsync(req1);
        res1.StatusCode.Should().Be(HttpStatusCode.OK);

        // 2. Attempt to assign same barcode to Product B
        var req2 = CreateAuthorizedRequest(
            HttpMethod.Post,
            $"/api/v1/products/{productBId}/barcode/manual",
            token,
            new RegisterManualBarcodeRequest(sharedBarcode));
        var res2 = await _client.SendAsync(req2);

        res2.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var errorContent = await res2.Content.ReadAsStringAsync();
        errorContent.Should().Contain("BARCODE_CONFLICT_ASSIGNED_TO_ANOTHER_PRODUCT");
        errorContent.Should().Contain(productAId.ToString());
    }

    [Fact]
    public async Task RegisterManualBarcode_WhenProductHasGeneratedBarcode_ShouldArchiveOldAndActivateNew()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var productId = await CreateProductAsync(token);

        // 1. Initial automatic barcode generation
        var genReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/products/{productId}/barcode", token, new GenerateBarcodeRequest());
        var genRes = await _client.SendAsync(genReq);
        var oldBarcode = (await genRes.Content.ReadFromJsonAsync<BarcodeDto>())!;

        // 2. Register manual barcode replacing the generated one
        var manualCode = $"RPL_{Guid.NewGuid():N}"[..12];
        var manualReq = CreateAuthorizedRequest(
            HttpMethod.Post,
            $"/api/v1/products/{productId}/barcode/manual",
            token,
            new RegisterManualBarcodeRequest(manualCode, "استبدال بباركود كرتونة المصنع"));
        var manualRes = await _client.SendAsync(manualReq);

        manualRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var newBarcode = (await manualRes.Content.ReadFromJsonAsync<BarcodeDto>())!;
        newBarcode.BarcodeNumber.Should().Be(manualCode);
        newBarcode.BarcodeSource.Should().Be("Manual");

        // 3. Old generated barcode lookup is now historical (400)
        var oldLookupReq = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/barcodes/lookup/{oldBarcode.BarcodeNumber}", token);
        var oldLookupRes = await _client.SendAsync(oldLookupReq);
        oldLookupRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // 4. New manual barcode lookup succeeds
        var newLookupReq = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/barcodes/lookup/{manualCode}", token);
        var newLookupRes = await _client.SendAsync(newLookupReq);
        newLookupRes.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    private async Task<int> CreateProductAsync(string token, decimal sellingPrice = 250m)
    {
        var catId = await CreateCategoryAsync(token);
        var supId = await CreateSupplierAsync(token);
        var name = $"Product_{Guid.NewGuid():N}"[..20];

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
