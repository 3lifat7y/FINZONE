using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Concurrency-safe atomic resource and metric tracking record for a tenant.
/// </summary>
public class TenantUsageRecord : BaseEntity<Guid>, IAggregateRoot
{
    public Guid TenantId { get; private set; }
    public string MetricCode { get; private set; } = string.Empty;
    public int CurrentUsage { get; private set; } = 0;
    public DateTime PeriodStartDateUtc { get; private set; }
    public DateTime PeriodEndDateUtc { get; private set; }
    public DateTime UpdatedAtUtc { get; private set; } = DateTime.UtcNow;
    public byte[] RowVersion { get; private set; } = [];

    protected TenantUsageRecord() { }

    public TenantUsageRecord(
        Guid tenantId,
        string metricCode,
        int initialUsage = 0,
        DateTime? periodStartDateUtc = null,
        DateTime? periodEndDateUtc = null)
    {
        if (tenantId == Guid.Empty)
            throw new BusinessRuleValidationException("TENANT_ID_REQUIRED", "TenantId is required.");
        if (string.IsNullOrWhiteSpace(metricCode))
            throw new BusinessRuleValidationException("METRIC_CODE_REQUIRED", "MetricCode is required.");

        Id = Guid.NewGuid();
        TenantId = tenantId;
        MetricCode = metricCode.Trim();
        CurrentUsage = Math.Max(0, initialUsage);
        PeriodStartDateUtc = periodStartDateUtc ?? new DateTime(2000, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        PeriodEndDateUtc = periodEndDateUtc ?? DateTime.MaxValue;
        UpdatedAtUtc = DateTime.UtcNow;
    }

    public void Increment(int quantity = 1)
    {
        if (quantity <= 0) return;
        CurrentUsage += quantity;
        UpdatedAtUtc = DateTime.UtcNow;
    }

    public void Decrement(int quantity = 1)
    {
        if (quantity <= 0) return;
        CurrentUsage = Math.Max(0, CurrentUsage - quantity);
        UpdatedAtUtc = DateTime.UtcNow;
    }

    public void Reset(int newUsage = 0)
    {
        CurrentUsage = Math.Max(0, newUsage);
        UpdatedAtUtc = DateTime.UtcNow;
    }
}
