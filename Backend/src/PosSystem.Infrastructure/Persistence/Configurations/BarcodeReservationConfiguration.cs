using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class BarcodeReservationConfiguration : IEntityTypeConfiguration<BarcodeReservation>
{
    public void Configure(EntityTypeBuilder<BarcodeReservation> builder)
    {
        builder.ToTable("BarcodeReservations");

        // BarcodeNumber is Primary Key enforcing absolute global uniqueness
        builder.HasKey(r => r.BarcodeNumber);

        builder.Property(r => r.BarcodeNumber)
            .HasMaxLength(50)
            .IsUnicode(false)
            .IsRequired();

        builder.Property(r => r.ProductId)
            .IsRequired();

        builder.Property(r => r.Status)
            .HasMaxLength(20)
            .IsUnicode(false)
            .IsRequired()
            .HasDefaultValue(BarcodeReservation.StatusActive);

        builder.Property(r => r.ReservedAtUtc)
            .IsRequired()
            .HasDefaultValueSql("GETUTCDATE()");

        builder.Property(r => r.CreatedByUserId)
            .IsRequired();

        // Index on ProductId
        builder.HasIndex(r => r.ProductId);

        // Relationships
        builder.HasOne(r => r.Product)
            .WithMany(p => p.BarcodeReservations)
            .HasForeignKey(r => r.ProductId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(r => r.CreatedByUser)
            .WithMany()
            .HasForeignKey(r => r.CreatedByUserId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
