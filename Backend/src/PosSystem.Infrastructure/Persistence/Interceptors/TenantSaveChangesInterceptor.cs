using System.Security;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Common;

namespace PosSystem.Infrastructure.Persistence.Interceptors;

/// <summary>
/// Interceptor that enforces automatic TenantId assignment, immutability,
/// and cross-tenant mutation rejection for all entities implementing ITenantEntity.
/// </summary>
public class TenantSaveChangesInterceptor : SaveChangesInterceptor
{
    private readonly ITenantContext _tenantContext;

    public TenantSaveChangesInterceptor(ITenantContext tenantContext)
    {
        _tenantContext = tenantContext;
    }

    public override InterceptionResult<int> SavingChanges(DbContextEventData eventData, InterceptionResult<int> result)
    {
        EnforceTenantRules(eventData.Context);
        return base.SavingChanges(eventData, result);
    }

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData,
        InterceptionResult<int> result,
        CancellationToken cancellationToken = default)
    {
        EnforceTenantRules(eventData.Context);
        return base.SavingChangesAsync(eventData, result, cancellationToken);
    }

    private void EnforceTenantRules(DbContext? context)
    {
        if (context == null) return;

        foreach (var entry in context.ChangeTracker.Entries())
        {
            if (entry.Entity is not ITenantEntity tenantEntity)
            {
                continue;
            }

            if (entry.State == EntityState.Added)
            {
                if (tenantEntity.TenantId == Guid.Empty)
                {
                    if (!_tenantContext.IsResolved || !_tenantContext.TenantId.HasValue)
                    {
                        throw new InvalidOperationException(
                            $"Cannot persist tenant entity '{entry.Entity.GetType().Name}': tenant context is unresolved or missing.");
                    }

                    tenantEntity.TenantId = _tenantContext.TenantId.Value;
                }
                else if (_tenantContext.IsResolved && _tenantContext.TenantId.HasValue && tenantEntity.TenantId != _tenantContext.TenantId.Value)
                {
                    throw new SecurityException(
                        $"Cross-tenant creation prohibited: entity TenantId '{tenantEntity.TenantId}' does not match resolved tenant context '{_tenantContext.TenantId.Value}'.");
                }
            }
            else if (entry.State == EntityState.Modified || entry.State == EntityState.Deleted)
            {
                if (!_tenantContext.IsResolved || !_tenantContext.TenantId.HasValue)
                {
                    throw new InvalidOperationException(
                        $"Cannot modify or delete tenant entity '{entry.Entity.GetType().Name}': tenant context is unresolved or missing.");
                }

                var tenantProp = entry.Property(nameof(ITenantEntity.TenantId));
                if (tenantProp.IsModified && !Equals(tenantProp.OriginalValue, tenantProp.CurrentValue))
                {
                    throw new SecurityException(
                        $"TenantId is immutable and cannot be updated on existing record of '{entry.Entity.GetType().Name}'.");
                }

                var originalGuid = tenantProp.OriginalValue is Guid g ? g : Guid.Empty;
                if (tenantEntity.TenantId != _tenantContext.TenantId.Value ||
                    (originalGuid != Guid.Empty && originalGuid != _tenantContext.TenantId.Value))
                {
                    throw new SecurityException(
                        $"Cross-tenant modification prohibited: entity TenantId '{tenantEntity.TenantId}' does not match resolved tenant context '{_tenantContext.TenantId.Value}'.");
                }
            }
        }
    }
}
