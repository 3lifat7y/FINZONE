using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Tenant-scoped association mapping an isolated store to its selected industry, subtype, and configured capabilities.
/// </summary>
public class TenantIndustryProfile : BaseEntity<Guid>, IAggregateRoot, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string IndustryCode { get; private set; } = string.Empty;
    public string SubtypeCode { get; private set; } = string.Empty;
    public string ConfiguredCapabilitiesJson { get; private set; } = "[]";
    public string CustomConfigurationsJson { get; private set; } = "{}";
    public DateTime CreatedAtUtc { get; private set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; private set; } = DateTime.UtcNow;

    // Navigation
    public virtual Tenant? Tenant { get; private set; }
    public virtual Industry? Industry { get; private set; }
    public virtual BusinessSubtype? Subtype { get; private set; }

    protected TenantIndustryProfile() { }

    public TenantIndustryProfile(
        Guid tenantId,
        string industryCode,
        string subtypeCode,
        string configuredCapabilitiesJson = "[]",
        string customConfigurationsJson = "{}")
    {
        if (tenantId == Guid.Empty)
            throw new BusinessRuleValidationException("TENANT_ID_REQUIRED", "Tenant ID cannot be empty.");
        if (string.IsNullOrWhiteSpace(industryCode))
            throw new BusinessRuleValidationException("INDUSTRY_CODE_REQUIRED", "Industry code cannot be empty.");
        if (string.IsNullOrWhiteSpace(subtypeCode))
            throw new BusinessRuleValidationException("SUBTYPE_CODE_REQUIRED", "Subtype code cannot be empty.");

        Id = Guid.NewGuid();
        TenantId = tenantId;
        IndustryCode = industryCode.Trim().ToUpperInvariant();
        SubtypeCode = subtypeCode.Trim().ToUpperInvariant();
        ConfiguredCapabilitiesJson = string.IsNullOrWhiteSpace(configuredCapabilitiesJson) ? "[]" : configuredCapabilitiesJson.Trim();
        CustomConfigurationsJson = string.IsNullOrWhiteSpace(customConfigurationsJson) ? "{}" : customConfigurationsJson.Trim();
        CreatedAtUtc = DateTime.UtcNow;
        UpdatedAtUtc = DateTime.UtcNow;
    }

    public void UpdateProfile(string industryCode, string subtypeCode, string capabilitiesJson, string configurationsJson)
    {
        if (string.IsNullOrWhiteSpace(industryCode))
            throw new BusinessRuleValidationException("INDUSTRY_CODE_REQUIRED", "Industry code cannot be empty.");
        if (string.IsNullOrWhiteSpace(subtypeCode))
            throw new BusinessRuleValidationException("SUBTYPE_CODE_REQUIRED", "Subtype code cannot be empty.");

        IndustryCode = industryCode.Trim().ToUpperInvariant();
        SubtypeCode = subtypeCode.Trim().ToUpperInvariant();
        ConfiguredCapabilitiesJson = string.IsNullOrWhiteSpace(capabilitiesJson) ? "[]" : capabilitiesJson.Trim();
        CustomConfigurationsJson = string.IsNullOrWhiteSpace(configurationsJson) ? "{}" : configurationsJson.Trim();
        UpdatedAtUtc = DateTime.UtcNow;
    }
}
