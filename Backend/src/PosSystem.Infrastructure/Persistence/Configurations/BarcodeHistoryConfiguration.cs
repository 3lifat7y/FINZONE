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

        builder.Property(h => h.TenantId)
            .IsRequired();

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

        // Indexes
        builder.HasIndex(h => h.TenantId);
        builder.HasIndex(h => h.ProductId);
        builder.HasIndex(h => new { h.TenantId, h.ProductId });

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(h => h.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        // Foreign keys with DeleteBehavior.Restrict
        builder.HasOne(h => h.Product)
            .WithMany(p => p.BarcodeHistories)
            .HasForeignKey(h => new { h.TenantId, h.ProductId })
            .HasPrincipalKey(p => new { p.TenantId, p.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(h => h.OldReservation)
            .WithMany()
            .HasPrincipalKey(r => new { r.TenantId, r.BarcodeNumber })
            .HasForeignKey(h => new { h.TenantId, h.OldBarcodeNumber })
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(h => h.ReplacedByUser)
            .WithMany()
            .HasForeignKey(h => h.ReplacedByUserId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
