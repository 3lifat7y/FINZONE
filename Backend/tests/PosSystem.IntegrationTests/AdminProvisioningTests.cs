using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Services;

namespace PosSystem.IntegrationTests;

public class AdminProvisioningTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;

    public AdminProvisioningTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    [Fact]
    public async Task SeedAsync_ShouldProvisionInitialAdminAccount_WithPhone01004799796()
    {
        using var scope = _factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

        var admin = await context.AppUsers.FirstOrDefaultAsync(u => u.PhoneNumber == "01004799796");

        admin.Should().NotBeNull();
        admin!.Role.Should().Be(Roles.Admin);
        admin.FullName.Should().Be("المدير العام");
        admin.IsActive.Should().BeTrue();
        hasher.VerifyPassword(admin.PasswordHash, "Admin@123456").Should().BeTrue();
    }

    [Fact]
    public async Task SeedAsync_WhenRunRepeatedly_ShouldBeIdempotent()
    {
        using var scope = _factory.Services.CreateScope();
        var initializer = scope.ServiceProvider.GetRequiredService<ApplicationDbContextInitializer>();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        await initializer.SeedAsync();

        var adminCount = await context.AppUsers.CountAsync(u => u.PhoneNumber == "01004799796");
        adminCount.Should().Be(1);
    }

    [Fact]
    public async Task SeedAsync_InProductionWithoutPhoneNumber_ShouldThrowInvalidOperationException()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase("ProdSeedFailPhoneDb_" + Guid.NewGuid())
            .Options;

        var dummyCurrentUserService = new DummyCurrentUserService();
        var dateTimeProvider = new DateTimeProvider();
        var interceptor = new PosSystem.Infrastructure.Persistence.Interceptors.AuditableEntitySaveChangesInterceptor(
            dummyCurrentUserService,
            dateTimeProvider);

        await using var context = new ApplicationDbContext(options, interceptor);

        var config = new ConfigurationBuilder().Build();
        var env = new TestHostEnvironment { EnvironmentName = Environments.Production };

        var initializer = new ApplicationDbContextInitializer(
            context,
            new PasswordHasher(),
            config,
            env,
            NullLogger<ApplicationDbContextInitializer>.Instance);

        var act = async () => await initializer.SeedAsync();

        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("*Missing required 'ADMIN_PHONE_NUMBER'*");
    }

    [Fact]
    public async Task SeedAsync_InProductionWithoutPassword_ShouldThrowInvalidOperationException()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase("ProdSeedFailDb_" + Guid.NewGuid())
            .Options;

        var dummyCurrentUserService = new DummyCurrentUserService();
        var dateTimeProvider = new DateTimeProvider();
        var interceptor = new PosSystem.Infrastructure.Persistence.Interceptors.AuditableEntitySaveChangesInterceptor(
            dummyCurrentUserService,
            dateTimeProvider);

        await using var context = new ApplicationDbContext(options, interceptor);

        var inMemorySettings = new Dictionary<string, string?>
        {
            { "ADMIN_PHONE_NUMBER", "01004799796" }
        };
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(inMemorySettings)
            .Build();
        var env = new TestHostEnvironment { EnvironmentName = Environments.Production };

        var initializer = new ApplicationDbContextInitializer(
            context,
            new PasswordHasher(),
            config,
            env,
            NullLogger<ApplicationDbContextInitializer>.Instance);

        var act = async () => await initializer.SeedAsync();

        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("*Missing required 'ADMIN_PASSWORD'*");
    }

    private class TestHostEnvironment : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Production;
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
