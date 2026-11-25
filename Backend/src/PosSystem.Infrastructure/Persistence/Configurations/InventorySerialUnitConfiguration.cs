using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class InventorySerialUnitConfiguration : IEntityTypeConfiguration<InventorySerialUnit>
{
    public void Configure(EntityTypeBuilder<InventorySerialUnit> builder)
    {
        builder.ToTable("InventorySerialUnits");
        builder.HasKey(u => u.Id);

        builder.Property(u => u.TenantId).IsRequired();
        builder.Property(u => u.ProductId).IsRequired();
        builder.Property(u => u.SerialNumber).HasMaxLength(120).IsRequired();
        builder.Property(u => u.Imei).HasMaxLength(40).IsRequired(false);
        builder.Property(u => u.Status).HasMaxLength(30).IsRequired();
        builder.Property(u => u.PurchaseInvoiceId).IsRequired(false);
        builder.Property(u => u.SalesInvoiceId).IsRequired(false);
        builder.Property(u => u.CustomerId).IsRequired(false);
        builder.Property(u => u.WarrantyStartUtc).IsRequired(false);
        builder.Property(u => u.WarrantyExpiryUtc).IsRequired(false);
        builder.Property(u => u.Notes).HasMaxLength(500).IsRequired(false);

        builder.HasIndex(u => u.TenantId);
        builder.HasIndex(u => new { u.TenantId, u.SerialNumber })
            .IsUnique()
            .HasFilter("[IsDeleted] = 0")
            .HasDatabaseName("IX_InventorySerialUnits_TenantId_SerialNumber");

        builder.HasIndex(u => new { u.TenantId, u.ProductId, u.Status });

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(u => u.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(u => u.Product)
            .WithMany()
            .HasForeignKey(u => new { u.TenantId, u.ProductId })
            .HasPrincipalKey(p => new { p.TenantId, p.Id })
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(u => u.PurchaseInvoice)
            .WithMany()
            .HasForeignKey(u => new { u.TenantId, u.PurchaseInvoiceId })
            .HasPrincipalKey(p => new { p.TenantId, p.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(u => u.SalesInvoice)
            .WithMany()
            .HasForeignKey(u => new { u.TenantId, u.SalesInvoiceId })
            .HasPrincipalKey(s => new { s.TenantId, s.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(u => u.Customer)
            .WithMany()
            .HasForeignKey(u => new { u.TenantId, u.CustomerId })
            .HasPrincipalKey(c => new { c.TenantId, c.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
