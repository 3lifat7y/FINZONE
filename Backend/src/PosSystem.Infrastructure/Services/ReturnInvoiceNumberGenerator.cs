using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.Queries.GetSimpleReceipt;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// Generates formatted, sequence-based return invoice numbers (e.g. RET-20261106-0001).
/// Backed by SQL Server sequence in production, with in-memory fallback for isolated testing.
/// </summary>
public class ReturnInvoiceNumberGenerator : IReturnInvoiceNumberGenerator
{
    private readonly ApplicationDbContext _context;
    private readonly ITenantContext? _tenantContext;
    private readonly ITimeZoneService? _timeZoneService;
    private static readonly object _lock = new();

    public ReturnInvoiceNumberGenerator(
        ApplicationDbContext context,
        ITenantContext? tenantContext = null,
        ITimeZoneService? timeZoneService = null)
    {
        _context = context;
        _tenantContext = tenantContext;
        _timeZoneService = timeZoneService;
    }

    private Guid ResolveTenantId()
    {
        var tenantId = _tenantContext?.TenantId ?? _context.CurrentTenantId;
        if (tenantId == Guid.Empty)
        {
            throw new InvalidOperationException("Cannot generate return number: tenant context is unresolved or missing.");
        }
        return tenantId;
    }

    public async Task<string> GenerateReturnNumberAsync(CancellationToken cancellationToken = default)
    {
        var tenantId = ResolveTenantId();
        var cairoZone = _timeZoneService?.GetCairoTimeZone() ?? GetSimpleReceiptQueryHandler.GetCairoTimeZone();
        var cairoNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, cairoZone);
        var datePrefix = cairoNow.ToString("yyyyMMdd");

        long seqValue;

        if (_context.Database.IsSqlServer())
        {
            var connection = _context.Database.GetDbConnection();
            if (connection.State != System.Data.ConnectionState.Open)
            {
                await connection.OpenAsync(cancellationToken);
            }

            using var cmd = connection.CreateCommand();
            var currentTx = _context.Database.CurrentTransaction?.GetDbTransaction();
            if (currentTx != null)
            {
                cmd.Transaction = currentTx;
            }

            cmd.CommandText = @"
                IF NOT EXISTS (SELECT 1 FROM TenantInvoiceCounters WITH (UPDLOCK, HOLDLOCK) WHERE TenantId = @tenantId)
                BEGIN
                    INSERT INTO TenantInvoiceCounters (TenantId, LastInvoiceNumber, LastReturnNumber) VALUES (@tenantId, 0, 0);
                END

                UPDATE TenantInvoiceCounters WITH (UPDLOCK, ROWLOCK)
                SET LastReturnNumber = LastReturnNumber + 1
                OUTPUT INSERTED.LastReturnNumber
                WHERE TenantId = @tenantId;";

            var param = cmd.CreateParameter();
            param.ParameterName = "@tenantId";
            param.Value = tenantId;
            cmd.Parameters.Add(param);

            var result = await cmd.ExecuteScalarAsync(cancellationToken);
            seqValue = Convert.ToInt64(result);
        }
        else
        {
            // InMemory provider fallback for testing (per tenant)
            lock (_lock)
            {
                var counter = _context.TenantInvoiceCounters.FirstOrDefault(c => c.TenantId == tenantId);
                if (counter == null)
                {
                    var existingReturns = _context.Returns
                        .Where(r => r.TenantId == tenantId && r.ReturnNumber.StartsWith($"RET-{datePrefix}-"))
                        .Select(r => r.ReturnNumber)
                        .ToList();

                    long maxSeq = 0;
                    foreach (var retNum in existingReturns)
                    {
                        var parts = retNum.Split('-');
                        if (parts.Length == 3 && long.TryParse(parts[2], out var parsed) && parsed > maxSeq)
                        {
                            maxSeq = parsed;
                        }
                    }

                    counter = new TenantInvoiceCounter(tenantId, 0, maxSeq);
                    _context.TenantInvoiceCounters.Add(counter);
                }

                counter.IncrementReturn();
                _context.SaveChanges();
                seqValue = counter.LastReturnNumber;
            }
        }

        return $"RET-{datePrefix}-{seqValue:D4}";
    }
}
