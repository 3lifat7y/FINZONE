using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Individual selectable option within a RestaurantModifierGroup (e.g., Cheddar +15 EGP).
/// </summary>
public class RestaurantModifierOption : AuditableEntity<int>, ITenantEntity
{
    public Guid TenantId { get; set; }
    public int ModifierGroupId { get; private set; }
    public string Name { get; private set; } = string.Empty;
    public decimal ExtraPrice { get; private set; }
    public bool IsAvailable { get; private set; } = true;
    public int DisplayOrder { get; private set; }

    public virtual RestaurantModifierGroup? ModifierGroup { get; private set; }

    protected RestaurantModifierOption() { }

    public RestaurantModifierOption(
        int modifierGroupId,
        string name,
        decimal extraPrice,
        bool isAvailable = true,
        int displayOrder = 0)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new BusinessRuleValidationException("MODIFIER_OPTION_NAME_REQUIRED", "اسم خيار الإضافة مطلوب.");
        if (extraPrice < 0m)
            throw new BusinessRuleValidationException("INVALID_MODIFIER_PRICE", "سعر الإضافة لا يمكن أن يكون سالباً.");

        ModifierGroupId = modifierGroupId;
        Name = name.Trim();
        ExtraPrice = extraPrice;
        IsAvailable = isAvailable;
        DisplayOrder = Math.Max(0, displayOrder);
    }
}
