using PosSystem.Domain.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Scoped tenant subscription contract governing active plan tier and operational status.
/// </summary>
public class TenantSubscription : AuditableEntity<Guid>, IAggregateRoot
{
    public Guid TenantId { get; private set; }
    public Guid PlanId { get; private set; }
    public string Status { get; private set; } = SubscriptionStatus.Draft;
    public string BillingCycle { get; private set; } = Constants.BillingCycle.Monthly;
    public DateTime StartDateUtc { get; private set; } = DateTime.UtcNow;
    public DateTime EndDateUtc { get; private set; } = DateTime.UtcNow.AddMonths(1);
    public DateTime? TrialEndsUtc { get; private set; }
    public DateTime? GracePeriodEndsUtc { get; private set; }
    public bool AutoRenew { get; private set; } = true;
    public DateTime? CancelledAtUtc { get; private set; }
    public string? CancellationReason { get; private set; }
    public byte[] RowVersion { get; private set; } = [];

    // Navigation
    public virtual SubscriptionPlan? Plan { get; private set; }

    protected TenantSubscription() { }

    public TenantSubscription(
        Guid tenantId,
        Guid planId,
        string status = SubscriptionStatus.Draft,
        string billingCycle = Constants.BillingCycle.Monthly,
        DateTime? startDateUtc = null,
        DateTime? endDateUtc = null,
        DateTime? trialEndsUtc = null,
        DateTime? gracePeriodEndsUtc = null,
        bool autoRenew = true)
    {
        if (tenantId == Guid.Empty)
            throw new BusinessRuleValidationException("TENANT_ID_REQUIRED", "TenantId is required.");
        if (planId == Guid.Empty)
            throw new BusinessRuleValidationException("PLAN_ID_REQUIRED", "PlanId is required.");

        Id = Guid.NewGuid();
        TenantId = tenantId;
        PlanId = planId;
        Status = status;
        BillingCycle = billingCycle;
        StartDateUtc = startDateUtc ?? DateTime.UtcNow;
        EndDateUtc = endDateUtc ?? (billingCycle == Constants.BillingCycle.Annual ? StartDateUtc.AddYears(1) : StartDateUtc.AddMonths(1));
        TrialEndsUtc = trialEndsUtc;
        GracePeriodEndsUtc = gracePeriodEndsUtc;
        AutoRenew = autoRenew;
    }

    public bool IsOperational(DateTime? evaluationTimeUtc = null)
    {
        var now = evaluationTimeUtc ?? DateTime.UtcNow;

        if (Status == SubscriptionStatus.Active)
            return true;

        if (Status == SubscriptionStatus.Trial)
            return TrialEndsUtc == null || now <= TrialEndsUtc.Value;

        if (Status == SubscriptionStatus.PastDue)
            return GracePeriodEndsUtc == null || now <= GracePeriodEndsUtc.Value;

        if (Status == SubscriptionStatus.Cancelled)
            return now <= EndDateUtc;

        return false;
    }

    public void StartTrial(int trialDays = 14)
    {
        Status = SubscriptionStatus.Trial;
        StartDateUtc = DateTime.UtcNow;
        TrialEndsUtc = StartDateUtc.AddDays(trialDays);
        EndDateUtc = TrialEndsUtc.Value;
        GracePeriodEndsUtc = null;
    }

    public void Activate(DateTime startDate, DateTime endDate)
    {
        if (endDate < startDate)
            throw new BusinessRuleValidationException("INVALID_DATES", "EndDate cannot be earlier than StartDate.");

        Status = SubscriptionStatus.Active;
        StartDateUtc = startDate;
        EndDateUtc = endDate;
        TrialEndsUtc = null;
        GracePeriodEndsUtc = null;
        CancelledAtUtc = null;
        CancellationReason = null;
    }

    public void MarkPastDue(int graceDays = 5)
    {
        Status = SubscriptionStatus.PastDue;
        GracePeriodEndsUtc = DateTime.UtcNow.AddDays(graceDays);
    }

    public void Suspend()
    {
        Status = SubscriptionStatus.Suspended;
    }

    public void Cancel(string? reason = null)
    {
        Status = SubscriptionStatus.Cancelled;
        CancelledAtUtc = DateTime.UtcNow;
        CancellationReason = reason?.Trim();
        AutoRenew = false;
    }

    public void ChangePlan(Guid newPlanId, string? newBillingCycle = null)
    {
        if (newPlanId == Guid.Empty)
            throw new BusinessRuleValidationException("PLAN_ID_REQUIRED", "PlanId is required.");

        PlanId = newPlanId;
        if (!string.IsNullOrWhiteSpace(newBillingCycle))
        {
            BillingCycle = newBillingCycle;
        }
    }

    public void Renew(DateTime newEndDate)
    {
        if (newEndDate <= EndDateUtc)
            throw new BusinessRuleValidationException("INVALID_RENEWAL_DATE", "New EndDate must be strictly in the future.");

        Status = SubscriptionStatus.Active;
        EndDateUtc = newEndDate;
        GracePeriodEndsUtc = null;
    }
}
