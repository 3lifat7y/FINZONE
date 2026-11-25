using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class InventoryItemConfiguration : IEntityTypeConfiguration<InventoryItem>
{
    public void Configure(EntityTypeBuilder<InventoryItem> builder)
    {
        builder.ToTable("InventoryItems");

        builder.HasKey(i => i.Id);

        builder.Property(i => i.TenantId)
            .IsRequired();

        builder.Property(i => i.ProductId)
            .IsRequired();

        builder.Property(i => i.ProductVariantId)
            .IsRequired(false);

        builder.Property(i => i.AvailableQuantity)
            .HasPrecision(18, 3)
            .IsRequired();

        builder.Property(i => i.LastUpdatedUtc)
            .IsRequired();

        builder.Property(i => i.RowVersion)
            .IsRowVersion();

        // Indexes
        builder.HasIndex(i => i.TenantId);

        // Unique composite index per product when unvarianted, plus unique per variant when ProductVariantId is present
        builder.HasIndex(i => new { i.TenantId, i.ProductId })
            .IsUnique()
            .HasFilter("[ProductVariantId] IS NULL")
            .HasDatabaseName("IX_InventoryItems_TenantId_ProductId");

        builder.HasIndex(i => new { i.TenantId, i.ProductId, i.ProductVariantId })
            .IsUnique()
            .HasFilter("[ProductVariantId] IS NOT NULL")
            .HasDatabaseName("IX_InventoryItems_TenantId_ProductId_VariantId");

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(i => i.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        // Relationships
        builder.HasOne(i => i.Product)
            .WithMany(p => p.InventoryItems)
            .HasForeignKey(i => new { i.TenantId, i.ProductId })
            .HasPrincipalKey(p => new { p.TenantId, p.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(i => i.ProductVariant)
            .WithMany()
            .HasForeignKey(i => new { i.TenantId, i.ProductVariantId })
            .HasPrincipalKey(v => new { v.TenantId, v.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
