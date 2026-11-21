using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Represents a durable idempotent store-switching operation receipt.
/// Facilitates two-phase store switching and post-commit token recovery.
/// </summary>
public class StoreSwitchOperation
{
    public Guid OperationId { get; private set; } // PK
    public int UserId { get; private set; }
    public Guid SourceSessionId { get; private set; }
    public Guid SourceTenantId { get; private set; }
    public Guid TargetTenantId { get; private set; }
    public Guid TargetMembershipId { get; private set; }
    public Guid TargetSessionId { get; private set; }
    public string RecoverySecretHash { get; private set; } = string.Empty; // SHA-256 of client recoveryChallenge

    public string Status { get; private set; } = StoreSwitchStatus.Processing;
    public int FailedRecoveryAttempts { get; private set; } = 0;

    public DateTime CreatedAtUtc { get; private set; } = DateTime.UtcNow;
    public DateTime ExpiresAtUtc { get; private set; }
    public DateTime? CompletedAtUtc { get; private set; }

    // EF Core parameterless constructor
    protected StoreSwitchOperation() { }

    public StoreSwitchOperation(
        Guid operationId,
        int userId,
        Guid sourceSessionId,
        Guid sourceTenantId,
        Guid targetTenantId,
        Guid targetMembershipId,
        Guid targetSessionId,
        string recoverySecretHash,
        DateTime? expiresAtUtc = null)
    {
        if (operationId == Guid.Empty)
            throw new BusinessRuleValidationException("OPERATION_ID_REQUIRED", "OperationId is required.");
        if (string.IsNullOrWhiteSpace(recoverySecretHash))
            throw new BusinessRuleValidationException("RECOVERY_SECRET_HASH_REQUIRED", "RecoverySecretHash is required.");

        OperationId = operationId;
        UserId = userId;
        SourceSessionId = sourceSessionId;
        SourceTenantId = sourceTenantId;
        TargetTenantId = targetTenantId;
        TargetMembershipId = targetMembershipId;
        TargetSessionId = targetSessionId;
        RecoverySecretHash = recoverySecretHash;
        Status = StoreSwitchStatus.Processing;
        CreatedAtUtc = DateTime.UtcNow;
        ExpiresAtUtc = expiresAtUtc ?? DateTime.UtcNow.AddMinutes(5); // 5-minute recovery expiration
    }

    public void MarkCommitted()
    {
        Status = StoreSwitchStatus.Committed;
    }

    public void MarkCompleted()
    {
        Status = StoreSwitchStatus.Completed;
        CompletedAtUtc = DateTime.UtcNow;
    }

    public void MarkCompromised()
    {
        Status = StoreSwitchStatus.Compromised;
    }

    public void MarkExpired()
    {
        Status = StoreSwitchStatus.Expired;
    }

    public void RecordFailedAttempt(int maxAttempts = 3)
    {
        FailedRecoveryAttempts++;
        if (FailedRecoveryAttempts >= maxAttempts)
        {
            MarkCompromised();
        }
    }

    public bool IsExpired(DateTime utcNow) => utcNow >= ExpiresAtUtc;
}
