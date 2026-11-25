using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class InventoryBatchConfiguration : IEntityTypeConfiguration<InventoryBatch>
{
    public void Configure(EntityTypeBuilder<InventoryBatch> builder)
    {
        builder.ToTable("InventoryBatches", t =>
        {
            t.HasCheckConstraint("CK_InventoryBatches_InitialQuantity", "[InitialQuantity] > 0");
            t.HasCheckConstraint("CK_InventoryBatches_RemainingQuantity", "[RemainingQuantity] >= 0");
        });
        builder.HasKey(b => b.Id);

        builder.Property(b => b.TenantId).IsRequired();
        builder.Property(b => b.ProductId).IsRequired();
        builder.Property(b => b.BatchNumber).HasMaxLength(100).IsRequired();
        builder.Property(b => b.ExpiryDate).IsRequired(false);
        builder.Property(b => b.InitialQuantity).HasPrecision(18, 3).IsRequired();
        builder.Property(b => b.RemainingQuantity).HasPrecision(18, 3).IsRequired();
        builder.Property(b => b.PurchaseInvoiceId).IsRequired();
        builder.Property(b => b.ReceivedAtUtc).IsRequired();

        builder.HasIndex(b => b.TenantId);
        builder.HasIndex(b => new { b.TenantId, b.ProductId, b.ExpiryDate })
            .HasDatabaseName("IX_InventoryBatches_TenantId_ProductId_ExpiryDate");

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(b => b.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(b => b.Product)
            .WithMany(p => p.InventoryBatches)
            .HasForeignKey(b => new { b.TenantId, b.ProductId })
            .HasPrincipalKey(p => new { p.TenantId, p.Id })
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(b => b.PurchaseInvoice)
            .WithMany()
            .HasForeignKey(b => new { b.TenantId, b.PurchaseInvoiceId })
            .HasPrincipalKey(p => new { p.TenantId, p.Id })
            .OnDelete(DeleteBehavior.Restrict);
    }
}
