using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class TenantUsageRecordConfiguration : IEntityTypeConfiguration<TenantUsageRecord>
{
    public void Configure(EntityTypeBuilder<TenantUsageRecord> builder)
    {
        builder.ToTable("TenantUsageRecords");
        builder.HasKey(u => u.Id);
        builder.Property(u => u.Id).HasDefaultValueSql("NEWSEQUENTIALID()");

        builder.Property(u => u.TenantId).IsRequired();
        builder.Property(u => u.MetricCode).IsRequired().HasMaxLength(50);
        builder.Property(u => u.CurrentUsage).IsRequired().HasDefaultValue(0);

        builder.Property(u => u.PeriodStartDateUtc).IsRequired();
        builder.Property(u => u.PeriodEndDateUtc).IsRequired();
        builder.Property(u => u.UpdatedAtUtc).IsRequired().HasDefaultValueSql("GETUTCDATE()");

        builder.Property(u => u.RowVersion).IsRowVersion();

        builder.HasIndex(u => new { u.TenantId, u.MetricCode, u.PeriodStartDateUtc })
               .IsUnique()
               .HasDatabaseName("UQ_TenantUsageRecords_Tenant_Metric_Period");

        builder.HasOne<Tenant>()
               .WithMany()
               .HasForeignKey(u => u.TenantId)
               .OnDelete(DeleteBehavior.Cascade);
    }
}
