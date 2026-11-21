using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Tenant-scoped visual identity, receipt headers, and currency configuration.
/// </summary>
public class TenantBranding : BaseEntity<Guid>, IAggregateRoot, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string StoreName { get; private set; } = string.Empty;
    public string? LogoUrl { get; private set; }
    public string PrimaryColor { get; private set; } = "#17191C";
    public string AccentColor { get; private set; } = "#E9FF78";
    public string? ReceiptHeader { get; private set; }
    public string? ReceiptFooter { get; private set; }
    public string Currency { get; private set; } = "EGP";
    public DateTime UpdatedAtUtc { get; private set; } = DateTime.UtcNow;

    // Navigation
    public virtual Tenant? Tenant { get; private set; }

    protected TenantBranding() { }

    public TenantBranding(
        Guid tenantId,
        string storeName,
        string currency = "EGP",
        string? logoUrl = null,
        string? receiptHeader = null,
        string? receiptFooter = null,
        string primaryColor = "#17191C",
        string accentColor = "#E9FF78")
    {
        if (tenantId == Guid.Empty)
            throw new BusinessRuleValidationException("TENANT_ID_REQUIRED", "Tenant ID cannot be empty.");
        if (string.IsNullOrWhiteSpace(storeName))
            throw new BusinessRuleValidationException("STORE_NAME_REQUIRED", "Store name is required.");

        Id = Guid.NewGuid();
        TenantId = tenantId;
        SetStoreName(storeName);
        Currency = string.IsNullOrWhiteSpace(currency) ? "EGP" : currency.Trim().ToUpperInvariant();
        LogoUrl = logoUrl?.Trim();
        ReceiptHeader = receiptHeader?.Trim();
        ReceiptFooter = receiptFooter?.Trim();
        PrimaryColor = string.IsNullOrWhiteSpace(primaryColor) ? "#17191C" : primaryColor.Trim();
        AccentColor = string.IsNullOrWhiteSpace(accentColor) ? "#E9FF78" : accentColor.Trim();
        UpdatedAtUtc = DateTime.UtcNow;
    }

    public void SetStoreName(string storeName)
    {
        if (string.IsNullOrWhiteSpace(storeName))
            throw new BusinessRuleValidationException("STORE_NAME_REQUIRED", "Store name is required.");

        var trimmed = storeName.Trim();
        if (trimmed.Length < 2 || trimmed.Length > 150)
            throw new BusinessRuleValidationException("INVALID_STORE_NAME_LENGTH", "Store name must be between 2 and 150 characters.");

        StoreName = trimmed;
        UpdatedAtUtc = DateTime.UtcNow;
    }

    public void UpdateBranding(string storeName, string currency, string? logoUrl, string? receiptHeader, string? receiptFooter, string primaryColor, string accentColor)
    {
        SetStoreName(storeName);
        Currency = string.IsNullOrWhiteSpace(currency) ? "EGP" : currency.Trim().ToUpperInvariant();
        LogoUrl = logoUrl?.Trim();
        ReceiptHeader = receiptHeader?.Trim();
        ReceiptFooter = receiptFooter?.Trim();
        PrimaryColor = string.IsNullOrWhiteSpace(primaryColor) ? "#17191C" : primaryColor.Trim();
        AccentColor = string.IsNullOrWhiteSpace(accentColor) ? "#E9FF78" : accentColor.Trim();
        UpdatedAtUtc = DateTime.UtcNow;
    }
}
