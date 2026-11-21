using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Represents an authenticated physical terminal session bound to a user, tenant membership, and device.
/// Supports terminal locking, PIN unlock, and monotonic SessionVersion fencing.
/// </summary>
public class TerminalSession : AuditableEntity<Guid>, IAggregateRoot
{
    public Guid TenantId { get; private set; }
    public int UserId { get; private set; }
    public Guid TenantMembershipId { get; private set; }
    public string DeviceId { get; private set; } = string.Empty;

    public bool IsActive { get; private set; } = true;
    public bool IsLocked { get; private set; } = false;
    public int SessionVersion { get; private set; } = 1;

    public DateTime LastActivityAtUtc { get; private set; } = DateTime.UtcNow;
    public DateTime? TerminatedAtUtc { get; private set; }
    public string? TerminationReason { get; private set; }

    // Navigation properties
    public virtual Tenant? Tenant { get; private set; }
    public virtual AppUser? User { get; private set; }
    public virtual TenantMembership? TenantMembership { get; private set; }

    // EF Core parameterless constructor
    protected TerminalSession() { }

    public TerminalSession(Guid tenantId, int userId, Guid tenantMembershipId, string deviceId)
    {
        if (tenantId == Guid.Empty)
            throw new BusinessRuleValidationException("TENANT_ID_REQUIRED", "TenantId is required for terminal session.");
        if (userId <= 0)
            throw new BusinessRuleValidationException("USER_ID_REQUIRED", "Valid UserId is required for terminal session.");
        if (tenantMembershipId == Guid.Empty)
            throw new BusinessRuleValidationException("MEMBERSHIP_ID_REQUIRED", "TenantMembershipId is required for terminal session.");

        Id = Guid.NewGuid();
        TenantId = tenantId;
        UserId = userId;
        TenantMembershipId = tenantMembershipId;
        DeviceId = string.IsNullOrWhiteSpace(deviceId) ? "DefaultDevice" : deviceId.Trim();
        IsActive = true;
        IsLocked = false;
        SessionVersion = 1;
        CreatedAtUtc = DateTime.UtcNow;
        LastActivityAtUtc = DateTime.UtcNow;
    }

    public void Lock()
    {
        if (!IsActive)
            throw new BusinessRuleValidationException("CANNOT_LOCK_TERMINATED_SESSION", "Cannot lock an inactive or terminated terminal session.");

        IsLocked = true;
        IncrementSessionVersion();
    }

    public void Unlock()
    {
        if (!IsActive)
            throw new BusinessRuleValidationException("CANNOT_UNLOCK_TERMINATED_SESSION", "Cannot unlock an inactive or terminated terminal session.");

        IsLocked = false;
        IncrementSessionVersion();
    }

    public void Terminate(string reason)
    {
        if (!IsActive)
            return; // Already terminated

        IsActive = false;
        IsLocked = false;
        TerminatedAtUtc = DateTime.UtcNow;
        TerminationReason = reason;
        IncrementSessionVersion();
    }

    public void UpdateActivity(DateTime utcNow)
    {
        LastActivityAtUtc = utcNow;
    }

    public void IncrementSessionVersion()
    {
        SessionVersion++;
        LastModifiedAtUtc = DateTime.UtcNow;
    }
}
