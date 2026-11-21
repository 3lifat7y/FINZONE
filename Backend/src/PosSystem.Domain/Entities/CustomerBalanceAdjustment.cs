using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Audit trail record tracking dedicated manual balance adjustments (Decision 08).
/// </summary>
public class CustomerBalanceAdjustment : BaseEntity<int>, ITenantEntity
{
    public Guid TenantId { get; set; }
    public int CustomerId { get; private set; }
    public decimal AdjustmentAmount { get; private set; }
    public decimal BalanceBefore { get; private set; }
    public decimal BalanceAfter { get; private set; }
    public string Reason { get; private set; } = string.Empty;
    public DateTime AdjustedAtUtc { get; private set; } = DateTime.UtcNow;
    public int AdjustedByUserId { get; private set; }

    // Navigation properties
    public virtual Customer? Customer { get; private set; }
    public virtual AppUser? AdjustedByUser { get; private set; }

    // EF Core parameterless constructor
    protected CustomerBalanceAdjustment() { }

    public CustomerBalanceAdjustment(
        int customerId,
        decimal adjustmentAmount,
        decimal balanceBefore,
        decimal balanceAfter,
        string reason,
        int adjustedByUserId,
        DateTime adjustedAtUtc)
    {
        if (customerId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_CUSTOMER_ID", "Valid customer ID is required.");
        }

        if (string.IsNullOrWhiteSpace(reason))
        {
            throw new BusinessRuleValidationException("ADJUSTMENT_REASON_REQUIRED", "A reason is mandatory for manual balance adjustments.");
        }

        if (adjustedByUserId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_USER_ID", "Valid user ID is required.");
        }

        var trimmedReason = reason.Trim();
        if (trimmedReason.Length > 250)
        {
            throw new BusinessRuleValidationException("INVALID_REASON_LENGTH", "Adjustment reason cannot exceed 250 characters.");
        }

        CustomerId = customerId;
        AdjustmentAmount = adjustmentAmount;
        BalanceBefore = balanceBefore;
        BalanceAfter = balanceAfter;
        Reason = trimmedReason;
        AdjustedByUserId = adjustedByUserId;
        AdjustedAtUtc = adjustedAtUtc;
    }
}
