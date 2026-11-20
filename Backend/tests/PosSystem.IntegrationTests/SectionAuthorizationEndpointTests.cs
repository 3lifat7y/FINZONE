using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using Microsoft.Extensions.DependencyInjection;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.IntegrationTests;

public class SectionAuthorizationEndpointTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;
    private readonly CustomWebApplicationFactory _factory;

    public SectionAuthorizationEndpointTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task AdminUser_ShouldAccessAnySectionEndpoint_Successfully()
    {
        var token = await GetUserTokenAsync("01004799796", "Admin@123456");

        using var req1 = new HttpRequestMessage(HttpMethod.Get, "/api/v1/inventory");
        req1.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var res1 = await _client.SendAsync(req1);
        res1.StatusCode.Should().Be(HttpStatusCode.OK);

        using var req2 = new HttpRequestMessage(HttpMethod.Get, "/api/v1/customers");
        req2.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var res2 = await _client.SendAsync(req2);
        res2.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task UserWithSalesSectionOnly_ShouldAccessSales_ButBeForbiddenFromInventoryAndCustomers()
    {
        string phone = "01233445566";
        string password = "CashierPass@123";

        // Create user with ONLY Sales permission
        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            var user = new AppUser("sales_only_user", phone, "كاشير مبيعات", hasher.HashPassword(password), Roles.User);
            context.AppUsers.Add(user);
            await context.SaveChangesAsync();

            var perm = new UserSectionPermission(user.Id, Sections.Sales, DateTime.UtcNow);
            context.UserSectionPermissions.Add(perm);
            await context.SaveChangesAsync();
        }

        var token = await GetUserTokenAsync(phone, password);

        // 1. Should be allowed to access Sales area (POS today invoices)
        using var salesReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/pos/invoices/today");
        salesReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var salesRes = await _client.SendAsync(salesReq);
        salesRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // 2. Should receive 403 Forbidden on Inventory
        using var invReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/inventory");
        invReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var invRes = await _client.SendAsync(invReq);
        invRes.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // 3. Should receive 403 Forbidden on Customers
        using var custReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/customers");
        custReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var custRes = await _client.SendAsync(custReq);
        custRes.StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task UserWithProductsSectionOnly_ShouldAccessProducts_ButBeForbiddenFromPurchases()
    {
        string phone = "01277889900";
        string password = "CatalogPass@123";

        // Create user with ONLY Products permission
        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            var user = new AppUser("products_only_user", phone, "مسؤول الكتالوج", hasher.HashPassword(password), Roles.User);
            context.AppUsers.Add(user);
            await context.SaveChangesAsync();

            var perm = new UserSectionPermission(user.Id, Sections.Products, DateTime.UtcNow);
            context.UserSectionPermissions.Add(perm);
            await context.SaveChangesAsync();
        }

        var token = await GetUserTokenAsync(phone, password);

        // 1. Should be allowed to access Products
        using var prodReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/products");
        prodReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var prodRes = await _client.SendAsync(prodReq);
        prodRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // 2. Should be forbidden from Purchases
        using var purReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/purchases");
        purReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var purRes = await _client.SendAsync(purReq);
        purRes.StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task AnonymousRequest_ToProtectedController_ShouldReturn_401Unauthorized()
    {
        var res = await _client.GetAsync("/api/v1/inventory");
        res.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    private async Task<string> GetUserTokenAsync(string phone, string password)
    {
        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = phone,
            password = password
        });

        response.EnsureSuccessStatusCode();
        var payload = await response.Content.ReadFromJsonAsync<LoginResponseDto>();
        return payload!.Token;
    }
}
