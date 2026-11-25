using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class PurchaseInvoiceItemConfiguration : IEntityTypeConfiguration<PurchaseInvoiceItem>
{
    public void Configure(EntityTypeBuilder<PurchaseInvoiceItem> builder)
    {
        builder.ToTable("PurchaseInvoiceItems", t =>
        {
            t.HasCheckConstraint("CK_PurchaseInvoiceItems_Quantity", "[Quantity] > 0");
            t.HasCheckConstraint("CK_PurchaseInvoiceItems_ActualPurchasePricePerUnit", "[ActualPurchasePricePerUnit] >= 0");
        });

        builder.HasKey(i => i.Id);

        builder.Property(i => i.TenantId)
            .IsRequired();

        builder.Property(i => i.PurchaseInvoiceId)
            .IsRequired();

        builder.Property(i => i.ProductId)
            .IsRequired();

        builder.Property(i => i.ProductNameSnapshot)
            .HasMaxLength(200)
            .IsRequired();

        builder.Property(i => i.Quantity)
            .HasPrecision(18, 3)
            .IsRequired();

        builder.Property(i => i.ActualPurchasePricePerUnit)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.Property(i => i.LineTotal)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.Property(i => i.ProductVariantId).IsRequired(false);
        builder.Property(i => i.BatchNumber).HasMaxLength(100).IsRequired(false);
        builder.Property(i => i.ExpiryDate).IsRequired(false);
        builder.Property(i => i.SerialNumbersJson).HasMaxLength(4000).IsRequired(false);

        builder.HasOne(i => i.ProductVariant)
            .WithMany()
            .HasForeignKey(i => new { i.TenantId, i.ProductVariantId })
            .HasPrincipalKey(v => new { v.TenantId, v.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasQueryFilter(i => !i.PurchaseInvoice!.IsDeleted);

        // Indexes
        builder.HasIndex(i => i.TenantId);
        builder.HasIndex(i => new { i.TenantId, i.PurchaseInvoiceId });

        builder.HasIndex(i => i.PurchaseInvoiceId)
            .HasDatabaseName("IX_PurchaseInvoiceItems_PurchaseInvoiceId");

        builder.HasIndex(i => i.ProductId)
            .HasDatabaseName("IX_PurchaseInvoiceItems_ProductId");

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(i => i.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        // Relationships
        builder.HasOne(i => i.PurchaseInvoice)
            .WithMany(p => p.Items)
            .HasForeignKey(i => new { i.TenantId, i.PurchaseInvoiceId })
            .HasPrincipalKey(p => new { p.TenantId, p.Id })
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(i => i.Product)
            .WithMany()
            .HasForeignKey(i => new { i.TenantId, i.ProductId })
            .HasPrincipalKey(p => new { p.TenantId, p.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
