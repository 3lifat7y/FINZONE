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

        builder.Property(i => i.AvailableQuantity)
            .IsRequired();

        builder.Property(i => i.LastUpdatedUtc)
            .IsRequired();

        builder.Property(i => i.RowVersion)
            .IsRowVersion();

        // Indexes
        builder.HasIndex(i => i.TenantId);

        // Unique composite index per product per tenant (1-to-1)
        builder.HasIndex(i => new { i.TenantId, i.ProductId })
            .IsUnique()
            .HasDatabaseName("IX_InventoryItems_TenantId_ProductId");

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(i => i.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        // Relationship
        builder.HasOne(i => i.Product)
            .WithOne(p => p.InventoryItem)
            .HasForeignKey<InventoryItem>(i => new { i.TenantId, i.ProductId })
            .HasPrincipalKey<Product>(p => new { p.TenantId, p.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
