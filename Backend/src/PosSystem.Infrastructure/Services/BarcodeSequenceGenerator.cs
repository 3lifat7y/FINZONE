using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// Sequence generator providing sequential numeric barcode numbers (starting at 100001).
/// Backed by SQL Server sequence in production, with in-memory fallback for isolated testing.
/// </summary>
public class BarcodeSequenceGenerator : IBarcodeSequenceGenerator
{
    private readonly ApplicationDbContext _context;
    private readonly ITenantContext? _tenantContext;

    public BarcodeSequenceGenerator(ApplicationDbContext context, ITenantContext? tenantContext = null)
    {
        _context = context;
        _tenantContext = tenantContext;
    }

    private Guid ResolveTenantId()
    {
        var tenantId = _tenantContext?.TenantId ?? _context.CurrentTenantId;
        if (tenantId == Guid.Empty)
        {
            throw new InvalidOperationException("Cannot generate barcode sequence: tenant context is unresolved or missing.");
        }
        return tenantId;
    }

    public async Task<string> GetNextBarcodeNumberAsync(CancellationToken cancellationToken = default)
    {
        var tenantId = ResolveTenantId();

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
                IF NOT EXISTS (SELECT 1 FROM TenantBarcodeCounters WITH (UPDLOCK, HOLDLOCK) WHERE TenantId = @tenantId)
                BEGIN
                    INSERT INTO TenantBarcodeCounters (TenantId, LastSequenceNumber) VALUES (@tenantId, 100000);
                END

                UPDATE TenantBarcodeCounters WITH (UPDLOCK, ROWLOCK)
                SET LastSequenceNumber = LastSequenceNumber + 1
                OUTPUT INSERTED.LastSequenceNumber
                WHERE TenantId = @tenantId;";

            var param = cmd.CreateParameter();
            param.ParameterName = "@tenantId";
            param.Value = tenantId;
            cmd.Parameters.Add(param);

            var result = await cmd.ExecuteScalarAsync(cancellationToken);
            return result?.ToString() ?? throw new InvalidOperationException("Failed to generate tenant barcode sequence value.");
        }
        else
        {
            // InMemory provider fallback for unit/integration testing (atomic per tenant)
            lock (typeof(BarcodeSequenceGenerator))
            {
                var counter = _context.TenantBarcodeCounters.FirstOrDefault(c => c.TenantId == tenantId);
                if (counter == null)
                {
                    var maxFound = 100000L;
                    var existingNumbers = _context.BarcodeReservations
                        .Where(r => r.TenantId == tenantId)
                        .Select(r => r.BarcodeNumber)
                        .ToList();

                    foreach (var num in existingNumbers)
                    {
                        if (long.TryParse(num, out var parsed) && parsed > maxFound)
                        {
                            maxFound = parsed;
                        }
                    }

                    counter = new TenantBarcodeCounter(tenantId, maxFound);
                    _context.TenantBarcodeCounters.Add(counter);
                }

                counter.Increment();
                _context.SaveChanges();
                return counter.LastSequenceNumber.ToString();
            }
        }
    }
}
