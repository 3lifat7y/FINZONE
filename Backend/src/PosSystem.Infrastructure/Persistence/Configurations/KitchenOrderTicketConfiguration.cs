using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence.Configurations;

public class KitchenOrderTicketConfiguration : IEntityTypeConfiguration<KitchenOrderTicket>
{
    public void Configure(EntityTypeBuilder<KitchenOrderTicket> builder)
    {
        builder.ToTable("KitchenOrderTickets");
        builder.HasKey(k => k.Id);

        builder.Property(k => k.TenantId).IsRequired();
        builder.Property(k => k.OrderNumber).HasMaxLength(50).IsRequired();
        builder.Property(k => k.SalesInvoiceId).IsRequired(false);
        builder.Property(k => k.RestaurantTableId).IsRequired(false);
        builder.Property(k => k.TableName).HasMaxLength(100).IsRequired(false);
        builder.Property(k => k.Station).HasMaxLength(100).IsRequired();
        builder.Property(k => k.Status).HasMaxLength(30).IsRequired();
        builder.Property(k => k.Notes).HasMaxLength(500).IsRequired(false);
        builder.Property(k => k.ItemsSnapshotJson).HasMaxLength(4000).IsRequired();
        builder.Property(k => k.CompletedAtUtc).IsRequired(false);

        builder.HasIndex(k => k.TenantId);
        builder.HasIndex(k => new { k.TenantId, k.OrderNumber })
            .IsUnique()
            .HasDatabaseName("IX_KitchenOrderTickets_TenantId_OrderNumber");

        builder.HasOne<Tenant>()
            .WithMany()
            .HasForeignKey(k => k.TenantId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(k => k.SalesInvoice)
            .WithMany()
            .HasForeignKey(k => new { k.TenantId, k.SalesInvoiceId })
            .HasPrincipalKey(s => new { s.TenantId, s.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(k => k.RestaurantTable)
            .WithMany()
            .HasForeignKey(k => new { k.TenantId, k.RestaurantTableId })
            .HasPrincipalKey(t => new { t.TenantId, t.Id })
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
