using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using PosSystem.Api.Controllers;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;
using Xunit;

namespace PosSystem.IntegrationTests.Phase04;

public class GranularAuthorizationIntegrationTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;
    private readonly CustomWebApplicationFactory _factory;

    public GranularAuthorizationIntegrationTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task PurchaseCancellation_And_UserManagement_RoleEnforcement()
    {
        string ownerPhone = "01088887777";
        string cashierPhone = "01088886666";
        string password = "Password@123456";

        // Seed StoreOwner and Cashier
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
            var pinService = scope.ServiceProvider.GetRequiredService<IPersonalPinService>();

            // Owner
            var owner = await db.AppUsers.IgnoreQueryFilters().FirstOrDefaultAsync(u => u.PhoneNumber == ownerPhone);
            if (owner == null)
            {
                owner = new AppUser("user_" + ownerPhone, ownerPhone, "Store Owner", passwordHasher.HashPassword(password), Roles.User);
                owner.Activate();
                db.AppUsers.Add(owner);
                await db.SaveChangesAsync();
            }

            var ownerMem = await db.TenantMemberships.IgnoreQueryFilters()
                .FirstOrDefaultAsync(m => m.TenantId == CustomWebApplicationFactory.DefaultTestTenantId && m.UserId == owner.Id);
            if (ownerMem == null)
            {
                ownerMem = new TenantMembership(CustomWebApplicationFactory.DefaultTestTenantId, owner.Id, StoreRoles.TenantOwner, MembershipStatus.Active);
                var (h, s, p) = pinService.HashPin("592814");
                ownerMem.EnrollPin(h, s, "SHA512", 220000, p);
                db.TenantMemberships.Add(ownerMem);
            }

            // Cashier
            var cashier = await db.AppUsers.IgnoreQueryFilters().FirstOrDefaultAsync(u => u.PhoneNumber == cashierPhone);
            if (cashier == null)
            {
                cashier = new AppUser("user_" + cashierPhone, cashierPhone, "Cashier Only", passwordHasher.HashPassword(password), Roles.User);
                cashier.Activate();
                db.AppUsers.Add(cashier);
                await db.SaveChangesAsync();
            }

            var cashierMem = await db.TenantMemberships.IgnoreQueryFilters()
                .FirstOrDefaultAsync(m => m.TenantId == CustomWebApplicationFactory.DefaultTestTenantId && m.UserId == cashier.Id);
            if (cashierMem == null)
            {
                cashierMem = new TenantMembership(CustomWebApplicationFactory.DefaultTestTenantId, cashier.Id, StoreRoles.Cashier, MembershipStatus.Active);
                var (h, s, p) = pinService.HashPin("592814");
                cashierMem.EnrollPin(h, s, "SHA512", 220000, p);
                db.TenantMemberships.Add(cashierMem);
            }

            await db.SaveChangesAsync();
        }

        // Login as Owner
        var ownerLoginResp = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(ownerPhone, password));
        ownerLoginResp.StatusCode.Should().Be(HttpStatusCode.OK);
        var ownerToken = (await ownerLoginResp.Content.ReadFromJsonAsync<LoginResponseDto>())!.Token;

        // Login as Cashier
        var cashierLoginResp = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(cashierPhone, password));
        cashierLoginResp.StatusCode.Should().Be(HttpStatusCode.OK);
        var cashierToken = (await cashierLoginResp.Content.ReadFromJsonAsync<LoginResponseDto>())!.Token;

        // 1. User Management (Users.Manage policy)
        // Owner accessing /api/v1/users -> 200 OK
        var ownerUsersReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/users");
        ownerUsersReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", ownerToken);
        var ownerUsersResp = await _client.SendAsync(ownerUsersReq);
        ownerUsersResp.StatusCode.Should().Be(HttpStatusCode.OK);

        // Cashier accessing /api/v1/users -> 403 Forbidden
        var cashierUsersReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/users");
        cashierUsersReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", cashierToken);
        var cashierUsersResp = await _client.SendAsync(cashierUsersReq);
        cashierUsersResp.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // 2. Purchase Cancellation (Purchases.CancelReceived policy)
        // Cashier attempting to cancel a purchase invoice -> 403 Forbidden!
        var cashierCancelReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/purchases/999999/cancel");
        cashierCancelReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", cashierToken);
        var cashierCancelResp = await _client.SendAsync(cashierCancelReq);
        cashierCancelResp.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // Owner attempting to cancel a purchase invoice -> passes authorization policy (reaches handler, returns 404 NotFound because id 999999 doesn't exist, NEVER 403 Forbidden)
        var ownerCancelReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/purchases/999999/cancel");
        ownerCancelReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", ownerToken);
        var ownerCancelResp = await _client.SendAsync(ownerCancelReq);
        ownerCancelResp.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }
}
