using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// Concurrency-safe inventory implementation executing atomic conditional deductions
/// and enforcing Decision 11 (first-receiving initialization).
/// </summary>
public class InventoryService : IInventoryService
{
    private readonly ApplicationDbContext _context;
    private readonly ITenantContext? _tenantContext;

    public InventoryService(ApplicationDbContext context, ITenantContext? tenantContext = null)
    {
        _context = context;
        _tenantContext = tenantContext;
    }

    private Guid ResolveTenantId()
    {
        var tenantId = _tenantContext?.TenantId ?? _context.CurrentTenantId;
        if (tenantId == Guid.Empty)
        {
            throw new InvalidOperationException("Cannot perform inventory operations: tenant context is unresolved or missing.");
        }
        return tenantId;
    }

    public Task<decimal> InitializeOrIncrementStockAsync(int productId, decimal quantity, CancellationToken cancellationToken = default)
        => InitializeOrIncrementStockAsync(productId, quantity, productVariantId: null, cancellationToken);

    public async Task<decimal> InitializeOrIncrementStockAsync(int productId, decimal quantity, int? productVariantId, CancellationToken cancellationToken = default)
    {
        var tenantId = ResolveTenantId();
        var now = DateTime.UtcNow;
        var inventoryItem = await _context.InventoryItems
            .FirstOrDefaultAsync(i => i.ProductId == productId && i.ProductVariantId == productVariantId, cancellationToken);

        if (inventoryItem == null)
        {
            // Decision 11: First-receiving initialization
            inventoryItem = new InventoryItem(productId, quantity, now, productVariantId)
            {
                TenantId = tenantId
            };
            _context.InventoryItems.Add(inventoryItem);
        }
        else
        {
            inventoryItem.Increment(quantity, now);
        }

        await _context.SaveChangesAsync(cancellationToken);
        return inventoryItem.AvailableQuantity;
    }

    public async Task DeductStockAtomicAsync(IReadOnlyList<StockDeductionItem> items, CancellationToken cancellationToken = default)
    {
        if (items == null || !items.Any()) return;

        var tenantId = ResolveTenantId();

        // 1. Duplicate line aggregation pipeline (grouped by ProductId + ProductVariantId)
        var aggregated = items
            .GroupBy(i => new { i.ProductId, i.ProductVariantId })
            .Select(g => new StockDeductionItem(g.Key.ProductId, g.Sum(x => x.Quantity), g.Key.ProductVariantId))
            .ToList();

        var now = DateTime.UtcNow;

        if (_context.Database.IsSqlServer())
        {
            var hasActiveTransaction = _context.Database.CurrentTransaction != null;
            var transaction = hasActiveTransaction ? null : await _context.Database.BeginTransactionAsync(cancellationToken);
            try
            {
                foreach (var agg in aggregated)
                {
                    int rowsAffected;
                    if (agg.ProductVariantId.HasValue)
                    {
                        var variantId = agg.ProductVariantId.Value;
                        rowsAffected = await _context.Database.ExecuteSqlInterpolatedAsync(
                            $"UPDATE InventoryItems SET AvailableQuantity = AvailableQuantity - {agg.Quantity}, LastUpdatedUtc = {now} WHERE ProductId = {agg.ProductId} AND ProductVariantId = {variantId} AND TenantId = {tenantId}",
                            cancellationToken);
                    }
                    else
                    {
                        rowsAffected = await _context.Database.ExecuteSqlInterpolatedAsync(
                            $"UPDATE InventoryItems SET AvailableQuantity = AvailableQuantity - {agg.Quantity}, LastUpdatedUtc = {now} WHERE ProductId = {agg.ProductId} AND ProductVariantId IS NULL AND TenantId = {tenantId}",
                            cancellationToken);
                    }

                    if (rowsAffected == 0)
                    {
                        var prod = await _context.Products.FindAsync(new object[] { agg.ProductId }, cancellationToken);
                        if (prod == null || prod.IsDeleted)
                        {
                            throw new EntityNotFoundException(nameof(Product), agg.ProductId);
                        }

                        if (agg.ProductVariantId.HasValue)
                        {
                            var variantId = agg.ProductVariantId.Value;
                            await _context.Database.ExecuteSqlInterpolatedAsync(
                                $@"IF EXISTS (SELECT 1 FROM InventoryItems WITH (UPDLOCK, HOLDLOCK) WHERE ProductId = {agg.ProductId} AND ProductVariantId = {variantId} AND TenantId = {tenantId})
                                   BEGIN
                                       UPDATE InventoryItems SET AvailableQuantity = AvailableQuantity - {agg.Quantity}, LastUpdatedUtc = {now} WHERE ProductId = {agg.ProductId} AND ProductVariantId = {variantId} AND TenantId = {tenantId};
                                   END
                                   ELSE
                                   BEGIN
                                       INSERT INTO InventoryItems (TenantId, ProductId, ProductVariantId, AvailableQuantity, LastUpdatedUtc) VALUES ({tenantId}, {agg.ProductId}, {variantId}, {-agg.Quantity}, {now});
                                   END",
                                cancellationToken);
                        }
                        else
                        {
                            // Concurrency-safe upsert for newly sold product that was not yet received via purchase
                            await _context.Database.ExecuteSqlInterpolatedAsync(
                                $@"IF EXISTS (SELECT 1 FROM InventoryItems WITH (UPDLOCK, HOLDLOCK) WHERE ProductId = {agg.ProductId} AND ProductVariantId IS NULL AND TenantId = {tenantId})
                                   BEGIN
                                       UPDATE InventoryItems SET AvailableQuantity = AvailableQuantity - {agg.Quantity}, LastUpdatedUtc = {now} WHERE ProductId = {agg.ProductId} AND ProductVariantId IS NULL AND TenantId = {tenantId};
                                   END
                                   ELSE
                                   BEGIN
                                       INSERT INTO InventoryItems (TenantId, ProductId, AvailableQuantity, LastUpdatedUtc) VALUES ({tenantId}, {agg.ProductId}, {-agg.Quantity}, {now});
                                   END",
                                cancellationToken);
                        }
                    }
                }

                if (transaction != null)
                {
                    await transaction.CommitAsync(cancellationToken);
                }
            }
            catch
            {
                if (transaction != null)
                {
                    await transaction.RollbackAsync(cancellationToken);
                }
                throw;
            }
            finally
            {
                if (transaction != null)
                {
                    await transaction.DisposeAsync();
                }
            }
        }
        else
        {
            // InMemory provider fallback for tests (thread-safe locking)
            lock (typeof(InventoryService))
            {
                foreach (var agg in aggregated)
                {
                    var inv = _context.InventoryItems.FirstOrDefault(i =>
                        i.ProductId == agg.ProductId &&
                        i.ProductVariantId == agg.ProductVariantId &&
                        i.TenantId == tenantId);
                    if (inv == null)
                    {
                        var prod = _context.Products.Find(agg.ProductId);
                        if (prod == null || prod.IsDeleted)
                        {
                            throw new EntityNotFoundException(nameof(Product), agg.ProductId);
                        }

                        inv = new InventoryItem(agg.ProductId, -agg.Quantity, now, agg.ProductVariantId)
                        {
                            TenantId = tenantId
                        };
                        _context.InventoryItems.Add(inv);
                    }
                    else
                    {
                        inv.DeductStockForSale(agg.Quantity, now);
                    }
                }

                _context.SaveChanges();
            }
        }
    }

    public async Task ReverseStockOnCancellationAsync(int productId, decimal quantity, CancellationToken cancellationToken = default)
    {
        var inventoryItem = await _context.InventoryItems
            .FirstOrDefaultAsync(i => i.ProductId == productId, cancellationToken);

        if (inventoryItem == null || inventoryItem.AvailableQuantity < quantity)
        {
            var available = inventoryItem?.AvailableQuantity ?? 0m;
            throw new BusinessRuleValidationException(
                "NEGATIVE_STOCK_PREVENTED",
                $"Stock cannot be reversed: resulting inventory would be negative. Available: {available}, Required deduction: {quantity}.");
        }

        inventoryItem.Decrement(quantity, DateTime.UtcNow);
        await _context.SaveChangesAsync(cancellationToken);
    }

    public async Task<decimal?> GetAvailableStockAsync(int productId, CancellationToken cancellationToken = default)
    {
        return await _context.InventoryItems
            .AsNoTracking()
            .Where(i => i.ProductId == productId)
            .Select(i => (decimal?)i.AvailableQuantity)
            .FirstOrDefaultAsync(cancellationToken);
    }
}
