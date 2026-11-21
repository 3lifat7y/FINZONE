using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class PaymentAuditLogConfiguration : IEntityTypeConfiguration<PaymentAuditLog>
{
    public void Configure(EntityTypeBuilder<PaymentAuditLog> builder)
    {
        builder.ToTable("PaymentAuditLogs");
        builder.HasKey(a => a.Id);
        builder.Property(a => a.Id).HasDefaultValueSql("NEWSEQUENTIALID()");

        builder.Property(a => a.TransactionId).IsRequired();
        builder.Property(a => a.PreviousStatus).HasMaxLength(50);
        builder.Property(a => a.NewStatus).IsRequired().HasMaxLength(50);
        builder.Property(a => a.Action).IsRequired().HasMaxLength(100);
        builder.Property(a => a.Details).HasMaxLength(1000);
        builder.Property(a => a.TimestampUtc).IsRequired().HasDefaultValueSql("GETUTCDATE()");

        builder.HasOne<PaymentTransaction>()
               .WithMany()
               .HasForeignKey(a => a.TransactionId)
               .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(a => a.TransactionId);
    }
}
