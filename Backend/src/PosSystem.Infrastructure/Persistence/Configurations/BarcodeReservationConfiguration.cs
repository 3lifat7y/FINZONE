using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class BarcodeReservationConfiguration : IEntityTypeConfiguration<BarcodeReservation>
{
    public void Configure(EntityTypeBuilder<BarcodeReservation> builder)
    {
        builder.ToTable("BarcodeReservations");

        builder.Property(r => r.TenantId)
            .IsRequired();

        // Composite Primary Key enforcing per-tenant barcode reservation uniqueness
        builder.HasKey(r => new { r.TenantId, r.BarcodeNumber });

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

        // Indexes
        builder.HasIndex(r => r.TenantId);
        builder.HasIndex(r => new { r.TenantId, r.ProductId });

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(r => r.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        // Relationships
        builder.HasOne(r => r.Product)
            .WithMany(p => p.BarcodeReservations)
            .HasForeignKey(r => new { r.TenantId, r.ProductId })
            .HasPrincipalKey(p => new { p.TenantId, p.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(r => r.CreatedByUser)
            .WithMany()
            .HasForeignKey(r => r.CreatedByUserId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
