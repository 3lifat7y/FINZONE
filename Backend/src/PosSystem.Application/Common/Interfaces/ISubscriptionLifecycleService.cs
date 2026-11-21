using PosSystem.Application.Features.Subscription.Models;

namespace PosSystem.Application.Common.Interfaces;

public interface ISubscriptionLifecycleService
{
    Task<SubscriptionDetailsDto?> GetCurrentSubscriptionAsync(Guid tenantId, CancellationToken ct = default);
    Task<SubscriptionDetailsDto> InitializeTrialAsync(Guid tenantId, string planCode = "Starter", int trialDays = 14, CancellationToken ct = default);
    Task<SubscriptionDetailsDto> ActivateSubscriptionAsync(Guid tenantId, Guid planId, string billingCycle, CancellationToken ct = default);
    Task<SubscriptionDetailsDto> ExtendSubscriptionAsync(Guid tenantId, int additionalMonths, CancellationToken ct = default);
    Task<SubscriptionDetailsDto> CancelSubscriptionAsync(Guid tenantId, string? reason, CancellationToken ct = default);
    Task<SubscriptionDetailsDto> AdminGrantSubscriptionAsync(Guid tenantId, string planCode, int durationDays, string grantReason, CancellationToken ct = default);
    Task<int> ProcessGracePeriodsAndExpirationsAsync(CancellationToken ct = default);
}
