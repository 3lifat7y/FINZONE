using System;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// Operational SQL maintenance cleanup service for historical security artifacts.
/// Enforces bounded batch sizing (@BatchSize = 500), inter-batch yield delays (50ms) to mitigate lock contention,
/// relies on dedicated filtered indexes, and preserves default LOCK_ESCALATION = TABLE.
/// Reference: Implementation-Plans/Phase-04-Final-Implementation-Readiness-Report.md Finding 3
/// </summary>
public interface ISqlMaintenanceCleanupService
{
    Task<CleanupExecutionResult> ExecuteCleanupAsync(int batchSize = 500, int interBatchDelayMs = 50, CancellationToken cancellationToken = default);
}

public record CleanupExecutionResult(
    int DeletedRefreshTokens,
    int DeletedStoreSwitchOperations,
    int DeletedTerminalSessions,
    TimeSpan ElapsedTime);

public class SqlMaintenanceCleanupService : ISqlMaintenanceCleanupService
{
    private readonly IApplicationDbContext _dbContext;
    private readonly ILogger<SqlMaintenanceCleanupService> _logger;

    public SqlMaintenanceCleanupService(
        IApplicationDbContext dbContext,
        ILogger<SqlMaintenanceCleanupService> logger)
    {
        _dbContext = dbContext;
        _logger = logger;
    }

    public async Task<CleanupExecutionResult> ExecuteCleanupAsync(
        int batchSize = 500,
        int interBatchDelayMs = 50,
        CancellationToken cancellationToken = default)
    {
        var startTime = DateTime.UtcNow;
        var now = DateTime.UtcNow;
        var totalDeletedTokens = 0;
        var totalDeletedOps = 0;
        var totalDeletedSessions = 0;

        _logger.LogInformation("Starting SQL Maintenance Cleanup with batch size {BatchSize} and {DelayMs}ms inter-batch yield delay.", batchSize, interBatchDelayMs);

        // Step 1: Clean expired RefreshTokens (older than 7 days)
        var tokenCutoff = now.AddDays(-7);
        while (!cancellationToken.IsCancellationRequested)
        {
            var expiredTokens = await _dbContext.RefreshTokens
                .Where(t => t.ExpiresUtc < tokenCutoff)
                .Take(batchSize)
                .ToListAsync(cancellationToken);

            if (expiredTokens.Count == 0)
                break;

            _dbContext.RefreshTokens.RemoveRange(expiredTokens);
            await _dbContext.SaveChangesAsync(cancellationToken);
            totalDeletedTokens += expiredTokens.Count;

            if (interBatchDelayMs > 0)
                await Task.Delay(interBatchDelayMs, cancellationToken);
        }

        // Step 2: Clean expired child StoreSwitchOperations (older than 7 days)
        var opCutoff = now.AddDays(-7);
        while (!cancellationToken.IsCancellationRequested)
        {
            var expiredOps = await _dbContext.StoreSwitchOperations
                .Where(o => o.ExpiresAtUtc < opCutoff &&
                           (o.Status == StoreSwitchStatus.Completed ||
                            o.Status == StoreSwitchStatus.Expired ||
                            o.Status == StoreSwitchStatus.Compromised))
                .Take(batchSize)
                .ToListAsync(cancellationToken);

            if (expiredOps.Count == 0)
                break;

            _dbContext.StoreSwitchOperations.RemoveRange(expiredOps);
            await _dbContext.SaveChangesAsync(cancellationToken);
            totalDeletedOps += expiredOps.Count;

            if (interBatchDelayMs > 0)
                await Task.Delay(interBatchDelayMs, cancellationToken);
        }

        // Step 3: Clean terminated parent TerminalSessions (older than 30 days)
        var sessionCutoff = now.AddDays(-30);
        while (!cancellationToken.IsCancellationRequested)
        {
            var terminatedSessions = await _dbContext.TerminalSessions
                .IgnoreQueryFilters()
                .Where(s => !s.IsActive && s.TerminatedAtUtc.HasValue && s.TerminatedAtUtc.Value < sessionCutoff)
                .Take(batchSize)
                .ToListAsync(cancellationToken);

            if (terminatedSessions.Count == 0)
                break;

            _dbContext.TerminalSessions.RemoveRange(terminatedSessions);
            await _dbContext.SaveChangesAsync(cancellationToken);
            totalDeletedSessions += terminatedSessions.Count;

            if (interBatchDelayMs > 0)
                await Task.Delay(interBatchDelayMs, cancellationToken);
        }

        var elapsed = DateTime.UtcNow - startTime;
        _logger.LogInformation("SQL Maintenance Cleanup completed in {ElapsedMs}ms. Deleted: {Tokens} tokens, {Ops} operations, {Sessions} sessions.",
            elapsed.TotalMilliseconds, totalDeletedTokens, totalDeletedOps, totalDeletedSessions);

        return new CleanupExecutionResult(totalDeletedTokens, totalDeletedOps, totalDeletedSessions, elapsed);
    }
}
