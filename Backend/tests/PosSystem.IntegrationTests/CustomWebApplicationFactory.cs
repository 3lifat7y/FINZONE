using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using PosSystem.Application.Common.Interfaces;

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
