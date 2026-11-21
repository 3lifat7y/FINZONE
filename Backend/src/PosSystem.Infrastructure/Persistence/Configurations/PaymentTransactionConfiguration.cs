using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class PaymentTransactionConfiguration : IEntityTypeConfiguration<PaymentTransaction>
{
    public void Configure(EntityTypeBuilder<PaymentTransaction> builder)
    {
        builder.ToTable("PaymentTransactions");
        builder.HasKey(t => t.Id);
        builder.Property(t => t.Id).HasDefaultValueSql("NEWSEQUENTIALID()");

        builder.Property(t => t.TenantId).IsRequired();
        builder.Property(t => t.InvoiceId).IsRequired();
        builder.Property(t => t.TransactionReference).IsRequired().HasMaxLength(100);
        builder.HasIndex(t => t.TransactionReference).IsUnique();

        builder.Property(t => t.ProviderCode).IsRequired().HasMaxLength(50);
        builder.Property(t => t.ProviderType).IsRequired().HasMaxLength(20).HasDefaultValue("Manual");
        builder.Property(t => t.Amount).HasPrecision(18, 2).IsRequired();
        builder.Property(t => t.Currency).IsRequired().HasMaxLength(10).HasDefaultValue("EGP");
        builder.Property(t => t.Status).IsRequired().HasMaxLength(50).HasDefaultValue("PendingSubmission");

        builder.Property(t => t.SenderIdentifier).HasMaxLength(150);
        builder.Property(t => t.ExternalReference).HasMaxLength(150);
        builder.Property(t => t.ProofAttachmentUrl).HasMaxLength(500);
        builder.Property(t => t.SubmissionNotes).HasMaxLength(1000);
        builder.Property(t => t.ReviewNotes).HasMaxLength(1000);

        builder.Property(t => t.CreatedAtUtc).IsRequired().HasDefaultValueSql("GETUTCDATE()");
        builder.Property(t => t.RowVersion).IsRowVersion();

        builder.HasOne<Tenant>()
               .WithMany()
               .HasForeignKey(t => t.TenantId)
               .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(t => t.Invoice)
               .WithMany()
               .HasForeignKey(t => t.InvoiceId)
               .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<AppUser>()
               .WithMany()
               .HasForeignKey(t => t.ReviewedByUserId)
               .OnDelete(DeleteBehavior.SetNull);

        builder.HasIndex(t => new { t.Status, t.SubmittedAtUtc });
    }
}
