using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class RestaurantModifierGroupConfiguration : IEntityTypeConfiguration<RestaurantModifierGroup>
{
    public void Configure(EntityTypeBuilder<RestaurantModifierGroup> builder)
    {
        builder.ToTable("RestaurantModifierGroups");
        builder.HasKey(g => g.Id);

        builder.Property(g => g.TenantId).IsRequired();
        builder.Property(g => g.Name).HasMaxLength(120).IsRequired();
        builder.Property(g => g.SelectionType).HasMaxLength(20).IsRequired();
        builder.Property(g => g.IsRequired).IsRequired();
        builder.Property(g => g.DisplayOrder).IsRequired();
        builder.Property(g => g.IsActive).IsRequired();

        builder.HasIndex(g => g.TenantId);
        builder.HasIndex(g => new { g.TenantId, g.Name })
            .IsUnique()
            .HasFilter("[IsDeleted] = 0")
            .HasDatabaseName("IX_RestaurantModifierGroups_TenantId_Name");

        builder.HasAlternateKey(g => new { g.TenantId, g.Id });

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(g => g.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(g => g.Options)
            .WithOne(o => o.ModifierGroup)
            .HasForeignKey(o => o.ModifierGroupId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
