namespace PosSystem.Application.Common.Interfaces;

public record StockDeductionItem(int ProductId, int Quantity);

/// <summary>
/// Central inventory engine enforcing Decision 11 (first-receiving initialization)
/// and atomic conditional deductions preventing overselling.
/// </summary>
public interface IInventoryService
{
    Task<int> InitializeOrIncrementStockAsync(int productId, int quantity, CancellationToken cancellationToken = default);
    Task DeductStockAtomicAsync(IReadOnlyList<StockDeductionItem> items, CancellationToken cancellationToken = default);
    Task ReverseStockOnCancellationAsync(int productId, int quantity, CancellationToken cancellationToken = default);
    Task<int?> GetAvailableStockAsync(int productId, CancellationToken cancellationToken = default);
}
