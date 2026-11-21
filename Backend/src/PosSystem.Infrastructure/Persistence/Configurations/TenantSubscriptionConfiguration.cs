using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class TenantSubscriptionConfiguration : IEntityTypeConfiguration<TenantSubscription>
{
    public void Configure(EntityTypeBuilder<TenantSubscription> builder)
    {
        builder.ToTable("TenantSubscriptions");
        builder.HasKey(s => s.Id);
        builder.Property(s => s.Id).HasDefaultValueSql("NEWSEQUENTIALID()");

        builder.Property(s => s.TenantId).IsRequired();
        builder.Property(s => s.PlanId).IsRequired();

        builder.Property(s => s.Status).IsRequired().HasMaxLength(50).HasDefaultValue("Draft");
        builder.Property(s => s.BillingCycle).IsRequired().HasMaxLength(20).HasDefaultValue("Monthly");

        builder.Property(s => s.StartDateUtc).IsRequired();
        builder.Property(s => s.EndDateUtc).IsRequired();
        builder.Property(s => s.AutoRenew).IsRequired().HasDefaultValue(true);
        builder.Property(s => s.CancellationReason).HasMaxLength(500);

        builder.Property(s => s.RowVersion).IsRowVersion();

        builder.HasOne<Tenant>()
               .WithMany()
               .HasForeignKey(s => s.TenantId)
               .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(s => s.Plan)
               .WithMany()
               .HasForeignKey(s => s.PlanId)
               .OnDelete(DeleteBehavior.Restrict);

        // Filtered unique index ensuring one active/trial/pastdue subscription per tenant
        builder.HasIndex(s => s.TenantId)
               .IsUnique()
               .HasFilter("[Status] IN ('Trial', 'Active', 'PastDue', 'Suspended')")
               .HasDatabaseName("UQ_TenantSubscriptions_ActiveSubscription");

        builder.HasIndex(s => new { s.Status, s.EndDateUtc });
    }
}
