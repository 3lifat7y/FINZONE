using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class RestaurantModifierOptionConfiguration : IEntityTypeConfiguration<RestaurantModifierOption>
{
    public void Configure(EntityTypeBuilder<RestaurantModifierOption> builder)
    {
        builder.ToTable("RestaurantModifierOptions");
        builder.HasKey(o => o.Id);

        builder.Property(o => o.TenantId).IsRequired();
        builder.Property(o => o.ModifierGroupId).IsRequired();
        builder.Property(o => o.Name).HasMaxLength(120).IsRequired();
        builder.Property(o => o.ExtraPrice).HasPrecision(18, 2).IsRequired();
        builder.Property(o => o.IsAvailable).IsRequired();
        builder.Property(o => o.DisplayOrder).IsRequired();

        builder.HasIndex(o => o.TenantId);
        builder.HasIndex(o => new { o.TenantId, o.ModifierGroupId });

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(o => o.TenantId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
