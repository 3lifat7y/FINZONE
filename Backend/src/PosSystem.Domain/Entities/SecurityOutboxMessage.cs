using PosSystem.Domain.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Transactional Security Outbox message for reliable, fenced event delivery to distributed caches/workers.
/// Uses explicit leases (LockedUntilUtc, LeaseOwner) to prevent concurrent processing.
/// </summary>
public class SecurityOutboxMessage : BaseEntity<Guid>
{
    public string EventType { get; private set; } = string.Empty;
    public string Payload { get; private set; } = string.Empty;
    public string Status { get; private set; } = SecurityOutboxStatus.Pending;
    public int RetryCount { get; private set; } = 0;
    public DateTime CreatedAtUtc { get; private set; } = DateTime.UtcNow;

    public DateTime? LockedUntilUtc { get; private set; }
    public string? LeaseOwner { get; private set; }
    public DateTime? ProcessedAtUtc { get; private set; }
    public string? LastError { get; private set; }

    // EF Core parameterless constructor
    protected SecurityOutboxMessage() { }

    public SecurityOutboxMessage(string eventType, string payload)
    {
        if (string.IsNullOrWhiteSpace(eventType))
            throw new BusinessRuleValidationException("EVENT_TYPE_REQUIRED", "EventType is required for security outbox message.");

        Id = Guid.NewGuid();
        EventType = eventType;
        Payload = payload;
        Status = SecurityOutboxStatus.Pending;
        CreatedAtUtc = DateTime.UtcNow;
    }

    public void ClaimLease(string workerId, DateTime leaseExpirationUtc)
    {
        LeaseOwner = workerId;
        LockedUntilUtc = leaseExpirationUtc;
        Status = SecurityOutboxStatus.Processing;
    }

    public void MarkProcessed()
    {
        Status = SecurityOutboxStatus.Processed;
        ProcessedAtUtc = DateTime.UtcNow;
        LockedUntilUtc = null;
        LeaseOwner = null;
    }

    public void RecordFailure(string error, int maxRetries = 5)
    {
        LastError = error;
        RetryCount++;
        LockedUntilUtc = null;
        LeaseOwner = null;

        if (RetryCount >= maxRetries)
        {
            Status = SecurityOutboxStatus.DeadLetter;
        }
        else
        {
            Status = SecurityOutboxStatus.Pending;
        }
    }
}
