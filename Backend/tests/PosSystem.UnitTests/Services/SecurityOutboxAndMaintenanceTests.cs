using System;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Distributed;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using NSubstitute;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Services;

public class SecurityOutboxAndMaintenanceTests
{
    private readonly string _dbName = Guid.NewGuid().ToString();
    private readonly IDistributedCache _cache;
    private readonly IServiceProvider _serviceProvider;

    public SecurityOutboxAndMaintenanceTests()
    {
        _cache = Substitute.For<IDistributedCache>();

        var services = new ServiceCollection();
        services.AddDbContext<ApplicationDbContext>(opt => opt.UseInMemoryDatabase(_dbName));
        services.AddScoped<IApplicationDbContext>(sp => sp.GetRequiredService<ApplicationDbContext>());
        services.AddSingleton(_cache);

        _serviceProvider = services.BuildServiceProvider();
    }

    private ApplicationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(_dbName)
            .Options;
        return new ApplicationDbContext(options);
    }

    [Fact]
    public async Task SecurityOutboxProcessor_ProcessPendingBatch_ClaimsAndDispatchesMessages()
    {
        // Arrange
        var sessionId = Guid.NewGuid();
        var msg = new SecurityOutboxMessage(
            "SessionLocked",
            JsonSerializer.Serialize(new { SessionId = sessionId }));

        using (var arrangeDb = CreateDbContext())
        {
            arrangeDb.SecurityOutboxMessages.Add(msg);
            await arrangeDb.SaveChangesAsync();
        }

        var logger = Substitute.For<ILogger<SecurityOutboxProcessor>>();
        var processor = new SecurityOutboxProcessor(_serviceProvider, logger);

        // Act
        var processedCount = await processor.ProcessPendingBatchAsync(CancellationToken.None);

        // Assert
        Assert.Equal(1, processedCount);

        using (var assertDb = CreateDbContext())
        {
            var updated = await assertDb.SecurityOutboxMessages.FirstAsync();
            Assert.Equal(SecurityOutboxStatus.Processed, updated.Status);
            Assert.NotNull(updated.ProcessedAtUtc);
        }

        await _cache.Received(1).SetAsync(
            Arg.Is<string>(k => k == $"session:{sessionId}:locked"),
            Arg.Any<byte[]>(),
            Arg.Any<DistributedCacheEntryOptions>(),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task SecurityOutboxProcessor_SessionUnlockedWithPassword_RemovesSessionLockedFromCache()
    {
        // Arrange
        var sessionId = Guid.NewGuid();
        var msg = new SecurityOutboxMessage(
            "SessionUnlockedWithPassword",
            JsonSerializer.Serialize(new { SessionId = sessionId }));

        using (var arrangeDb = CreateDbContext())
        {
            arrangeDb.SecurityOutboxMessages.Add(msg);
            await arrangeDb.SaveChangesAsync();
        }

        var logger = Substitute.For<ILogger<SecurityOutboxProcessor>>();
        var processor = new SecurityOutboxProcessor(_serviceProvider, logger);

        // Act
        var processedCount = await processor.ProcessPendingBatchAsync(CancellationToken.None);

        // Assert
        Assert.Equal(1, processedCount);

        using (var assertDb = CreateDbContext())
        {
            var updated = await assertDb.SecurityOutboxMessages.FirstAsync();
            Assert.Equal(SecurityOutboxStatus.Processed, updated.Status);
            Assert.NotNull(updated.ProcessedAtUtc);
        }

        await _cache.Received(1).RemoveAsync(
            Arg.Is<string>(k => k == $"session:{sessionId}:locked"),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task SecurityOutboxProcessor_DeadLetters_AfterFiveFailures()
    {
        // Arrange
        var sessionId = Guid.NewGuid();
        var msgWithValidJson = new SecurityOutboxMessage(
            "SessionLocked",
            JsonSerializer.Serialize(new { SessionId = sessionId }));
        msgWithValidJson.RecordFailure("Error 1");
        msgWithValidJson.RecordFailure("Error 2");
        msgWithValidJson.RecordFailure("Error 3");
        msgWithValidJson.RecordFailure("Error 4");

        using (var arrangeDb = CreateDbContext())
        {
            arrangeDb.SecurityOutboxMessages.Add(msgWithValidJson);
            await arrangeDb.SaveChangesAsync();
        }

        _cache.When(c => c.SetAsync(Arg.Any<string>(), Arg.Any<byte[]>(), Arg.Any<DistributedCacheEntryOptions>(), Arg.Any<CancellationToken>()))
              .Do(_ => throw new InvalidOperationException("Simulated Redis Failure"));

        var logger = Substitute.For<ILogger<SecurityOutboxProcessor>>();
        var processor = new SecurityOutboxProcessor(_serviceProvider, logger);

        // Act
        await processor.ProcessPendingBatchAsync(CancellationToken.None);

        // Assert
        using (var assertDb = CreateDbContext())
        {
            var deadLettered = await assertDb.SecurityOutboxMessages.FirstOrDefaultAsync(m => m.Id == msgWithValidJson.Id);
            Assert.NotNull(deadLettered);
            Assert.Equal(SecurityOutboxStatus.DeadLetter, deadLettered.Status);
            Assert.Equal(5, deadLettered.RetryCount);
        }
    }

    [Fact]
    public async Task SecurityOutboxProcessor_Watchdog_ReclaimsExpiredLeases()
    {
        // Arrange
        var msg = new SecurityOutboxMessage("SessionLocked", "{}");
        msg.ClaimLease("stale-worker", DateTime.UtcNow.AddMinutes(-5));

        using (var arrangeDb = CreateDbContext())
        {
            arrangeDb.SecurityOutboxMessages.Add(msg);
            await arrangeDb.SaveChangesAsync();
        }

        var logger = Substitute.For<ILogger<SecurityOutboxProcessor>>();
        var processor = new SecurityOutboxProcessor(_serviceProvider, logger);

        // Act
        var reclaimed = await processor.RunWatchdogAsync(CancellationToken.None);

        // Assert
        Assert.Equal(1, reclaimed);

        using (var assertDb = CreateDbContext())
        {
            var updated = await assertDb.SecurityOutboxMessages.FirstAsync();
            Assert.Equal(SecurityOutboxStatus.Pending, updated.Status);
            Assert.Null(updated.LeaseOwner);
            Assert.Null(updated.LockedUntilUtc);
        }
    }

    [Fact]
    public async Task SqlMaintenanceCleanupService_DeletesExpiredArtifactsInBatches()
    {
        // Arrange
        using var db = CreateDbContext();
        var logger = Substitute.For<ILogger<SqlMaintenanceCleanupService>>();
        var cleanupService = new SqlMaintenanceCleanupService(db, logger);

        var tenantId = Guid.NewGuid();
        var session = new TerminalSession(tenantId, 1, Guid.NewGuid(), "terminal-1");
        session.Terminate("LoggedOut");
        // Reflection to set TerminatedAtUtc to 40 days ago
        typeof(TerminalSession).GetProperty("TerminatedAtUtc")!.SetValue(session, DateTime.UtcNow.AddDays(-40));
        db.TerminalSessions.Add(session);

        var expiredToken = new RefreshToken(
            session.Id,
            1,
            tenantId,
            "hashed-token",
            DateTime.UtcNow.AddDays(-10),
            Guid.NewGuid());
        db.RefreshTokens.Add(expiredToken);

        var expiredOp = new StoreSwitchOperation(
            Guid.NewGuid(),
            1,
            session.Id,
            tenantId,
            Guid.NewGuid(),
            Guid.NewGuid(),
            Guid.NewGuid(),
            "recovery-hash",
            DateTime.UtcNow.AddDays(-10));
        expiredOp.MarkCompleted();
        db.StoreSwitchOperations.Add(expiredOp);

        await db.SaveChangesAsync();

        // Act
        var result = await cleanupService.ExecuteCleanupAsync(batchSize: 500, interBatchDelayMs: 0, CancellationToken.None);

        // Assert
        Assert.Equal(1, result.DeletedRefreshTokens);
        Assert.Equal(1, result.DeletedStoreSwitchOperations);
        Assert.Equal(1, result.DeletedTerminalSessions);

        Assert.Empty(db.RefreshTokens);
        Assert.Empty(db.StoreSwitchOperations);
        Assert.Empty(db.TerminalSessions.IgnoreQueryFilters());
    }
}
