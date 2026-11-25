using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class ProductConfiguration : IEntityTypeConfiguration<Product>
{
    public void Configure(EntityTypeBuilder<Product> builder)
    {
        builder.ToTable("Products", t =>
        {
            t.HasCheckConstraint("CK_Products_DefaultPurchasePrice", "[DefaultPurchasePrice] >= 0");
            t.HasCheckConstraint("CK_Products_SellingPrice", "[SellingPrice] >= 0");
        });

        builder.HasKey(p => p.Id);

        builder.Property(p => p.TenantId)
            .IsRequired();

        builder.Property(p => p.Name)
            .HasMaxLength(200)
            .IsRequired();

        builder.Property(p => p.CategoryId)
            .IsRequired(false);

        builder.Property(p => p.SupplierId)
            .IsRequired(false);

        builder.Property(p => p.DefaultPurchasePrice)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.Property(p => p.SellingPrice)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.Property(p => p.AttributesJson)
            .HasMaxLength(2048)
            .IsRequired(false);

        builder.Property(p => p.IsService)
            .IsRequired()
            .HasDefaultValue(false);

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

        // Global soft-delete query filter
        builder.HasQueryFilter(p => !p.IsDeleted);

        // Indexes
        builder.HasIndex(p => p.TenantId);
        builder.HasIndex(p => p.CategoryId);
        builder.HasIndex(p => p.SupplierId);
        builder.HasIndex(p => new { p.TenantId, p.Name });

        // Composite alternate key to support composite FK references from Items, Inventory, Barcode
        builder.HasAlternateKey(p => new { p.TenantId, p.Id });

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(p => p.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        // Relationships with DeleteBehavior.Restrict
        builder.HasOne(p => p.Category)
            .WithMany()
            .HasForeignKey(p => new { p.TenantId, p.CategoryId })
            .HasPrincipalKey(c => new { c.TenantId, c.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(p => p.Supplier)
            .WithMany()
            .HasForeignKey(p => new { p.TenantId, p.SupplierId })
            .HasPrincipalKey(s => new { s.TenantId, s.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(p => p.Barcode)
            .WithOne(b => b.Product)
            .HasForeignKey<Barcode>(b => b.ProductId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(p => p.BarcodeReservations)
            .WithOne(r => r.Product)
            .HasForeignKey(r => r.ProductId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(p => p.BarcodeHistories)
            .WithOne(h => h.Product)
            .HasForeignKey(h => h.ProductId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
