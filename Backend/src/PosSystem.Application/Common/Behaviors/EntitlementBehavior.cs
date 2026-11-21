using System.Reflection;
using MediatR;
using Microsoft.Extensions.Logging;
using PosSystem.Application.Common.Attributes;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Common.Behaviors;

public class EntitlementBehavior<TRequest, TResponse> : IPipelineBehavior<TRequest, TResponse>
    where TRequest : notnull
{
    private readonly ITenantContext _tenantContext;
    private readonly IEntitlementService _entitlementService;
    private readonly IUsageTrackingService _usageTrackingService;
    private readonly ILogger<EntitlementBehavior<TRequest, TResponse>> _logger;

    public EntitlementBehavior(
        ITenantContext tenantContext,
        IEntitlementService entitlementService,
        IUsageTrackingService usageTrackingService,
        ILogger<EntitlementBehavior<TRequest, TResponse>> logger)
    {
        _tenantContext = tenantContext;
        _entitlementService = entitlementService;
        _usageTrackingService = usageTrackingService;
        _logger = logger;
    }

    public async Task<TResponse> Handle(
        TRequest request,
        RequestHandlerDelegate<TResponse> next,
        CancellationToken cancellationToken)
    {
        var requestType = typeof(TRequest);

        // 1. Check [RequireFeature] attributes
        var featureAttributes = requestType.GetCustomAttributes<RequireFeatureAttribute>(inherit: true).ToList();
        if (featureAttributes.Count > 0 && _tenantContext.IsResolved && _tenantContext.TenantId.HasValue)
        {
            var tenantId = _tenantContext.TenantId.Value;
            foreach (var attr in featureAttributes)
            {
                await _entitlementService.ValidateCapabilityAccessAsync(tenantId, attr.FeatureCode, cancellationToken);
            }
        }

        // 2. Check [EnforceQuota] attributes
        var quotaAttribute = requestType.GetCustomAttribute<EnforceQuotaAttribute>(inherit: true);
        if (quotaAttribute != null && _tenantContext.IsResolved && _tenantContext.TenantId.HasValue)
        {
            var tenantId = _tenantContext.TenantId.Value;
            var success = await _usageTrackingService.TryIncrementUsageAsync(
                tenantId,
                quotaAttribute.MetricCode,
                quotaAttribute.Quantity,
                cancellationToken);

            if (!success)
            {
                var currentUsage = await _usageTrackingService.GetCurrentUsageAsync(tenantId, quotaAttribute.MetricCode, cancellationToken);
                _logger.LogWarning("Quota exceeded for tenant {TenantId} on metric {MetricCode}. Current: {Current}.", tenantId, quotaAttribute.MetricCode, currentUsage);
                throw new QuotaExceededException(quotaAttribute.MetricCode, currentUsage, currentUsage);
            }
        }

        return await next();
    }
}
