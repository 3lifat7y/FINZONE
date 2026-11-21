using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Platform-level business subtype definition (e.g. Supermarket, Perfumes, Community Pharmacy).
/// </summary>
public class BusinessSubtype : BaseEntity<string>, IAggregateRoot
{
    public string Code => Id;
    public string IndustryCode { get; private set; } = string.Empty;
    public string Name { get; private set; } = string.Empty;
    public string NameAr { get; private set; } = string.Empty;
    public string? Description { get; private set; }
    public string? DescriptionAr { get; private set; }
    public int DisplayOrder { get; private set; } = 0;
    public bool IsActive { get; private set; } = true;
    public string DefaultCapabilitiesJson { get; private set; } = "[]";
    public string DefaultConfigurationsJson { get; private set; } = "{}";
    public DateTime CreatedAtUtc { get; private set; } = DateTime.UtcNow;

    // Navigation
    public virtual Industry? Industry { get; private set; }

    protected BusinessSubtype() { }

    public BusinessSubtype(
        string code,
        string industryCode,
        string name,
        string nameAr,
        string? description = null,
        string? descriptionAr = null,
        int displayOrder = 0,
        bool isActive = true,
        string defaultCapabilitiesJson = "[]",
        string defaultConfigurationsJson = "{}")
    {
        if (string.IsNullOrWhiteSpace(code))
            throw new BusinessRuleValidationException("SUBTYPE_CODE_REQUIRED", "Subtype code is required.");
        if (string.IsNullOrWhiteSpace(industryCode))
            throw new BusinessRuleValidationException("INDUSTRY_CODE_REQUIRED", "Industry code is required.");
        if (string.IsNullOrWhiteSpace(name))
            throw new BusinessRuleValidationException("SUBTYPE_NAME_REQUIRED", "Subtype English name is required.");
        if (string.IsNullOrWhiteSpace(nameAr))
            throw new BusinessRuleValidationException("SUBTYPE_NAME_AR_REQUIRED", "Subtype Arabic name is required.");

        Id = code.Trim().ToUpperInvariant();
        IndustryCode = industryCode.Trim().ToUpperInvariant();
        Name = name.Trim();
        NameAr = nameAr.Trim();
        Description = description?.Trim();
        DescriptionAr = descriptionAr?.Trim();
        DisplayOrder = displayOrder;
        IsActive = isActive;
        DefaultCapabilitiesJson = string.IsNullOrWhiteSpace(defaultCapabilitiesJson) ? "[]" : defaultCapabilitiesJson.Trim();
        DefaultConfigurationsJson = string.IsNullOrWhiteSpace(defaultConfigurationsJson) ? "{}" : defaultConfigurationsJson.Trim();
        CreatedAtUtc = DateTime.UtcNow;
    }

    public void SetCapabilitiesAndConfigurations(string capabilitiesJson, string configurationsJson)
    {
        DefaultCapabilitiesJson = string.IsNullOrWhiteSpace(capabilitiesJson) ? "[]" : capabilitiesJson.Trim();
        DefaultConfigurationsJson = string.IsNullOrWhiteSpace(configurationsJson) ? "{}" : configurationsJson.Trim();
    }

    public void Activate() => IsActive = true;
    public void Deactivate() => IsActive = false;
    public void SetDisplayOrder(int order) => DisplayOrder = order;
}
