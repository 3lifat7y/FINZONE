using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class PurchaseInvoiceConfiguration : IEntityTypeConfiguration<PurchaseInvoice>
{
    public void Configure(EntityTypeBuilder<PurchaseInvoice> builder)
    {
        builder.ToTable("PurchaseInvoices", t =>
        {
            t.HasCheckConstraint("CK_PurchaseInvoices_TotalAmount", "[TotalAmount] >= 0");
        });

        builder.HasKey(p => p.Id);

        builder.Property(p => p.TenantId)
            .IsRequired();

        builder.Property(p => p.InvoiceNumber)
            .HasMaxLength(100)
            .IsRequired();

        // Per-tenant uniqueness for purchase invoice numbers
        builder.HasIndex(p => new { p.TenantId, p.InvoiceNumber })
            .IsUnique()
            .HasDatabaseName("IX_PurchaseInvoices_TenantId_InvoiceNumber");

        builder.Property(p => p.SupplierId)
            .IsRequired();

        builder.Property(p => p.InvoiceDate)
            .IsRequired();

        builder.Property(p => p.TotalAmount)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.Property(p => p.Status)
            .HasMaxLength(30)
            .IsRequired()
            .HasDefaultValue(PurchaseInvoiceStatus.Draft);

        builder.Property(p => p.ReceivedAtUtc)
            .IsRequired(false);

        builder.Property(p => p.ReceivedByUserId)
            .IsRequired(false);

        builder.Property(p => p.CancelledAtUtc)
            .IsRequired(false);

        builder.Property(p => p.CancelledByUserId)
            .IsRequired(false);

        builder.Property(p => p.CancellationReason)
            .HasMaxLength(250)
            .IsRequired(false);

        builder.Property(p => p.CreatedAtUtc)
            .IsRequired()
            .HasDefaultValueSql("GETUTCDATE()");

        builder.Property(p => p.CreatedByUserId)
            .IsRequired(false);

        builder.Property(p => p.LastModifiedAtUtc)
            .IsRequired(false);

        builder.Property(p => p.LastModifiedByUserId)
            .IsRequired(false);

        builder.Property(p => p.IsDeleted)
            .IsRequired()
            .HasDefaultValue(false);

        builder.Property(p => p.DeletedAtUtc)
            .IsRequired(false);

        builder.Property(p => p.DeletedByUserId)
            .IsRequired(false);

        // Soft delete query filter
        builder.HasQueryFilter(p => !p.IsDeleted);

        // Indexes
        builder.HasIndex(p => p.TenantId);
        builder.HasIndex(p => new { p.TenantId, p.SupplierId });

        // Composite index for filtering
        builder.HasIndex(p => new { p.SupplierId, p.InvoiceDate })
            .HasDatabaseName("IX_PurchaseInvoices_SupplierId_InvoiceDate");

        // Index on Status for instant draft filtering and status querying
        builder.HasIndex(p => p.Status)
            .HasDatabaseName("IX_PurchaseInvoices_Status");

        // Composite alternate key to support composite FK references from PurchaseInvoiceItems
        builder.HasAlternateKey(p => new { p.TenantId, p.Id });

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(p => p.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        // Relationships
        builder.HasOne(p => p.Supplier)
            .WithMany()
            .HasForeignKey(p => new { p.TenantId, p.SupplierId })
            .HasPrincipalKey(s => new { s.TenantId, s.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(p => p.CreatedByUser)
            .WithMany()
            .HasForeignKey(p => p.CreatedByUserId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(p => p.ReceivedByUser)
            .WithMany()
            .HasForeignKey(p => p.ReceivedByUserId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(p => p.CancelledByUser)
            .WithMany()
            .HasForeignKey(p => p.CancelledByUserId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(p => p.Items)
            .WithOne(i => i.PurchaseInvoice)
            .HasForeignKey(i => i.PurchaseInvoiceId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
