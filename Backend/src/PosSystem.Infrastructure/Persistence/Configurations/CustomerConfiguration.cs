using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class CustomerConfiguration : IEntityTypeConfiguration<Customer>
{
    public void Configure(EntityTypeBuilder<Customer> builder)
    {
        builder.ToTable("Customers");

        builder.HasKey(c => c.Id);

        builder.Property(c => c.TenantId)
            .IsRequired();

        builder.Property(c => c.Name)
            .HasMaxLength(150)
            .IsRequired();

        builder.Property(c => c.PhoneNumber)
            .HasMaxLength(20)
            .IsRequired();

        // Indexes
        builder.HasIndex(c => c.TenantId);

        // Unique composite index filtered for active customers per tenant
        builder.HasIndex(c => new { c.TenantId, c.PhoneNumber })
            .IsUnique()
            .HasFilter("[IsDeleted] = 0 AND [PhoneNumber] IS NOT NULL")
            .HasDatabaseName("IX_Customers_TenantId_PhoneNumber");

        // Composite alternate key to support composite FK references from SalesInvoices
        builder.HasAlternateKey(c => new { c.TenantId, c.Id });

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(c => c.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.Property(c => c.OutstandingBalance)
            .HasPrecision(18, 4)
            .IsRequired()
            .HasDefaultValue(0.0000m);

        builder.Property(c => c.Allergies).HasMaxLength(500).IsRequired(false);
        builder.Property(c => c.ChronicConditions).HasMaxLength(500).IsRequired(false);
        builder.Property(c => c.InsuranceProvider).HasMaxLength(150).IsRequired(false);
        builder.Property(c => c.DiscountRate).HasPrecision(5, 2).IsRequired(false);

        builder.Property(c => c.CreatedAtUtc)
            .IsRequired()
            .HasDefaultValueSql("GETUTCDATE()");

        builder.Property(c => c.CreatedByUserId)
            .IsRequired(false);

        builder.Property(c => c.LastModifiedAtUtc)
            .IsRequired(false);

        builder.Property(c => c.LastModifiedByUserId)
            .IsRequired(false);

        builder.Property(c => c.IsDeleted)
            .IsRequired()
            .HasDefaultValue(false);

        builder.Property(c => c.DeletedAtUtc)
            .IsRequired(false);

        builder.Property(c => c.DeletedByUserId)
            .IsRequired(false);

        // Soft delete query filter
        builder.HasQueryFilter(c => !c.IsDeleted);

        // Relationships
        builder.HasMany(c => c.BalanceAdjustments)
            .WithOne(a => a.Customer)
            .HasForeignKey(a => a.CustomerId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
