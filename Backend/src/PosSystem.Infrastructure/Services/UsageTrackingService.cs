using System.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Logging;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Subscription.Models;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.Infrastructure.Services;

public class UsageTrackingService : IUsageTrackingService
{
    private readonly ApplicationDbContext _context;
    private readonly ILogger<UsageTrackingService> _logger;
    private static readonly object _lock = new();

    public UsageTrackingService(
        ApplicationDbContext context,
        ILogger<UsageTrackingService> logger)
    {
        _context = context;
        _logger = logger;
    }

    public async Task<bool> TryIncrementUsageAsync(Guid tenantId, string metricCode, int quantity = 1, CancellationToken ct = default)
    {
        if (tenantId == Guid.Empty || string.IsNullOrWhiteSpace(metricCode) || quantity <= 0)
            return true;

        var normalizedMetric = metricCode.Trim();

        // 1. Resolve tenant's active subscription and quota limits
        var subscription = await _context.TenantSubscriptions
            .IgnoreQueryFilters()
            .Include(s => s.Plan)
            .Where(s => s.TenantId == tenantId && !s.IsDeleted)
            .OrderByDescending(s => s.CreatedAtUtc)
            .FirstOrDefaultAsync(ct);

        if (subscription == null || subscription.Plan == null || !subscription.IsOperational())
        {
            _logger.LogWarning("Tenant {TenantId} has no operational subscription to consume quota {MetricCode}.", tenantId, normalizedMetric);
            return false;
        }

        int maxAllowed = GetMetricLimitFromPlan(subscription.Plan, normalizedMetric);
        var (periodStart, periodEnd) = GetMetricPeriod(normalizedMetric);

        // 2. Concurrency-safe atomic increment
        if (_context.Database.IsSqlServer())
        {
            return await TryIncrementSqlServerAsync(tenantId, normalizedMetric, quantity, maxAllowed, periodStart, periodEnd, ct);
        }
        else
        {
            return TryIncrementInMemory(tenantId, normalizedMetric, quantity, maxAllowed, periodStart, periodEnd);
        }
    }

    public async Task DecrementGaugeUsageAsync(Guid tenantId, string metricCode, int quantity = 1, CancellationToken ct = default)
    {
        if (tenantId == Guid.Empty || string.IsNullOrWhiteSpace(metricCode) || quantity <= 0)
            return;

        var normalizedMetric = metricCode.Trim();
        var (periodStart, _) = GetMetricPeriod(normalizedMetric);

        if (_context.Database.IsSqlServer())
        {
            var connection = _context.Database.GetDbConnection();
            if (connection.State != ConnectionState.Open)
            {
                await connection.OpenAsync(ct);
            }

            using var cmd = connection.CreateCommand();
            var currentTx = _context.Database.CurrentTransaction?.GetDbTransaction();
            if (currentTx != null)
            {
                cmd.Transaction = currentTx;
            }

            cmd.CommandText = @"
                UPDATE dbo.TenantUsageRecords WITH (UPDLOCK, ROWLOCK)
                SET CurrentUsage = CASE WHEN CurrentUsage >= @quantity THEN CurrentUsage - @quantity ELSE 0 END,
                    UpdatedAtUtc = GETUTCDATE()
                WHERE TenantId = @tenantId AND MetricCode = @metricCode AND PeriodStartDateUtc = @periodStart;
            ";

            var pTenantId = cmd.CreateParameter();
            pTenantId.ParameterName = "@tenantId";
            pTenantId.Value = tenantId;
            cmd.Parameters.Add(pTenantId);

            var pMetric = cmd.CreateParameter();
            pMetric.ParameterName = "@metricCode";
            pMetric.Value = normalizedMetric;
            cmd.Parameters.Add(pMetric);

            var pQuantity = cmd.CreateParameter();
            pQuantity.ParameterName = "@quantity";
            pQuantity.Value = quantity;
            cmd.Parameters.Add(pQuantity);

            var pPeriodStart = cmd.CreateParameter();
            pPeriodStart.ParameterName = "@periodStart";
            pPeriodStart.Value = periodStart;
            cmd.Parameters.Add(pPeriodStart);

            await cmd.ExecuteNonQueryAsync(ct);
        }
        else
        {
            lock (_lock)
            {
                var record = _context.TenantUsageRecords
                    .IgnoreQueryFilters()
                    .FirstOrDefault(r => r.TenantId == tenantId && r.MetricCode == normalizedMetric && r.PeriodStartDateUtc == periodStart);

                if (record != null)
                {
                    record.Decrement(quantity);
                    _context.SaveChanges();
                }
            }
        }
    }

    public async Task<int> GetCurrentUsageAsync(Guid tenantId, string metricCode, CancellationToken ct = default)
    {
        if (tenantId == Guid.Empty || string.IsNullOrWhiteSpace(metricCode))
            return 0;

        var normalizedMetric = metricCode.Trim();
        var (periodStart, _) = GetMetricPeriod(normalizedMetric);

        var record = await _context.TenantUsageRecords
            .IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(r => r.TenantId == tenantId && r.MetricCode == normalizedMetric && r.PeriodStartDateUtc == periodStart, ct);

        if (record != null)
            return record.CurrentUsage;

        // Synchronize gauge metrics from underlying tables if not tracked yet
        if (normalizedMetric == QuotaMetricCodes.ActiveProducts)
        {
            return await _context.Products.CountAsync(p => p.TenantId == tenantId && !p.IsDeleted, ct);
        }
        if (normalizedMetric == QuotaMetricCodes.ActiveUsers)
        {
            return await _context.TenantMemberships.CountAsync(m => m.TenantId == tenantId && m.IsActive, ct);
        }

        return 0;
    }

    public async Task<UsageSummaryDto> GetTenantUsageSummaryAsync(Guid tenantId, CancellationToken ct = default)
    {
        var subscription = await _context.TenantSubscriptions
            .IgnoreQueryFilters()
            .Include(s => s.Plan)
            .Where(s => s.TenantId == tenantId && !s.IsDeleted)
            .OrderByDescending(s => s.CreatedAtUtc)
            .FirstOrDefaultAsync(ct);

        var planCode = subscription?.Plan?.Code ?? "NONE";
        var planName = subscription?.Plan?.Name ?? "No Active Plan";

        var metricsList = new List<MetricUsageItemDto>();

        foreach (var metric in QuotaMetricCodes.All)
        {
            int current = await GetCurrentUsageAsync(tenantId, metric, ct);
            int maxLimit = subscription?.Plan != null ? GetMetricLimitFromPlan(subscription.Plan, metric) : 0;
            var (_, periodEnd) = GetMetricPeriod(metric);

            double percentage = maxLimit > 0
                ? Math.Min(100.0, Math.Round((double)current / maxLimit * 100.0, 1))
                : 0.0;

            bool isExhausted = maxLimit >= 0 && current >= maxLimit;

            string displayName = metric switch
            {
                QuotaMetricCodes.ActiveProducts => "المنتجات النشطة (Active Products)",
                QuotaMetricCodes.ActiveUsers => "المستخدمون النشطون (Active Users)",
                QuotaMetricCodes.MonthlyAiScans => "مسح الفواتير بالذكاء الاصطناعي (Monthly AI Scans)",
                _ => metric
            };

            string metricType = metric == QuotaMetricCodes.MonthlyAiScans ? "Metered" : "Gauge";

            metricsList.Add(new MetricUsageItemDto(
                metric,
                displayName,
                metricType,
                current,
                maxLimit,
                percentage,
                isExhausted,
                metric == QuotaMetricCodes.MonthlyAiScans ? periodEnd : null
            ));
        }

        return new UsageSummaryDto(tenantId, planCode, planName, metricsList);
    }

    private async Task<bool> TryIncrementSqlServerAsync(
        Guid tenantId,
        string metricCode,
        int quantity,
        int maxAllowed,
        DateTime periodStart,
        DateTime periodEnd,
        CancellationToken ct)
    {
        var connection = _context.Database.GetDbConnection();
        if (connection.State != ConnectionState.Open)
        {
            await connection.OpenAsync(ct);
        }

        using var cmd = connection.CreateCommand();
        var currentTx = _context.Database.CurrentTransaction?.GetDbTransaction();
        if (currentTx != null)
        {
            cmd.Transaction = currentTx;
        }

        cmd.CommandText = @"
            IF NOT EXISTS (
                SELECT 1 FROM dbo.TenantUsageRecords WITH (UPDLOCK, HOLDLOCK)
                WHERE TenantId = @tenantId AND MetricCode = @metricCode AND PeriodStartDateUtc = @periodStart
            )
            BEGIN
                INSERT INTO dbo.TenantUsageRecords (Id, TenantId, MetricCode, CurrentUsage, PeriodStartDateUtc, PeriodEndDateUtc, UpdatedAtUtc)
                VALUES (@newId, @tenantId, @metricCode, 0, @periodStart, @periodEnd, GETUTCDATE());
            END

            UPDATE dbo.TenantUsageRecords WITH (UPDLOCK, ROWLOCK)
            SET CurrentUsage = CurrentUsage + @quantity,
                UpdatedAtUtc = GETUTCDATE()
            OUTPUT INSERTED.CurrentUsage
            WHERE TenantId = @tenantId 
              AND MetricCode = @metricCode 
              AND PeriodStartDateUtc = @periodStart
              AND (@maxAllowed < 0 OR (CurrentUsage + @quantity) <= @maxAllowed);
        ";

        var pNewId = cmd.CreateParameter();
        pNewId.ParameterName = "@newId";
        pNewId.Value = Guid.NewGuid();
        cmd.Parameters.Add(pNewId);

        var pTenantId = cmd.CreateParameter();
        pTenantId.ParameterName = "@tenantId";
        pTenantId.Value = tenantId;
        cmd.Parameters.Add(pTenantId);

        var pMetric = cmd.CreateParameter();
        pMetric.ParameterName = "@metricCode";
        pMetric.Value = metricCode;
        cmd.Parameters.Add(pMetric);

        var pQuantity = cmd.CreateParameter();
        pQuantity.ParameterName = "@quantity";
        pQuantity.Value = quantity;
        cmd.Parameters.Add(pQuantity);

        var pPeriodStart = cmd.CreateParameter();
        pPeriodStart.ParameterName = "@periodStart";
        pPeriodStart.Value = periodStart;
        cmd.Parameters.Add(pPeriodStart);

        var pPeriodEnd = cmd.CreateParameter();
        pPeriodEnd.ParameterName = "@periodEnd";
        pPeriodEnd.Value = periodEnd;
        cmd.Parameters.Add(pPeriodEnd);

        var pMaxAllowed = cmd.CreateParameter();
        pMaxAllowed.ParameterName = "@maxAllowed";
        pMaxAllowed.Value = maxAllowed;
        cmd.Parameters.Add(pMaxAllowed);

        var result = await cmd.ExecuteScalarAsync(ct);
        return result != null && result != DBNull.Value;
    }

    private bool TryIncrementInMemory(
        Guid tenantId,
        string metricCode,
        int quantity,
        int maxAllowed,
        DateTime periodStart,
        DateTime periodEnd)
    {
        lock (_lock)
        {
            var record = _context.TenantUsageRecords
                .IgnoreQueryFilters()
                .FirstOrDefault(r => r.TenantId == tenantId && r.MetricCode == metricCode && r.PeriodStartDateUtc == periodStart);

            if (record == null)
            {
                int initialCount = 0;
                if (metricCode == QuotaMetricCodes.ActiveProducts)
                {
                    initialCount = _context.Products.Count(p => p.TenantId == tenantId && !p.IsDeleted);
                }
                else if (metricCode == QuotaMetricCodes.ActiveUsers)
                {
                    initialCount = _context.TenantMemberships.Count(m => m.TenantId == tenantId && m.IsActive);
                }

                record = new TenantUsageRecord(tenantId, metricCode, initialCount, periodStart, periodEnd);
                _context.TenantUsageRecords.Add(record);
            }

            if (maxAllowed >= 0 && (record.CurrentUsage + quantity) > maxAllowed)
            {
                return false;
            }

            record.Increment(quantity);
            _context.SaveChanges();
            return true;
        }
    }

    private static int GetMetricLimitFromPlan(SubscriptionPlan plan, string metricCode)
    {
        return metricCode switch
        {
            QuotaMetricCodes.ActiveProducts => plan.MaxProducts,
            QuotaMetricCodes.ActiveUsers => plan.MaxUsers,
            QuotaMetricCodes.MonthlyAiScans => plan.MaxMonthlyAiScans,
            _ => -1
        };
    }

    private static (DateTime start, DateTime end) GetMetricPeriod(string metricCode)
    {
        if (metricCode == QuotaMetricCodes.MonthlyAiScans)
        {
            var now = DateTime.UtcNow;
            var start = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);
            var end = start.AddMonths(1).AddTicks(-1);
            return (start, end);
        }

        return (new DateTime(2000, 1, 1, 0, 0, 0, DateTimeKind.Utc), DateTime.MaxValue);
    }
}
