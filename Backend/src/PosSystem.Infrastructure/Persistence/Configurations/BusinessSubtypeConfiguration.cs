using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class BusinessSubtypeConfiguration : IEntityTypeConfiguration<BusinessSubtype>
{
    public void Configure(EntityTypeBuilder<BusinessSubtype> builder)
    {
        builder.ToTable("BusinessSubtypes");

        builder.HasKey(s => s.Id);
        builder.Property(s => s.Id)
            .HasMaxLength(50)
            .ValueGeneratedNever();

        builder.Property(s => s.IndustryCode)
            .HasMaxLength(50)
            .IsRequired();

        builder.Property(s => s.Name)
            .HasMaxLength(100)
            .IsRequired();

        builder.Property(s => s.NameAr)
            .HasMaxLength(100)
            .IsRequired();

        builder.Property(s => s.Description)
            .HasMaxLength(500);

        builder.Property(s => s.DescriptionAr)
            .HasMaxLength(500);

        builder.Property(s => s.DefaultCapabilitiesJson)
            .HasMaxLength(4000)
            .HasDefaultValue("[]")
            .IsRequired();

        builder.Property(s => s.DefaultConfigurationsJson)
            .HasMaxLength(4000)
            .HasDefaultValue("{}")
            .IsRequired();

        builder.Property(s => s.DisplayOrder)
            .HasDefaultValue(0)
            .IsRequired();

        builder.Property(s => s.IsActive)
            .HasDefaultValue(true)
            .IsRequired();

        builder.Property(s => s.CreatedAtUtc)
            .IsRequired();

        builder.HasOne(s => s.Industry)
            .WithMany(i => i.Subtypes)
            .HasForeignKey(s => s.IndustryCode)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(s => new { s.IndustryCode, s.IsActive, s.DisplayOrder });
    }
}
