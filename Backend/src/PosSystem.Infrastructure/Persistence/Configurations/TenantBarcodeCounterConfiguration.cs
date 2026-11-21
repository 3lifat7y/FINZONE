using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class TenantBarcodeCounterConfiguration : IEntityTypeConfiguration<TenantBarcodeCounter>
{
    public void Configure(EntityTypeBuilder<TenantBarcodeCounter> builder)
    {
        builder.ToTable("TenantBarcodeCounters");

        builder.HasKey(c => c.TenantId);

        builder.Property(c => c.TenantId)
            .ValueGeneratedNever();

        builder.Property(c => c.LastSequenceNumber)
            .IsRequired()
            .HasDefaultValue(100000L);

        builder.Property(c => c.RowVersion)
            .IsRowVersion();

        builder.HasOne(c => c.Tenant)
            .WithOne()
            .HasForeignKey<TenantBarcodeCounter>(c => c.TenantId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
