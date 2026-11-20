namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Tenant-isolated cache key generation service.
/// Enforces namespace prefixing to prevent cross-tenant key collisions.
/// </summary>
public interface ITenantCacheService
{
    string GenerateTenantKey(Guid tenantId, string module, string key);
    string GetCurrentTenantKey(string module, string key);
}
