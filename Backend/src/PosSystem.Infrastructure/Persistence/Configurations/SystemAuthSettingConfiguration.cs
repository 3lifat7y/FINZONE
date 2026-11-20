using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class SystemAuthSettingConfiguration : IEntityTypeConfiguration<SystemAuthSetting>
{
    public void Configure(EntityTypeBuilder<SystemAuthSetting> builder)
    {
        builder.ToTable("SystemAuthSettings");

        builder.HasKey(s => s.Id);

        builder.Property(s => s.Id)
            .ValueGeneratedNever();

        builder.Property(s => s.PinHash)
            .HasMaxLength(500)
            .IsRequired();

        builder.Property(s => s.PinLastChangedAtUtc)
            .IsRequired(false);

        builder.Property(s => s.AutoLockTimeoutMinutes)
            .IsRequired()
            .HasDefaultValue(10);

        builder.Property(s => s.CreatedAtUtc)
            .IsRequired()
            .HasDefaultValueSql("GETUTCDATE()");

        builder.Property(s => s.CreatedByUserId)
            .IsRequired(false);

        builder.Property(s => s.LastModifiedAtUtc)
            .IsRequired(false);

        builder.Property(s => s.LastModifiedByUserId)
            .IsRequired(false);

        builder.Property(s => s.IsDeleted)
            .IsRequired()
            .HasDefaultValue(false);

        builder.Property(s => s.DeletedAtUtc)
            .IsRequired(false);

        builder.Property(s => s.DeletedByUserId)
            .IsRequired(false);

        // Global soft-delete query filter
        builder.HasQueryFilter(s => !s.IsDeleted);
    }
}
