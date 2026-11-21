using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class SecurityOutboxMessageConfiguration : IEntityTypeConfiguration<SecurityOutboxMessage>
{
    public void Configure(EntityTypeBuilder<SecurityOutboxMessage> builder)
    {
        builder.ToTable("SecurityOutboxMessages");

        builder.HasKey(m => m.Id);

        builder.Property(m => m.EventType)
            .HasMaxLength(100)
            .IsRequired();

        builder.Property(m => m.Payload)
            .IsRequired();

        builder.Property(m => m.Status)
            .HasMaxLength(50)
            .HasDefaultValue("Pending")
            .IsRequired();

        builder.Property(m => m.RetryCount)
            .HasDefaultValue(0)
            .IsRequired();

        builder.Property(m => m.CreatedAtUtc)
            .IsRequired();

        builder.Property(m => m.LockedUntilUtc)
            .IsRequired(false);

        builder.Property(m => m.LeaseOwner)
            .HasMaxLength(100)
            .IsRequired(false);

        builder.Property(m => m.ProcessedAtUtc)
            .IsRequired(false);

        builder.Property(m => m.LastError)
            .IsRequired(false);

        // Filtered index for worker polling (excludes DeadLetter and Processed)
        builder.HasIndex(m => new { m.Status, m.CreatedAtUtc })
            .HasFilter("[Status] = 'Pending'")
            .HasDatabaseName("IX_SecurityOutboxMessages_Polling");

        // Filtered index for crash watchdog lease recovery
        builder.HasIndex(m => m.LockedUntilUtc)
            .HasFilter("[Status] = 'Processing'")
            .HasDatabaseName("IX_SecurityOutboxMessages_Watchdog");
    }
}
