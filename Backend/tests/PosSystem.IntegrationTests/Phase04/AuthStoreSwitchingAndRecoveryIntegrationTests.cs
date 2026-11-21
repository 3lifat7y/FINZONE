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

public class AuthStoreSwitchingAndRecoveryIntegrationTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;
    private readonly CustomWebApplicationFactory _factory;

    public AuthStoreSwitchingAndRecoveryIntegrationTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task PostPinLogin_StandaloneEndpoint_Returns410Gone_PerADR005()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/auth/pin-login", new { Pin = "123456" });
        response.StatusCode.Should().Be(HttpStatusCode.Gone);
    }

    [Fact]
    public async Task StoreSwitching_And_Recovery_EndToEndFlow()
    {
        var targetTenantId = Guid.NewGuid();
        string userPhone = "01055554444";
        string password = "Password@123456";

        // 1. Seed second tenant and memberships
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
            var pinService = scope.ServiceProvider.GetRequiredService<IPersonalPinService>();

            // Target tenant
            if (!await db.Tenants.IgnoreQueryFilters().AnyAsync(t => t.Id == targetTenantId))
            {
                db.Tenants.Add(new Tenant(targetTenantId, "Second Store", "second-store", true));
            }

            // User
            var user = await db.AppUsers.IgnoreQueryFilters().FirstOrDefaultAsync(u => u.PhoneNumber == userPhone);
            if (user == null)
            {
                user = new AppUser("user_" + userPhone, userPhone, "Store Switcher", passwordHasher.HashPassword(password), Roles.User);
                user.Activate();
                db.AppUsers.Add(user);
                await db.SaveChangesAsync();
            }

            // Membership A (Default tenant)
            var memA = await db.TenantMemberships.IgnoreQueryFilters()
                .FirstOrDefaultAsync(m => m.TenantId == CustomWebApplicationFactory.DefaultTestTenantId && m.UserId == user.Id);
            if (memA == null)
            {
                memA = new TenantMembership(CustomWebApplicationFactory.DefaultTestTenantId, user.Id, StoreRoles.Cashier, MembershipStatus.Active);
                var (hA, sA, pA) = pinService.HashPin("592814");
                memA.EnrollPin(hA, sA, "SHA512", 220000, pA);
                db.TenantMemberships.Add(memA);
            }

            // Membership B (Target tenant)
            var memB = await db.TenantMemberships.IgnoreQueryFilters()
                .FirstOrDefaultAsync(m => m.TenantId == targetTenantId && m.UserId == user.Id);
            if (memB == null)
            {
                memB = new TenantMembership(targetTenantId, user.Id, StoreRoles.StoreManager, MembershipStatus.Active);
                var (hB, sB, pB) = pinService.HashPin("592814");
                memB.EnrollPin(hB, sB, "SHA512", 220000, pB);
                db.TenantMemberships.Add(memB);
            }

            await db.SaveChangesAsync();
        }

        // 2. Login with phone & password
        var loginResponse = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(userPhone, password));
        loginResponse.StatusCode.Should().Be(HttpStatusCode.OK);

        var loginData = await loginResponse.Content.ReadFromJsonAsync<LoginResponseDto>();
        loginData.Should().NotBeNull();
        loginData!.Token.Should().NotBeNullOrWhiteSpace();
        loginData.RefreshToken.Should().NotBeNullOrWhiteSpace();

        // 3. Switch Store to target tenant
        var operationId = Guid.NewGuid();
        var challenge = "superSecretRecoveryChallenge123456";

        var switchRequest = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/switch-store")
        {
            Content = JsonContent.Create(new SwitchStoreRequest(operationId, targetTenantId, challenge))
        };
        switchRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", loginData.Token);

        var switchResponse = await _client.SendAsync(switchRequest);
        switchResponse.StatusCode.Should().Be(HttpStatusCode.OK);

        var switchData = await switchResponse.Content.ReadFromJsonAsync<SwitchStoreResponseDto>();
        switchData.Should().NotBeNull();
        switchData!.TargetTenantId.Should().Be(targetTenantId);
        switchData.OperationId.Should().Be(operationId);
        switchData.AccessToken.Should().NotBeNullOrWhiteSpace();
        switchData.RefreshToken.Should().NotBeNullOrWhiteSpace();

        // 4a. The old token from the terminated source session is fenced and returns 401 Unauthorized
        var oldTokenRetry = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/switch-store")
        {
            Content = JsonContent.Create(new SwitchStoreRequest(operationId, targetTenantId, challenge))
        };
        oldTokenRetry.Headers.Authorization = new AuthenticationHeaderValue("Bearer", loginData.Token);
        var oldTokenResponse = await _client.SendAsync(oldTokenRetry);
        oldTokenResponse.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        // 4b. Late arriving retry of the committed switch operation returns 400 BadRequest with OPERATION_ALREADY_COMMITTED
        var lateRetry = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/switch-store")
        {
            Content = JsonContent.Create(new SwitchStoreRequest(operationId, targetTenantId, challenge))
        };
        lateRetry.Headers.Authorization = new AuthenticationHeaderValue("Bearer", switchData.AccessToken);
        var lateResponse = await _client.SendAsync(lateRetry);
        lateResponse.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // 5. Recovery endpoint before non-existent operation returns 404
        var nonExistentOpId = Guid.NewGuid();
        var recoveryNotFound = await _client.PostAsJsonAsync("/api/v1/auth/switch-store/recover",
            new RecoverStoreSwitchRequest(nonExistentOpId, challenge));
        recoveryNotFound.StatusCode.Should().Be(HttpStatusCode.NotFound);

        // 6. Recovery endpoint for committed operation with correct challenge returns fresh tokens & reuses target session
        var recoveryResponse = await _client.PostAsJsonAsync("/api/v1/auth/switch-store/recover",
            new RecoverStoreSwitchRequest(operationId, challenge));
        recoveryResponse.StatusCode.Should().Be(HttpStatusCode.OK);

        var recoveryData = await recoveryResponse.Content.ReadFromJsonAsync<RecoverStoreSwitchResponseDto>();
        recoveryData.Should().NotBeNull();
        recoveryData!.TargetSessionId.Should().Be(switchData.TargetSessionId);
        recoveryData.OperationId.Should().Be(operationId);
        recoveryData.RefreshToken.Should().NotBe(switchData.RefreshToken); // Rotated!

        // 7. Token Refresh endpoint
        var refreshResponse = await _client.PostAsJsonAsync("/api/v1/auth/refresh-token",
            new RefreshTokenRequest(recoveryData.RefreshToken));
        refreshResponse.StatusCode.Should().Be(HttpStatusCode.OK);

        var refreshData = await refreshResponse.Content.ReadFromJsonAsync<RotateRefreshTokenResponseDto>();
        refreshData.Should().NotBeNull();
        refreshData!.AccessToken.Should().NotBeNullOrWhiteSpace();
        refreshData.RefreshToken.Should().NotBe(recoveryData.RefreshToken);

        // 8. Replay of rotated refresh token triggers breach detection and returns 401
        var replayResponse = await _client.PostAsJsonAsync("/api/v1/auth/refresh-token",
            new RefreshTokenRequest(recoveryData.RefreshToken));
        replayResponse.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }
}
