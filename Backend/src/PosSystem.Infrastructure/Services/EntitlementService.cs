using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Infrastructure.Services;

public class EntitlementService : IEntitlementService
{
    private readonly IApplicationDbContext _context;
    private readonly IMemoryCache _memoryCache;
    private readonly ILogger<EntitlementService> _logger;

    private static readonly TimeSpan CacheDuration = TimeSpan.FromMinutes(5);

    public EntitlementService(
        IApplicationDbContext context,
        IMemoryCache memoryCache,
        ILogger<EntitlementService> logger)
    {
        _context = context;
        _memoryCache = memoryCache;
        _logger = logger;
    }

    public async Task<IReadOnlyCollection<string>> GetEntitledFeaturesAsync(Guid tenantId, CancellationToken ct = default)
    {
        if (tenantId == Guid.Empty)
            return Array.Empty<string>();

        var cacheKey = GetCacheKey(tenantId);
        if (_memoryCache.TryGetValue(cacheKey, out List<string>? cachedFeatures) && cachedFeatures != null)
        {
            return cachedFeatures;
        }

        var sub = await _context.TenantSubscriptions
            .IgnoreQueryFilters()
            .Include(s => s.Plan)
                .ThenInclude(p => p!.Features)
            .Where(s => s.TenantId == tenantId && !s.IsDeleted)
            .OrderByDescending(s => s.CreatedAtUtc)
            .FirstOrDefaultAsync(ct);

        if (sub?.Plan == null || !sub.IsOperational())
        {
            return Array.Empty<string>();
        }

        var features = sub.Plan.Features
            .Where(f => f.IsIncluded)
            .Select(f => f.FeatureCode.ToLowerInvariant())
            .Distinct()
            .ToList();

        _memoryCache.Set(cacheKey, features, CacheDuration);
        return features;
    }

    public async Task<bool> HasFeatureAsync(Guid tenantId, string featureCode, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(featureCode))
            return true;

        var normalizedCode = featureCode.Trim().ToLowerInvariant();
        var features = await GetEntitledFeaturesAsync(tenantId, ct);
        return features.Contains(normalizedCode, StringComparer.OrdinalIgnoreCase);
    }

    public async Task ValidateCapabilityAccessAsync(Guid tenantId, string featureCode, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(featureCode))
            return;

        var normalizedCode = featureCode.Trim().ToLowerInvariant();
        var hasAccess = await HasFeatureAsync(tenantId, normalizedCode, ct);
        if (hasAccess)
            return;

        var sub = await _context.TenantSubscriptions
            .IgnoreQueryFilters()
            .Where(s => s.TenantId == tenantId && !s.IsDeleted)
            .OrderByDescending(s => s.CreatedAtUtc)
            .FirstOrDefaultAsync(ct);

        if (sub == null || !sub.IsOperational())
        {
            _logger.LogWarning("Access denied for tenant {TenantId} on feature {FeatureCode}: Subscription is inactive or suspended.", tenantId, featureCode);
            throw new EntitlementException("SUBSCRIPTION_SUSPENDED", featureCode, $"Feature '{featureCode}' is unavailable because the store subscription is suspended or expired.");
        }

        _logger.LogWarning("Access denied for tenant {TenantId} on feature {FeatureCode}: Plan lacks required entitlement.", tenantId, featureCode);
        throw new EntitlementException("FEATURE_REQUIRES_PLAN_UPGRADE", featureCode, $"Feature '{featureCode}' requires a subscription plan upgrade.");
    }

    public void InvalidateCache(Guid tenantId)
    {
        var cacheKey = GetCacheKey(tenantId);
        _memoryCache.Remove(cacheKey);
        _logger.LogInformation("Evicted entitlement cache for tenant {TenantId}.", tenantId);
    }

    private static string GetCacheKey(Guid tenantId) => $"entitlements:tenant:{tenantId}";
}
