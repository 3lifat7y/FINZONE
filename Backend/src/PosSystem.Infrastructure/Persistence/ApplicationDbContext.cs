using System.Reflection;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence.Interceptors;

namespace PosSystem.Infrastructure.Persistence;

public class ApplicationDbContext : DbContext, IApplicationDbContext
{
    private readonly AuditableEntitySaveChangesInterceptor _auditableInterceptor;
    private readonly TenantSaveChangesInterceptor? _tenantInterceptor;

    public ApplicationDbContext(
        DbContextOptions<ApplicationDbContext> options,
        AuditableEntitySaveChangesInterceptor auditableInterceptor,
        TenantSaveChangesInterceptor? tenantInterceptor = null)
        : base(options)
    {
        _auditableInterceptor = auditableInterceptor;
        _tenantInterceptor = tenantInterceptor;
    }

    public DbSet<AppUser> AppUsers => Set<AppUser>();
    public DbSet<UserSectionPermission> UserSectionPermissions => Set<UserSectionPermission>();
    public DbSet<SystemAuthSetting> SystemAuthSettings => Set<SystemAuthSetting>();
    public DbSet<Supplier> Suppliers => Set<Supplier>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<BarcodeReservation> BarcodeReservations => Set<BarcodeReservation>();
    public DbSet<Barcode> Barcodes => Set<Barcode>();
    public DbSet<BarcodeHistory> BarcodeHistories => Set<BarcodeHistory>();
    public DbSet<PurchaseInvoice> PurchaseInvoices => Set<PurchaseInvoice>();
    public DbSet<PurchaseInvoiceItem> PurchaseInvoiceItems => Set<PurchaseInvoiceItem>();
    public DbSet<InventoryItem> InventoryItems => Set<InventoryItem>();
    public DbSet<Customer> Customers => Set<Customer>();
    public DbSet<CustomerBalanceAdjustment> CustomerBalanceAdjustments => Set<CustomerBalanceAdjustment>();
    public DbSet<SalesInvoice> SalesInvoices => Set<SalesInvoice>();
    public DbSet<SalesInvoiceItem> SalesInvoiceItems => Set<SalesInvoiceItem>();
    public DbSet<SalePayment> SalePayments => Set<SalePayment>();
    public DbSet<Return> Returns => Set<Return>();
    public DbSet<ReturnItem> ReturnItems => Set<ReturnItem>();

    public Task<Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction> BeginTransactionAsync(CancellationToken cancellationToken = default)
    {
        return Database.BeginTransactionAsync(cancellationToken);
    }

    protected override void OnConfiguring(DbContextOptionsBuilder optionsBuilder)
    {
        if (_tenantInterceptor != null)
        {
            optionsBuilder.AddInterceptors(_tenantInterceptor);
        }
        optionsBuilder.AddInterceptors(_auditableInterceptor);
        base.OnConfiguring(optionsBuilder);
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasSequence<long>("BarcodeSequence")
            .StartsAt(100001)
            .IncrementsBy(1);

        modelBuilder.HasSequence<long>("SalesInvoiceSequence")
            .StartsAt(1)
            .IncrementsBy(1);

        modelBuilder.HasSequence<long>("ReturnInvoiceSequence")
            .StartsAt(1)
            .IncrementsBy(1);

        modelBuilder.ApplyConfigurationsFromAssembly(Assembly.GetExecutingAssembly());
        base.OnModelCreating(modelBuilder);
    }
}
