using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class SalePaymentConfiguration : IEntityTypeConfiguration<SalePayment>
{
    public void Configure(EntityTypeBuilder<SalePayment> builder)
    {
        builder.ToTable("SalePayments", t =>
        {
            t.HasCheckConstraint("CK_SalePayments_Amount", "[Amount] > 0");
        });

        builder.HasKey(p => p.Id);

        builder.Property(p => p.TenantId)
            .IsRequired();

        builder.Property(p => p.SalesInvoiceId)
            .IsRequired();

        builder.Property(p => p.Amount)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.Property(p => p.PaymentMethod)
            .HasMaxLength(50)
            .IsRequired();

        builder.Property(p => p.PaymentDateTimeUtc)
            .IsRequired()
            .HasDefaultValueSql("GETUTCDATE()");

        builder.Property(p => p.CollectedByUserId)
            .IsRequired();

        builder.HasOne(p => p.CollectedByUser)
            .WithMany()
            .HasForeignKey(p => p.CollectedByUserId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasQueryFilter(p => !p.SalesInvoice!.IsDeleted);

        builder.HasIndex(p => p.TenantId);
        builder.HasIndex(p => new { p.TenantId, p.SalesInvoiceId });

        builder.HasIndex(p => p.SalesInvoiceId)
            .HasDatabaseName("IX_SalePayments_SalesInvoiceId");

        builder.HasIndex(p => p.PaymentDateTimeUtc)
            .HasDatabaseName("IX_SalePayments_PaymentDateTimeUtc");

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(p => p.TenantId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
