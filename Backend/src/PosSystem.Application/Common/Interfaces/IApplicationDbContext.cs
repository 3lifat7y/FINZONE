using Microsoft.EntityFrameworkCore;
using PosSystem.Domain.Entities;

namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Abstraction for the database context to decouple Application layer from EF Core implementation.
/// </summary>
public interface IApplicationDbContext
{
    DbSet<Tenant> Tenants { get; }
    DbSet<TenantInvoiceCounter> TenantInvoiceCounters { get; }
    DbSet<TenantBarcodeCounter> TenantBarcodeCounters { get; }
    DbSet<AppUser> AppUsers { get; }
    DbSet<UserSectionPermission> UserSectionPermissions { get; }
    DbSet<SystemAuthSetting> SystemAuthSettings { get; }
    DbSet<Supplier> Suppliers { get; }
    DbSet<Category> Categories { get; }
    DbSet<Product> Products { get; }
    DbSet<BarcodeReservation> BarcodeReservations { get; }
    DbSet<Barcode> Barcodes { get; }
    DbSet<BarcodeHistory> BarcodeHistories { get; }
    DbSet<PurchaseInvoice> PurchaseInvoices { get; }
    DbSet<PurchaseInvoiceItem> PurchaseInvoiceItems { get; }
    DbSet<InventoryItem> InventoryItems { get; }
    DbSet<Customer> Customers { get; }
    DbSet<CustomerBalanceAdjustment> CustomerBalanceAdjustments { get; }
    DbSet<SalesInvoice> SalesInvoices { get; }
    DbSet<SalesInvoiceItem> SalesInvoiceItems { get; }
    DbSet<SalePayment> SalePayments { get; }
    DbSet<Return> Returns { get; }
    DbSet<ReturnItem> ReturnItems { get; }

    DbSet<TenantMembership> TenantMemberships { get; }
    DbSet<TerminalSession> TerminalSessions { get; }
    DbSet<RefreshToken> RefreshTokens { get; }
    DbSet<StoreSwitchOperation> StoreSwitchOperations { get; }
    DbSet<SecurityOutboxMessage> SecurityOutboxMessages { get; }

    DbSet<SubscriptionPlan> SubscriptionPlans { get; }
    DbSet<PlanFeature> PlanFeatures { get; }
    DbSet<TenantSubscription> TenantSubscriptions { get; }
    DbSet<TenantUsageRecord> TenantUsageRecords { get; }
    DbSet<BillingInvoice> BillingInvoices { get; }
    DbSet<ManualPaymentConfiguration> ManualPaymentConfigurations { get; }
    DbSet<PaymentTransaction> PaymentTransactions { get; }
    DbSet<PaymentAuditLog> PaymentAuditLogs { get; }

    DbSet<Industry> Industries { get; }
    DbSet<BusinessSubtype> BusinessSubtypes { get; }
    DbSet<TenantIndustryProfile> TenantIndustryProfiles { get; }
    DbSet<TenantBranding> TenantBrandings { get; }
    DbSet<TenantSetting> TenantSettings { get; }

    // Phase 04 Industry Specialization Entities
    DbSet<RestaurantTable> RestaurantTables { get; }
    DbSet<KitchenOrderTicket> KitchenOrderTickets { get; }
    DbSet<RestaurantModifierGroup> RestaurantModifierGroups { get; }
    DbSet<RestaurantModifierOption> RestaurantModifierOptions { get; }
    DbSet<InventoryBatch> InventoryBatches { get; }
    DbSet<PromotionRule> PromotionRules { get; }
    DbSet<ProductVariant> ProductVariants { get; }
    DbSet<InventorySerialUnit> InventorySerialUnits { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
    Task<Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction> BeginTransactionAsync(CancellationToken cancellationToken = default);
}
