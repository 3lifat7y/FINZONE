using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class ReturnItemConfiguration : IEntityTypeConfiguration<ReturnItem>
{
    public void Configure(EntityTypeBuilder<ReturnItem> builder)
    {
        builder.ToTable("ReturnItems", t =>
        {
            t.HasCheckConstraint("CK_ReturnItems_QuantityReturned", "[QuantityReturned] > 0");
            t.HasCheckConstraint("CK_ReturnItems_UnitRefundPrice", "[UnitRefundPrice] >= 0");
            t.HasCheckConstraint("CK_ReturnItems_LineTotalRefund", "[LineTotalRefund] >= 0");
        });

        builder.HasKey(i => i.Id);

        builder.Property(i => i.ReturnId)
            .IsRequired();

        builder.Property(i => i.SalesInvoiceItemId)
            .IsRequired();

        builder.Property(i => i.ProductId)
            .IsRequired();

        builder.Property(i => i.ProductNameSnapshot)
            .HasMaxLength(200)
            .IsRequired();

        builder.Property(i => i.QuantityReturned)
            .IsRequired();

        builder.Property(i => i.UnitRefundPrice)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.Property(i => i.LineTotalRefund)
            .HasPrecision(18, 4)
            .IsRequired();

        builder.HasQueryFilter(i => !i.Return!.IsDeleted);

        builder.HasOne(i => i.Return)
            .WithMany(r => r.Items)
            .HasForeignKey(i => i.ReturnId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(i => i.SalesInvoiceItem)
            .WithMany()
            .HasForeignKey(i => i.SalesInvoiceItemId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(i => i.Product)
            .WithMany()
            .HasForeignKey(i => i.ProductId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(i => i.ReturnId)
            .HasDatabaseName("IX_ReturnItems_ReturnId");

        builder.HasIndex(i => i.SalesInvoiceItemId)
            .HasDatabaseName("IX_ReturnItems_SalesInvoiceItemId");

        builder.HasIndex(i => i.ProductId)
            .HasDatabaseName("IX_ReturnItems_ProductId");
    }
}
