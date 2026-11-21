using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class ManualPaymentConfigurationConfiguration : IEntityTypeConfiguration<ManualPaymentConfiguration>
{
    public void Configure(EntityTypeBuilder<ManualPaymentConfiguration> builder)
    {
        builder.ToTable("ManualPaymentConfigurations");
        builder.HasKey(c => c.Id);
        builder.Property(c => c.Id).HasDefaultValueSql("NEWSEQUENTIALID()");

        builder.Property(c => c.MethodCode).IsRequired().HasMaxLength(50);
        builder.HasIndex(c => c.MethodCode).IsUnique();

        builder.Property(c => c.DisplayName).IsRequired().HasMaxLength(100);
        builder.Property(c => c.AccountIdentifier).IsRequired().HasMaxLength(150);
        builder.Property(c => c.AccountName).IsRequired().HasMaxLength(150);
        builder.Property(c => c.Instructions).IsRequired().HasMaxLength(2000);
        builder.Property(c => c.IsActive).IsRequired().HasDefaultValue(true);
        builder.Property(c => c.UpdatedAtUtc).IsRequired().HasDefaultValueSql("GETUTCDATE()");

        builder.HasOne<AppUser>()
               .WithMany()
               .HasForeignKey(c => c.UpdatedByUserId)
               .OnDelete(DeleteBehavior.SetNull);
    }
}
