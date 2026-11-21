using PosSystem.Domain.Common;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Immutable audit trail tracking state transitions of payment transactions.
/// </summary>
public class PaymentAuditLog : BaseEntity<Guid>
{
    public Guid TransactionId { get; private set; }
    public string? PreviousStatus { get; private set; }
    public string NewStatus { get; private set; } = string.Empty;
    public string Action { get; private set; } = string.Empty;
    public int? TriggeredByUserId { get; private set; }
    public string? Details { get; private set; }
    public DateTime TimestampUtc { get; private set; } = DateTime.UtcNow;

    protected PaymentAuditLog() { }

    public PaymentAuditLog(
        Guid transactionId,
        string? previousStatus,
        string newStatus,
        string action,
        int? triggeredByUserId = null,
        string? details = null)
    {
        Id = Guid.NewGuid();
        TransactionId = transactionId;
        PreviousStatus = previousStatus;
        NewStatus = newStatus;
        Action = action;
        TriggeredByUserId = triggeredByUserId;
        Details = details;
        TimestampUtc = DateTime.UtcNow;
    }
}
