using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.Queries.GetSimpleReceipt;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// Generates formatted, sequence-based return invoice numbers (e.g. RET-20261106-0001).
/// Backed by SQL Server sequence in production, with in-memory fallback for isolated testing.
/// </summary>
public class ReturnInvoiceNumberGenerator : IReturnInvoiceNumberGenerator
{
    private readonly ApplicationDbContext _context;
    private static readonly object _lock = new();

    public ReturnInvoiceNumberGenerator(ApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<string> GenerateReturnNumberAsync(CancellationToken cancellationToken = default)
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
            cmd.CommandText = "SELECT NEXT VALUE FOR ReturnInvoiceSequence";
            var result = await cmd.ExecuteScalarAsync(cancellationToken);
            seqValue = Convert.ToInt64(result);
        }
        else
        {
            // InMemory provider fallback for testing
            lock (_lock)
            {
                var existingReturns = _context.Returns
                    .Where(r => r.ReturnNumber.StartsWith($"RET-{datePrefix}-"))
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

                seqValue = maxSeq + 1;
            }
        }

        return $"RET-{datePrefix}-{seqValue:D4}";
    }
}
