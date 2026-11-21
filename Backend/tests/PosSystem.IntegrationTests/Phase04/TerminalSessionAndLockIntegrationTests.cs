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

public class TerminalSessionAndLockIntegrationTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;
    private readonly CustomWebApplicationFactory _factory;

    public TerminalSessionAndLockIntegrationTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task TerminalLock_And_Unlock_Flow_EnforcesFencingAndReturns423()
    {
        string phone = "01077778888";
        string password = "Password@123456";
        string pin = "592814";

        // 1. Seed Store Owner User and Membership
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
            var pinService = scope.ServiceProvider.GetRequiredService<IPersonalPinService>();

            var user = await db.AppUsers.IgnoreQueryFilters().FirstOrDefaultAsync(u => u.PhoneNumber == phone);
            if (user == null)
            {
                user = new AppUser("user_" + phone, phone, "Owner Terminal", passwordHasher.HashPassword(password), Roles.User);
                user.Activate();
                db.AppUsers.Add(user);
                await db.SaveChangesAsync();
            }

            var mem = await db.TenantMemberships.IgnoreQueryFilters()
                .FirstOrDefaultAsync(m => m.TenantId == CustomWebApplicationFactory.DefaultTestTenantId && m.UserId == user.Id);
            if (mem == null)
            {
                mem = new TenantMembership(CustomWebApplicationFactory.DefaultTestTenantId, user.Id, StoreRoles.TenantOwner, MembershipStatus.Active);
                var (h, s, p) = pinService.HashPin(pin);
                mem.EnrollPin(h, s, "SHA512", 220000, p);
                db.TenantMemberships.Add(mem);
                await db.SaveChangesAsync();
            }
        }

        // 2. Login to obtain session token
        var loginResponse = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(phone, password));
        loginResponse.StatusCode.Should().Be(HttpStatusCode.OK);

        var loginData = await loginResponse.Content.ReadFromJsonAsync<LoginResponseDto>();
        loginData.Should().NotBeNull();
        loginData!.SessionId.Should().NotBeNull();
        var sessionId = loginData.SessionId!.Value;

        // Verify operational route works when unlocked
        var usersReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/users");
        usersReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", loginData.Token);
        var usersResp = await _client.SendAsync(usersReq);
        usersResp.StatusCode.Should().Be(HttpStatusCode.OK);

        // 3. Lock Terminal
        var lockReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/lock-terminal")
        {
            Content = JsonContent.Create(new LockTerminalRequest(sessionId))
        };
        lockReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", loginData.Token);
        var lockResp = await _client.SendAsync(lockReq);
        lockResp.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // 4. Operational route now returns 423 Locked!
        var lockedReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/users");
        lockedReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", loginData.Token);
        var lockedResp = await _client.SendAsync(lockedReq);
        lockedResp.StatusCode.Should().Be(HttpStatusCode.Locked);

        // 5. Unlock Terminal with wrong PIN returns 400 Bad Request
        var wrongUnlockReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/unlock-terminal")
        {
            Content = JsonContent.Create(new UnlockTerminalRequest(sessionId, "111222"))
        };
        wrongUnlockReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", loginData.Token);
        var wrongUnlockResp = await _client.SendAsync(wrongUnlockReq);
        wrongUnlockResp.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // 6. Unlock Terminal with correct PIN returns 204 NoContent
        var correctUnlockReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/unlock-terminal")
        {
            Content = JsonContent.Create(new UnlockTerminalRequest(sessionId, pin))
        };
        correctUnlockReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", loginData.Token);
        var correctUnlockResp = await _client.SendAsync(correctUnlockReq);
        correctUnlockResp.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // 7. Revoke Session
        var revokeReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/revoke-session")
        {
            Content = JsonContent.Create(new RevokeSessionRequest(sessionId, "Shift ended"))
        };
        revokeReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", loginData.Token);
        var revokeResp = await _client.SendAsync(revokeReq);
        revokeResp.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // 8. Subsequent call returns 401 Unauthorized
        var revokedReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/users");
        revokedReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", loginData.Token);
        var revokedResp = await _client.SendAsync(revokedReq);
        revokedResp.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }
}
