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

        builder.Property(i => i.ProductId)
            .IsRequired();

        builder.Property(i => i.AvailableQuantity)
            .IsRequired();

        builder.Property(i => i.LastUpdatedUtc)
            .IsRequired();

        builder.Property(i => i.RowVersion)
            .IsRowVersion();

        // Unique index per product (1-to-1)
        builder.HasIndex(i => i.ProductId)
            .IsUnique()
            .HasDatabaseName("IX_InventoryItems_ProductId");

        // Relationship
        builder.HasOne(i => i.Product)
            .WithOne(p => p.InventoryItem)
            .HasForeignKey<InventoryItem>(i => i.ProductId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
