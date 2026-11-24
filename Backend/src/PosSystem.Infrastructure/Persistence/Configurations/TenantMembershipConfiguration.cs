using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class TenantMembershipConfiguration : IEntityTypeConfiguration<TenantMembership>
{
    public void Configure(EntityTypeBuilder<TenantMembership> builder)
    {
        builder.ToTable("TenantMemberships", t =>
        {
            t.HasCheckConstraint(
                "CK_TenantMemberships_Pin_Active",
                "([IsActive] = 0) OR ([PinHash] IS NOT NULL AND [PinSalt] IS NOT NULL)");
        });

        builder.HasKey(m => m.Id);

        builder.Property(m => m.TenantId)
            .IsRequired();

        builder.Property(m => m.UserId)
            .IsRequired();

        builder.Property(m => m.Role)
            .HasMaxLength(50)
            .IsRequired();

        builder.Property(m => m.Status)
            .HasMaxLength(50)
            .IsRequired();

        builder.Property(m => m.SalesVisibilityScope)
            .HasMaxLength(50)
            .HasDefaultValue(PosSystem.Domain.Constants.SalesVisibilityScope.OwnSalesOnly)
            .IsRequired();

        builder.Property(m => m.PinHash)
            .HasMaxLength(256)
            .IsRequired(false);

        builder.Property(m => m.PinSalt)
            .HasMaxLength(128)
            .IsRequired(false);

        builder.Property(m => m.HashAlgorithm)
            .HasMaxLength(20)
            .HasDefaultValue("SHA512")
            .IsRequired();

        builder.Property(m => m.Iterations)
            .HasDefaultValue(220000)
            .IsRequired();

        builder.Property(m => m.PepperVersion)
            .HasMaxLength(10)
            .HasDefaultValue("v1")
            .IsRequired();

        builder.Property(m => m.PinLength)
            .IsRequired(false);

        builder.Property(m => m.FailedPinAttempts)
            .HasDefaultValue(0)
            .IsRequired();

        builder.Property(m => m.LockoutEndUtc)
            .IsRequired(false);

        builder.Property(m => m.IsActive)
            .HasDefaultValue(false)
            .IsRequired();

        builder.Property(m => m.TokenVersion)
            .HasDefaultValue(1)
            .IsRequired();

        // Unique index: one membership per (Tenant, User)
        builder.HasIndex(m => new { m.TenantId, m.UserId })
            .IsUnique()
            .HasDatabaseName("IX_TenantMemberships_TenantId_UserId");

        builder.HasIndex(m => new { m.UserId, m.IsActive })
            .HasDatabaseName("IX_TenantMemberships_UserId_IsActive");

        builder.HasOne(m => m.Tenant)
            .WithMany(t => t.Memberships)
            .HasForeignKey(m => m.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(m => m.User)
            .WithMany(u => u.Memberships)
            .HasForeignKey(m => m.UserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
