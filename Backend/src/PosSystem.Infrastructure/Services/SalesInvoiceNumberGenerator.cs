using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.Queries.GetSimpleReceipt;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// Generates formatted, sequence-based sales invoice numbers (e.g. INV-20261105-0001).
/// Backed by SQL Server sequence in production, with in-memory fallback for isolated testing.
/// </summary>
public class SalesInvoiceNumberGenerator : ISalesInvoiceNumberGenerator
{
    private readonly ApplicationDbContext _context;
    private static readonly object _lock = new();

    public SalesInvoiceNumberGenerator(ApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<string> GenerateInvoiceNumberAsync(CancellationToken cancellationToken = default)
    {
        var cairoZone = GetSimpleReceiptQueryHandler.GetCairoTimeZone();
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
            cmd.CommandText = "SELECT NEXT VALUE FOR SalesInvoiceSequence";
            var result = await cmd.ExecuteScalarAsync(cancellationToken);
            seqValue = Convert.ToInt64(result);
        }
        else
        {
            // InMemory provider fallback for testing
            lock (_lock)
            {
                var existingInvoices = _context.SalesInvoices
                    .Where(i => i.InvoiceNumber.StartsWith($"INV-{datePrefix}-"))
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

                seqValue = maxSeq + 1;
            }
        }

        return $"INV-{datePrefix}-{seqValue:D4}";
    }
}
