using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Tenant-scoped operational settings (timezone, auto-lock duration, thermal printer width, industry preferences).
/// Invariant: Under no circumstances does this entity permit disabling or bypassing mandatory personal PIN.
/// </summary>
public class TenantSetting : BaseEntity<Guid>, IAggregateRoot, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string Timezone { get; private set; } = "Africa/Cairo";
    public int AutoLockDurationSeconds { get; private set; } = 300;
    public int ThermalPrinterWidthMm { get; private set; } = 80;
    public string? IndustrySettingsJson { get; private set; }
    public DateTime UpdatedAtUtc { get; private set; } = DateTime.UtcNow;

    // Navigation
    public virtual Tenant? Tenant { get; private set; }

    protected TenantSetting() { }

    public TenantSetting(
        Guid tenantId,
        string timezone = "Africa/Cairo",
        int autoLockDurationSeconds = 300,
        int thermalPrinterWidthMm = 80,
        string? industrySettingsJson = null)
    {
        if (tenantId == Guid.Empty)
            throw new BusinessRuleValidationException("TENANT_ID_REQUIRED", "Tenant ID cannot be empty.");

        Id = Guid.NewGuid();
        TenantId = tenantId;
        Timezone = string.IsNullOrWhiteSpace(timezone) ? "Africa/Cairo" : timezone.Trim();
        SetAutoLockDuration(autoLockDurationSeconds);
        SetThermalPrinterWidth(thermalPrinterWidthMm);
        IndustrySettingsJson = industrySettingsJson?.Trim();
        UpdatedAtUtc = DateTime.UtcNow;
    }

    public void SetAutoLockDuration(int seconds)
    {
        if (seconds < 30 || seconds > 3600)
            throw new BusinessRuleValidationException("INVALID_AUTOLOCK_DURATION", "Auto-lock duration must be between 30 and 3600 seconds.");

        AutoLockDurationSeconds = seconds;
        UpdatedAtUtc = DateTime.UtcNow;
    }

    public void SetThermalPrinterWidth(int widthMm)
    {
        if (widthMm != 58 && widthMm != 80)
            throw new BusinessRuleValidationException("INVALID_PRINTER_WIDTH", "Thermal printer width must be either 58mm or 80mm.");

        ThermalPrinterWidthMm = widthMm;
        UpdatedAtUtc = DateTime.UtcNow;
    }

    public void UpdateSettings(string timezone, int autoLockDurationSeconds, int thermalPrinterWidthMm, string? industrySettingsJson)
    {
        Timezone = string.IsNullOrWhiteSpace(timezone) ? "Egypt Standard Time" : timezone.Trim();
        SetAutoLockDuration(autoLockDurationSeconds);
        SetThermalPrinterWidth(thermalPrinterWidthMm);
        IndustrySettingsJson = industrySettingsJson?.Trim();
        UpdatedAtUtc = DateTime.UtcNow;
    }
}
