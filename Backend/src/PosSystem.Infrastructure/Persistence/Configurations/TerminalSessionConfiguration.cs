using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class TerminalSessionConfiguration : IEntityTypeConfiguration<TerminalSession>
{
    public void Configure(EntityTypeBuilder<TerminalSession> builder)
    {
        builder.ToTable("TerminalSessions");

        builder.HasKey(s => s.Id);

        builder.Property(s => s.TenantId)
            .IsRequired();

        builder.Property(s => s.UserId)
            .IsRequired();

        builder.Property(s => s.TenantMembershipId)
            .IsRequired();

        builder.Property(s => s.DeviceId)
            .HasMaxLength(100)
            .IsRequired();

        builder.Property(s => s.IsActive)
            .HasDefaultValue(true)
            .IsRequired();

        builder.Property(s => s.IsLocked)
            .HasDefaultValue(false)
            .IsRequired();

        builder.Property(s => s.SessionVersion)
            .HasDefaultValue(1)
            .IsRequired();

        builder.Property(s => s.LastActivityAtUtc)
            .IsRequired();

        builder.Property(s => s.TerminatedAtUtc)
            .IsRequired(false);

        builder.Property(s => s.TerminationReason)
            .HasMaxLength(200)
            .IsRequired(false);

        builder.HasIndex(s => new { s.TenantId, s.UserId, s.IsActive })
            .HasDatabaseName("IX_TerminalSessions_Tenant_User_Active");

        builder.HasIndex(s => new { s.TenantMembershipId, s.IsActive })
            .HasDatabaseName("IX_TerminalSessions_Membership_Active");

        // Dedicated Filtered Index for SQL Maintenance Cleanup
        builder.HasIndex(s => s.TerminatedAtUtc)
            .HasFilter("[IsActive] = 0")
            .HasDatabaseName("IX_TerminalSessions_Cleanup");

        builder.HasOne(s => s.Tenant)
            .WithMany()
            .HasForeignKey(s => s.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(s => s.User)
            .WithMany()
            .HasForeignKey(s => s.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(s => s.TenantMembership)
            .WithMany()
            .HasForeignKey(s => s.TenantMembershipId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
