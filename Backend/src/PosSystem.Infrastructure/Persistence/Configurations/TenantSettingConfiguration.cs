using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class TenantSettingConfiguration : IEntityTypeConfiguration<TenantSetting>
{
    public void Configure(EntityTypeBuilder<TenantSetting> builder)
    {
        builder.ToTable("TenantSettings");

        builder.HasKey(s => s.Id);
        builder.Property(s => s.Id)
            .ValueGeneratedNever();

        builder.Property(s => s.TenantId)
            .IsRequired();

        builder.Property(s => s.Timezone)
            .HasMaxLength(100)
            .HasDefaultValue("Africa/Cairo")
            .IsRequired();

        builder.Property(s => s.AutoLockDurationSeconds)
            .HasDefaultValue(300)
            .IsRequired();

        builder.Property(s => s.ThermalPrinterWidthMm)
            .HasDefaultValue(80)
            .IsRequired();

        builder.Property(s => s.IndustrySettingsJson)
            .HasMaxLength(4000);

        builder.Property(s => s.UpdatedAtUtc)
            .IsRequired();

        builder.HasOne(s => s.Tenant)
            .WithMany()
            .HasForeignKey(s => s.TenantId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(s => s.TenantId)
            .IsUnique()
            .HasDatabaseName("IX_TenantSettings_TenantId");
    }
}
