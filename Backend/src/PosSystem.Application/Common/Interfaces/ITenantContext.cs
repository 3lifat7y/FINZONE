namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Scoped tenant context for the current request execution.
/// Guarantees immutable tenant resolution for the request lifetime.
/// </summary>
public interface ITenantContext
{
    Guid? TenantId { get; }
    string? TenantSlug { get; }
    bool IsResolved { get; }
    void SetTenant(Guid tenantId, string? tenantSlug = null);
    void SetUnresolved();
}
