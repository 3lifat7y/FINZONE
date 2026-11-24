using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.IntegrationTests;

public class CustomWebApplicationFactory : WebApplicationFactory<Program>
{
    private readonly string _databaseName = "TestDb_" + Guid.NewGuid();
    public static readonly Guid DefaultTestTenantId = Guid.Parse("11111111-1111-1111-1111-111111111111");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("DatabaseProvider", "InMemory");
        builder.UseSetting("DatabaseName", _databaseName);
        builder.UseSetting("Tenancy:DefaultTenantId", DefaultTestTenantId.ToString());
        builder.UseEnvironment("Testing");

        builder.ConfigureServices(services =>
        {
            var descriptor = services.FirstOrDefault(d => d.ServiceType == typeof(ITenantContext));
            if (descriptor != null)
            {
                services.Remove(descriptor);
            }

            services.AddScoped<ITenantContext>(_ => new TestTenantContext(DefaultTestTenantId));
        });
    }

    protected override IHost CreateHost(IHostBuilder builder)
    {
        var host = base.CreateHost(builder);

        using (var scope = host.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var pinService = scope.ServiceProvider.GetRequiredService<IPersonalPinService>();
            var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

            SeedTestTenantData(context, pinService, passwordHasher);
        }

        return host;
    }

    private static void SeedTestTenantData(ApplicationDbContext context, IPersonalPinService pinService, IPasswordHasher passwordHasher)
    {
        // 0. Ensure test system PIN setting exists in isolated test DB for legacy test helpers
        if (!context.SystemAuthSettings.IgnoreQueryFilters().Any())
        {
            context.SystemAuthSettings.Add(new SystemAuthSetting(passwordHasher.HashPassword("123456")));
        }

        // 1. Ensure test tenant exists in isolated test DB
        var tenant = context.Tenants.IgnoreQueryFilters().FirstOrDefault(t => t.Id == DefaultTestTenantId);
        if (tenant == null)
        {
            tenant = new Tenant(DefaultTestTenantId, "متجر تجريبي", "test-store", true);
            context.Tenants.Add(tenant);
        }

        // 2. Barcode and Invoice counters for the test tenant
        if (!context.TenantBarcodeCounters.IgnoreQueryFilters().Any(c => c.TenantId == DefaultTestTenantId))
        {
            context.TenantBarcodeCounters.Add(new TenantBarcodeCounter(DefaultTestTenantId, 100000));
        }

        if (!context.TenantInvoiceCounters.IgnoreQueryFilters().Any(c => c.TenantId == DefaultTestTenantId))
        {
            context.TenantInvoiceCounters.Add(new TenantInvoiceCounter(DefaultTestTenantId, 1));
        }

        // 3. Ensure test tenant industry profile exists
        if (!context.TenantIndustryProfiles.IgnoreQueryFilters().Any(p => p.TenantId == DefaultTestTenantId))
        {
            context.TenantIndustryProfiles.Add(new TenantIndustryProfile(
                DefaultTestTenantId,
                "RETAIL_GENERAL",
                "RETAIL_CLOTHING",
                "[\"BarcodeScanning\",\"InventoryTracking\",\"CustomerAccounts\"]",
                "{}"));
        }

        // 4. Link admin user to this test tenant via active TenantMembership with enrolled PIN
        var adminUser = context.AppUsers.IgnoreQueryFilters().FirstOrDefault(u => u.Role == Roles.Admin);
        if (adminUser == null)
        {
            adminUser = new AppUser(
                username: "admin_01004799796",
                phoneNumber: "01004799796",
                fullName: "المدير العام",
                passwordHash: passwordHasher.HashPassword("Admin@123456"),
                role: Roles.Admin);
            adminUser.Activate();
            context.AppUsers.Add(adminUser);
            context.SaveChanges();
        }

        if (adminUser != null)
        {
            var membership = context.TenantMemberships.IgnoreQueryFilters()
                .FirstOrDefault(m => m.TenantId == DefaultTestTenantId && m.UserId == adminUser.Id);

            if (membership == null)
            {
                membership = new TenantMembership(
                    DefaultTestTenantId,
                    adminUser.Id,
                    StoreRoles.TenantOwner,
                    MembershipStatus.Active);

                var (pinHash, salt, pepperVersion) = pinService.HashPin("4060");
                membership.EnrollPin(pinHash, salt, "SHA512", 220000, pepperVersion);

                context.TenantMemberships.Add(membership);
            }
        }

        // 5. Seed active subscription for the test tenant
        var plan = context.SubscriptionPlans.IgnoreQueryFilters().FirstOrDefault(p => p.Code == "Enterprise")
            ?? context.SubscriptionPlans.IgnoreQueryFilters().FirstOrDefault();
        if (plan != null)
        {
            var existingSub = context.TenantSubscriptions.IgnoreQueryFilters()
                .FirstOrDefault(s => s.TenantId == DefaultTestTenantId);
            if (existingSub == null)
            {
                var newSub = new TenantSubscription(
                    DefaultTestTenantId,
                    plan.Id,
                    SubscriptionStatus.Active,
                    BillingCycle.Annual,
                    startDateUtc: DateTime.UtcNow.AddMonths(-1),
                    endDateUtc: DateTime.UtcNow.AddYears(1));
                context.TenantSubscriptions.Add(newSub);
            }
        }

        context.SaveChanges();
    }

    private class TestTenantContext : ITenantContext
    {
        private readonly Guid _defaultTenantId;
        private bool _explicitlySet;

        public Guid? TenantId { get; private set; }
        public string? TenantSlug { get; private set; }
        public bool IsResolved { get; private set; }

        public TestTenantContext(Guid defaultTenantId)
        {
            _defaultTenantId = defaultTenantId;
            TenantId = defaultTenantId;
            IsResolved = true;
        }

        public void SetTenant(Guid tenantId, string? tenantSlug = null)
        {
            if (tenantId == Guid.Empty)
            {
                throw new ArgumentException("TenantId cannot be empty.", nameof(tenantId));
            }

            if (_explicitlySet && TenantId.HasValue && TenantId.Value != tenantId)
            {
                throw new InvalidOperationException(
                    $"Tenant context is immutable once resolved for this request scope. Existing: '{TenantId.Value}', Attempted: '{tenantId}'.");
            }

            TenantId = tenantId;
            TenantSlug = tenantSlug ?? TenantSlug;
            IsResolved = true;
            _explicitlySet = true;
        }

        public void SetUnresolved()
        {
            TenantId = null;
            TenantSlug = null;
            IsResolved = false;
            _explicitlySet = true;
        }
    }
}
