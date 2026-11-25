namespace PosSystem.Application.Common.Interfaces;

public record StockDeductionItem(int ProductId, decimal Quantity, int? ProductVariantId = null);

/// <summary>
/// Central inventory engine enforcing Decision 11 (first-receiving initialization)
/// and atomic conditional deductions preventing overselling.
/// </summary>
public interface IInventoryService
{
    Task<decimal> InitializeOrIncrementStockAsync(int productId, decimal quantity, CancellationToken cancellationToken = default);
    Task<decimal> InitializeOrIncrementStockAsync(int productId, decimal quantity, int? productVariantId, CancellationToken cancellationToken = default)
        => InitializeOrIncrementStockAsync(productId, quantity, cancellationToken);
    Task DeductStockAtomicAsync(IReadOnlyList<StockDeductionItem> items, CancellationToken cancellationToken = default);
    Task ReverseStockOnCancellationAsync(int productId, decimal quantity, CancellationToken cancellationToken = default);
    Task<decimal?> GetAvailableStockAsync(int productId, CancellationToken cancellationToken = default);
}
