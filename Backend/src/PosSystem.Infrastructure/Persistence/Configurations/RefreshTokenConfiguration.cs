using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class RefreshTokenConfiguration : IEntityTypeConfiguration<RefreshToken>
{
    public void Configure(EntityTypeBuilder<RefreshToken> builder)
    {
        builder.ToTable("RefreshTokens");

        builder.HasKey(t => t.Id);

        builder.Property(t => t.TerminalSessionId)
            .IsRequired();

        builder.Property(t => t.UserId)
            .IsRequired();

        builder.Property(t => t.TenantId)
            .IsRequired();

        builder.Property(t => t.TokenHash)
            .HasMaxLength(128)
            .IsRequired();

        builder.Property(t => t.ExpiresUtc)
            .IsRequired();

        builder.Property(t => t.IsRevoked)
            .HasDefaultValue(false)
            .IsRequired();

        builder.Property(t => t.RevokedReason)
            .HasMaxLength(200)
            .IsRequired(false);

        builder.Property(t => t.RevokedAtUtc)
            .IsRequired(false);

        builder.Property(t => t.TokenFamilyId)
            .IsRequired();

        builder.Property(t => t.CreatedAtUtc)
            .IsRequired();

        // Unique index on TokenHash for lookup
        builder.HasIndex(t => t.TokenHash)
            .IsUnique()
            .HasDatabaseName("IX_RefreshTokens_TokenHash");

        builder.HasIndex(t => new { t.TerminalSessionId, t.IsRevoked })
            .HasDatabaseName("IX_RefreshTokens_Session_Revoked");

        builder.HasIndex(t => new { t.TokenFamilyId, t.IsRevoked })
            .HasDatabaseName("IX_RefreshTokens_Family_Revoked");

        // Dedicated Filtered Index for SQL Maintenance Cleanup
        builder.HasIndex(t => t.ExpiresUtc)
            .HasDatabaseName("IX_RefreshTokens_Cleanup");

        builder.HasOne(t => t.TerminalSession)
            .WithMany()
            .HasForeignKey(t => t.TerminalSessionId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
