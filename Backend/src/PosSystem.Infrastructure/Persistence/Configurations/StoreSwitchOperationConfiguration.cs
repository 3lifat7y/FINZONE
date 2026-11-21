using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class StoreSwitchOperationConfiguration : IEntityTypeConfiguration<StoreSwitchOperation>
{
    public void Configure(EntityTypeBuilder<StoreSwitchOperation> builder)
    {
        builder.ToTable("StoreSwitchOperations");

        builder.HasKey(o => o.OperationId);
        builder.Property(o => o.OperationId)
            .ValueGeneratedNever();

        builder.Property(o => o.UserId)
            .IsRequired();

        builder.Property(o => o.SourceSessionId)
            .IsRequired();

        builder.Property(o => o.SourceTenantId)
            .IsRequired();

        builder.Property(o => o.TargetTenantId)
            .IsRequired();

        builder.Property(o => o.TargetMembershipId)
            .IsRequired();

        builder.Property(o => o.TargetSessionId)
            .IsRequired();

        builder.Property(o => o.RecoverySecretHash)
            .HasMaxLength(128)
            .IsRequired();

        builder.Property(o => o.Status)
            .HasMaxLength(50)
            .IsRequired();

        builder.Property(o => o.FailedRecoveryAttempts)
            .HasDefaultValue(0)
            .IsRequired();

        builder.Property(o => o.CreatedAtUtc)
            .IsRequired();

        builder.Property(o => o.ExpiresAtUtc)
            .IsRequired();

        builder.Property(o => o.CompletedAtUtc)
            .IsRequired(false);

        builder.HasIndex(o => o.TargetSessionId)
            .HasDatabaseName("IX_StoreSwitchOperations_TargetSession");

        builder.HasIndex(o => new { o.UserId, o.Status })
            .HasDatabaseName("IX_StoreSwitchOperations_User_Status");

        // Dedicated Filtered Index for SQL Maintenance Cleanup
        builder.HasIndex(o => o.ExpiresAtUtc)
            .HasFilter("[Status] IN ('Completed', 'Expired', 'Compromised')")
            .HasDatabaseName("IX_StoreSwitchOperations_Cleanup");
    }
}
