namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Executes background or delegated tasks within an isolated dependency injection scope
/// bound to a specific tenant context.
/// </summary>
public interface ITenantScopeExecutor
{
    Task ExecuteAsync(Guid tenantId, Func<IServiceProvider, Task> action, CancellationToken cancellationToken = default);
    Task<TResult> ExecuteAsync<TResult>(Guid tenantId, Func<IServiceProvider, Task<TResult>> action, CancellationToken cancellationToken = default);
}
