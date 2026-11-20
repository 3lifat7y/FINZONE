using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// Tenant-isolated cache key resolution service.
/// Enforces namespace prefixing to guarantee key separation:
/// cache:tenant:{tenantId}:{module}:{key}
/// </summary>
public class TenantCacheService : ITenantCacheService
{
    private readonly ITenantContext _tenantContext;

    public TenantCacheService(ITenantContext tenantContext)
    {
        _tenantContext = tenantContext;
    }

    public string GenerateTenantKey(Guid tenantId, string module, string key)
    {
        if (tenantId == Guid.Empty)
        {
            throw new ArgumentException("TenantId cannot be empty.", nameof(tenantId));
        }

        if (string.IsNullOrWhiteSpace(key))
        {
            throw new ArgumentException("Cache key cannot be null or empty.", nameof(key));
        }

        var sanitizedModule = string.IsNullOrWhiteSpace(module) ? "general" : module.Trim().ToLowerInvariant();
        var sanitizedKey = key.Trim();

        return $"cache:tenant:{tenantId}:{sanitizedModule}:{sanitizedKey}";
    }

    public string GetCurrentTenantKey(string module, string key)
    {
        if (!_tenantContext.IsResolved || !_tenantContext.TenantId.HasValue)
        {
            throw new InvalidOperationException("Cannot generate tenant cache key: tenant context is unresolved or missing.");
        }

        return GenerateTenantKey(_tenantContext.TenantId.Value, module, key);
    }
}
