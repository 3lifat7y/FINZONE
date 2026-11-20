using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class CustomerBalanceAdjustmentConfiguration : IEntityTypeConfiguration<CustomerBalanceAdjustment>
{
    public void Configure(EntityTypeBuilder<CustomerBalanceAdjustment> builder)
    {
        builder.ToTable("CustomerBalanceAdjustments");

        builder.HasKey(a => a.Id);

        builder.Property(a => a.CustomerId)
            .IsRequired();

        builder.Property(a => a.AdjustmentAmount)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.Property(a => a.BalanceBefore)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.Property(a => a.BalanceAfter)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.Property(a => a.Reason)
            .HasMaxLength(250)
            .IsRequired();

        builder.Property(a => a.AdjustedAtUtc)
            .IsRequired()
            .HasDefaultValueSql("GETUTCDATE()");

        builder.Property(a => a.AdjustedByUserId)
            .IsRequired();

        // Index on CustomerId
        builder.HasIndex(a => a.CustomerId)
            .HasDatabaseName("IX_CustomerBalanceAdjustments_CustomerId");

        // Relationships with DeleteBehavior.Restrict
        builder.HasOne(a => a.Customer)
            .WithMany(c => c.BalanceAdjustments)
            .HasForeignKey(a => a.CustomerId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(a => a.AdjustedByUser)
            .WithMany()
            .HasForeignKey(a => a.AdjustedByUserId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
