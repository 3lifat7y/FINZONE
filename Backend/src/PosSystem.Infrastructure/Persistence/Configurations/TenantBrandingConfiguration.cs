using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class TenantBrandingConfiguration : IEntityTypeConfiguration<TenantBranding>
{
    public void Configure(EntityTypeBuilder<TenantBranding> builder)
    {
        builder.ToTable("TenantBrandings");

        builder.HasKey(b => b.Id);
        builder.Property(b => b.Id)
            .ValueGeneratedNever();

        builder.Property(b => b.TenantId)
            .IsRequired();

        builder.Property(b => b.StoreName)
            .HasMaxLength(150)
            .IsRequired();

        builder.Property(b => b.Currency)
            .HasMaxLength(10)
            .HasDefaultValue("EGP")
            .IsRequired();

        builder.Property(b => b.LogoUrl)
            .HasMaxLength(1000);

        builder.Property(b => b.PrimaryColor)
            .HasMaxLength(20)
            .HasDefaultValue("#17191C")
            .IsRequired();

        builder.Property(b => b.AccentColor)
            .HasMaxLength(20)
            .HasDefaultValue("#E9FF78")
            .IsRequired();

        builder.Property(b => b.ReceiptHeader)
            .HasMaxLength(500);

        builder.Property(b => b.ReceiptFooter)
            .HasMaxLength(500);

        builder.Property(b => b.UpdatedAtUtc)
            .IsRequired();

        builder.HasOne(b => b.Tenant)
            .WithMany()
            .HasForeignKey(b => b.TenantId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(b => b.TenantId)
            .IsUnique()
            .HasDatabaseName("IX_TenantBrandings_TenantId");
    }
}
