using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using PosSystem.Api.Controllers;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.Commands.RevokeSession;
using PosSystem.Application.Features.Categories.Commands.CreateCategory;
using PosSystem.Application.Features.Categories.DTOs;
using PosSystem.Application.Features.Customers.Commands.CreateCustomer;
using PosSystem.Application.Features.Customers.DTOs;
using PosSystem.Application.Features.Inventory.DTOs;
using PosSystem.Application.Features.Products.Commands.CreateProduct;
using PosSystem.Application.Features.Products.DTOs;
using PosSystem.Application.Features.Suppliers.Commands.CreateSupplier;
using PosSystem.Application.Features.Suppliers.DTOs;
using PosSystem.Application.Features.Users.Commands.CreateUser;
using PosSystem.Application.Features.Users.Commands.ResetUserPassword;
using PosSystem.Application.Features.Users.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;
using Xunit;

namespace PosSystem.IntegrationTests;

/// <summary>
/// Comprehensive Cross-Tenant Multi-Store Isolation Security Test Suite
/// Verifies strict separation between independent store environments (Store A vs Store B).
/// Ensures IDOR attempts, cross-store data leakage, unauthorized terminal session manipulation,
/// and header spoofing are completely prevented and rejected server-side.
/// </summary>
public class CrossTenantIsolationSecurityTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;
    private readonly HttpClient _client;

    private static readonly Guid StoreAId = Guid.Parse("11111111-1111-1111-1111-111111111111");
    private static readonly Guid StoreBId = Guid.Parse("22222222-2222-2222-2222-222222222222");

    public CrossTenantIsolationSecurityTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    private async Task EnsureStoresProvisionedAsync()
    {
        using var scope = _factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        if (!await context.Tenants.IgnoreQueryFilters().AnyAsync(t => t.Id == StoreAId))
        {
            context.Tenants.Add(new Tenant(StoreAId, "متجر العطور (أ)", "perfume-store-a", true));
            context.TenantBarcodeCounters.Add(new TenantBarcodeCounter(StoreAId, 100000));
            context.TenantInvoiceCounters.Add(new TenantInvoiceCounter(StoreAId, 100000, 100000));
        }

        if (!await context.Tenants.IgnoreQueryFilters().AnyAsync(t => t.Id == StoreBId))
        {
            context.Tenants.Add(new Tenant(StoreBId, "متجر الإلكترونيات (ب)", "electronics-store-b", true));
            context.TenantBarcodeCounters.Add(new TenantBarcodeCounter(StoreBId, 100000));
            context.TenantInvoiceCounters.Add(new TenantInvoiceCounter(StoreBId, 100000, 100000));
        }

        var plan = await context.SubscriptionPlans.IgnoreQueryFilters().FirstOrDefaultAsync(p => p.Code == "Enterprise");
        if (plan != null)
        {
            if (!await context.TenantSubscriptions.IgnoreQueryFilters().AnyAsync(s => s.TenantId == StoreAId))
            {
                context.TenantSubscriptions.Add(new TenantSubscription(StoreAId, plan.Id, SubscriptionStatus.Active, BillingCycle.Annual, DateTime.UtcNow.AddMonths(-1), DateTime.UtcNow.AddYears(1)));
            }
            if (!await context.TenantSubscriptions.IgnoreQueryFilters().AnyAsync(s => s.TenantId == StoreBId))
            {
                context.TenantSubscriptions.Add(new TenantSubscription(StoreBId, plan.Id, SubscriptionStatus.Active, BillingCycle.Annual, DateTime.UtcNow.AddMonths(-1), DateTime.UtcNow.AddYears(1)));
            }
        }

        await context.SaveChangesAsync();
    }

    private async Task<string> GenerateStoreTokenAsync(Guid storeId, string role = Roles.Admin)
    {
        await EnsureStoresProvisionedAsync();

        using var scope = _factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var jwtService = scope.ServiceProvider.GetRequiredService<IJwtTokenService>();

        var user = await context.AppUsers.IgnoreQueryFilters().FirstAsync(u => u.Role == Roles.Admin);
        var (token, _) = jwtService.GenerateToken(user, Sections.All, storeId);
        return token;
    }

    private static HttpRequestMessage CreateRequest(HttpMethod method, string uri, string token, object? content = null)
    {
        var request = new HttpRequestMessage(method, uri);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (content != null)
        {
            request.Content = JsonContent.Create(content);
        }
        return request;
    }

    [Fact]
    public async Task NegativeTest_TenantA_Requests_TenantB_Product_ShouldReturn_404NotFound()
    {
        var tokenA = await GenerateStoreTokenAsync(StoreAId);
        var tokenB = await GenerateStoreTokenAsync(StoreBId);

        // 1. Create product in Store B
        var catResB = await _client.SendAsync(CreateRequest(HttpMethod.Post, "/api/v1/categories", tokenB,
            new CreateCategoryCommand($"CatB_{Guid.NewGuid():N}"[..12], "Store B Category")));
        catResB.StatusCode.Should().Be(HttpStatusCode.Created);
        var catB = await catResB.Content.ReadFromJsonAsync<CategoryDto>();

        var prodResB = await _client.SendAsync(CreateRequest(HttpMethod.Post, "/api/v1/products", tokenB,
            new CreateProductCommand(
                $"ProdB_{Guid.NewGuid():N}"[..12],
                catB!.Id,
                null,
                100m,
                150m)));
        prodResB.StatusCode.Should().Be(HttpStatusCode.Created);
        var prodB = await prodResB.Content.ReadFromJsonAsync<ProductDto>();

        // 2. Store A operator attempts IDOR access to Store B product
        var getReqA = CreateRequest(HttpMethod.Get, $"/api/v1/products/{prodB!.Id}", tokenA);
        var getResA = await _client.SendAsync(getReqA);

        getResA.StatusCode.Should().Be(HttpStatusCode.NotFound, "Store A must not be able to retrieve Store B product");
    }

    [Fact]
    public async Task NegativeTest_TenantA_Requests_TenantB_Customer_ShouldReturn_404NotFound()
    {
        var tokenA = await GenerateStoreTokenAsync(StoreAId);
        var tokenB = await GenerateStoreTokenAsync(StoreBId);

        // 1. Create Customer in Store B
        var custPhoneB = "010" + Random.Shared.Next(10000000, 99999999);
        var custResB = await _client.SendAsync(CreateRequest(HttpMethod.Post, "/api/v1/customers", tokenB,
            new CreateCustomerCommand(
                $"CustomerB_{Guid.NewGuid():N}"[..12],
                custPhoneB,
                0m)));
        custResB.StatusCode.Should().Be(HttpStatusCode.Created);
        var custB = await custResB.Content.ReadFromJsonAsync<CustomerDto>();

        // 2. Store A attempts to access Store B customer
        var getReqA = CreateRequest(HttpMethod.Get, $"/api/v1/customers/{custB!.Id}", tokenA);
        var getResA = await _client.SendAsync(getReqA);

        getResA.StatusCode.Should().Be(HttpStatusCode.NotFound, "Store A must not access Store B customer");
    }

    [Fact]
    public async Task NegativeTest_TenantA_Modifies_TenantB_Customer_ShouldReturn_404NotFound()
    {
        var tokenA = await GenerateStoreTokenAsync(StoreAId);
        var tokenB = await GenerateStoreTokenAsync(StoreBId);

        // 1. Create Customer in Store B
        var custPhoneB = "011" + Random.Shared.Next(10000000, 99999999);
        var custResB = await _client.SendAsync(CreateRequest(HttpMethod.Post, "/api/v1/customers", tokenB,
            new CreateCustomerCommand(
                $"CustB_{Guid.NewGuid():N}"[..12],
                custPhoneB,
                0m)));
        custResB.StatusCode.Should().Be(HttpStatusCode.Created);
        var custB = await custResB.Content.ReadFromJsonAsync<CustomerDto>();

        // 2. Store A attempts to modify Store B customer
        var putReqA = CreateRequest(HttpMethod.Put, $"/api/v1/customers/{custB!.Id}", tokenA, new
        {
            name = "Hacked Name by Store A",
            phoneNumber = "01188887777"
        });
        var putResA = await _client.SendAsync(putReqA);

        putResA.StatusCode.Should().Be(HttpStatusCode.NotFound, "Store A must not be allowed to modify Store B customer");
    }

    [Fact]
    public async Task NegativeTest_TenantA_Requests_TenantB_Supplier_ShouldReturn_404NotFound()
    {
        var tokenA = await GenerateStoreTokenAsync(StoreAId);
        var tokenB = await GenerateStoreTokenAsync(StoreBId);

        // 1. Create Supplier in Store B
        var suppPhoneB = "012" + Random.Shared.Next(10000000, 99999999);
        var suppResB = await _client.SendAsync(CreateRequest(HttpMethod.Post, "/api/v1/suppliers", tokenB,
            new CreateSupplierCommand(
                $"SupplierB_{Guid.NewGuid():N}"[..12],
                "Contact Person",
                suppPhoneB,
                "Cairo")));
        suppResB.StatusCode.Should().Be(HttpStatusCode.Created);
        var suppB = await suppResB.Content.ReadFromJsonAsync<SupplierDto>();

        // 2. Store A attempts to retrieve Store B supplier
        var getReqA = CreateRequest(HttpMethod.Get, $"/api/v1/suppliers/{suppB!.Id}", tokenA);
        var getResA = await _client.SendAsync(getReqA);

        getResA.StatusCode.Should().Be(HttpStatusCode.NotFound, "Store A must not access Store B supplier");
    }

    [Fact]
    public async Task NegativeTest_TenantA_Accesses_TenantB_Stock_ShouldReturn_404NotFound()
    {
        var tokenA = await GenerateStoreTokenAsync(StoreAId);
        var tokenB = await GenerateStoreTokenAsync(StoreBId);

        var uniqueSku = $"SKU_{Guid.NewGuid():N}"[..12];

        // 1. Create product in Store B
        var catResB = await _client.SendAsync(CreateRequest(HttpMethod.Post, "/api/v1/categories", tokenB,
            new CreateCategoryCommand($"CatB_{Guid.NewGuid():N}"[..12])));
        var catB = await catResB.Content.ReadFromJsonAsync<CategoryDto>();

        var prodResB = await _client.SendAsync(CreateRequest(HttpMethod.Post, "/api/v1/products", tokenB,
            new CreateProductCommand(
                uniqueSku,
                catB!.Id,
                null,
                50m,
                80m)));
        prodResB.StatusCode.Should().Be(HttpStatusCode.Created);
        var prodB = await prodResB.Content.ReadFromJsonAsync<ProductDto>();

        // 2. Store A queries inventory specifically for Store B's product ID
        var invReqA = CreateRequest(HttpMethod.Get, $"/api/v1/inventory/by-product/{prodB!.Id}", tokenA);
        var invResA = await _client.SendAsync(invReqA);

        invResA.StatusCode.Should().Be(HttpStatusCode.NotFound, "Store A must receive 404 when querying Store B product inventory");
    }

    [Fact]
    public async Task NegativeTest_TenantA_Requests_TenantB_User_ShouldReturn_404NotFound()
    {
        var tokenA = await GenerateStoreTokenAsync(StoreAId);
        var tokenB = await GenerateStoreTokenAsync(StoreBId);

        // 1. Store B creates a user
        var phoneB = "015" + Random.Shared.Next(10000000, 99999999);
        var userResB = await _client.SendAsync(CreateRequest(HttpMethod.Post, "/api/v1/users", tokenB,
            new CreateUserCommand(
                PhoneNumber: phoneB,
                FullName: "Cashier Store B",
                Password: "Password@123456",
                Role: Roles.User,
                AssignedSections: new List<string> { Sections.Sales })));
        userResB.StatusCode.Should().Be(HttpStatusCode.Created);
        var userB = await userResB.Content.ReadFromJsonAsync<UserSummaryDto>();

        // 2. Store A attempts to access Store B user details
        var getReqA = CreateRequest(HttpMethod.Get, $"/api/v1/users/{userB!.Id}", tokenA);
        var getResA = await _client.SendAsync(getReqA);

        getResA.StatusCode.Should().Be(HttpStatusCode.NotFound, "Store A must not retrieve users belonging only to Store B");
    }

    [Fact]
    public async Task NegativeTest_TenantA_Resets_TenantB_UserPassword_ShouldReturn_404NotFound()
    {
        var tokenA = await GenerateStoreTokenAsync(StoreAId);
        var tokenB = await GenerateStoreTokenAsync(StoreBId);

        // 1. Store B creates a user
        var phoneB = "015" + Random.Shared.Next(10000000, 99999999);
        var userResB = await _client.SendAsync(CreateRequest(HttpMethod.Post, "/api/v1/users", tokenB,
            new CreateUserCommand(
                PhoneNumber: phoneB,
                FullName: "Cashier Store B for Reset",
                Password: "Password@123456",
                Role: Roles.User,
                AssignedSections: new List<string> { Sections.Sales })));
        userResB.StatusCode.Should().Be(HttpStatusCode.Created);
        var userB = await userResB.Content.ReadFromJsonAsync<UserSummaryDto>();

        // 2. Store A admin attempts IDOR password reset of Store B's user
        var resetReqA = CreateRequest(HttpMethod.Put, $"/api/v1/users/{userB!.Id}/password", tokenA,
            new ResetUserPasswordCommand(userB.Id, "HackedPassword@123"));
        var resetResA = await _client.SendAsync(resetReqA);

        resetResA.StatusCode.Should().Be(HttpStatusCode.NotFound, "Store A must not be allowed to reset passwords of Store B users");
    }

    [Fact]
    public async Task NegativeTest_TenantA_Revokes_TenantB_TerminalSession_ShouldBeRejected()
    {
        await EnsureStoresProvisionedAsync();

        // 1. Create a TerminalSession belonging to Store B in database
        Guid sessionBId;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var sessionB = new TerminalSession(StoreBId, 1, Guid.NewGuid(), "Register-B1");
            db.TerminalSessions.Add(sessionB);
            await db.SaveChangesAsync();
            sessionBId = sessionB.Id;
        }

        // 2. Store A operator attempts to revoke Store B's terminal session
        var tokenA = await GenerateStoreTokenAsync(StoreAId);
        var revokeReq = CreateRequest(HttpMethod.Post, "/api/v1/auth/revoke-session", tokenA,
            new RevokeSessionRequest(sessionBId, "Cross-tenant malicious revocation attempt"));
        var revokeRes = await _client.SendAsync(revokeReq);

        // Should return 404 EntityNotFound or 400 BadRequest, never 200 OK
        revokeRes.StatusCode.Should().Match(code => code == HttpStatusCode.NotFound || code == HttpStatusCode.BadRequest,
            "Revoking another store's terminal session must be rejected");
    }

    [Fact]
    public async Task NegativeTest_TenantA_Spoofs_XTenantId_Header_ShouldReturn_403Forbidden()
    {
        var tokenA = await GenerateStoreTokenAsync(StoreAId);

        // Store A caller sends a forged X-Tenant-ID header with Store B's TenantId
        using var req = new HttpRequestMessage(HttpMethod.Get, "/api/v1/products");
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", tokenA);
        req.Headers.Add("X-Tenant-ID", StoreBId.ToString());

        var res = await _client.SendAsync(req);

        res.StatusCode.Should().Be(HttpStatusCode.Forbidden, "TenantResolutionMiddleware anti-spoofing must reject forged tenant headers with 403 Forbidden");
    }

    [Fact]
    public async Task PositiveTest_StoreA_And_StoreB_Independent_Product_Isolation_Succeeds()
    {
        var tokenA = await GenerateStoreTokenAsync(StoreAId);
        var tokenB = await GenerateStoreTokenAsync(StoreBId);

        // 1. Create Category and Product in Store A
        var catNameA = $"CatA_Pos_{Guid.NewGuid():N}"[..14];
        var catResA = await _client.SendAsync(CreateRequest(HttpMethod.Post, "/api/v1/categories", tokenA, new CreateCategoryCommand(catNameA)));
        catResA.StatusCode.Should().Be(HttpStatusCode.Created);
        var catA = await catResA.Content.ReadFromJsonAsync<CategoryDto>();

        var prodNameA = $"Perfume_Oud_{Guid.NewGuid():N}"[..16];
        var prodResA = await _client.SendAsync(CreateRequest(HttpMethod.Post, "/api/v1/products", tokenA,
            new CreateProductCommand(prodNameA, catA!.Id, null, 200m, 350m)));
        prodResA.StatusCode.Should().Be(HttpStatusCode.Created);
        var prodA = await prodResA.Content.ReadFromJsonAsync<ProductDto>();

        // 2. Create Category and Product in Store B
        var catNameB = $"CatB_Pos_{Guid.NewGuid():N}"[..14];
        var catResB = await _client.SendAsync(CreateRequest(HttpMethod.Post, "/api/v1/categories", tokenB, new CreateCategoryCommand(catNameB)));
        catResB.StatusCode.Should().Be(HttpStatusCode.Created);
        var catB = await catResB.Content.ReadFromJsonAsync<CategoryDto>();

        var prodNameB = $"Screen_OLED_{Guid.NewGuid():N}"[..16];
        var prodResB = await _client.SendAsync(CreateRequest(HttpMethod.Post, "/api/v1/products", tokenB,
            new CreateProductCommand(prodNameB, catB!.Id, null, 1200m, 1800m)));
        prodResB.StatusCode.Should().Be(HttpStatusCode.Created);
        var prodB = await prodResB.Content.ReadFromJsonAsync<ProductDto>();

        // 3. Store A verifies: sees prodA, does NOT see prodB
        var listReqA = CreateRequest(HttpMethod.Get, "/api/v1/products", tokenA);
        var listResA = await _client.SendAsync(listReqA);
        listResA.StatusCode.Should().Be(HttpStatusCode.OK);
        var listA = await listResA.Content.ReadFromJsonAsync<List<ProductDto>>();

        listA.Should().Contain(p => p.Id == prodA!.Id && p.Name == prodNameA);
        listA.Should().NotContain(p => p.Id == prodB!.Id);

        // 4. Store B verifies: sees prodB, does NOT see prodA
        var listReqB = CreateRequest(HttpMethod.Get, "/api/v1/products", tokenB);
        var listResB = await _client.SendAsync(listReqB);
        listResB.StatusCode.Should().Be(HttpStatusCode.OK);
        var listB = await listResB.Content.ReadFromJsonAsync<List<ProductDto>>();

        listB.Should().Contain(p => p.Id == prodB!.Id && p.Name == prodNameB);
        listB.Should().NotContain(p => p.Id == prodA!.Id);
    }
}
