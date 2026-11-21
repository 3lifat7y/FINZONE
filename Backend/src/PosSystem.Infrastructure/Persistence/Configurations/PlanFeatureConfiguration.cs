using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class PlanFeatureConfiguration : IEntityTypeConfiguration<PlanFeature>
{
    public void Configure(EntityTypeBuilder<PlanFeature> builder)
    {
        builder.ToTable("PlanFeatures");
        builder.HasKey(f => f.Id);
        builder.Property(f => f.Id).HasDefaultValueSql("NEWSEQUENTIALID()");

        builder.Property(f => f.PlanId).IsRequired();
        builder.Property(f => f.FeatureCode).IsRequired().HasMaxLength(100);
        builder.Property(f => f.IsIncluded).IsRequired().HasDefaultValue(true);
        builder.Property(f => f.CreatedAtUtc).IsRequired().HasDefaultValueSql("GETUTCDATE()");

        builder.HasIndex(f => new { f.PlanId, f.FeatureCode }).IsUnique();
        builder.HasIndex(f => f.FeatureCode);
    }
}
