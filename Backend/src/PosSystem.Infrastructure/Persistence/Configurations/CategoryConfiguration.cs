using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class CategoryConfiguration : IEntityTypeConfiguration<Category>
{
    public void Configure(EntityTypeBuilder<Category> builder)
    {
        builder.ToTable("Categories");

        builder.HasKey(c => c.Id);

        builder.Property(c => c.TenantId)
            .IsRequired();

        builder.Property(c => c.Name)
            .HasMaxLength(100)
            .IsRequired();

        // Indexes
        builder.HasIndex(c => c.TenantId);

        // Unique composite index filtered for active (non-deleted) categories per tenant
        builder.HasIndex(c => new { c.TenantId, c.Name })
            .IsUnique()
            .HasFilter("[IsDeleted] = 0");

        // Composite alternate key to support composite FK references from Products
        builder.HasAlternateKey(c => new { c.TenantId, c.Id });

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(c => c.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.Property(c => c.Description)
            .HasMaxLength(500)
            .IsRequired(false);

        builder.Property(c => c.CreatedAtUtc)
            .IsRequired()
            .HasDefaultValueSql("GETUTCDATE()");

        builder.Property(c => c.CreatedByUserId)
            .IsRequired(false);

        builder.Property(c => c.LastModifiedAtUtc)
            .IsRequired(false);

        builder.Property(c => c.LastModifiedByUserId)
            .IsRequired(false);

        builder.Property(c => c.IsDeleted)
            .IsRequired()
            .HasDefaultValue(false);

        builder.Property(c => c.DeletedAtUtc)
            .IsRequired(false);

        builder.Property(c => c.DeletedByUserId)
            .IsRequired(false);

        // Global soft-delete query filter
        builder.HasQueryFilter(c => !c.IsDeleted);
    }
}
