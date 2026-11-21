using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class SupplierConfiguration : IEntityTypeConfiguration<Supplier>
{
    public void Configure(EntityTypeBuilder<Supplier> builder)
    {
        builder.ToTable("Suppliers");

        builder.HasKey(s => s.Id);

        builder.Property(s => s.TenantId)
            .IsRequired();

        builder.Property(s => s.Name)
            .HasMaxLength(150)
            .IsRequired();

        // Indexes
        builder.HasIndex(s => s.TenantId);

        // Unique composite index filtered for active (non-deleted) suppliers per tenant
        builder.HasIndex(s => new { s.TenantId, s.Name })
            .IsUnique()
            .HasFilter("[IsDeleted] = 0");

        // Composite alternate key to support composite FK references from PurchaseInvoices
        builder.HasAlternateKey(s => new { s.TenantId, s.Id });

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(s => s.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.Property(s => s.ContactPerson)
            .HasMaxLength(100)
            .IsRequired(false);

        builder.Property(s => s.PhoneNumber)
            .HasMaxLength(20)
            .IsRequired(false);

        builder.Property(s => s.Address)
            .HasMaxLength(250)
            .IsRequired(false);

        builder.Property(s => s.CreatedAtUtc)
            .IsRequired()
            .HasDefaultValueSql("GETUTCDATE()");

        builder.Property(s => s.CreatedByUserId)
            .IsRequired(false);

        builder.Property(s => s.LastModifiedAtUtc)
            .IsRequired(false);

        builder.Property(s => s.LastModifiedByUserId)
            .IsRequired(false);

        builder.Property(s => s.IsDeleted)
            .IsRequired()
            .HasDefaultValue(false);

        builder.Property(s => s.DeletedAtUtc)
            .IsRequired(false);

        builder.Property(s => s.DeletedByUserId)
            .IsRequired(false);

        // Global soft-delete query filter
        builder.HasQueryFilter(s => !s.IsDeleted);
    }
}
