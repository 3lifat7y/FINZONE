using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// Sequence generator providing sequential numeric barcode numbers (starting at 100001).
/// Backed by SQL Server sequence in production, with in-memory fallback for isolated testing.
/// </summary>
public class BarcodeSequenceGenerator : IBarcodeSequenceGenerator
{
    private readonly ApplicationDbContext _context;
    private static long _inMemorySequence = 100000;

    public BarcodeSequenceGenerator(ApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<string> GetNextBarcodeNumberAsync(CancellationToken cancellationToken = default)
    {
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
            cmd.CommandText = "SELECT NEXT VALUE FOR BarcodeSequence";
            var result = await cmd.ExecuteScalarAsync(cancellationToken);
            return result?.ToString() ?? throw new InvalidOperationException("Failed to generate database sequence value.");
        }
        else
        {
            // InMemory provider fallback for unit/integration testing
            var existingNumbers = await _context.BarcodeReservations
                .Select(r => r.BarcodeNumber)
                .ToListAsync(cancellationToken);

            long maxFound = 100000;
            foreach (var num in existingNumbers)
            {
                if (long.TryParse(num, out var parsed) && parsed > maxFound)
                {
                    maxFound = parsed;
                }
            }

            lock (typeof(BarcodeSequenceGenerator))
            {
                if (_inMemorySequence < maxFound)
                {
                    _inMemorySequence = maxFound;
                }
                var next = Interlocked.Increment(ref _inMemorySequence);
                return next.ToString();
            }
        }
    }
}
