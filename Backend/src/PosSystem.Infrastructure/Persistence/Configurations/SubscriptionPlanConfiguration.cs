using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class SubscriptionPlanConfiguration : IEntityTypeConfiguration<SubscriptionPlan>
{
    public void Configure(EntityTypeBuilder<SubscriptionPlan> builder)
    {
        builder.ToTable("SubscriptionPlans");
        builder.HasKey(p => p.Id);
        builder.Property(p => p.Id).HasDefaultValueSql("NEWSEQUENTIALID()");

        builder.Property(p => p.Name).IsRequired().HasMaxLength(100);
        builder.Property(p => p.Code).IsRequired().HasMaxLength(50);
        builder.HasIndex(p => p.Code).IsUnique();

        builder.Property(p => p.Description).HasMaxLength(500);
        builder.Property(p => p.MonthlyPrice).HasPrecision(18, 2).HasDefaultValue(0.00m);
        builder.Property(p => p.AnnualPrice).HasPrecision(18, 2).HasDefaultValue(0.00m);

        builder.Property(p => p.MaxProducts).IsRequired().HasDefaultValue(500);
        builder.Property(p => p.MaxUsers).IsRequired().HasDefaultValue(2);
        builder.Property(p => p.MaxMonthlyAiScans).IsRequired().HasDefaultValue(0);
        builder.Property(p => p.MaxBranches).IsRequired().HasDefaultValue(1);

        builder.Property(p => p.IsActive).IsRequired().HasDefaultValue(false);
        builder.Property(p => p.TrialDays).IsRequired().HasDefaultValue(14);
        builder.Property(p => p.CreatedAtUtc).IsRequired().HasDefaultValueSql("GETUTCDATE()");

        builder.HasMany(p => p.Features)
               .WithOne()
               .HasForeignKey(f => f.PlanId)
               .OnDelete(DeleteBehavior.Cascade);
    }
}
