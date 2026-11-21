using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class ReturnConfiguration : IEntityTypeConfiguration<Return>
{
    public void Configure(EntityTypeBuilder<Return> builder)
    {
        builder.ToTable("Returns", t =>
        {
            t.HasCheckConstraint("CK_Returns_TotalRefundAmount", "[TotalRefundAmount] >= 0");
        });

        builder.HasKey(r => r.Id);

        builder.Property(r => r.TenantId)
            .IsRequired();

        builder.Property(r => r.ReturnNumber)
            .HasMaxLength(100)
            .IsRequired();

        // Indexes
        builder.HasIndex(r => r.TenantId);

        builder.HasIndex(r => new { r.TenantId, r.ReturnNumber })
            .IsUnique()
            .HasDatabaseName("IX_Returns_TenantId_ReturnNumber");

        builder.HasIndex(r => new { r.TenantId, r.SalesInvoiceId });

        // Alternate key for composite FK references from ReturnItems
        builder.HasAlternateKey(r => new { r.TenantId, r.Id });

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(r => r.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(r => r.SalesInvoiceId)
            .HasDatabaseName("IX_Returns_SalesInvoiceId");

        builder.Property(r => r.SalesInvoiceId)
            .IsRequired();

        builder.Property(r => r.ProcessedByUserId)
            .IsRequired();

        builder.Property(r => r.ReturnDateUtc)
            .IsRequired();

        builder.Property(r => r.TotalRefundAmount)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.Property(r => r.RefundPaymentMethod)
            .HasMaxLength(50)
            .IsRequired();

        builder.Property(r => r.Reason)
            .HasMaxLength(500)
            .IsRequired(false);

        builder.HasQueryFilter(r => !r.IsDeleted);

        builder.HasOne(r => r.SalesInvoice)
            .WithMany()
            .HasForeignKey(r => new { r.TenantId, r.SalesInvoiceId })
            .HasPrincipalKey(s => new { s.TenantId, s.Id })
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(r => r.ProcessedByUser)
            .WithMany()
            .HasForeignKey(r => r.ProcessedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(r => r.Items)
            .WithOne(i => i.Return)
            .HasForeignKey(i => new { i.TenantId, i.ReturnId })
            .HasPrincipalKey(r => new { r.TenantId, r.Id })
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(r => r.SalesInvoiceId)
            .HasDatabaseName("IX_Returns_SalesInvoiceId");

        builder.HasIndex(r => r.ReturnDateUtc)
            .HasDatabaseName("IX_Returns_ReturnDateUtc");
    }
}
