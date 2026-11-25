using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class RestaurantTableConfiguration : IEntityTypeConfiguration<RestaurantTable>
{
    public void Configure(EntityTypeBuilder<RestaurantTable> builder)
    {
        builder.ToTable("RestaurantTables");
        builder.HasKey(t => t.Id);

        builder.Property(t => t.TenantId).IsRequired();
        builder.Property(t => t.TableNumber).HasMaxLength(30).IsRequired();
        builder.Property(t => t.Name).HasMaxLength(100).IsRequired();
        builder.Property(t => t.Zone).HasMaxLength(100).IsRequired();
        builder.Property(t => t.Capacity).IsRequired();
        builder.Property(t => t.Status).HasMaxLength(30).IsRequired();
        builder.Property(t => t.ActiveDraftId).IsRequired(false);

        builder.HasIndex(t => t.TenantId);
        builder.HasIndex(t => new { t.TenantId, t.TableNumber })
            .IsUnique()
            .HasFilter("[IsDeleted] = 0")
            .HasDatabaseName("IX_RestaurantTables_TenantId_TableNumber");

        builder.HasAlternateKey(t => new { t.TenantId, t.Id });

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(t => t.TenantId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
