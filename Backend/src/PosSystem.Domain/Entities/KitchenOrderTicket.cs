using PosSystem.Domain.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Kitchen Order Ticket (KOT) dispatched to kitchen/bar stations for preparation tracking (Sub-Phase 4.1).
/// </summary>
public class KitchenOrderTicket : AuditableEntity<int>, IAggregateRoot, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string OrderNumber { get; private set; } = string.Empty;
    public int? SalesInvoiceId { get; private set; }
    public int? RestaurantTableId { get; private set; }
    public string? TableName { get; private set; }
    public string Station { get; private set; } = "المطبخ الرئيسي";
    public string Status { get; private set; } = KitchenOrderStatus.Pending;
    public string? Notes { get; private set; }
    public string ItemsSnapshotJson { get; private set; } = "[]";
    public DateTime? CompletedAtUtc { get; private set; }

    public virtual SalesInvoice? SalesInvoice { get; private set; }
    public virtual RestaurantTable? RestaurantTable { get; private set; }

    protected KitchenOrderTicket() { }

    public KitchenOrderTicket(
        string orderNumber,
        string itemsSnapshotJson,
        string station = "المطبخ الرئيسي",
        int? salesInvoiceId = null,
        int? restaurantTableId = null,
        string? tableName = null,
        string? notes = null)
    {
        if (string.IsNullOrWhiteSpace(orderNumber))
            throw new BusinessRuleValidationException("KOT_ORDER_NUMBER_REQUIRED", "رقم تذكرة المطبخ مطلوب.");

        OrderNumber = orderNumber.Trim();
        ItemsSnapshotJson = string.IsNullOrWhiteSpace(itemsSnapshotJson) ? "[]" : itemsSnapshotJson.Trim();
        Station = string.IsNullOrWhiteSpace(station) ? "المطبخ الرئيسي" : station.Trim();
        SalesInvoiceId = salesInvoiceId;
        RestaurantTableId = restaurantTableId;
        TableName = string.IsNullOrWhiteSpace(tableName) ? null : tableName.Trim();
        Notes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim();
        Status = KitchenOrderStatus.Pending;
    }

    public void SetStatus(string newStatus, DateTime utcNow)
    {
        if (!KitchenOrderStatus.All.Contains(newStatus))
            throw new BusinessRuleValidationException("INVALID_KOT_STATUS", $"حالة التذكرة '{newStatus}' غير صالحة.");

        Status = newStatus;
        if (newStatus == KitchenOrderStatus.Served || newStatus == KitchenOrderStatus.Ready)
        {
            CompletedAtUtc ??= utcNow;
        }
    }
}
