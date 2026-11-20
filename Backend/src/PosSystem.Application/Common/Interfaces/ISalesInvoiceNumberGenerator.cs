namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Sequence generator providing formatted, unique sales invoice numbers (e.g., INV-20261105-0001).
/// </summary>
public interface ISalesInvoiceNumberGenerator
{
    Task<string> GenerateInvoiceNumberAsync(CancellationToken cancellationToken = default);
}
