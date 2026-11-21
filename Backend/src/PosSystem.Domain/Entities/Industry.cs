using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Platform-level commercial industry definition (e.g. Food Retail, Fashion, Healthcare).
/// </summary>
public class Industry : BaseEntity<string>, IAggregateRoot
{
    public string Code => Id;
    public string Name { get; private set; } = string.Empty;
    public string NameAr { get; private set; } = string.Empty;
    public string? Description { get; private set; }
    public string? DescriptionAr { get; private set; }
    public string Icon { get; private set; } = "store";
    public int DisplayOrder { get; private set; } = 0;
    public bool IsActive { get; private set; } = true;
    public DateTime CreatedAtUtc { get; private set; } = DateTime.UtcNow;

    // Navigation
    private readonly List<BusinessSubtype> _subtypes = [];
    public virtual IReadOnlyCollection<BusinessSubtype> Subtypes => _subtypes.AsReadOnly();

    protected Industry() { }

    public Industry(
        string code,
        string name,
        string nameAr,
        string? description = null,
        string? descriptionAr = null,
        string icon = "store",
        int displayOrder = 0,
        bool isActive = true)
    {
        if (string.IsNullOrWhiteSpace(code))
            throw new BusinessRuleValidationException("INDUSTRY_CODE_REQUIRED", "Industry code is required.");
        if (string.IsNullOrWhiteSpace(name))
            throw new BusinessRuleValidationException("INDUSTRY_NAME_REQUIRED", "Industry English name is required.");
        if (string.IsNullOrWhiteSpace(nameAr))
            throw new BusinessRuleValidationException("INDUSTRY_NAME_AR_REQUIRED", "Industry Arabic name is required.");

        Id = code.Trim().ToUpperInvariant();
        SetName(name, nameAr);
        Description = description?.Trim();
        DescriptionAr = descriptionAr?.Trim();
        Icon = string.IsNullOrWhiteSpace(icon) ? "store" : icon.Trim();
        DisplayOrder = displayOrder;
        IsActive = isActive;
        CreatedAtUtc = DateTime.UtcNow;
    }

    public void SetName(string name, string nameAr)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new BusinessRuleValidationException("INDUSTRY_NAME_REQUIRED", "Industry name is required.");
        if (string.IsNullOrWhiteSpace(nameAr))
            throw new BusinessRuleValidationException("INDUSTRY_NAME_AR_REQUIRED", "Industry Arabic name is required.");

        Name = name.Trim();
        NameAr = nameAr.Trim();
    }

    public void Activate() => IsActive = true;
    public void Deactivate() => IsActive = false;
    public void SetDisplayOrder(int order) => DisplayOrder = order;

    public void AddSubtype(BusinessSubtype subtype)
    {
        if (subtype == null) throw new ArgumentNullException(nameof(subtype));
        if (!_subtypes.Any(s => s.Code == subtype.Code))
        {
            _subtypes.Add(subtype);
        }
    }
}
