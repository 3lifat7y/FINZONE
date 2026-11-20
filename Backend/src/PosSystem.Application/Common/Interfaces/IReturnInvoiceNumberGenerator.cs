namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Sequence generator providing formatted, unique return invoice numbers (e.g., RET-20261106-0001).
/// </summary>
public interface IReturnInvoiceNumberGenerator
{
    Task<string> GenerateReturnNumberAsync(CancellationToken cancellationToken = default);
}
