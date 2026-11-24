using System;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Distributed;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// Background worker ensuring reliable, at-least-once dispatch of security outbox messages to Redis/cache.
/// Implements row-level fencing, lease-based distributed worker concurrency, and crash recovery watchdog.
/// Reference: Implementation-Plans/Phase-04-Session-and-Token-Lifecycle.md Section 2.4
/// </summary>
public class SecurityOutboxProcessor : BackgroundService
{
    private readonly IServiceProvider _serviceProvider;
    private readonly ILogger<SecurityOutboxProcessor> _logger;
    private readonly string _workerId;
    private DateTime _lastWatchdogRunUtc = DateTime.MinValue;

    public SecurityOutboxProcessor(
        IServiceProvider serviceProvider,
        ILogger<SecurityOutboxProcessor> logger)
    {
        _serviceProvider = serviceProvider;
        _logger = logger;
        _workerId = $"{Environment.MachineName}_{Environment.ProcessId}_{Guid.NewGuid():N}";
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("SecurityOutboxProcessor worker {WorkerId} started.", _workerId);

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                // Run Watchdog periodically (every 30 seconds)
                if (DateTime.UtcNow - _lastWatchdogRunUtc > TimeSpan.FromSeconds(30))
                {
                    await RunWatchdogAsync(stoppingToken);
                    _lastWatchdogRunUtc = DateTime.UtcNow;
                }

                // Process pending messages
                var processedCount = await ProcessPendingBatchAsync(stoppingToken);

                // Yield or back off if no work was found
                if (processedCount == 0)
                {
                    await Task.Delay(TimeSpan.FromSeconds(3), stoppingToken);
                }
                else
                {
                    await Task.Delay(TimeSpan.FromMilliseconds(50), stoppingToken);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Unexpected error in SecurityOutboxProcessor execution loop.");
                await Task.Delay(TimeSpan.FromSeconds(5), stoppingToken);
            }
        }

        _logger.LogInformation("SecurityOutboxProcessor worker {WorkerId} stopped.", _workerId);
    }

    /// <summary>
    /// Claims a batch of pending outbox messages, dispatches them to distributed cache, and marks as processed.
    /// </summary>
    public async Task<int> ProcessPendingBatchAsync(CancellationToken cancellationToken = default)
    {
        using var scope = _serviceProvider.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<IApplicationDbContext>();
        var cache = scope.ServiceProvider.GetRequiredService<IDistributedCache>();

        var now = DateTime.UtcNow;
        const int batchSize = 20;

        // Claim pending messages
        var messages = await dbContext.SecurityOutboxMessages
            .Where(m => m.Status == SecurityOutboxStatus.Pending)
            .OrderBy(m => m.CreatedAtUtc)
            .Take(batchSize)
            .ToListAsync(cancellationToken);

        if (messages.Count == 0)
        {
            return 0;
        }

        // Set lease to current worker
        foreach (var msg in messages)
        {
            msg.ClaimLease(_workerId, now.AddSeconds(30));
        }

        await dbContext.SaveChangesAsync(cancellationToken);

        // Dispatch each claimed message
        foreach (var msg in messages)
        {
            try
            {
                await DispatchMessageAsync(msg, cache, cancellationToken);
                msg.MarkProcessed();
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to dispatch outbox message {EventId} (Attempt {AttemptCount})", msg.Id, msg.RetryCount);
                msg.RecordFailure(ex.Message);

                if (msg.Status == SecurityOutboxStatus.DeadLetter)
                {
                    _logger.LogCritical("Security outbox message {EventId} transitioned to DEADLETTER after 5 failures.", msg.Id);
                }
            }
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        return messages.Count;
    }

    /// <summary>
    /// Watchdog scanning for messages stuck in Processing state whose 30s lease elapsed.
    /// </summary>
    public async Task<int> RunWatchdogAsync(CancellationToken cancellationToken = default)
    {
        using var scope = _serviceProvider.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<IApplicationDbContext>();

        var now = DateTime.UtcNow;
        var expiredMessages = await dbContext.SecurityOutboxMessages
            .Where(m => m.Status == SecurityOutboxStatus.Processing && m.LockedUntilUtc.HasValue && m.LockedUntilUtc.Value < now)
            .ToListAsync(cancellationToken);

        if (expiredMessages.Count == 0)
        {
            return 0;
        }

        foreach (var msg in expiredMessages)
        {
            msg.RecordFailure("Worker lease expired; re-queued by watchdog");
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        _logger.LogWarning("SecurityOutboxProcessor Watchdog reclaimed {Count} stale processing messages.", expiredMessages.Count);
        return expiredMessages.Count;
    }

    private static async Task DispatchMessageAsync(SecurityOutboxMessage msg, IDistributedCache cache, CancellationToken ct)
    {
        Guid? sessionId = null;
        try
        {
            if (!string.IsNullOrWhiteSpace(msg.Payload))
            {
                using var doc = JsonDocument.Parse(msg.Payload);
                if (doc.RootElement.TryGetProperty("SessionId", out var idProp))
                {
                    sessionId = idProp.GetGuid();
                }
            }
        }
        catch
        {
            // Invalid JSON payload
        }

        if (!sessionId.HasValue)
        {
            return;
        }

        switch (msg.EventType)
        {
            case "SessionLocked":
                await cache.SetStringAsync(
                    $"session:{sessionId.Value}:locked",
                    "true",
                    new DistributedCacheEntryOptions { AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(30) },
                    ct);
                break;

            case "SessionUnlocked":
            case "SessionUnlockedWithPassword":
                await cache.RemoveAsync($"session:{sessionId.Value}:locked", ct);
                break;

            case "SessionRevoked":
                await cache.SetStringAsync(
                    $"session:{sessionId.Value}:revoked",
                    "true",
                    new DistributedCacheEntryOptions { AbsoluteExpirationRelativeToNow = TimeSpan.FromSeconds(960) },
                    ct);
                break;

            default:
                break;
        }
    }
}
