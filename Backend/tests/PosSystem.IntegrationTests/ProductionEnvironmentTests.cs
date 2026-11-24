using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.IntegrationTests;

public class ProductionEnvironmentTests
{
    [Fact]
    public async Task ExistingAdmin_InProduction_ShouldNotOverwritePasswordOnStartup()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase("ProdPreservePassDb_" + Guid.NewGuid())
            .Options;

        var dummyCurrentUserService = new TestCurrentUserService();
        var dateTimeProvider = new DateTimeProvider();
        var interceptor = new PosSystem.Infrastructure.Persistence.Interceptors.AuditableEntitySaveChangesInterceptor(
            dummyCurrentUserService,
            dateTimeProvider);

        await using var context = new ApplicationDbContext(options, interceptor);
        var hasher = new PasswordHasher();

        // Seed existing admin with a custom password hash
        const string existingCustomPassword = "ExistingCustomPassword@2026";
        var existingAdmin = new AppUser(
            username: "admin_01004799796",
            phoneNumber: "01004799796",
            fullName: "المدير العام",
            passwordHash: hasher.HashPassword(existingCustomPassword),
            role: Roles.Admin);
        await context.AppUsers.AddAsync(existingAdmin);
        await context.SaveChangesAsync();

        // Environment has ADMIN_PASSWORD set to something different
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                { "ADMIN_PHONE_NUMBER", "01004799796" },
                { "ADMIN_PASSWORD", "HostingEnvPassword123" }
            })
            .Build();

        var env = new TestHostEnvironment { EnvironmentName = Environments.Production };

        var initializer = new ApplicationDbContextInitializer(
            context,
            hasher,
            config,
            env,
            NullLogger<ApplicationDbContextInitializer>.Instance);

        // Run startup seeder
        await initializer.SeedAsync();

        // Verify the existing admin password was NOT overwritten on startup in Production
        var adminInDb = await context.AppUsers.FirstAsync(u => u.PhoneNumber == "01004799796");
        hasher.VerifyPassword(adminInDb.PasswordHash, existingCustomPassword).Should().BeTrue("Existing admin password must NEVER be overwritten on startup in Production");
        hasher.VerifyPassword(adminInDb.PasswordHash, "HostingEnvPassword123").Should().BeFalse();
    }

    [Fact]
    public async Task EndToEnd_AdminLogin_WithConfiguredHostingCredentials_SucceedsViaHttp()
    {
        var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("DatabaseProvider", "InMemory");
            builder.UseSetting("DatabaseName", "HttpAdminLoginTestDb_" + Guid.NewGuid());
            builder.UseSetting("ADMIN_PHONE_NUMBER", "01004799796");
            builder.UseSetting("ADMIN_PASSWORD", "AdminSecret2026!");
            builder.UseSetting("Jwt:SecretKey", "AStrongTestSecretKeyWithAtLeast32CharactersForTesting!");
            builder.UseEnvironment("Testing");
        });

        var client = factory.CreateClient();

        using (var scope = factory.Services.CreateScope())
        {
            var ctx = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
            var admin = new AppUser(
                username: "admin_01004799796",
                phoneNumber: "01004799796",
                fullName: "المدير العام",
                passwordHash: hasher.HashPassword("AdminSecret2026!"),
                role: Roles.Admin);
            admin.Activate();
            ctx.AppUsers.Add(admin);
            ctx.SaveChanges();
        }

        var loginPayload = new
        {
            phoneNumber = "01004799796",
            password = "AdminSecret2026!"
        };

        var response = await client.PostAsJsonAsync("/api/v1/auth/login", loginPayload);
        response.StatusCode.Should().Be(HttpStatusCode.OK);

        var content = await response.Content.ReadFromJsonAsync<LoginResponseDto>(new JsonSerializerOptions
        {
            PropertyNameCaseInsensitive = true
        });

        content.Should().NotBeNull();
        content!.Role.Should().Be(Roles.Admin);
        content.PhoneNumber.Should().Be("01004799796");
        content.Token.Should().NotBeNullOrWhiteSpace();
        content.AssignedSections.Should().BeEquivalentTo(Sections.All);
    }

    private class TestHostEnvironment : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Production;
        public string ApplicationName { get; set; } = "PosSystem";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public Microsoft.Extensions.FileProviders.IFileProvider ContentRootFileProvider { get; set; } = null!;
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
