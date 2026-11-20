using Microsoft.Extensions.DependencyInjection;
using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// Executes background or delegated tasks within an isolated dependency injection scope
/// bound to a specific tenant context, preventing state leakage across jobs or threads.
/// </summary>
public class TenantScopeExecutor : ITenantScopeExecutor
{
    private readonly IServiceScopeFactory _scopeFactory;

    public TenantScopeExecutor(IServiceScopeFactory scopeFactory)
    {
        _scopeFactory = scopeFactory;
    }

    public async Task ExecuteAsync(Guid tenantId, Func<IServiceProvider, Task> action, CancellationToken cancellationToken = default)
    {
        if (tenantId == Guid.Empty)
        {
            throw new ArgumentException("TenantId cannot be empty for tenant-scoped execution.", nameof(tenantId));
        }

        using var scope = _scopeFactory.CreateScope();
        var tenantContext = scope.ServiceProvider.GetRequiredService<ITenantContext>();
        tenantContext.SetTenant(tenantId);

        await action(scope.ServiceProvider);
    }

    public async Task<TResult> ExecuteAsync<TResult>(Guid tenantId, Func<IServiceProvider, Task<TResult>> action, CancellationToken cancellationToken = default)
    {
        if (tenantId == Guid.Empty)
        {
            throw new ArgumentException("TenantId cannot be empty for tenant-scoped execution.", nameof(tenantId));
        }

        using var scope = _scopeFactory.CreateScope();
        var tenantContext = scope.ServiceProvider.GetRequiredService<ITenantContext>();
        tenantContext.SetTenant(tenantId);

        return await action(scope.ServiceProvider);
    }
}
