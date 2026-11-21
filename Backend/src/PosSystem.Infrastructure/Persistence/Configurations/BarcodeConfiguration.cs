using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class BarcodeConfiguration : IEntityTypeConfiguration<Barcode>
{
    public void Configure(EntityTypeBuilder<Barcode> builder)
    {
        builder.ToTable("Barcodes");

        builder.HasKey(b => b.Id);

        builder.Property(b => b.TenantId)
            .IsRequired();

        builder.Property(b => b.ProductId)
            .IsRequired();

        builder.Property(b => b.BarcodeNumber)
            .HasMaxLength(50)
            .IsUnicode(false)
            .IsRequired();

        builder.Property(b => b.BarcodeFormat)
            .HasMaxLength(20)
            .IsUnicode(false)
            .IsRequired()
            .HasDefaultValue(Barcode.FormatCode128);

        builder.Property(b => b.Source)
            .HasMaxLength(20)
            .IsUnicode(false)
            .IsRequired()
            .HasDefaultValue(Barcode.SourceGenerated);

        builder.Property(b => b.GeneratedAtUtc)
            .IsRequired()
            .HasDefaultValueSql("GETUTCDATE()");

        builder.Property(b => b.LastModifiedAtUtc)
            .IsRequired(false);

        // Unique composite indexes per tenant
        builder.HasIndex(b => b.TenantId);

        builder.HasIndex(b => new { b.TenantId, b.ProductId })
            .IsUnique();

        builder.HasIndex(b => new { b.TenantId, b.BarcodeNumber })
            .IsUnique();

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(b => b.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        // Foreign keys with DeleteBehavior.Restrict
        builder.HasOne(b => b.Product)
            .WithOne(p => p.Barcode)
            .HasForeignKey<Barcode>(b => new { b.TenantId, b.ProductId })
            .HasPrincipalKey<Product>(p => new { p.TenantId, p.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(b => b.Reservation)
            .WithOne(r => r.Barcode)
            .HasPrincipalKey<BarcodeReservation>(r => new { r.TenantId, r.BarcodeNumber })
            .HasForeignKey<Barcode>(b => new { b.TenantId, b.BarcodeNumber })
            .OnDelete(DeleteBehavior.Restrict);
    }
}
