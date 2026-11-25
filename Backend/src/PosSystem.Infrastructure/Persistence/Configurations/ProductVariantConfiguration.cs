using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class ProductVariantConfiguration : IEntityTypeConfiguration<ProductVariant>
{
    public void Configure(EntityTypeBuilder<ProductVariant> builder)
    {
        builder.ToTable("ProductVariants");
        builder.HasKey(v => v.Id);

        builder.Property(v => v.TenantId).IsRequired();
        builder.Property(v => v.ProductId).IsRequired();
        builder.Property(v => v.Size).HasMaxLength(40).IsRequired();
        builder.Property(v => v.Color).HasMaxLength(60).IsRequired();
        builder.Property(v => v.ColorHex).HasMaxLength(20).IsRequired(false);
        builder.Property(v => v.VariantSku).HasMaxLength(80).IsRequired();
        builder.Property(v => v.PriceOverride).HasPrecision(18, 4).IsRequired(false);
        builder.Property(v => v.BarcodeId).IsRequired(false);
        builder.Property(v => v.IsActive).IsRequired().HasDefaultValue(true);

        builder.HasIndex(v => v.TenantId);
        builder.HasIndex(v => new { v.TenantId, v.VariantSku })
            .IsUnique()
            .HasFilter("[IsDeleted] = 0")
            .HasDatabaseName("IX_ProductVariants_TenantId_VariantSku");

        builder.HasIndex(v => new { v.TenantId, v.ProductId, v.Size, v.Color })
            .IsUnique()
            .HasFilter("[IsDeleted] = 0")
            .HasDatabaseName("IX_ProductVariants_TenantId_ProductId_Size_Color");

        builder.HasAlternateKey(v => new { v.TenantId, v.Id });

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(v => v.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(v => v.Product)
            .WithMany(p => p.Variants)
            .HasForeignKey(v => new { v.TenantId, v.ProductId })
            .HasPrincipalKey(p => new { p.TenantId, p.Id })
            .OnDelete(DeleteBehavior.Restrict);
    }
}
