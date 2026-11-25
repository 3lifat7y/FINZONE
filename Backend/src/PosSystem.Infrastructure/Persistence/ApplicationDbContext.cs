using System.Reflection;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence.Interceptors;

namespace PosSystem.Infrastructure.Persistence;

public class ApplicationDbContext : DbContext, IApplicationDbContext
{
    private readonly AuditableEntitySaveChangesInterceptor? _auditableInterceptor;
    private readonly TenantSaveChangesInterceptor? _tenantInterceptor;
    private readonly ITenantContext? _tenantContext;

    public Guid CurrentTenantId => _tenantContext?.TenantId ?? Guid.Empty;
    public bool IsTenantResolved => _tenantContext?.IsResolved == true && _tenantContext.TenantId.HasValue;

    public ApplicationDbContext(
        DbContextOptions<ApplicationDbContext> options,
        AuditableEntitySaveChangesInterceptor? auditableInterceptor = null,
        ITenantContext? tenantContext = null,
        TenantSaveChangesInterceptor? tenantInterceptor = null)
        : base(options)
    {
        _auditableInterceptor = auditableInterceptor;
        _tenantContext = tenantContext;
        _tenantInterceptor = tenantInterceptor;
    }

    public DbSet<Tenant> Tenants => Set<Tenant>();
    public DbSet<TenantInvoiceCounter> TenantInvoiceCounters => Set<TenantInvoiceCounter>();
    public DbSet<TenantBarcodeCounter> TenantBarcodeCounters => Set<TenantBarcodeCounter>();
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

    public DbSet<TenantMembership> TenantMemberships => Set<TenantMembership>();
    public DbSet<TerminalSession> TerminalSessions => Set<TerminalSession>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<StoreSwitchOperation> StoreSwitchOperations => Set<StoreSwitchOperation>();
    public DbSet<SecurityOutboxMessage> SecurityOutboxMessages => Set<SecurityOutboxMessage>();

    public DbSet<SubscriptionPlan> SubscriptionPlans => Set<SubscriptionPlan>();
    public DbSet<PlanFeature> PlanFeatures => Set<PlanFeature>();
    public DbSet<TenantSubscription> TenantSubscriptions => Set<TenantSubscription>();
    public DbSet<TenantUsageRecord> TenantUsageRecords => Set<TenantUsageRecord>();
    public DbSet<BillingInvoice> BillingInvoices => Set<BillingInvoice>();
    public DbSet<ManualPaymentConfiguration> ManualPaymentConfigurations => Set<ManualPaymentConfiguration>();
    public DbSet<PaymentTransaction> PaymentTransactions => Set<PaymentTransaction>();
    public DbSet<PaymentAuditLog> PaymentAuditLogs => Set<PaymentAuditLog>();

    public DbSet<Industry> Industries => Set<Industry>();
    public DbSet<BusinessSubtype> BusinessSubtypes => Set<BusinessSubtype>();
    public DbSet<TenantIndustryProfile> TenantIndustryProfiles => Set<TenantIndustryProfile>();
    public DbSet<TenantBranding> TenantBrandings => Set<TenantBranding>();
    public DbSet<TenantSetting> TenantSettings => Set<TenantSetting>();

    // Phase 04 Industry Specialization Entities
    public DbSet<RestaurantTable> RestaurantTables => Set<RestaurantTable>();
    public DbSet<KitchenOrderTicket> KitchenOrderTickets => Set<KitchenOrderTicket>();
    public DbSet<RestaurantModifierGroup> RestaurantModifierGroups => Set<RestaurantModifierGroup>();
    public DbSet<RestaurantModifierOption> RestaurantModifierOptions => Set<RestaurantModifierOption>();
    public DbSet<InventoryBatch> InventoryBatches => Set<InventoryBatch>();
    public DbSet<PromotionRule> PromotionRules => Set<PromotionRule>();
    public DbSet<ProductVariant> ProductVariants => Set<ProductVariant>();
    public DbSet<InventorySerialUnit> InventorySerialUnits => Set<InventorySerialUnit>();

    public virtual async Task<Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction> BeginTransactionAsync(CancellationToken cancellationToken = default)
    {
        if (Database.ProviderName?.Contains("InMemory") == true)
        {
            return new InMemoryNoopTransaction();
        }
        return await Database.BeginTransactionAsync(cancellationToken);
    }

    private sealed class InMemoryNoopTransaction : Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction
    {
        public Guid TransactionId { get; } = Guid.NewGuid();
        public void Commit() { }
        public Task CommitAsync(CancellationToken cancellationToken = default) => Task.CompletedTask;
        public void Rollback() { }
        public Task RollbackAsync(CancellationToken cancellationToken = default) => Task.CompletedTask;
        public void Dispose() { }
        public ValueTask DisposeAsync() => ValueTask.CompletedTask;
    }

    protected override void OnConfiguring(DbContextOptionsBuilder optionsBuilder)
    {
        if (_tenantInterceptor != null)
        {
            optionsBuilder.AddInterceptors(_tenantInterceptor);
        }
        if (_auditableInterceptor != null)
        {
            optionsBuilder.AddInterceptors(_auditableInterceptor);
        }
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

        // Multi-Tenant Global Query Filters (Fail-Closed: CurrentTenantId == Guid.Empty returns 0 rows)
        modelBuilder.Entity<Category>().HasQueryFilter(e => !e.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<Supplier>().HasQueryFilter(e => !e.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<Customer>().HasQueryFilter(e => !e.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<CustomerBalanceAdjustment>().HasQueryFilter(e => e.TenantId == CurrentTenantId);
        modelBuilder.Entity<Product>().HasQueryFilter(e => !e.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<Barcode>().HasQueryFilter(e => e.TenantId == CurrentTenantId);
        modelBuilder.Entity<BarcodeHistory>().HasQueryFilter(e => e.TenantId == CurrentTenantId);
        modelBuilder.Entity<BarcodeReservation>().HasQueryFilter(e => e.TenantId == CurrentTenantId);
        modelBuilder.Entity<InventoryItem>().HasQueryFilter(e => e.TenantId == CurrentTenantId);
        modelBuilder.Entity<PurchaseInvoice>().HasQueryFilter(e => !e.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<PurchaseInvoiceItem>().HasQueryFilter(e => !e.PurchaseInvoice!.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<SalesInvoice>().HasQueryFilter(e => !e.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<SalesInvoiceItem>().HasQueryFilter(e => !e.SalesInvoice!.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<SalePayment>().HasQueryFilter(e => !e.SalesInvoice!.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<Return>().HasQueryFilter(e => !e.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<ReturnItem>().HasQueryFilter(e => !e.Return!.IsDeleted && e.TenantId == CurrentTenantId);

        // Subscription & Payment Tenant Isolation Filters
        modelBuilder.Entity<TenantSubscription>().HasQueryFilter(e => !e.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<TenantUsageRecord>().HasQueryFilter(e => e.TenantId == CurrentTenantId);
        modelBuilder.Entity<BillingInvoice>().HasQueryFilter(e => !e.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<PaymentTransaction>().HasQueryFilter(e => e.TenantId == CurrentTenantId);

        // Phase 06 Onboarding & Industry Profile Isolation Filters
        modelBuilder.Entity<TenantIndustryProfile>().HasQueryFilter(e => e.TenantId == CurrentTenantId);
        modelBuilder.Entity<TenantBranding>().HasQueryFilter(e => e.TenantId == CurrentTenantId);
        modelBuilder.Entity<TenantSetting>().HasQueryFilter(e => e.TenantId == CurrentTenantId);

        // Terminal Session Isolation Filter
        modelBuilder.Entity<TerminalSession>().HasQueryFilter(e => e.TenantId == CurrentTenantId);

        // Phase 04 Industry Specialization Tenant Isolation Filters
        modelBuilder.Entity<RestaurantTable>().HasQueryFilter(e => !e.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<KitchenOrderTicket>().HasQueryFilter(e => !e.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<RestaurantModifierGroup>().HasQueryFilter(e => !e.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<RestaurantModifierOption>().HasQueryFilter(e => !e.IsDeleted && !e.ModifierGroup!.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<InventoryBatch>().HasQueryFilter(e => !e.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<PromotionRule>().HasQueryFilter(e => !e.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<ProductVariant>().HasQueryFilter(e => !e.IsDeleted && e.TenantId == CurrentTenantId);
        modelBuilder.Entity<InventorySerialUnit>().HasQueryFilter(e => !e.IsDeleted && e.TenantId == CurrentTenantId);

        base.OnModelCreating(modelBuilder);
    }
}
