using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class SalesInvoiceItemConfiguration : IEntityTypeConfiguration<SalesInvoiceItem>
{
    public void Configure(EntityTypeBuilder<SalesInvoiceItem> builder)
    {
        builder.ToTable("SalesInvoiceItems", t =>
        {
            t.HasCheckConstraint("CK_SalesInvoiceItems_QuantitySold", "[QuantitySold] > 0");
            t.HasCheckConstraint("CK_SalesInvoiceItems_SellingPricePerUnit", "[SellingPricePerUnit] >= 0");
            t.HasCheckConstraint("CK_SalesInvoiceItems_LineTotal", "[LineTotal] >= 0");
            t.HasCheckConstraint("CK_SalesInvoiceItems_UnitPurchaseCost", "[UnitPurchaseCost] IS NULL OR [UnitPurchaseCost] >= 0");
        });

        builder.HasKey(i => i.Id);

        builder.Property(i => i.TenantId)
            .IsRequired();

        builder.Property(i => i.SalesInvoiceId)
            .IsRequired();

        builder.Property(i => i.ProductId)
            .IsRequired();

        builder.Property(i => i.ProductNameSnapshot)
            .HasMaxLength(200)
            .IsRequired();

        builder.Property(i => i.QuantitySold)
            .HasPrecision(18, 3)
            .IsRequired();

        builder.Property(i => i.SellingPricePerUnit)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.Property(i => i.LineTotal)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.Property(i => i.UnitPurchaseCost)
            .HasPrecision(18, 4)
            .IsRequired(false);

        builder.Property(i => i.AttributesJson)
            .HasMaxLength(2048)
            .IsRequired(false);

        builder.Property(i => i.ProductVariantId).IsRequired(false);
        builder.Property(i => i.SerialNumber).HasMaxLength(120).IsRequired(false);
        builder.Property(i => i.BatchNumber).HasMaxLength(100).IsRequired(false);
        builder.Property(i => i.UnitRate).HasPrecision(18, 4).IsRequired(false);

        builder.HasOne(i => i.ProductVariant)
            .WithMany()
            .HasForeignKey(i => new { i.TenantId, i.ProductVariantId })
            .HasPrincipalKey(v => new { v.TenantId, v.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasQueryFilter(i => !i.SalesInvoice!.IsDeleted);

        builder.HasOne(i => i.Product)
            .WithMany(p => p.SalesInvoiceItems)
            .HasForeignKey(i => new { i.TenantId, i.ProductId })
            .HasPrincipalKey(p => new { p.TenantId, p.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        // Indexes
        builder.HasIndex(i => i.TenantId);
        builder.HasIndex(i => new { i.TenantId, i.SalesInvoiceId });

        builder.HasIndex(i => i.SalesInvoiceId)
            .HasDatabaseName("IX_SalesInvoiceItems_SalesInvoiceId");

        builder.HasIndex(i => i.ProductId)
            .HasDatabaseName("IX_SalesInvoiceItems_ProductId");

        // Alternate key for composite FK from ReturnItems
        builder.HasAlternateKey(i => new { i.TenantId, i.Id });

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(i => i.TenantId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
