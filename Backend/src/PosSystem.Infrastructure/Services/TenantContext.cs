using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// Scoped implementation of ITenantContext.
/// Enforces immutability: once a tenant identity is established for a request scope,
/// it cannot be modified or switched, preventing tenant context tampering.
/// </summary>
public class TenantContext : ITenantContext
{
    public Guid? TenantId { get; private set; }
    public string? TenantSlug { get; private set; }
    public bool IsResolved { get; private set; }

    public void SetTenant(Guid tenantId, string? tenantSlug = null)
    {
        if (tenantId == Guid.Empty)
        {
            throw new ArgumentException("TenantId cannot be empty.", nameof(tenantId));
        }

        if (IsResolved && TenantId.HasValue && TenantId.Value != tenantId)
        {
            throw new InvalidOperationException(
                $"Tenant context is immutable once resolved for this request scope. Existing: '{TenantId.Value}', Attempted: '{tenantId}'.");
        }

        TenantId = tenantId;
        TenantSlug = tenantSlug ?? TenantSlug;
        IsResolved = true;
    }

    public void SetUnresolved()
    {
        TenantId = null;
        TenantSlug = null;
        IsResolved = false;
    }
}
