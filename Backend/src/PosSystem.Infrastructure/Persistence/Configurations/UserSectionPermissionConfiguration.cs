using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class UserSectionPermissionConfiguration : IEntityTypeConfiguration<UserSectionPermission>
{
    public void Configure(EntityTypeBuilder<UserSectionPermission> builder)
    {
        builder.ToTable("UserSectionPermissions");

        builder.HasKey(p => p.Id);

        builder.Property(p => p.UserId)
            .IsRequired();

        builder.Property(p => p.SectionKey)
            .HasMaxLength(50)
            .IsRequired();

        builder.Property(p => p.AssignedAtUtc)
            .IsRequired()
            .HasDefaultValueSql("GETUTCDATE()");

        builder.Property(p => p.AssignedByUserId)
            .IsRequired(false);

        builder.HasIndex(p => new { p.UserId, p.SectionKey })
            .IsUnique()
            .HasDatabaseName("IX_UserSectionPermissions_UserId_SectionKey");

        builder.HasOne(p => p.User)
            .WithMany(u => u.SectionPermissions)
            .HasForeignKey(p => p.UserId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(p => p.AssignedByUser)
            .WithMany()
            .HasForeignKey(p => p.AssignedByUserId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
