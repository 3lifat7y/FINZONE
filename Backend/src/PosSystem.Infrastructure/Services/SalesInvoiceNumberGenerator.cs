using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.Queries.GetSimpleReceipt;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// Generates formatted, sequence-based sales invoice numbers (e.g. INV-20261105-0001).
/// Backed by SQL Server sequence in production, with in-memory fallback for isolated testing.
/// </summary>
public class SalesInvoiceNumberGenerator : ISalesInvoiceNumberGenerator
{
    private readonly ApplicationDbContext _context;
    private readonly ITenantContext? _tenantContext;
    private readonly ITimeZoneService? _timeZoneService;
    private static readonly object _lock = new();

    public SalesInvoiceNumberGenerator(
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
            throw new InvalidOperationException("Cannot generate sales invoice number: tenant context is unresolved or missing.");
        }
        return tenantId;
    }

    public async Task<string> GenerateInvoiceNumberAsync(CancellationToken cancellationToken = default)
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
                SET LastInvoiceNumber = LastInvoiceNumber + 1
                OUTPUT INSERTED.LastInvoiceNumber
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
                    var existingInvoices = _context.SalesInvoices
                        .Where(i => i.TenantId == tenantId && i.InvoiceNumber.StartsWith($"INV-{datePrefix}-"))
                        .Select(i => i.InvoiceNumber)
                        .ToList();

                    long maxSeq = 0;
                    foreach (var invNum in existingInvoices)
                    {
                        var parts = invNum.Split('-');
                        if (parts.Length == 3 && long.TryParse(parts[2], out var parsed) && parsed > maxSeq)
                        {
                            maxSeq = parsed;
                        }
                    }

                    counter = new TenantInvoiceCounter(tenantId, maxSeq, 0);
                    _context.TenantInvoiceCounters.Add(counter);
                }

                counter.IncrementInvoice();
                _context.SaveChanges();
                seqValue = counter.LastInvoiceNumber;
            }
        }

        return $"INV-{datePrefix}-{seqValue:D4}";
    }
}
