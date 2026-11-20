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

        // Unique indexes
        builder.HasIndex(b => b.ProductId)
            .IsUnique();

        builder.HasIndex(b => b.BarcodeNumber)
            .IsUnique();

        // Foreign keys with DeleteBehavior.Restrict
        builder.HasOne(b => b.Product)
            .WithOne(p => p.Barcode)
            .HasForeignKey<Barcode>(b => b.ProductId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(b => b.Reservation)
            .WithOne(r => r.Barcode)
            .HasPrincipalKey<BarcodeReservation>(r => r.BarcodeNumber)
            .HasForeignKey<Barcode>(b => b.BarcodeNumber)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
