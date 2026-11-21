using System.Collections.Concurrent;
using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.Infrastructure.Services;

public class StoreSwitchLockCoordinator : IStoreSwitchLockCoordinator
{
    private readonly ApplicationDbContext _dbContext;
    private static readonly ConcurrentDictionary<string, SemaphoreSlim> MemoryLocks = new();

    public StoreSwitchLockCoordinator(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<IAsyncDisposable?> TryAcquireLockAsync(Guid operationId, int timeoutMs = 5000, CancellationToken cancellationToken = default)
    {
        var resourceKey = $"StoreSwitch_{operationId:N}";
        var isSqlServer = _dbContext.Database.IsSqlServer();

        if (isSqlServer)
        {
            var connection = _dbContext.Database.GetDbConnection();
            if (connection.State != ConnectionState.Open)
            {
                await connection.OpenAsync(cancellationToken);
            }

            var cmd = connection.CreateCommand();
            cmd.CommandText = @"
                DECLARE @result INT;
                EXEC @result = sp_getapplock 
                    @Resource = @ResourceName, 
                    @LockMode = 'Exclusive', 
                    @LockOwner = 'Session', 
                    @LockTimeout = @TimeoutMs;
                SELECT @result;";

            var paramResource = cmd.CreateParameter();
            paramResource.ParameterName = "@ResourceName";
            paramResource.Value = resourceKey;
            cmd.Parameters.Add(paramResource);

            var paramTimeout = cmd.CreateParameter();
            paramTimeout.ParameterName = "@TimeoutMs";
            paramTimeout.Value = timeoutMs;
            cmd.Parameters.Add(paramTimeout);

            var scalarResult = await cmd.ExecuteScalarAsync(cancellationToken);
            var lockResult = scalarResult is int res ? res : -999;

            // Return code >= 0 indicates success (0: synchronous, 1: after wait)
            if (lockResult >= 0)
            {
                return new SqlAppLockReleaser(connection, resourceKey);
            }

            return null; // Timed out or failed
        }
        else
        {
            // In-Memory or SQLite test fallback
            var semaphore = MemoryLocks.GetOrAdd(resourceKey, _ => new SemaphoreSlim(1, 1));
            var acquired = await semaphore.WaitAsync(timeoutMs, cancellationToken);
            if (acquired)
            {
                return new MemoryLockReleaser(semaphore, resourceKey);
            }

            return null;
        }
    }

    private sealed class SqlAppLockReleaser : IAsyncDisposable
    {
        private readonly System.Data.Common.DbConnection _connection;
        private readonly string _resourceKey;
        private bool _disposed;

        public SqlAppLockReleaser(System.Data.Common.DbConnection connection, string resourceKey)
        {
            _connection = connection;
            _resourceKey = resourceKey;
        }

        public async ValueTask DisposeAsync()
        {
            if (_disposed) return;
            _disposed = true;

            try
            {
                if (_connection.State == ConnectionState.Open)
                {
                    using var cmd = _connection.CreateCommand();
                    cmd.CommandText = "EXEC sp_releaseapplock @Resource = @ResourceName, @LockOwner = 'Session';";
                    var param = cmd.CreateParameter();
                    param.ParameterName = "@ResourceName";
                    param.Value = _resourceKey;
                    cmd.Parameters.Add(param);
                    await cmd.ExecuteNonQueryAsync();
                }
            }
            catch
            {
                // Suppress release exceptions on connection teardown
            }
        }
    }

    private sealed class MemoryLockReleaser : IAsyncDisposable
    {
        private readonly SemaphoreSlim _semaphore;
        private readonly string _resourceKey;
        private bool _disposed;

        public MemoryLockReleaser(SemaphoreSlim semaphore, string resourceKey)
        {
            _semaphore = semaphore;
            _resourceKey = resourceKey;
        }

        public ValueTask DisposeAsync()
        {
            if (_disposed) return ValueTask.CompletedTask;
            _disposed = true;

            _semaphore.Release();
            return ValueTask.CompletedTask;
        }
    }
}
