using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Platform-level administrative configuration for manual payment channels (Vodafone Cash, InstaPay, WhatsApp).
/// </summary>
public class ManualPaymentConfiguration : BaseEntity<Guid>, IAggregateRoot
{
    public string MethodCode { get; private set; } = string.Empty;
    public string DisplayName { get; private set; } = string.Empty;
    public string AccountIdentifier { get; private set; } = string.Empty;
    public string AccountName { get; private set; } = string.Empty;
    public string Instructions { get; private set; } = string.Empty;
    public bool IsActive { get; private set; } = true;
    public DateTime UpdatedAtUtc { get; private set; } = DateTime.UtcNow;
    public int? UpdatedByUserId { get; private set; }

    protected ManualPaymentConfiguration() { }

    public ManualPaymentConfiguration(
        string methodCode,
        string displayName,
        string accountIdentifier,
        string accountName,
        string instructions,
        bool isActive = true,
        int? updatedByUserId = null)
    {
        if (string.IsNullOrWhiteSpace(methodCode))
            throw new BusinessRuleValidationException("METHOD_CODE_REQUIRED", "MethodCode is required.");
        if (string.IsNullOrWhiteSpace(displayName))
            throw new BusinessRuleValidationException("DISPLAY_NAME_REQUIRED", "DisplayName is required.");

        Id = Guid.NewGuid();
        MethodCode = methodCode.Trim();
        DisplayName = displayName.Trim();
        UpdateDetails(accountIdentifier, accountName, instructions, isActive, updatedByUserId);
    }

    public void UpdateDetails(
        string accountIdentifier,
        string accountName,
        string instructions,
        bool isActive,
        int? updatedByUserId = null)
    {
        AccountIdentifier = accountIdentifier?.Trim() ?? string.Empty;
        AccountName = accountName?.Trim() ?? string.Empty;
        Instructions = instructions?.Trim() ?? string.Empty;
        IsActive = isActive;
        UpdatedAtUtc = DateTime.UtcNow;
        UpdatedByUserId = updatedByUserId;
    }
}
