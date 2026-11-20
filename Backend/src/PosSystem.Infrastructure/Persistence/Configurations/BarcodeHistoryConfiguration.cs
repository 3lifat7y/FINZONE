using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class BarcodeHistoryConfiguration : IEntityTypeConfiguration<BarcodeHistory>
{
    public void Configure(EntityTypeBuilder<BarcodeHistory> builder)
    {
        builder.ToTable("BarcodeHistories");

        builder.HasKey(h => h.Id);

        builder.Property(h => h.ProductId)
            .IsRequired();

        builder.Property(h => h.OldBarcodeNumber)
            .HasMaxLength(50)
            .IsUnicode(false)
            .IsRequired();

        builder.Property(h => h.NewBarcodeNumber)
            .HasMaxLength(50)
            .IsUnicode(false)
            .IsRequired();

        builder.Property(h => h.Reason)
            .HasMaxLength(250)
            .IsRequired(false);

        builder.Property(h => h.ReplacedAtUtc)
            .IsRequired()
            .HasDefaultValueSql("GETUTCDATE()");

        builder.Property(h => h.ReplacedByUserId)
            .IsRequired();

        // Index on ProductId
        builder.HasIndex(h => h.ProductId);

        // Foreign keys with DeleteBehavior.Restrict
        builder.HasOne(h => h.Product)
            .WithMany(p => p.BarcodeHistories)
            .HasForeignKey(h => h.ProductId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(h => h.OldReservation)
            .WithMany()
            .HasPrincipalKey(r => r.BarcodeNumber)
            .HasForeignKey(h => h.OldBarcodeNumber)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(h => h.ReplacedByUser)
            .WithMany()
            .HasForeignKey(h => h.ReplacedByUserId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
