using PosSystem.Application.Features.Subscription.Models;

namespace PosSystem.Application.Common.Interfaces;

public interface IUsageTrackingService
{
    Task<bool> TryIncrementUsageAsync(Guid tenantId, string metricCode, int quantity = 1, CancellationToken ct = default);
    Task DecrementGaugeUsageAsync(Guid tenantId, string metricCode, int quantity = 1, CancellationToken ct = default);
    Task<int> GetCurrentUsageAsync(Guid tenantId, string metricCode, CancellationToken ct = default);
    Task<UsageSummaryDto> GetTenantUsageSummaryAsync(Guid tenantId, CancellationToken ct = default);
}
