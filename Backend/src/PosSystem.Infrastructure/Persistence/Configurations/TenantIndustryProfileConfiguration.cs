using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class TenantIndustryProfileConfiguration : IEntityTypeConfiguration<TenantIndustryProfile>
{
    public void Configure(EntityTypeBuilder<TenantIndustryProfile> builder)
    {
        builder.ToTable("TenantIndustryProfiles");

        builder.HasKey(p => p.Id);
        builder.Property(p => p.Id)
            .ValueGeneratedNever();

        builder.Property(p => p.TenantId)
            .IsRequired();

        builder.Property(p => p.IndustryCode)
            .HasMaxLength(50)
            .IsRequired();

        builder.Property(p => p.SubtypeCode)
            .HasMaxLength(50)
            .IsRequired();

        builder.Property(p => p.ConfiguredCapabilitiesJson)
            .HasMaxLength(4000)
            .HasDefaultValue("[]")
            .IsRequired();

        builder.Property(p => p.CustomConfigurationsJson)
            .HasMaxLength(4000)
            .HasDefaultValue("{}")
            .IsRequired();

        builder.Property(p => p.CreatedAtUtc)
            .IsRequired();

        builder.Property(p => p.UpdatedAtUtc)
            .IsRequired();

        builder.HasOne(p => p.Tenant)
            .WithMany()
            .HasForeignKey(p => p.TenantId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(p => p.Industry)
            .WithMany()
            .HasForeignKey(p => p.IndustryCode)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(p => p.Subtype)
            .WithMany()
            .HasForeignKey(p => p.SubtypeCode)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(p => p.TenantId)
            .IsUnique()
            .HasDatabaseName("IX_TenantIndustryProfiles_TenantId");
    }
}
