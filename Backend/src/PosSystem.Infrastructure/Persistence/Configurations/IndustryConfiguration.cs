using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class IndustryConfiguration : IEntityTypeConfiguration<Industry>
{
    public void Configure(EntityTypeBuilder<Industry> builder)
    {
        builder.ToTable("Industries");

        builder.HasKey(i => i.Id);
        builder.Property(i => i.Id)
            .HasMaxLength(50)
            .ValueGeneratedNever();

        builder.Property(i => i.Name)
            .HasMaxLength(100)
            .IsRequired();

        builder.Property(i => i.NameAr)
            .HasMaxLength(100)
            .IsRequired();

        builder.Property(i => i.Description)
            .HasMaxLength(500);

        builder.Property(i => i.DescriptionAr)
            .HasMaxLength(500);

        builder.Property(i => i.Icon)
            .HasMaxLength(100)
            .HasDefaultValue("store")
            .IsRequired();

        builder.Property(i => i.DisplayOrder)
            .HasDefaultValue(0)
            .IsRequired();

        builder.Property(i => i.IsActive)
            .HasDefaultValue(true)
            .IsRequired();

        builder.Property(i => i.CreatedAtUtc)
            .IsRequired();

        builder.HasMany(i => i.Subtypes)
            .WithOne(s => s.Industry)
            .HasForeignKey(s => s.IndustryCode)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(i => new { i.IsActive, i.DisplayOrder });
    }
}
