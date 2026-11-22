using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Persistence.Interceptors;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.SqlServerTests;

[CollectionDefinition("SqlServerCollection")]
public class SqlServerCollection : ICollectionFixture<SqlServerTestFixture>
{
}

public class SqlServerTestFixture : IAsyncLifetime
{
    private readonly string _databaseName = $"Finzone_Test_{Guid.NewGuid():N}"[..22];
    private readonly PasswordHasher _passwordHasher = new();
    private readonly DateTimeProvider _dateTimeProvider = new();

    public string ConnectionString =>
        $"Server=localhost;Database={_databaseName};Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True";

    public Guid DefaultTenantId { get; } = Guid.Parse("11111111-1111-1111-1111-111111111111");
    public int DefaultAdminId { get; private set; }
    public int DefaultCashierId { get; private set; }
    public int DefaultCategoryId { get; private set; }
    public int DefaultSupplierId { get; private set; }
    public int DefaultProductId { get; private set; }

    public async Task InitializeAsync()
    {
        await using var context = CreateContext();

        // 1. Run migrations against dedicated isolated SQL Server database
        await context.Database.MigrateAsync();

        // 2. Seed baseline tenant, counters, user, and shared PIN
        var tenant = new Tenant(DefaultTenantId, "متجر تجريبي", "demo-store", true);
        var barcodeCounter = new TenantBarcodeCounter(DefaultTenantId, 100000);
        var invoiceCounter = new TenantInvoiceCounter(DefaultTenantId, 100000, 100000);

        context.Tenants.Add(tenant);
        context.TenantBarcodeCounters.Add(barcodeCounter);
        context.TenantInvoiceCounters.Add(invoiceCounter);

        var admin = new AppUser("admin_sql", _passwordHasher.HashPassword("Admin@123456"), Roles.Admin);
        var authSetting = new SystemAuthSetting(_passwordHasher.HashPassword("123456"));

        context.AppUsers.Add(admin);
        context.SystemAuthSettings.Add(authSetting);

        var category = new Category("Perfumes");
        var supplier = new Supplier("French Perfumes Co.");
        context.Categories.Add(category);
        context.Suppliers.Add(supplier);

        await context.SaveChangesAsync();

        var product = new Product("Baseline Perfume", category.Id, supplier.Id, 50m, 100m);
        context.Products.Add(product);
        await context.SaveChangesAsync();

        DefaultAdminId = admin.Id;
        DefaultCashierId = admin.Id;
        DefaultCategoryId = category.Id;
        DefaultSupplierId = supplier.Id;
        DefaultProductId = product.Id;
    }

    public async Task DisposeAsync()
    {
        try
        {
            // Sever all pooled connections and drop isolated test database
            await using var masterConn = new SqlConnection("Server=localhost;Database=master;Trusted_Connection=True;TrustServerCertificate=True");
            await masterConn.OpenAsync();

            var dropCmd = masterConn.CreateCommand();
            dropCmd.CommandText = $@"
                IF EXISTS (SELECT name FROM sys.databases WHERE name = '{_databaseName}')
                BEGIN
                    ALTER DATABASE [{_databaseName}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
                    DROP DATABASE [{_databaseName}];
                END";

            await dropCmd.ExecuteNonQueryAsync();
        }
        catch
        {
            // Best effort cleanup in test tear-down
        }
    }

    public ApplicationDbContext CreateContext(int? currentUserId = null, Guid? tenantId = null)
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlServer(ConnectionString)
            .Options;

        var effectiveTenantId = tenantId ?? DefaultTenantId;
        var mockTenantContext = new TestTenantContext(effectiveTenantId);
        var tenantInterceptor = new TenantSaveChangesInterceptor(mockTenantContext);
        var mockCurrentUserService = new TestCurrentUserService(currentUserId ?? DefaultAdminId);
        var interceptor = new AuditableEntitySaveChangesInterceptor(mockCurrentUserService, _dateTimeProvider);

        return new ApplicationDbContext(options, interceptor, mockTenantContext, tenantInterceptor);
    }

    public InventoryService CreateInventoryService(ApplicationDbContext context)
    {
        return new InventoryService(context);
    }

    public BarcodeSequenceGenerator CreateBarcodeSequenceGenerator(ApplicationDbContext context)
    {
        return new BarcodeSequenceGenerator(context);
    }
}

public class TestCurrentUserService : ICurrentUserService
{
    public int? UserId { get; }
    public string? Username => "test_user";
    public string? Role => Roles.Admin;
    public Guid? TenantId { get; }
    public Guid? SessionId => null;
    public Guid? MembershipId => null;
    public bool IsAuthenticated => true;

    public TestCurrentUserService(int? userId, Guid? tenantId = null)
    {
        UserId = userId;
        TenantId = tenantId;
    }
}

public class TestTenantContext : ITenantContext
{
    public Guid? TenantId { get; private set; }
    public string? TenantSlug { get; private set; }
    public bool IsResolved => TenantId.HasValue && TenantId.Value != Guid.Empty;

    public TestTenantContext(Guid? tenantId)
    {
        TenantId = tenantId;
    }

    public void SetTenant(Guid tenantId, string? tenantSlug = null)
    {
        TenantId = tenantId;
        TenantSlug = tenantSlug;
    }

    public void SetUnresolved()
    {
        TenantId = null;
        TenantSlug = null;
    }
}
