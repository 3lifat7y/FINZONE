using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class PromotionRuleConfiguration : IEntityTypeConfiguration<PromotionRule>
{
    public void Configure(EntityTypeBuilder<PromotionRule> builder)
    {
        builder.ToTable("PromotionRules");
        builder.HasKey(r => r.Id);

        builder.Property(r => r.TenantId).IsRequired();
        builder.Property(r => r.Name).HasMaxLength(150).IsRequired();
        builder.Property(r => r.ProductId).IsRequired(false);
        builder.Property(r => r.CategoryId).IsRequired(false);
        builder.Property(r => r.RuleType).HasMaxLength(40).IsRequired();
        builder.Property(r => r.RequiredQuantity).HasPrecision(18, 3).IsRequired();
        builder.Property(r => r.PromoPrice).HasPrecision(18, 4).IsRequired();
        builder.Property(r => r.DiscountPercentage).HasPrecision(5, 2).IsRequired();
        builder.Property(r => r.StartsAtUtc).IsRequired(false);
        builder.Property(r => r.EndsAtUtc).IsRequired(false);
        builder.Property(r => r.IsActive).IsRequired().HasDefaultValue(true);

        builder.HasIndex(r => r.TenantId);
        builder.HasIndex(r => new { r.TenantId, r.IsActive });

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(r => r.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(r => r.Product)
            .WithMany()
            .HasForeignKey(r => new { r.TenantId, r.ProductId })
            .HasPrincipalKey(p => new { p.TenantId, p.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(r => r.Category)
            .WithMany()
            .HasForeignKey(r => new { r.TenantId, r.CategoryId })
            .HasPrincipalKey(c => new { c.TenantId, c.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
