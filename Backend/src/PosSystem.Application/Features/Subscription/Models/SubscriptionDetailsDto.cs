namespace PosSystem.Application.Features.Subscription.Models;

public record SubscriptionDetailsDto(
    Guid Id,
    Guid TenantId,
    string Status,
    string BillingCycle,
    DateTime StartDateUtc,
    DateTime EndDateUtc,
    DateTime? TrialEndsUtc,
    DateTime? GracePeriodEndsUtc,
    bool AutoRenew,
    bool IsOperational,
    SubscriptionPlanDto Plan,
    IReadOnlyCollection<string> Features);

public record SubscriptionPlanDto(
    Guid Id,
    string Name,
    string Code,
    string? Description,
    decimal MonthlyPrice,
    decimal AnnualPrice,
    int MaxProducts,
    int MaxUsers,
    int MaxMonthlyAiScans,
    int MaxBranches,
    bool IsActive,
    int TrialDays);
