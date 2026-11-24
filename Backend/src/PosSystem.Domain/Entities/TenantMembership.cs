using PosSystem.Domain.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Represents a user's scoped membership in a specific store (tenant).
/// Enforces mandatory personal PIN, token versioning, and lockout policies.
/// </summary>
public class TenantMembership : AuditableEntity<Guid>, IAggregateRoot
{
    public Guid TenantId { get; private set; }
    public int UserId { get; private set; }
    public string Role { get; private set; } = StoreRoles.Cashier;
    public string Status { get; private set; } = MembershipStatus.PendingPinEnrollment;
    public string SalesVisibilityScope { get; private set; } = Domain.Constants.SalesVisibilityScope.OwnSalesOnly;

    // PIN Cryptographic credentials (PBKDF2-HMAC-SHA512 with 220,000 iterations & external pepper)
    public string? PinHash { get; private set; }
    public string? PinSalt { get; private set; }
    public string HashAlgorithm { get; private set; } = "SHA512";
    public int Iterations { get; private set; } = 220000;
    public string PepperVersion { get; private set; } = "v1";
    public byte? PinLength { get; private set; }

    public int FailedPinAttempts { get; private set; } = 0;
    public DateTime? LockoutEndUtc { get; private set; }
    public bool IsActive { get; private set; } = false; // False until PIN enrolled
    public int TokenVersion { get; private set; } = 1;

    // Navigation properties
    public virtual Tenant? Tenant { get; private set; }
    public virtual AppUser? User { get; private set; }

    // EF Core parameterless constructor
    protected TenantMembership() { }

    public TenantMembership(
        Guid tenantId,
        int userId,
        string role,
        string status = MembershipStatus.PendingPinEnrollment,
        string salesVisibilityScope = Domain.Constants.SalesVisibilityScope.OwnSalesOnly)
    {
        if (tenantId == Guid.Empty)
            throw new BusinessRuleValidationException("TENANT_ID_REQUIRED", "TenantId is required for membership.");
        if (userId <= 0)
            throw new BusinessRuleValidationException("USER_ID_REQUIRED", "Valid UserId is required for membership.");

        SetRole(role);
        SetSalesVisibilityScope(salesVisibilityScope);
        TenantId = tenantId;
        UserId = userId;
        Status = status;
        IsActive = status == MembershipStatus.Active;
        TokenVersion = 1;
    }

    public void SetSalesVisibilityScope(string scope)
    {
        if (string.IsNullOrWhiteSpace(scope))
            throw new BusinessRuleValidationException("SALES_VISIBILITY_SCOPE_REQUIRED", "Sales visibility scope cannot be empty.");

        if (!Domain.Constants.SalesVisibilityScope.All.Contains(scope))
            throw new BusinessRuleValidationException("INVALID_SALES_VISIBILITY_SCOPE", $"Sales visibility scope '{scope}' is invalid.");

        SalesVisibilityScope = scope;
        IncrementTokenVersion();
    }

    public void SetRole(string role)
    {
        if (string.IsNullOrWhiteSpace(role))
            throw new BusinessRuleValidationException("ROLE_REQUIRED", "Membership role cannot be empty.");

        if (!StoreRoles.All.Contains(role))
            throw new BusinessRuleValidationException("INVALID_STORE_ROLE", $"Role '{role}' is not a valid store role.");

        Role = role;
        IncrementTokenVersion();
    }

    public void EnrollPin(string pinHash, string pinSalt, string hashAlgorithm = "SHA512", int iterations = 220000, string pepperVersion = "v1", byte? pinLength = null)
    {
        if (string.IsNullOrWhiteSpace(pinHash))
            throw new BusinessRuleValidationException("PIN_HASH_REQUIRED", "PIN hash cannot be empty.");
        if (string.IsNullOrWhiteSpace(pinSalt))
            throw new BusinessRuleValidationException("PIN_SALT_REQUIRED", "PIN salt cannot be empty.");

        PinHash = pinHash;
        PinSalt = pinSalt;
        HashAlgorithm = hashAlgorithm;
        Iterations = iterations;
        PepperVersion = pepperVersion;
        PinLength = pinLength;
        Status = MembershipStatus.Active;
        IsActive = true;
        FailedPinAttempts = 0;
        LockoutEndUtc = null;
        IncrementTokenVersion();
    }

    public void UpdatePinLengthIfNull(byte length)
    {
        if (!PinLength.HasValue && length >= 4 && length <= 6)
        {
            PinLength = length;
            IncrementTokenVersion();
        }
    }

    public void ResetPinCredentialsForLossOrCompromise(string activePepperVersion)
    {
        PinHash = null;
        PinSalt = null;
        PinLength = null;
        PepperVersion = activePepperVersion;
        Status = MembershipStatus.PendingPinEnrollment;
        IsActive = false;
        FailedPinAttempts = 0;
        LockoutEndUtc = null;
        IncrementTokenVersion();
    }

    public void RecordFailedPinAttempt(DateTime utcNow, int maxAttempts = 5, int lockoutMinutes = 15)
    {
        // Safe reset if the previous lockout period has already elapsed
        if (LockoutEndUtc.HasValue && utcNow >= LockoutEndUtc.Value)
        {
            FailedPinAttempts = 0;
            LockoutEndUtc = null;
        }

        FailedPinAttempts++;
        if (FailedPinAttempts >= maxAttempts)
        {
            LockoutEndUtc = utcNow.AddMinutes(lockoutMinutes);
        }
    }

    public void ResetFailedPinAttempts()
    {
        FailedPinAttempts = 0;
        LockoutEndUtc = null;
    }

    public bool IsLockedOut(DateTime utcNow)
    {
        return LockoutEndUtc.HasValue && LockoutEndUtc.Value > utcNow;
    }

    public void Activate()
    {
        if (string.IsNullOrWhiteSpace(PinHash) || string.IsNullOrWhiteSpace(PinSalt))
            throw new BusinessRuleValidationException("PIN_REQUIRED_FOR_ACTIVE_MEMBERSHIP", "Cannot activate membership without enrolled PIN credentials.");

        Status = MembershipStatus.Active;
        IsActive = true;
        IncrementTokenVersion();
    }

    public void RestorePendingPinEnrollment()
    {
        Status = MembershipStatus.PendingPinEnrollment;
        IsActive = false;
        FailedPinAttempts = 0;
        LockoutEndUtc = null;
        IncrementTokenVersion();
    }

    public void Deactivate()
    {
        Status = MembershipStatus.Deactivated;
        IsActive = false;
        IncrementTokenVersion();
    }

    public void Suspend()
    {
        Status = MembershipStatus.Suspended;
        IsActive = false;
        IncrementTokenVersion();
    }

    public void IncrementTokenVersion()
    {
        TokenVersion++;
        LastModifiedAtUtc = DateTime.UtcNow;
    }
}
