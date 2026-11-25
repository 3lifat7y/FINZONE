using PosSystem.Domain.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Restaurant dining hall table entity supporting dine-in status tracking and draft order binding (Sub-Phase 4.1).
/// </summary>
public class RestaurantTable : AuditableEntity<int>, IAggregateRoot, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string TableNumber { get; private set; } = string.Empty;
    public string Name { get; private set; } = string.Empty;
    public string Zone { get; private set; } = "الصالة الرئيسية";
    public int Capacity { get; private set; } = 4;
    public string Status { get; private set; } = RestaurantTableStatus.Available;
    public int? ActiveDraftId { get; private set; }

    protected RestaurantTable() { }

    public RestaurantTable(string tableNumber, string name, string zone = "الصالة الرئيسية", int capacity = 4)
    {
        UpdateDetails(tableNumber, name, zone, capacity);
        Status = RestaurantTableStatus.Available;
    }

    public void UpdateDetails(string tableNumber, string name, string zone, int capacity)
    {
        if (string.IsNullOrWhiteSpace(tableNumber))
            throw new BusinessRuleValidationException("TABLE_NUMBER_REQUIRED", "رقم الطاولة مطلوب.");
        if (string.IsNullOrWhiteSpace(name))
            throw new BusinessRuleValidationException("TABLE_NAME_REQUIRED", "اسم الطاولة مطلوب.");
        if (capacity < 1 || capacity > 100)
            throw new BusinessRuleValidationException("INVALID_TABLE_CAPACITY", "سعة الطاولة يجب أن تكون بين 1 و 100 فرد.");

        TableNumber = tableNumber.Trim();
        Name = name.Trim();
        Zone = string.IsNullOrWhiteSpace(zone) ? "الصالة الرئيسية" : zone.Trim();
        Capacity = capacity;
    }

    public void AssignDraft(int draftId)
    {
        if (draftId <= 0)
            throw new BusinessRuleValidationException("INVALID_DRAFT_ID", "معرف المسودة غير صالح.");

        ActiveDraftId = draftId;
        Status = RestaurantTableStatus.Occupied;
    }

    public void Release()
    {
        ActiveDraftId = null;
        Status = RestaurantTableStatus.Available;
    }

    public void SetStatus(string status, int? activeDraftId = null)
    {
        if (!RestaurantTableStatus.All.Contains(status))
            throw new BusinessRuleValidationException("INVALID_TABLE_STATUS", $"حالة الطاولة '{status}' غير صالحة.");

        Status = status;
        ActiveDraftId = status == RestaurantTableStatus.Available ? null : (activeDraftId ?? ActiveDraftId);
    }
}
