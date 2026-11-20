using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using PosSystem.Api.Controllers;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Categories.Commands.CreateCategory;
using PosSystem.Application.Features.Categories.DTOs;
using PosSystem.Application.Features.Pos.Commands.SaveSalesDraft;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Products.Commands.CreateProduct;
using PosSystem.Application.Features.Products.DTOs;
using PosSystem.Application.Features.Purchases.Commands.CreatePurchaseInvoice;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Application.Features.Suppliers.Commands.CreateSupplier;
using PosSystem.Application.Features.Suppliers.DTOs;
using PosSystem.Domain.Constants;
using Xunit;

namespace PosSystem.IntegrationTests;

public class SharedPinAuthEndpointTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;

    public SharedPinAuthEndpointTests(CustomWebApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task SharedPinLogin_WithValidPin_ShouldReturn_200Ok_AndAdminRole()
    {
        // "123456" is seeded for Shared System PIN in Testing
        var request = new LoginRequest("123456");

        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", request);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var result = await response.Content.ReadFromJsonAsync<LoginResponseDto>();
        result.Should().NotBeNull();
        result!.Token.Should().NotBeNullOrWhiteSpace();
        result.Role.Should().Be(Roles.Admin);
        result.Username.Should().Be("System");
    }

    [Theory]
    [InlineData("12345")]       // 5 digits
    [InlineData("123456789")]   // 9 digits
    [InlineData("abcdef")]      // Non-numeric
    [InlineData("123 456")]     // Spaces
    public async Task SharedPinLogin_WithMalformedPin_ShouldReturn_400BadRequest(string malformedPin)
    {
        var request = new LoginRequest(malformedPin);

        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", request);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task SharedPinLogin_WithIncorrectPin_ShouldReturn_401Unauthorized()
    {
        var request = new LoginRequest("999999");

        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", request);

        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task ChangeSharedPin_FullLifecycle_ShouldUpdatePinAndAllowLoginWithNewPin()
    {
        try
        {
            // 1. Authenticate with initial PIN "123456"
            var loginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("123456"));
            loginRes.StatusCode.Should().Be(HttpStatusCode.OK);
            var loginDto = await loginRes.Content.ReadFromJsonAsync<LoginResponseDto>();

            // 2. Change PIN to "445566" using Settings endpoint (CurrentPin: "123456", NewPin: "445566")
            var changeReq = CreateAuthorizedRequest(
                HttpMethod.Put,
                "/api/v1/settings/pin",
                loginDto!.Token,
                new ChangePinRequest("123456", "445566"));
            var changeRes = await _client.SendAsync(changeReq);
            changeRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

            // 3. Verify old PIN "123456" stops working immediately
            var oldLoginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("123456"));
            oldLoginRes.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

            // 4. Verify new PIN "445566" succeeds with single Admin role
            var newLoginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("445566"));
            newLoginRes.StatusCode.Should().Be(HttpStatusCode.OK);
            var newLoginDto = await newLoginRes.Content.ReadFromJsonAsync<LoginResponseDto>();
            newLoginDto.Should().NotBeNull();
            newLoginDto!.Role.Should().Be(Roles.Admin);
            newLoginDto.Username.Should().Be("System");
        }
        finally
        {
            // Restore PIN to "123456"
            var loginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("445566"));
            if (loginRes.IsSuccessStatusCode)
            {
                var loginDto = await loginRes.Content.ReadFromJsonAsync<LoginResponseDto>();
                var restoreReq = CreateAuthorizedRequest(
                    HttpMethod.Put,
                    "/api/v1/settings/pin",
                    loginDto!.Token,
                    new ChangePinRequest("445566", "123456"));
                await _client.SendAsync(restoreReq);
            }
        }
    }

    [Fact]
    public async Task ChangeSharedPin_WithIncorrectCurrentPin_ShouldReturn_400BadRequest()
    {
        var loginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("123456"));
        var loginDto = await loginRes.Content.ReadFromJsonAsync<LoginResponseDto>();

        var changeReq = CreateAuthorizedRequest(
            HttpMethod.Put,
            "/api/v1/settings/pin",
            loginDto!.Token,
            new ChangePinRequest("000000", "998877"));

        var changeRes = await _client.SendAsync(changeReq);
        changeRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task ChangeSharedPin_WithMissingCurrentPin_ShouldReturn_400BadRequest()
    {
        var loginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("123456"));
        var loginDto = await loginRes.Content.ReadFromJsonAsync<LoginResponseDto>();

        var changeReq = CreateAuthorizedRequest(
            HttpMethod.Put,
            "/api/v1/settings/pin",
            loginDto!.Token,
            new ChangePinRequest("", "998877"));

        var changeRes = await _client.SendAsync(changeReq);
        changeRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task ChangeSharedPin_WithIdenticalPins_ShouldReturn_400BadRequest()
    {
        var loginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("123456"));
        var loginDto = await loginRes.Content.ReadFromJsonAsync<LoginResponseDto>();

        var changeReq = CreateAuthorizedRequest(
            HttpMethod.Put,
            "/api/v1/settings/pin",
            loginDto!.Token,
            new ChangePinRequest("123456", "123456"));

        var changeRes = await _client.SendAsync(changeReq);
        changeRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task ChangeSharedPin_ExistingJwt_RemainsValidAfterPinReplacement()
    {
        try
        {
            // 1. Authenticate with initial PIN "123456" -> obtain initial JWT token
            var loginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("123456"));
            loginRes.StatusCode.Should().Be(HttpStatusCode.OK);
            var initialToken = (await loginRes.Content.ReadFromJsonAsync<LoginResponseDto>())!.Token;

            // 2. Change PIN to "778899" using the initial JWT
            var changeReq = CreateAuthorizedRequest(
                HttpMethod.Put,
                "/api/v1/settings/pin",
                initialToken,
                new ChangePinRequest("123456", "778899"));
            var changeRes = await _client.SendAsync(changeReq);
            changeRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

            // 3. Verify that the initial JWT token remains completely valid and unrevoked
            var meReq = CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/auth/me", initialToken);
            var meRes = await _client.SendAsync(meReq);
            meRes.StatusCode.Should().Be(HttpStatusCode.OK);
            var profile = await meRes.Content.ReadFromJsonAsync<UserProfileDto>();
            profile.Should().NotBeNull();
            profile!.Role.Should().Be(Roles.Admin);

            // 4. Verify access to protected domain resources remains functional with original JWT
            var purchasesReq = CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/purchases", initialToken);
            var purchasesRes = await _client.SendAsync(purchasesReq);
            purchasesRes.StatusCode.Should().Be(HttpStatusCode.OK);
        }
        finally
        {
            // Restore PIN to "123456"
            var loginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("778899"));
            if (loginRes.IsSuccessStatusCode)
            {
                var loginDto = await loginRes.Content.ReadFromJsonAsync<LoginResponseDto>();
                var restoreReq = CreateAuthorizedRequest(
                    HttpMethod.Put,
                    "/api/v1/settings/pin",
                    loginDto!.Token,
                    new ChangePinRequest("778899", "123456"));
                await _client.SendAsync(restoreReq);
            }
        }
    }

    [Fact]
    public async Task AuthenticatedPinSession_HasFullAdminPermissions()
    {
        // 1. Authenticate via PIN
        var pinResponse = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("123456"));
        pinResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        var authResult = await pinResponse.Content.ReadFromJsonAsync<LoginResponseDto>();

        // 2. Access protected endpoint (purchases list)
        var purchasesReq = CreateAuthorizedRequest(
            HttpMethod.Get,
            "/api/v1/purchases",
            authResult!.Token);

        var purchasesRes = await _client.SendAsync(purchasesReq);

        purchasesRes.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task SalesDrafts_PersistAcrossLogoutAndReauthenticationWithNewPin()
    {
        try
        {
            // 1. Session 1: Authenticate with initial PIN "123456"
            var login1Res = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("123456"));
            login1Res.StatusCode.Should().Be(HttpStatusCode.OK);
            var session1Token = (await login1Res.Content.ReadFromJsonAsync<LoginResponseDto>())!.Token;

            // 2. Setup product with stock
            var (productId, sellingPrice) = await CreateProductWithStockAsync(session1Token, initialStock: 10, sellingPrice: 250m);

            // 3. Save Sales Draft in session 1
            var draftReq = new SaveSalesDraftRequest(null, new List<DraftItemInput>
            {
                new DraftItemInput(productId, 3)
            });
            var draftRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", session1Token, draftReq));
            draftRes.StatusCode.Should().Be(HttpStatusCode.OK);
            var savedDraft = await draftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();
            savedDraft.Should().NotBeNull();
            savedDraft!.Id.Should().BeGreaterThan(0);
            savedDraft.TotalAmount.Should().Be(750m); // 3 * 250

            // 4. Update System PIN to "334455"
            var changeReq = CreateAuthorizedRequest(
                HttpMethod.Put,
                "/api/v1/settings/pin",
                session1Token,
                new ChangePinRequest("123456", "334455"));
            var changeRes = await _client.SendAsync(changeReq);
            changeRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

            // 5. Simulating Frontend Inactivity Auto-Lock / Manual Lock:
            // Drop session1Token completely.
            // Attempt login with old PIN fails
            var failedOldLogin = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("123456"));
            failedOldLogin.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

            // 6. Session 2: Re-authenticate with new PIN "334455"
            var login2Res = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("334455"));
            login2Res.StatusCode.Should().Be(HttpStatusCode.OK);
            var session2Token = (await login2Res.Content.ReadFromJsonAsync<LoginResponseDto>())!.Token;

            // 7. Verify Drafts remain fully accessible with Session 2 token
            var activeDraftsRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/pos/drafts", session2Token));
            activeDraftsRes.StatusCode.Should().Be(HttpStatusCode.OK);
            var activeDrafts = await activeDraftsRes.Content.ReadFromJsonAsync<List<SalesInvoiceDraftSummaryDto>>();
            activeDrafts.Should().NotBeNull();
            activeDrafts.Should().Contain(d => d.Id == savedDraft.Id);

            // 8. Reopen draft by ID with Session 2 token and verify product, quantity, and price intact
            var reopenRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/pos/drafts/{savedDraft.Id}", session2Token));
            reopenRes.StatusCode.Should().Be(HttpStatusCode.OK);
            var reopenedDraft = await reopenRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();
            reopenedDraft.Should().NotBeNull();
            reopenedDraft!.Id.Should().Be(savedDraft.Id);
            reopenedDraft.TotalAmount.Should().Be(750m);
            reopenedDraft.Items.Should().HaveCount(1);
            reopenedDraft.Items[0].ProductId.Should().Be(productId);
            reopenedDraft.Items[0].QuantitySold.Should().Be(3);
            reopenedDraft.Items[0].SellingPricePerUnit.Should().Be(250m);

            // 9. Complete the draft with Session 2 token
            var completeReq = new CompleteSaleRequest(new List<PaymentInput>
            {
                new PaymentInput(750m, PaymentMethod.Cash)
            });
            var completeRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{savedDraft.Id}/complete", session2Token, completeReq));
            completeRes.StatusCode.Should().Be(HttpStatusCode.OK);
            var completedDto = await completeRes.Content.ReadFromJsonAsync<CompleteSaleResultDto>();
            completedDto.Should().NotBeNull();
            completedDto!.RemainingAmount.Should().Be(0m);
        }
        finally
        {
            // Restore PIN to "123456"
            var loginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("334455"));
            if (loginRes.IsSuccessStatusCode)
            {
                var loginDto = await loginRes.Content.ReadFromJsonAsync<LoginResponseDto>();
                var restoreReq = CreateAuthorizedRequest(
                    HttpMethod.Put,
                    "/api/v1/settings/pin",
                    loginDto!.Token,
                    new ChangePinRequest("334455", "123456"));
                await _client.SendAsync(restoreReq);
            }
        }
    }

    private async Task<(int ProductId, decimal SellingPrice)> CreateProductWithStockAsync(string token, int initialStock, decimal sellingPrice)
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];

        var supRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/suppliers", token,
            new CreateSupplierCommand($"PinSup_{suffix}", "Contact", "0100000000", "Cairo")));
        var sup = await supRes.Content.ReadFromJsonAsync<SupplierDto>();

        var catRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/categories", token,
            new CreateCategoryCommand($"PinCat_{suffix}")));
        var cat = await catRes.Content.ReadFromJsonAsync<CategoryDto>();

        var prodRes = await _client.SendAsync(CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", token,
            new CreateProductCommand($"PinProd_{suffix}", cat!.Id, sup!.Id, sellingPrice * 0.6m, sellingPrice)));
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
}
