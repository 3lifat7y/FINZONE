using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.IntegrationTests;

/// <summary>
/// Verifies that ApplicationDbContextInitializer does NOT provision any default admin accounts,
/// credentials, tenants, or PINs, preserving a pristine fresh-install state with zero users.
/// </summary>
public class AdminProvisioningTests
{
    private static ApplicationDbContext CreateCleanContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(dbName)
            .Options;

        var dummyCurrentUserService = new DummyCurrentUserService();
        var dateTimeProvider = new DateTimeProvider();
        var interceptor = new PosSystem.Infrastructure.Persistence.Interceptors.AuditableEntitySaveChangesInterceptor(
            dummyCurrentUserService,
            dateTimeProvider);

        return new ApplicationDbContext(options, interceptor);
    }

    [Fact]
    public async Task SeedAsync_ShouldNeverProvisionDefaultUsers_AndPreserveZeroUserCount()
    {
        await using var context = CreateCleanContext("CleanSeedZeroUsers_" + Guid.NewGuid());
        var config = new ConfigurationBuilder().Build();
        var env = new TestHostEnvironment { EnvironmentName = Environments.Development };

        var initializer = new ApplicationDbContextInitializer(
            context,
            new PasswordHasher(),
            config,
            env,
            NullLogger<ApplicationDbContextInitializer>.Instance);

        await initializer.SeedAsync();

        var userCount = await context.AppUsers.CountAsync();
        userCount.Should().Be(0, "A fresh installation must start with zero registered users");
    }

    [Fact]
    public async Task SeedAsync_ShouldNeverCreateTenantsOrMemberships()
    {
        await using var context = CreateCleanContext("CleanSeedZeroTenants_" + Guid.NewGuid());
        var config = new ConfigurationBuilder().Build();
        var env = new TestHostEnvironment { EnvironmentName = Environments.Development };

        var initializer = new ApplicationDbContextInitializer(
            context,
            new PasswordHasher(),
            config,
            env,
            NullLogger<ApplicationDbContextInitializer>.Instance);

        await initializer.SeedAsync();

        var tenantCount = await context.Tenants.CountAsync();
        var membershipCount = await context.TenantMemberships.CountAsync();
        tenantCount.Should().Be(0, "A fresh installation must start with zero tenants");
        membershipCount.Should().Be(0, "A fresh installation must start with zero tenant memberships");
    }

    [Fact]
    public async Task SeedAsync_ShouldNeverSeedSystemAuthSettingsOrCredentials()
    {
        await using var context = CreateCleanContext("CleanSeedZeroCredentials_" + Guid.NewGuid());
        var config = new ConfigurationBuilder().Build();
        var env = new TestHostEnvironment { EnvironmentName = Environments.Development };

        var initializer = new ApplicationDbContextInitializer(
            context,
            new PasswordHasher(),
            config,
            env,
            NullLogger<ApplicationDbContextInitializer>.Instance);

        await initializer.SeedAsync();

        var authSettingsCount = await context.SystemAuthSettings.CountAsync();
        authSettingsCount.Should().Be(0, "A fresh installation must start with zero system PIN or credential records");
    }

    [Fact]
    public async Task SeedAsync_WhenRunRepeatedly_ShouldBeIdempotentWithoutCreatingUsers()
    {
        await using var context = CreateCleanContext("CleanSeedIdempotent_" + Guid.NewGuid());
        var config = new ConfigurationBuilder().Build();
        var env = new TestHostEnvironment { EnvironmentName = Environments.Production };

        var initializer = new ApplicationDbContextInitializer(
            context,
            new PasswordHasher(),
            config,
            env,
            NullLogger<ApplicationDbContextInitializer>.Instance);

        await initializer.SeedAsync();
        await initializer.SeedAsync();

        var userCount = await context.AppUsers.CountAsync();
        userCount.Should().Be(0);

        var planCount = await context.SubscriptionPlans.CountAsync();
        planCount.Should().Be(3, "Subscription plans should be seeded once and remain idempotent");

        var industryCount = await context.Industries.CountAsync();
        industryCount.Should().Be(6, "Industry catalog should be seeded once and remain idempotent");
    }

    private class TestHostEnvironment : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Development;
        public string ApplicationName { get; set; } = "PosSystem";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public Microsoft.Extensions.FileProviders.IFileProvider ContentRootFileProvider { get; set; } = null!;
    }

    private class DummyCurrentUserService : ICurrentUserService
    {
        public int? UserId => null;
        public string? Username => null;
        public string? Role => null;
        public Guid? TenantId => null;
        public Guid? SessionId => null;
        public Guid? MembershipId => null;
        public bool IsAuthenticated => false;
    }
}
