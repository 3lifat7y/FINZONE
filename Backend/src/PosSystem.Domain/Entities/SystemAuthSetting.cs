using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Singleton system-level authentication configuration storing the shared POS PIN hash.
/// </summary>
public class SystemAuthSetting : AuditableEntity<int>, IAggregateRoot
{
    public const int SingletonId = 1;

    public string PinHash { get; private set; } = string.Empty;
    public DateTime? PinLastChangedAtUtc { get; private set; }
    public int AutoLockTimeoutMinutes { get; private set; } = 10;

    // EF Core parameterless constructor
    protected SystemAuthSetting() { }

    public SystemAuthSetting(string pinHash, DateTime? pinLastChangedAtUtc = null, int autoLockTimeoutMinutes = 10)
    {
        Id = SingletonId;
        SetPinHash(pinHash, pinLastChangedAtUtc);
        SetAutoLockTimeoutMinutes(autoLockTimeoutMinutes);
    }

    public void SetPinHash(string pinHash, DateTime? pinLastChangedAtUtc = null)
    {
        if (string.IsNullOrWhiteSpace(pinHash))
        {
            throw new BusinessRuleValidationException("PIN_HASH_REQUIRED", "System PIN hash cannot be empty.");
        }

        PinHash = pinHash;
        PinLastChangedAtUtc = pinLastChangedAtUtc ?? DateTime.UtcNow;
    }

    public void SetAutoLockTimeoutMinutes(int minutes)
    {
        if (minutes < 1 || minutes > 180)
        {
            throw new BusinessRuleValidationException("INVALID_AUTO_LOCK_TIMEOUT", "Auto lock duration must be between 1 and 180 minutes.");
        }

        AutoLockTimeoutMinutes = minutes;
    }
}
