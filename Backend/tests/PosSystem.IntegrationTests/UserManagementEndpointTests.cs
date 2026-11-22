using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Users.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.IntegrationTests;

public class UserManagementEndpointTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;
    private readonly CustomWebApplicationFactory _factory;

    public UserManagementEndpointTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task NonAdminUser_CallingUserManagement_ShouldReturn_403Forbidden()
    {
        // 1. Create a regular cashier user
        string phone = "01155667788";
        string password = "CashierPass@123";

        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            var cashier = new AppUser("cashier_regular", phone, "كاشير عادي", hasher.HashPassword(password), Roles.User);
            context.AppUsers.Add(cashier);
            await context.SaveChangesAsync();
        }

        var token = await GetUserTokenAsync(phone, password);

        // 2. Regular user tries GET /api/v1/users
        using var req = new HttpRequestMessage(HttpMethod.Get, "/api/v1/users");
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var res = await _client.SendAsync(req);

        res.StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task AdminUser_FullUserManagementLifecycle_ShouldSucceed()
    {
        var adminToken = await GetUserTokenAsync("01004799796", "Admin@123456");

        // 1. Get available sections
        using var sectionsReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/users/sections");
        sectionsReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var sectionsRes = await _client.SendAsync(sectionsReq);
        sectionsRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var sections = await sectionsRes.Content.ReadFromJsonAsync<List<SectionMetadataDto>>();
        sections.Should().NotBeNull();
        sections.Should().Contain(s => s.Key == Sections.Sales);

        // 2. Create user with Sales & Products
        string userPhone = "01288991122";
        string initialPass = "UserInitial@123";
        using var createReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/users");
        createReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        createReq.Content = JsonContent.Create(new
        {
            fullName = "سارة كاشير",
            phoneNumber = userPhone,
            password = initialPass,
            assignedSections = new[] { Sections.Sales, Sections.Products }
        });
        var createRes = await _client.SendAsync(createReq);
        createRes.StatusCode.Should().Be(HttpStatusCode.Created);
        var createdUser = await createRes.Content.ReadFromJsonAsync<UserSummaryDto>();
        createdUser.Should().NotBeNull();
        createdUser!.FullName.Should().Be("سارة كاشير");
        createdUser.PhoneNumber.Should().Be(userPhone);
        createdUser.AssignedSections.Should().Contain(new[] { Sections.Sales, Sections.Products });

        int userId = createdUser.Id;

        // 3. Get User By ID
        using var getReq = new HttpRequestMessage(HttpMethod.Get, $"/api/v1/users/{userId}");
        getReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var getRes = await _client.SendAsync(getReq);
        getRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // 4. Update User Profile
        string updatedPhone = "01288991133";
        using var updateReq = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/users/{userId}");
        updateReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        updateReq.Content = JsonContent.Create(new
        {
            fullName = "سارة أحمد محمود",
            phoneNumber = updatedPhone
        });
        var updateRes = await _client.SendAsync(updateReq);
        updateRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // 5. Update Sections (add Inventory)
        using var updateSecReq = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/users/{userId}/sections");
        updateSecReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        updateSecReq.Content = JsonContent.Create(new
        {
            sections = new[] { Sections.Sales, Sections.Products, Sections.Inventory }
        });
        var updateSecRes = await _client.SendAsync(updateSecReq);
        updateSecRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var updatedSecUser = await updateSecRes.Content.ReadFromJsonAsync<UserSummaryDto>();
        updatedSecUser!.AssignedSections.Should().Contain(Sections.Inventory);

        // 6. Reset Password
        string resetPass = "NewResetPass@789";
        using var resetReq = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/users/{userId}/password");
        resetReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        resetReq.Content = JsonContent.Create(new { newPassword = resetPass });
        var resetRes = await _client.SendAsync(resetReq);
        resetRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // Verify login with reset password
        var userToken = await GetUserTokenAsync(updatedPhone, resetPass);
        userToken.Should().NotBeNullOrWhiteSpace();

        // 7. Deactivate User
        using var deactReq = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/users/{userId}/status");
        deactReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        deactReq.Content = JsonContent.Create(new { isActive = false });
        var deactRes = await _client.SendAsync(deactReq);
        deactRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // Verify deactivated user cannot log in
        var failedLogin = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = updatedPhone,
            password = resetPass
        });
        failedLogin.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task AdminUser_AttemptingToDeactivateLastAdmin_ShouldReturn_400BadRequest()
    {
        var adminToken = await GetUserTokenAsync("01004799796", "Admin@123456");

        // Fetch current admin user ID
        using var meReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/auth/me");
        meReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var meRes = await _client.SendAsync(meReq);
        var me = await meRes.Content.ReadFromJsonAsync<UserProfileDto>();

        // Try to deactivate the only active admin
        using var deactReq = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/users/{me!.Id}/status");
        deactReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        deactReq.Content = JsonContent.Create(new { isActive = false });
        var deactRes = await _client.SendAsync(deactReq);

        deactRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task EndToEndWorkflow_FullLifecycle_WorkflowsA_through_E_ShouldSucceed()
    {
        // -------------------------------------------------------------
        // WORKFLOW A: Admin Creates a User with Specific Sections
        // -------------------------------------------------------------
        var adminToken = await GetUserTokenAsync("01004799796", "Admin@123456");

        // 1. Available sections check
        using var secReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/users/sections");
        secReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var secRes = await _client.SendAsync(secReq);
        secRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var sections = await secRes.Content.ReadFromJsonAsync<List<SectionMetadataDto>>();
        sections.Should().NotBeNull();
        sections!.Select(s => s.Key).Should().Contain(new[] { Sections.Sales, Sections.Products, Sections.Customers });

        // 2. Create user with Sales & Products only
        string phone = "01033445566";
        string pass = "Operator@123456";
        using var createReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/users");
        createReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        createReq.Content = JsonContent.Create(new
        {
            fullName = "محمد كاشير ومسؤول منتجات",
            phoneNumber = phone,
            password = pass,
            assignedSections = new[] { Sections.Sales, Sections.Products }
        });
        var createRes = await _client.SendAsync(createReq);
        createRes.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await createRes.Content.ReadFromJsonAsync<UserSummaryDto>();
        created.Should().NotBeNull();
        created!.AssignedSections.Should().BeEquivalentTo(new[] { Sections.Sales, Sections.Products });

        int userId = created.Id;

        // -------------------------------------------------------------
        // WORKFLOW B: Login as New User & Validate Section Access Control
        // -------------------------------------------------------------
        var userToken = await GetUserTokenAsync(phone, pass);
        userToken.Should().NotBeNullOrWhiteSpace();

        // 1. User can access authorized sections (Products)
        using var prodReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/products");
        prodReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", userToken);
        var prodRes = await _client.SendAsync(prodReq);
        prodRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // 2. User CANNOT access unassigned sections (Customers) -> 403 Forbidden
        using var custReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/customers");
        custReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", userToken);
        var custRes = await _client.SendAsync(custReq);
        custRes.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // 3. User CANNOT access unassigned sections (Purchases) -> 403 Forbidden
        using var purReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/purchases");
        purReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", userToken);
        var purRes = await _client.SendAsync(purReq);
        purRes.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // 4. User CANNOT access Admin User Management -> 403 Forbidden
        using var adminUsersReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/users");
        adminUsersReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", userToken);
        var adminUsersRes = await _client.SendAsync(adminUsersReq);
        adminUsersRes.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // -------------------------------------------------------------
        // WORKFLOW C: Edit Permissions (Remove Products, Add Inventory)
        // -------------------------------------------------------------
        using var updateSecReq = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/users/{userId}/sections");
        updateSecReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        updateSecReq.Content = JsonContent.Create(new
        {
            sections = new[] { Sections.Sales, Sections.Inventory }
        });
        var updateSecRes = await _client.SendAsync(updateSecReq);
        updateSecRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // User gets refreshed token reflecting updated permissions
        var updatedUserToken = await GetUserTokenAsync(phone, pass);

        // 1. Newly assigned section (Inventory) is now ACCESSIBLE
        using var invReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/inventory");
        invReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", updatedUserToken);
        var invRes = await _client.SendAsync(invReq);
        invRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // 2. Previously allowed section that was revoked (Products) is now FORBIDDEN
        using var revokedProdReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/products");
        revokedProdReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", updatedUserToken);
        var revokedProdRes = await _client.SendAsync(revokedProdReq);
        revokedProdRes.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // -------------------------------------------------------------
        // WORKFLOW D: Deactivate & Reactivate
        // -------------------------------------------------------------
        // 1. Admin deactivates user
        using var deactReq = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/users/{userId}/status");
        deactReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        deactReq.Content = JsonContent.Create(new { isActive = false });
        var deactRes = await _client.SendAsync(deactReq);
        deactRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // 2. Deactivated user cannot authenticate
        var blockedLogin = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = phone,
            password = pass
        });
        blockedLogin.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        // 3. Admin reactivates user
        using var reactReq = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/users/{userId}/status");
        reactReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        reactReq.Content = JsonContent.Create(new { isActive = true });
        var reactRes = await _client.SendAsync(reactReq);
        reactRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // 4. Reactivated user logs in successfully again with permissions preserved
        var reactivatedToken = await GetUserTokenAsync(phone, pass);
        reactivatedToken.Should().NotBeNullOrWhiteSpace();

        using var checkInvReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/inventory");
        checkInvReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", reactivatedToken);
        var checkInvRes = await _client.SendAsync(checkInvReq);
        checkInvRes.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task AdminUser_UpdateUserWithAllFields_ShouldSucceed()
    {
        var adminToken = await GetUserTokenAsync("01004799796", "Admin@123456");

        // 1. Create a user
        string initialPhone = "01099887766";
        string initialPass = "OldPass@12345";
        using var createReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/users");
        createReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        createReq.Content = JsonContent.Create(new
        {
            fullName = "حساب تجريبي للتعديل الشامل",
            phoneNumber = initialPhone,
            password = initialPass,
            assignedSections = new[] { Sections.Sales }
        });
        var createRes = await _client.SendAsync(createReq);
        createRes.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await createRes.Content.ReadFromJsonAsync<UserSummaryDto>();
        int userId = created!.Id;

        // 2. Edit full profile, phone, new password, sections, and active state
        string newPhone = "01099887755";
        string newPass = "NewStrongPass@999";
        using var updateReq = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/users/{userId}");
        updateReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        updateReq.Content = JsonContent.Create(new
        {
            fullName = "حساب معدل بالكامل",
            phoneNumber = newPhone,
            newPassword = newPass,
            assignedSections = new[] { Sections.Sales, Sections.Customers, Sections.Inventory },
            isActive = true
        });
        var updateRes = await _client.SendAsync(updateReq);
        updateRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var updated = await updateRes.Content.ReadFromJsonAsync<UserSummaryDto>();
        updated!.FullName.Should().Be("حساب معدل بالكامل");
        updated.PhoneNumber.Should().Be(newPhone);
        updated.AssignedSections.Should().Contain(new[] { Sections.Sales, Sections.Customers, Sections.Inventory });

        // 3. Old phone must NOT authenticate
        var oldLogin = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = initialPhone,
            password = initialPass
        });
        oldLogin.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        // 4. New phone must authenticate with new password
        var newToken = await GetUserTokenAsync(newPhone, newPass);
        newToken.Should().NotBeNullOrWhiteSpace();
    }

    [Fact]
    public async Task AdminUser_UpdateUser_DuplicatePhoneNumber_ShouldReturn_400BadRequest()
    {
        var adminToken = await GetUserTokenAsync("01004799796", "Admin@123456");

        // 1. Create User 1
        using var c1 = new HttpRequestMessage(HttpMethod.Post, "/api/v1/users");
        c1.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        c1.Content = JsonContent.Create(new
        {
            fullName = "المستخدم الأول",
            phoneNumber = "01011223344",
            password = "Pass1@123456",
            assignedSections = new[] { Sections.Sales }
        });
        var r1 = await _client.SendAsync(c1);
        r1.StatusCode.Should().Be(HttpStatusCode.Created);

        // 2. Create User 2
        using var c2 = new HttpRequestMessage(HttpMethod.Post, "/api/v1/users");
        c2.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        c2.Content = JsonContent.Create(new
        {
            fullName = "المستخدم الثاني",
            phoneNumber = "01055667788",
            password = "Pass2@123456",
            assignedSections = new[] { Sections.Sales }
        });
        var r2 = await _client.SendAsync(c2);
        r2.StatusCode.Should().Be(HttpStatusCode.Created);
        var u2 = await r2.Content.ReadFromJsonAsync<UserSummaryDto>();

        // 3. Try to update User 2 to User 1's phone number
        using var dupReq = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/users/{u2!.Id}");
        dupReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        dupReq.Content = JsonContent.Create(new
        {
            fullName = "المستخدم الثاني المحدث",
            phoneNumber = "01011223344"
        });
        var dupRes = await _client.SendAsync(dupReq);
        dupRes.StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task AdminUser_UpdateUser_PreservingPasswordWhenEmpty_ShouldKeepExistingPassword()
    {
        var adminToken = await GetUserTokenAsync("01004799796", "Admin@123456");

        string phone = "01077889900";
        string initialPass = "PreservedPass@123";
        using var c = new HttpRequestMessage(HttpMethod.Post, "/api/v1/users");
        c.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        c.Content = JsonContent.Create(new
        {
            fullName = "مستخدم حفظ كلمة المرور",
            phoneNumber = phone,
            password = initialPass,
            assignedSections = new[] { Sections.Sales }
        });
        var r = await _client.SendAsync(c);
        r.StatusCode.Should().Be(HttpStatusCode.Created);
        var user = await r.Content.ReadFromJsonAsync<UserSummaryDto>();

        // Update name and phone only, leaving password empty/null
        string changedPhone = "01077889911";
        using var updateReq = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/users/{user!.Id}");
        updateReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        updateReq.Content = JsonContent.Create(new
        {
            fullName = "مستخدم حفظ كلمة المرور بعد التعديل",
            phoneNumber = changedPhone,
            newPassword = ""
        });
        var updateRes = await _client.SendAsync(updateReq);
        updateRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // Verify login works with the existing initial password and new phone
        var token = await GetUserTokenAsync(changedPhone, initialPass);
        token.Should().NotBeNullOrWhiteSpace();
    }

    [Fact]
    public async Task SuperAdmin_NameEditing_ShouldUpdateNameAcrossSystem_WhilePreservingIdRoleAndPrivileges()
    {
        var adminToken = await GetUserTokenAsync("01004799796", "Admin@123456");

        // 1. Get current Super Admin profile
        using var meReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/auth/me");
        meReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var meRes = await _client.SendAsync(meReq);
        meRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var currentAdmin = await meRes.Content.ReadFromJsonAsync<UserProfileDto>();
        currentAdmin.Should().NotBeNull();
        int superAdminId = currentAdmin!.Id;
        string originalPhone = currentAdmin.PhoneNumber;

        // 2. Edit Super Admin Full Name
        string newAdminName = "أحمد محمود (المدير العام)";
        using var editAdminReq = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/users/{superAdminId}");
        editAdminReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        editAdminReq.Content = JsonContent.Create(new
        {
            fullName = newAdminName,
            phoneNumber = originalPhone
        });
        var editAdminRes = await _client.SendAsync(editAdminReq);
        editAdminRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var editedSummary = await editAdminRes.Content.ReadFromJsonAsync<UserSummaryDto>();
        editedSummary!.Id.Should().Be(superAdminId);
        editedSummary.FullName.Should().Be(newAdminName);
        editedSummary.Role.Should().Be(Roles.Admin);
        editedSummary.IsActive.Should().BeTrue();

        // 3. Verify updated name in /api/v1/auth/me
        using var meCheckReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/auth/me");
        meCheckReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var meCheckRes = await _client.SendAsync(meCheckReq);
        var freshProfile = await meCheckRes.Content.ReadFromJsonAsync<UserProfileDto>();
        freshProfile!.FullName.Should().Be(newAdminName);
        freshProfile.Id.Should().Be(superAdminId);
        freshProfile.Role.Should().Be(Roles.Admin);

        // 4. Verify login still works with original phone and password
        var reLoginToken = await GetUserTokenAsync(originalPhone, "Admin@123456");
        reLoginToken.Should().NotBeNullOrWhiteSpace();

        // 5. Verify cannot deactivate Super Admin account
        using var deactReq = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/users/{superAdminId}/status");
        deactReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        deactReq.Content = JsonContent.Create(new { isActive = false });
        var deactRes = await _client.SendAsync(deactReq);
        deactRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task OrdinaryUser_AttemptingToModifySuperAdmin_ShouldReturn_403Forbidden()
    {
        var adminToken = await GetUserTokenAsync("01004799796", "Admin@123456");

        // 1. Create a regular cashier user
        string cashierPhone = "01199881122";
        string cashierPass = "CashierPass@123";
        using var createReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/users");
        createReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        createReq.Content = JsonContent.Create(new
        {
            fullName = "كاشير فرعي غير مصرح",
            phoneNumber = cashierPhone,
            password = cashierPass,
            assignedSections = new[] { Sections.Sales }
        });
        var createRes = await _client.SendAsync(createReq);
        createRes.StatusCode.Should().Be(HttpStatusCode.Created);

        // 2. Login as the cashier
        var cashierToken = await GetUserTokenAsync(cashierPhone, cashierPass);

        // 3. Cashier attempts to modify Super Admin (User ID 1)
        using var hackReq = new HttpRequestMessage(HttpMethod.Put, "/api/v1/users/1");
        hackReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", cashierToken);
        hackReq.Content = JsonContent.Create(new
        {
            fullName = "محاولة تغيير اسم المدير",
            phoneNumber = "01199881122"
        });
        var hackRes = await _client.SendAsync(hackReq);
        hackRes.StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task AdminUser_DeleteUser_ShouldSoftDelete_RevokeActiveToken_AndBlockSubsequentLogin()
    {
        var adminToken = await GetUserTokenAsync("01004799796", "Admin@123456");

        // 1. Create a user to delete
        string userPhone = "01155443322";
        string userPass = "TargetPass@123";
        using var createReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/users");
        createReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        createReq.Content = JsonContent.Create(new
        {
            fullName = "مشغل مراد حذفه",
            phoneNumber = userPhone,
            password = userPass,
            assignedSections = new[] { Sections.Sales }
        });
        var createRes = await _client.SendAsync(createReq);
        createRes.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await createRes.Content.ReadFromJsonAsync<UserSummaryDto>();

        // 2. Generate an active token for this user BEFORE deletion
        var userActiveToken = await GetUserTokenAsync(userPhone, userPass);

        // 3. User can currently make authenticated requests
        using var testReqBefore = new HttpRequestMessage(HttpMethod.Get, "/api/v1/pos/invoices/today");
        testReqBefore.Headers.Authorization = new AuthenticationHeaderValue("Bearer", userActiveToken);
        var testResBefore = await _client.SendAsync(testReqBefore);
        testResBefore.StatusCode.Should().Be(HttpStatusCode.OK);

        // 4. Admin performs soft deletion via DELETE /api/v1/users/{id}
        using var deleteReq = new HttpRequestMessage(HttpMethod.Delete, $"/api/v1/users/{created!.Id}");
        deleteReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var deleteRes = await _client.SendAsync(deleteReq);
        deleteRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // 5. Subsequent request with the previously active token is immediately rejected (revoked)
        using var testReqAfter = new HttpRequestMessage(HttpMethod.Get, "/api/v1/pos/invoices/today");
        testReqAfter.Headers.Authorization = new AuthenticationHeaderValue("Bearer", userActiveToken);
        var testResAfter = await _client.SendAsync(testReqAfter);
        testResAfter.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        // 6. Attempt to log in again is rejected with 401 Unauthorized
        var loginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            phoneNumber = userPhone,
            password = userPass
        });
        loginRes.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        // 7. Verify user is removed from active users list
        using var listReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/users");
        listReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var listRes = await _client.SendAsync(listReq);
        var userList = await listRes.Content.ReadFromJsonAsync<UserListResponseDto>();
        userList!.Items.Should().NotContain(u => u.Id == created.Id);
    }

    [Fact]
    public async Task AdminUser_AttemptingToDeleteSelf_ShouldReturn_400BadRequest()
    {
        var adminToken = await GetUserTokenAsync("01004799796", "Admin@123456");

        // Admin User ID 1 attempts to delete User ID 1
        using var deleteReq = new HttpRequestMessage(HttpMethod.Delete, "/api/v1/users/1");
        deleteReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var deleteRes = await _client.SendAsync(deleteReq);
        deleteRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        var problem = await deleteRes.Content.ReadFromJsonAsync<Microsoft.AspNetCore.Mvc.ProblemDetails>();
        problem!.Detail.Should().Contain("لا يمكنك حذف حسابك الشخصي");
    }

    [Fact]
    public async Task AdminUser_AttemptingToDeleteLastAdmin_ShouldReturn_400BadRequest()
    {
        using var scope = _factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        // Ensure seed admin (ID 1) is active and not deleted
        var admin = await context.AppUsers.IgnoreQueryFilters().FirstAsync(u => u.Id == 1);
        admin.Activate();
        admin.IsDeleted = false;

        // Ensure no other active admins exist
        var otherAdmins = await context.AppUsers.Where(u => u.Id != 1 && u.Role == Roles.Admin).ToListAsync();
        foreach (var oa in otherAdmins)
        {
            oa.Deactivate();
        }
        await context.SaveChangesAsync();

        // External actor (ID 9999) attempts to delete the last active admin
        var stubService = new StubCurrentUserService(9999);
        var handler = new PosSystem.Application.Features.Users.Commands.DeleteUser.DeleteUserCommandHandler(context, stubService);

        var act = () => handler.Handle(new PosSystem.Application.Features.Users.Commands.DeleteUser.DeleteUserCommand(1), CancellationToken.None);
        await act.Should().ThrowAsync<PosSystem.Domain.Exceptions.BusinessRuleValidationException>()
            .WithMessage("*لا يمكن حذف المشرف العام الأخير النشط*");
    }

    private class StubCurrentUserService : ICurrentUserService
    {
        public StubCurrentUserService(int userId) => UserId = userId;
        public int? UserId { get; }
        public string? Username => "testadmin";
        public string? Role => Roles.Admin;
        public Guid? TenantId => null;
        public Guid? SessionId => null;
        public Guid? MembershipId => null;
        public bool IsAuthenticated => true;
    }

    [Fact]
    public async Task RegularUser_WithProductsPermission_CanLoadCategoriesAndSuppliersLookup()
    {
        var adminToken = await GetUserTokenAsync("01004799796", "Admin@123456");

        // Create user with ONLY Products section
        string prodUserPhone = "01033441122";
        string prodUserPass = "ProductsOnly@123";
        using var createReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/users");
        createReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        createReq.Content = JsonContent.Create(new
        {
            fullName = "مسؤول كتالوج المنتجات",
            phoneNumber = prodUserPhone,
            password = prodUserPass,
            assignedSections = new[] { Sections.Products }
        });
        var createRes = await _client.SendAsync(createReq);
        createRes.StatusCode.Should().Be(HttpStatusCode.Created);

        var token = await GetUserTokenAsync(prodUserPhone, prodUserPass);

        // 1. Should successfully load categories lookup
        using var catLookupReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/categories/lookup");
        catLookupReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var catLookupRes = await _client.SendAsync(catLookupReq);
        catLookupRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // 2. Should successfully load suppliers lookup
        using var supLookupReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/suppliers/lookup");
        supLookupReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var supLookupRes = await _client.SendAsync(supLookupReq);
        supLookupRes.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task RegularUser_WithInventoryPermission_CanLoadCategoriesAndSuppliersLookup()
    {
        var adminToken = await GetUserTokenAsync("01004799796", "Admin@123456");

        // Create user with ONLY Inventory section
        string invUserPhone = "01044552233";
        string invUserPass = "InventoryOnly@123";
        using var createReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/users");
        createReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        createReq.Content = JsonContent.Create(new
        {
            fullName = "مراقب المخزون",
            phoneNumber = invUserPhone,
            password = invUserPass,
            assignedSections = new[] { Sections.Inventory }
        });
        var createRes = await _client.SendAsync(createReq);
        createRes.StatusCode.Should().Be(HttpStatusCode.Created);

        var token = await GetUserTokenAsync(invUserPhone, invUserPass);

        // 1. Should successfully load categories lookup
        using var catLookupReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/categories/lookup");
        catLookupReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var catLookupRes = await _client.SendAsync(catLookupReq);
        catLookupRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // 2. Should successfully load suppliers lookup
        using var supLookupReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/suppliers/lookup");
        supLookupReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var supLookupRes = await _client.SendAsync(supLookupReq);
        supLookupRes.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task RegularUser_WithPurchasesPermission_CanLoadProductsAndSuppliersLookup()
    {
        var adminToken = await GetUserTokenAsync("01004799796", "Admin@123456");

        // Create user with ONLY Purchases section
        string purUserPhone = "01066773344";
        string purUserPass = "PurchasesOnly@123";
        using var createReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/users");
        createReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        createReq.Content = JsonContent.Create(new
        {
            fullName = "مسؤول المشتريات والتوريد",
            phoneNumber = purUserPhone,
            password = purUserPass,
            assignedSections = new[] { Sections.Purchases }
        });
        var createRes = await _client.SendAsync(createReq);
        createRes.StatusCode.Should().Be(HttpStatusCode.Created);

        var token = await GetUserTokenAsync(purUserPhone, purUserPass);

        // 1. Should successfully load products query for adding items to purchase invoices
        using var prodReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/products");
        prodReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var prodRes = await _client.SendAsync(prodReq);
        prodRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // 2. Should successfully load suppliers lookup
        using var supLookupReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/suppliers/lookup");
        supLookupReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var supLookupRes = await _client.SendAsync(supLookupReq);
        supLookupRes.StatusCode.Should().Be(HttpStatusCode.OK);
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
