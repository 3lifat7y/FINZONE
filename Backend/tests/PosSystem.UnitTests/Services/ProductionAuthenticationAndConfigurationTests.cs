using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.IdentityModel.Tokens;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.Commands.Login;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Services;

/// <summary>
/// Unit tests verifying configuration binding, phone normalization,
/// password hashing, Super Admin provisioning & safe synchronization,
/// and JWT token generation.
/// </summary>
public class ProductionAuthenticationAndConfigurationTests
{
    [Fact]
    public void ConfigurationBinding_ShouldReadExactFourEnvironmentVariables()
    {
        // Simulate the exact four environment variables present in RunASP.NET hosting
        var envVars = new Dictionary<string, string?>
        {
            { "ADMIN_PHONE_NUMBER", "01004799796" },
            { "ADMIN_PASSWORD", "SuperSecretAdminPass2026!" },
            { "ConnectionStrings:DefaultConnection", "Server=tcp:sqlserver.runasp.net;Database=FinzoneProd;User Id=sa;Password=secret;" },
            { "Jwt:SecretKey", "ThisIsAStrongProductionSecretKeyForFinzonePos2026!#" }
        };

        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(envVars)
            .Build();

        // 1. ADMIN_PHONE_NUMBER
        configuration["ADMIN_PHONE_NUMBER"].Should().Be("01004799796");

        // 2. ADMIN_PASSWORD
        configuration["ADMIN_PASSWORD"].Should().Be("SuperSecretAdminPass2026!");

        // 3. ConnectionStrings__DefaultConnection -> ConnectionStrings:DefaultConnection
        configuration.GetConnectionString("DefaultConnection").Should().Be("Server=tcp:sqlserver.runasp.net;Database=FinzoneProd;User Id=sa;Password=secret;");

        // 4. Jwt__SecretKey -> Jwt:SecretKey
        configuration["Jwt:SecretKey"].Should().Be("ThisIsAStrongProductionSecretKeyForFinzonePos2026!#");

        // Verify AdminConfiguration wrapper reads the exact variables
        var adminConfig = new AdminConfiguration(configuration);
        adminConfig.AdminPhoneNumber.Should().Be("01004799796");
        adminConfig.AdminPassword.Should().Be("SuperSecretAdminPass2026!");
    }

    [Theory]
    [InlineData("01004799796", "01004799796")]
    [InlineData("+201004799796", "01004799796")]
    [InlineData("00201004799796", "01004799796")]
    [InlineData("201004799796", "01004799796")]
    [InlineData("011 2345 6789", "01123456789")]
    [InlineData("+20 (12) 3456-7890", "01234567890")]
    [InlineData("01555555555", "01555555555")]
    public void NormalizePhoneNumber_ShouldPreserveLeadingZeroAndFormatEgyptianNumbers(string input, string expected)
    {
        var normalized = AppUser.NormalizePhoneNumber(input);
        normalized.Should().Be(expected);
        normalized.Should().StartWith("0", "Egyptian mobile numbers must preserve the leading zero");
        normalized.Length.Should().Be(11, "Egyptian mobile numbers consist of 11 digits");
    }

    [Fact]
    public void PasswordHasher_ShouldHashAndVerifySuccessfully()
    {
        var hasher = new PasswordHasher();
        const string password = "TestPassword@2026";

        var hash = hasher.HashPassword(password);

        hash.Should().NotBeNullOrWhiteSpace();
        hash.Should().NotBe(password, "Passwords must be cryptographically hashed");
        hasher.VerifyPassword(hash, password).Should().BeTrue();
        hasher.VerifyPassword(hash, "WrongPassword").Should().BeFalse();
    }

    [Fact]
    public async Task LoginCommandHandler_WhenAdminPasswordOutOfSync_ShouldSafelySynchronizeOnMatchingConfiguredCredentials()
    {
        var dbName = "SyncAdminTestDb_" + Guid.NewGuid();
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(dbName)
            .Options;

        var dummyCurrentUserService = new TestCurrentUserService();
        var dateTimeProvider = new DateTimeProvider();
        var interceptor = new PosSystem.Infrastructure.Persistence.Interceptors.AuditableEntitySaveChangesInterceptor(
            dummyCurrentUserService,
            dateTimeProvider);

        await using var context = new ApplicationDbContext(options, interceptor);

        var hasher = new PasswordHasher();
        var jwtConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                { "Jwt:SecretKey", "TestSecretKeyLongEnoughForHmacSha256Algorithm2026!" }
            })
            .Build();
        var jwtService = new JwtTokenService(jwtConfig, dateTimeProvider);

        // Seed an existing Admin with an OLD/MISMATCHED password hash
        var oldPasswordHash = hasher.HashPassword("OldOutdatedPassword123");
        var adminUser = new AppUser(
            username: "admin_01004799796",
            phoneNumber: "01004799796",
            fullName: "المدير العام",
            passwordHash: oldPasswordHash,
            role: Roles.Admin);
        await context.AppUsers.AddAsync(adminUser);
        await context.SaveChangesAsync();

        // Config has the NEW hosting credentials
        var hostingAdminConfig = new TestAdminConfiguration("01004799796", "NewHostingPassword123!");

        var handler = new LoginCommandHandler(
            context,
            hasher,
            jwtService,
            hostingAdminConfig,
            NullLogger<LoginCommandHandler>.Instance);

        // Attempt login with the new hosting credentials
        var response = await handler.Handle(
            new LoginCommand("01004799796", "NewHostingPassword123!"),
            CancellationToken.None);

        response.Should().NotBeNull();
        response.PhoneNumber.Should().Be("01004799796");
        response.Role.Should().Be(Roles.Admin);
        response.Token.Should().NotBeNullOrWhiteSpace();
        response.AssignedSections.Should().BeEquivalentTo(Sections.All);

        // Verify the database hash was synchronized safely
        var updatedAdmin = await context.AppUsers.FirstAsync(u => u.PhoneNumber == "01004799796");
        hasher.VerifyPassword(updatedAdmin.PasswordHash, "NewHostingPassword123!").Should().BeTrue();
    }

    [Fact]
    public async Task LoginCommandHandler_WhenAdminPasswordWrong_ShouldFailWithUnauthorized()
    {
        var dbName = "WrongPassAdminTestDb_" + Guid.NewGuid();
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(dbName)
            .Options;

        var dummyCurrentUserService = new TestCurrentUserService();
        var dateTimeProvider = new DateTimeProvider();
        var interceptor = new PosSystem.Infrastructure.Persistence.Interceptors.AuditableEntitySaveChangesInterceptor(
            dummyCurrentUserService,
            dateTimeProvider);

        await using var context = new ApplicationDbContext(options, interceptor);

        var hasher = new PasswordHasher();
        var jwtConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                { "Jwt:SecretKey", "TestSecretKeyLongEnoughForHmacSha256Algorithm2026!" }
            })
            .Build();
        var jwtService = new JwtTokenService(jwtConfig, dateTimeProvider);

        var adminUser = new AppUser(
            username: "admin_01004799796",
            phoneNumber: "01004799796",
            fullName: "المدير العام",
            passwordHash: hasher.HashPassword("CorrectPassword123"),
            role: Roles.Admin);
        await context.AppUsers.AddAsync(adminUser);
        await context.SaveChangesAsync();

        var hostingAdminConfig = new TestAdminConfiguration("01004799796", "CorrectPassword123");

        var handler = new LoginCommandHandler(
            context,
            hasher,
            jwtService,
            hostingAdminConfig,
            NullLogger<LoginCommandHandler>.Instance);

        var act = async () => await handler.Handle(
            new LoginCommand("01004799796", "WrongPassword!"),
            CancellationToken.None);

        await act.Should().ThrowAsync<UnauthorizedAccessException>()
            .WithMessage("*رقم الهاتف أو كلمة المرور غير صحيحة.*");
    }

    [Fact]
    public async Task LoginCommandHandler_WhenExistingNonAdminLogsIn_ShouldWorkNormallyWithoutTouchingAdminConfig()
    {
        var dbName = "CashierTestDb_" + Guid.NewGuid();
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(dbName)
            .Options;

        var dummyCurrentUserService = new TestCurrentUserService();
        var dateTimeProvider = new DateTimeProvider();
        var interceptor = new PosSystem.Infrastructure.Persistence.Interceptors.AuditableEntitySaveChangesInterceptor(
            dummyCurrentUserService,
            dateTimeProvider);

        await using var context = new ApplicationDbContext(options, interceptor);

        var hasher = new PasswordHasher();
        var jwtConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                { "Jwt:SecretKey", "TestSecretKeyLongEnoughForHmacSha256Algorithm2026!" }
            })
            .Build();
        var jwtService = new JwtTokenService(jwtConfig, dateTimeProvider);

        var cashier = new AppUser(
            username: "cashier_01111111111",
            phoneNumber: "01111111111",
            fullName: "الكاشير",
            passwordHash: hasher.HashPassword("Cashier@123"),
            role: Roles.User);
        await context.AppUsers.AddAsync(cashier);
        await context.SaveChangesAsync();

        cashier.SectionPermissions.Add(new UserSectionPermission(cashier.Id, Sections.Sales, DateTime.UtcNow));
        await context.SaveChangesAsync();

        var hostingAdminConfig = new TestAdminConfiguration("01004799796", "AdminPassword123");

        var handler = new LoginCommandHandler(
            context,
            hasher,
            jwtService,
            hostingAdminConfig,
            NullLogger<LoginCommandHandler>.Instance);

        var response = await handler.Handle(
            new LoginCommand("01111111111", "Cashier@123"),
            CancellationToken.None);

        response.Should().NotBeNull();
        response.PhoneNumber.Should().Be("01111111111");
        response.Role.Should().Be(Roles.User);
        response.AssignedSections.Should().ContainSingle(s => s == Sections.Sales);
    }

    [Fact]
    public void JwtTokenService_ShouldGenerateValidTokenWithAdminClaimsAndSignature()
    {
        const string secretKey = "ThisIsAStrongProductionSecretKeyForFinzonePos2026!#";
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                { "Jwt:SecretKey", secretKey },
                { "Jwt:Issuer", "PosSystem.Api" },
                { "Jwt:Audience", "PosSystem.Client" },
                { "Jwt:ExpiryHours", "8" }
            })
            .Build();

        var dateTimeProvider = new DateTimeProvider();
        var jwtService = new JwtTokenService(config, dateTimeProvider);

        var admin = new AppUser(
            username: "admin_01004799796",
            phoneNumber: "01004799796",
            fullName: "المدير العام",
            passwordHash: "dummyHash",
            role: Roles.Admin);

        var (token, expiresAtUtc) = jwtService.GenerateToken(admin);

        token.Should().NotBeNullOrWhiteSpace();
        expiresAtUtc.Should().BeAfter(dateTimeProvider.UtcNow);

        // Validate the generated token using JwtSecurityTokenHandler
        var tokenHandler = new JwtSecurityTokenHandler();
        var validationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = "PosSystem.Api",
            ValidateAudience = true,
            ValidAudience = "PosSystem.Client",
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secretKey)),
            ClockSkew = TimeSpan.Zero
        };

        var principal = tokenHandler.ValidateToken(token, validationParameters, out var validatedToken);
        principal.Should().NotBeNull();
        principal.FindFirst(ClaimTypes.Role)?.Value.Should().Be(Roles.Admin);
        principal.FindFirst(ClaimTypes.MobilePhone)?.Value.Should().Be("01004799796");
        principal.FindAll("section").Select(c => c.Value).Should().BeEquivalentTo(Sections.All);
    }

    private class TestAdminConfiguration : IAdminConfiguration
    {
        public string? AdminPhoneNumber { get; }
        public string? AdminPassword { get; }

        public TestAdminConfiguration(string? phone, string? password)
        {
            AdminPhoneNumber = phone;
            AdminPassword = password;
        }
    }

    private class TestCurrentUserService : ICurrentUserService
    {
        public int? UserId => 1;
        public string? Username => "admin";
        public string? Role => Roles.Admin;
        public Guid? TenantId => null;
        public Guid? SessionId => null;
        public Guid? MembershipId => null;
        public bool IsAuthenticated => true;
    }
}
