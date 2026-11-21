using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class TenantInvoiceCounterConfiguration : IEntityTypeConfiguration<TenantInvoiceCounter>
{
    public void Configure(EntityTypeBuilder<TenantInvoiceCounter> builder)
    {
        builder.ToTable("TenantInvoiceCounters");

        builder.HasKey(c => c.TenantId);

        builder.Property(c => c.TenantId)
            .ValueGeneratedNever();

        builder.Property(c => c.LastInvoiceNumber)
            .IsRequired()
            .HasDefaultValue(100000L);

        builder.Property(c => c.LastReturnNumber)
            .IsRequired()
            .HasDefaultValue(100000L);

        builder.Property(c => c.RowVersion)
            .IsRowVersion();

        builder.HasOne(c => c.Tenant)
            .WithOne()
            .HasForeignKey<TenantInvoiceCounter>(c => c.TenantId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
