using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class BillingInvoiceConfiguration : IEntityTypeConfiguration<BillingInvoice>
{
    public void Configure(EntityTypeBuilder<BillingInvoice> builder)
    {
        builder.ToTable("BillingInvoices");
        builder.HasKey(i => i.Id);
        builder.Property(i => i.Id).HasDefaultValueSql("NEWSEQUENTIALID()");

        builder.Property(i => i.TenantId).IsRequired();
        builder.Property(i => i.SubscriptionId).IsRequired();
        builder.Property(i => i.InvoiceNumber).IsRequired().HasMaxLength(50);
        builder.HasIndex(i => i.InvoiceNumber).IsUnique();

        builder.Property(i => i.Amount).HasPrecision(18, 2).IsRequired();
        builder.Property(i => i.TaxAmount).HasPrecision(18, 2).HasDefaultValue(0.00m);
        builder.Property(i => i.TotalAmount).HasPrecision(18, 2).IsRequired();
        builder.Property(i => i.Currency).IsRequired().HasMaxLength(10).HasDefaultValue("EGP");
        builder.Property(i => i.Status).IsRequired().HasMaxLength(50).HasDefaultValue("Draft");

        builder.Property(i => i.BillingPeriodStartUtc).IsRequired();
        builder.Property(i => i.BillingPeriodEndUtc).IsRequired();
        builder.Property(i => i.DueDateUtc).IsRequired();
        builder.Property(i => i.PaymentMethod).HasMaxLength(50);
        builder.Property(i => i.InvoicePdfUrl).HasMaxLength(500);

        builder.HasOne<Tenant>()
               .WithMany()
               .HasForeignKey(i => i.TenantId)
               .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(i => i.Subscription)
               .WithMany()
               .HasForeignKey(i => i.SubscriptionId)
               .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(i => new { i.TenantId, i.Status });
    }
}
