using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class ReturnItemConfiguration : IEntityTypeConfiguration<ReturnItem>
{
    public void Configure(EntityTypeBuilder<ReturnItem> builder)
    {
        builder.ToTable("ReturnItems", t =>
        {
            t.HasCheckConstraint("CK_ReturnItems_QuantityReturned", "[QuantityReturned] > 0");
            t.HasCheckConstraint("CK_ReturnItems_UnitRefundPrice", "[UnitRefundPrice] >= 0");
            t.HasCheckConstraint("CK_ReturnItems_LineTotalRefund", "[LineTotalRefund] >= 0");
        });

        builder.HasKey(i => i.Id);

        builder.Property(i => i.TenantId)
            .IsRequired();

        builder.Property(i => i.ReturnId)
            .IsRequired();

        builder.Property(i => i.SalesInvoiceItemId)
            .IsRequired();

        builder.Property(i => i.ProductId)
            .IsRequired();

        builder.Property(i => i.ProductNameSnapshot)
            .HasMaxLength(200)
            .IsRequired();

        builder.Property(i => i.QuantityReturned)
            .HasPrecision(18, 3)
            .IsRequired();

        builder.Property(i => i.UnitRefundPrice)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.Property(i => i.LineTotalRefund)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.Property(i => i.ProductVariantId).IsRequired(false);
        builder.Property(i => i.SerialNumber).HasMaxLength(120).IsRequired(false);
        builder.Property(i => i.Disposition).HasMaxLength(30).IsRequired().HasDefaultValue("Restock");
        builder.Property(i => i.RestockToInventory).IsRequired().HasDefaultValue(true);

        builder.HasOne(i => i.ProductVariant)
            .WithMany()
            .HasForeignKey(i => new { i.TenantId, i.ProductVariantId })
            .HasPrincipalKey(v => new { v.TenantId, v.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasQueryFilter(i => !i.Return!.IsDeleted);

        builder.HasOne(i => i.Return)
            .WithMany(r => r.Items)
            .HasForeignKey(i => new { i.TenantId, i.ReturnId })
            .HasPrincipalKey(r => new { r.TenantId, r.Id })
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(i => i.SalesInvoiceItem)
            .WithMany()
            .HasForeignKey(i => new { i.TenantId, i.SalesInvoiceItemId })
            .HasPrincipalKey(s => new { s.TenantId, s.Id })
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(i => i.Product)
            .WithMany()
            .HasForeignKey(i => new { i.TenantId, i.ProductId })
            .HasPrincipalKey(p => new { p.TenantId, p.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        // Indexes
        builder.HasIndex(i => i.TenantId);
        builder.HasIndex(i => new { i.TenantId, i.ReturnId });

        builder.HasIndex(i => i.ReturnId)
            .HasDatabaseName("IX_ReturnItems_ReturnId");

        builder.HasIndex(i => i.SalesInvoiceItemId)
            .HasDatabaseName("IX_ReturnItems_SalesInvoiceItemId");

        builder.HasIndex(i => i.ProductId)
            .HasDatabaseName("IX_ReturnItems_ProductId");

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(i => i.TenantId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
