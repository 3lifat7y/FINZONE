namespace PosSystem.Application.Features.Subscription.Models;

public record UsageSummaryDto(
    Guid TenantId,
    string PlanCode,
    string PlanName,
    IReadOnlyCollection<MetricUsageItemDto> Metrics);

public record MetricUsageItemDto(
    string MetricCode,
    string DisplayName,
    string MetricType,
    int CurrentUsage,
    int MaxLimit,
    double PercentageUsed,
    bool IsExhausted,
    DateTime? PeriodEndDateUtc);
