namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Concurrency-safe sequential barcode number generator backed by database sequence (starting at 100001).
/// </summary>
public interface IBarcodeSequenceGenerator
{
    Task<string> GetNextBarcodeNumberAsync(CancellationToken cancellationToken = default);
}
