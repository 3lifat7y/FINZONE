using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Reusable restaurant modifier group (e.g., Cheese Add-ons, Cooking Level, Sauces)
/// containing priced options selectable in POS and attachable to menu dishes.
/// </summary>
public class RestaurantModifierGroup : AuditableEntity<int>, IAggregateRoot, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string Name { get; private set; } = string.Empty;
    public string SelectionType { get; private set; } = "Multiple"; // Single | Multiple
    public bool IsRequired { get; private set; }
    public int DisplayOrder { get; private set; }
    public bool IsActive { get; private set; } = true;

    private readonly List<RestaurantModifierOption> _options = new();
    public virtual IReadOnlyCollection<RestaurantModifierOption> Options => _options.AsReadOnly();

    protected RestaurantModifierGroup() { }

    public RestaurantModifierGroup(
        string name,
        string selectionType = "Multiple",
        bool isRequired = false,
        int displayOrder = 0,
        bool isActive = true)
    {
        UpdateDetails(name, selectionType, isRequired, displayOrder, isActive);
    }

    public void UpdateDetails(
        string name,
        string selectionType,
        bool isRequired,
        int displayOrder,
        bool isActive)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new BusinessRuleValidationException("MODIFIER_GROUP_NAME_REQUIRED", "اسم مجموعة الإضافات مطلوب.");

        var normalizedSelection = string.Equals(selectionType?.Trim(), "Single", StringComparison.OrdinalIgnoreCase)
            ? "Single"
            : "Multiple";

        Name = name.Trim();
        SelectionType = normalizedSelection;
        IsRequired = isRequired;
        DisplayOrder = Math.Max(0, displayOrder);
        IsActive = isActive;
    }

    public void AddOption(string name, decimal extraPrice, bool isAvailable = true, int displayOrder = 0)
    {
        _options.Add(new RestaurantModifierOption(Id, name, extraPrice, isAvailable, displayOrder));
    }

    public void ClearOptionsForReplace(DateTime utcNow)
    {
        foreach (var opt in _options)
        {
            opt.IsDeleted = true;
            opt.DeletedAtUtc = utcNow;
        }
    }
}
