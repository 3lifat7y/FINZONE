using PosSystem.Domain.Entities;

namespace PosSystem.Application.Common.Interfaces;

public interface ISalesVisibilityService
{
    Task<string> GetEffectiveScopeAsync(CancellationToken cancellationToken = default);
    Task<IQueryable<SalesInvoice>> ApplySalesFilterAsync(IQueryable<SalesInvoice> query, CancellationToken cancellationToken = default);
    Task<bool> CanAccessInvoiceAsync(SalesInvoice invoice, CancellationToken cancellationToken = default);
    Task<bool> CanAccessInvoiceByIdAsync(int invoiceId, CancellationToken cancellationToken = default);
}
