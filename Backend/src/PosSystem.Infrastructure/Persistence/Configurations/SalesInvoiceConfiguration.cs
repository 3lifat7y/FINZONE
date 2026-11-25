using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class SalesInvoiceConfiguration : IEntityTypeConfiguration<SalesInvoice>
{
    public void Configure(EntityTypeBuilder<SalesInvoice> builder)
    {
        builder.ToTable("SalesInvoices", t =>
        {
            t.HasCheckConstraint("CK_SalesInvoices_TotalAmount", "[TotalAmount] >= 0");
            t.HasCheckConstraint("CK_SalesInvoices_PaidAmount", "[PaidAmount] >= 0");
            t.HasCheckConstraint("CK_SalesInvoices_RemainingAmount", "[RemainingAmount] >= 0");
        });

        builder.HasKey(s => s.Id);

        builder.Property(s => s.TenantId)
            .IsRequired();

        builder.Property(s => s.InvoiceNumber)
            .HasMaxLength(100)
            .IsRequired();

        // Indexes
        builder.HasIndex(s => s.TenantId);

        builder.HasIndex(s => new { s.TenantId, s.InvoiceNumber })
            .IsUnique()
            .HasDatabaseName("IX_SalesInvoices_TenantId_InvoiceNumber");

        builder.HasIndex(s => new { s.TenantId, s.CustomerId });

        // Alternate key for composite FK from SalesInvoiceItems, SalePayments, Returns
        builder.HasAlternateKey(s => new { s.TenantId, s.Id });

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(s => s.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.Property(s => s.CustomerId)
            .IsRequired(false);

        builder.Property(s => s.CashierUserId)
            .IsRequired();

        builder.Property(s => s.InvoiceDate)
            .IsRequired();

        builder.Property(s => s.TotalAmount)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.Property(s => s.PaidAmount)
            .HasPrecision(18, 4)
            .IsRequired()
            .HasDefaultValue(0m);

        builder.Property(s => s.RemainingAmount)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.Property(s => s.Status)
            .HasMaxLength(30)
            .IsRequired()
            .HasDefaultValue(SalesInvoiceStatus.Draft);

        builder.Property(s => s.PaymentStatus)
            .HasMaxLength(30)
            .IsRequired()
            .HasDefaultValue(SalesInvoicePaymentStatus.Unpaid);

        builder.Property(s => s.OrderType)
            .HasMaxLength(30)
            .IsRequired(false);

        builder.Property(s => s.Notes)
            .HasMaxLength(500)
            .IsRequired(false);

        builder.Property(s => s.CompletedAtUtc)
            .IsRequired(false);

        builder.Property(s => s.CompletedByUserId)
            .IsRequired(false);

        builder.Property(s => s.CreatedAtUtc)
            .IsRequired()
            .HasDefaultValueSql("GETUTCDATE()");

        builder.Property(s => s.CreatedByUserId)
            .IsRequired(false);

        builder.Property(s => s.LastModifiedAtUtc)
            .IsRequired(false);

        builder.Property(s => s.LastModifiedByUserId)
            .IsRequired(false);

        builder.Property(s => s.IsDeleted)
            .IsRequired()
            .HasDefaultValue(false);

        builder.Property(s => s.DeletedAtUtc)
            .IsRequired(false);

        builder.Property(s => s.DeletedByUserId)
            .IsRequired(false);

        builder.HasQueryFilter(s => !s.IsDeleted);

        builder.HasIndex(s => s.Status)
            .HasDatabaseName("IX_SalesInvoices_Status");

        builder.HasIndex(s => s.InvoiceDate)
            .HasDatabaseName("IX_SalesInvoices_InvoiceDate");

        builder.HasIndex(s => new { s.Status, s.InvoiceDate })
            .HasDatabaseName("IX_SalesInvoices_Status_InvoiceDate");

        builder.HasIndex(s => s.PaymentStatus)
            .HasDatabaseName("IX_SalesInvoices_PaymentStatus");

        builder.HasIndex(s => s.CustomerId)
            .HasDatabaseName("IX_SalesInvoices_CustomerId");

        builder.HasIndex(s => s.CashierUserId)
            .HasDatabaseName("IX_SalesInvoices_CashierUserId");

        builder.HasIndex(s => s.CreatedByUserId)
            .HasDatabaseName("IX_SalesInvoices_CreatedByUserId");

        builder.HasOne(s => s.CreatedByUser)
            .WithMany()
            .HasForeignKey(s => s.CreatedByUserId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(s => s.CompletedByUserId)
            .HasDatabaseName("IX_SalesInvoices_CompletedByUserId");

        builder.HasOne(s => s.CompletedByUser)
            .WithMany()
            .HasForeignKey(s => s.CompletedByUserId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(s => s.Customer)
            .WithMany(c => c.SalesInvoices)
            .HasForeignKey(s => new { s.TenantId, s.CustomerId })
            .HasPrincipalKey(c => new { c.TenantId, c.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(s => s.CashierUser)
            .WithMany()
            .HasForeignKey(s => s.CashierUserId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(s => s.Items)
            .WithOne(i => i.SalesInvoice)
            .HasForeignKey(i => new { i.TenantId, i.SalesInvoiceId })
            .HasPrincipalKey(s => new { s.TenantId, s.Id })
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasMany(s => s.Payments)
            .WithOne(p => p.SalesInvoice)
            .HasForeignKey(p => new { p.TenantId, p.SalesInvoiceId })
            .HasPrincipalKey(s => new { s.TenantId, s.Id })
            .OnDelete(DeleteBehavior.Restrict);
    }
}
