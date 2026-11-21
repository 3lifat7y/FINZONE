namespace PosSystem.Application.Common.Interfaces;

public interface IStoreSwitchLockCoordinator
{
    Task<IAsyncDisposable?> TryAcquireLockAsync(Guid operationId, int timeoutMs = 5000, CancellationToken cancellationToken = default);
}
