using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.Commands.ChangePassword;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.IntegrationTests;

public class MultiUserAuthEndpointTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;
    private readonly CustomWebApplicationFactory _factory;

    public MultiUserAuthEndpointTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task Login_WithValidPhoneAndPassword_ShouldReturn_200Ok_AndJwtTokenWithSections()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = "01004799796",
            password = "Admin@123456"
        });

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var payload = await response.Content.ReadFromJsonAsync<LoginResponseDto>();

        payload.Should().NotBeNull();
        payload!.Token.Should().NotBeNullOrWhiteSpace();
        payload.Role.Should().Be(Roles.Admin);
        payload.FullName.Should().Be("المدير العام");
        payload.PhoneNumber.Should().Be("01004799796");
        payload.AssignedSections.Should().Contain(Sections.Sales);
        payload.AssignedSections.Should().Contain(Sections.Products);
    }

    [Fact]
    public async Task Login_WithEgyptianFormatVariants_ShouldNormalizeAndSucceed()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = "+201004799796",
            password = "Admin@123456"
        });

        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Theory]
    [InlineData("123")]
    [InlineData("02012345678")]
    [InlineData("not-a-number")]
    public async Task Login_WithMalformedPhone_ShouldReturn_400BadRequest(string malformedPhone)
    {
        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = malformedPhone,
            password = "Admin@123456"
        });

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Login_WithNonExistentPhone_ShouldReturn_401Unauthorized()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = "01199999999",
            password = "Admin@123456"
        });

        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Login_WithInvalidPassword_ShouldReturn_401Unauthorized()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = "01004799796",
            password = "WrongPassword123!"
        });

        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Login_WithDeactivatedUser_ShouldReturn_401Unauthorized()
    {
        // Create deactivated user
        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            var deactivated = new AppUser(
                "deactivated_user",
                "01099887766",
                "مستخدم معطل",
                hasher.HashPassword("Pass@123456"),
                Roles.User);
            deactivated.Deactivate();

            context.AppUsers.Add(deactivated);
            await context.SaveChangesAsync();
        }

        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = "01099887766",
            password = "Pass@123456"
        });

        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task ChangePassword_AndLoginWithNewPassword_ShouldSucceed()
    {
        // 1. Create a distinct test user
        string phone = "01188776655";
        string oldPass = "InitialPass@123";
        string newPass = "NewSecurePass@456";

        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            var user = new AppUser("test_pwd_change", phone, "مستخدم تجريبي", hasher.HashPassword(oldPass), Roles.User);
            context.AppUsers.Add(user);
            await context.SaveChangesAsync();
        }

        // 2. Login with old password
        var loginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = phone,
            password = oldPass
        });
        loginRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var loginPayload = await loginRes.Content.ReadFromJsonAsync<LoginResponseDto>();
        var token = loginPayload!.Token;

        // 3. Change password
        using var changeReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/change-password");
        changeReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        changeReq.Content = JsonContent.Create(new ChangePasswordCommand(oldPass, newPass, newPass));

        var changeRes = await _client.SendAsync(changeReq);
        changeRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // 4. Login with old password should now fail
        var failedLogin = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = phone,
            password = oldPass
        });
        failedLogin.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        // 5. Login with new password should succeed
        var successLogin = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = phone,
            password = newPass
        });
        successLogin.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task UpdatePersonalProfile_CashierCanUpdateOwnNamePhoneAndPassword_ShouldSucceedAndPersist()
    {
        // 1. Create a distinct cashier user
        string phone = "01122334455";
        string pass = "CashierPass@123";
        int cashierId;

        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            var cashier = new AppUser("cashier_profile_test", phone, "كاشير فرع", hasher.HashPassword(pass), Roles.User);
            context.AppUsers.Add(cashier);
            await context.SaveChangesAsync();
            cashierId = cashier.Id;
        }

        // 2. Login as cashier
        var loginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = phone,
            password = pass
        });
        loginRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var loginPayload = await loginRes.Content.ReadFromJsonAsync<LoginResponseDto>();
        var token = loginPayload!.Token;

        // 3. Update personal profile: change name, phone, and password
        string updatedName = "كاشير معدل بالكامل";
        string updatedPhone = "01122334499";
        string updatedPass = "NewSecurePass@999";

        using var updateReq = new HttpRequestMessage(HttpMethod.Put, "/api/v1/auth/profile");
        updateReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        updateReq.Content = JsonContent.Create(new
        {
            fullName = updatedName,
            phoneNumber = updatedPhone,
            newPassword = updatedPass
        });

        var updateRes = await _client.SendAsync(updateReq);
        updateRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var profileDto = await updateRes.Content.ReadFromJsonAsync<UserProfileDto>();
        profileDto.Should().NotBeNull();
        profileDto!.Id.Should().Be(cashierId);
        profileDto.FullName.Should().Be(updatedName);
        profileDto.PhoneNumber.Should().Be(updatedPhone);
        profileDto.Role.Should().Be(Roles.User); // Role must remain User!

        // 4. Verify login with old credentials fails
        var oldLogin = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = phone,
            password = pass
        });
        oldLogin.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        // 5. Verify login with updated credentials succeeds
        var newLogin = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = updatedPhone,
            password = updatedPass
        });
        newLogin.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Cashier_AttemptingAccessToAdminUserManagement_ShouldReturn_403Forbidden()
    {
        // 1. Create a regular cashier user
        string phone = "01144556677";
        string pass = "CashierPass@456";

        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            var cashier = new AppUser("cashier_forbidden_test", phone, "كاشير ممنوع", hasher.HashPassword(pass), Roles.User);
            context.AppUsers.Add(cashier);
            await context.SaveChangesAsync();
        }

        var loginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = phone,
            password = pass
        });
        var loginPayload = await loginRes.Content.ReadFromJsonAsync<LoginResponseDto>();
        var token = loginPayload!.Token;

        // 2. Direct attempt to GET /api/v1/users/1 (Super Admin / General Manager)
        using var getUserReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/users/1");
        getUserReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var getUserRes = await _client.SendAsync(getUserReq);
        getUserRes.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // 3. Direct attempt to PUT /api/v1/users/1
        using var putUserReq = new HttpRequestMessage(HttpMethod.Put, "/api/v1/users/1");
        putUserReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        putUserReq.Content = JsonContent.Create(new
        {
            fullName = "قرصنة المدير",
            phoneNumber = "01004799796"
        });
        var putUserRes = await _client.SendAsync(putUserReq);
        putUserRes.StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task UpdatePersonalProfile_WithDuplicatePhone_ShouldReturn_400BadRequest()
    {
        // User A
        string phoneA = "01166778899";
        string phoneB = "01166778800";
        string pass = "TestPass@123";

        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            context.AppUsers.Add(new AppUser("user_a", phoneA, "مستخدم أ", hasher.HashPassword(pass), Roles.User));
            context.AppUsers.Add(new AppUser("user_b", phoneB, "مستخدم ب", hasher.HashPassword(pass), Roles.User));
            await context.SaveChangesAsync();
        }

        var loginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = phoneA,
            password = pass
        });
        var token = (await loginRes.Content.ReadFromJsonAsync<LoginResponseDto>())!.Token;

        // User A tries to change their phone to User B's phone
        using var updateReq = new HttpRequestMessage(HttpMethod.Put, "/api/v1/auth/profile");
        updateReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        updateReq.Content = JsonContent.Create(new
        {
            fullName = "مستخدم أ المحدث",
            phoneNumber = phoneB
        });

        var updateRes = await _client.SendAsync(updateReq);
        updateRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }
}
