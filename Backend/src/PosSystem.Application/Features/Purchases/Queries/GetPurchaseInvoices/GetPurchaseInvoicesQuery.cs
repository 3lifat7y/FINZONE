using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Purchases.DTOs;

namespace PosSystem.Application.Features.Purchases.Queries.GetPurchaseInvoices;

public record GetPurchaseInvoicesQuery(
    int? SupplierId = null,
    string? InvoiceNumber = null,
    DateTime? FromDate = null,
    DateTime? ToDate = null,
    string? Status = null) : IRequest<IReadOnlyList<PurchaseInvoiceSummaryDto>>;

public class GetPurchaseInvoicesQueryHandler : IRequestHandler<GetPurchaseInvoicesQuery, IReadOnlyList<PurchaseInvoiceSummaryDto>>
{
    private readonly IApplicationDbContext _context;

    public GetPurchaseInvoicesQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<PurchaseInvoiceSummaryDto>> Handle(GetPurchaseInvoicesQuery request, CancellationToken cancellationToken)
    {
        // Direct projection via .Select() generates optimized scalar SQL without redundant eager loading joins
        var query = _context.PurchaseInvoices
            .AsNoTracking()
            .AsQueryable();

        if (request.SupplierId.HasValue)
        {
            query = query.Where(p => p.SupplierId == request.SupplierId.Value);
        }

        if (!string.IsNullOrWhiteSpace(request.InvoiceNumber))
        {
            var search = request.InvoiceNumber.Trim().ToLower();
            query = query.Where(p => p.InvoiceNumber.ToLower().Contains(search));
        }

        if (!string.IsNullOrWhiteSpace(request.Status))
        {
            var status = request.Status.Trim();
            query = query.Where(p => p.Status == status);
        }

        if (request.FromDate.HasValue)
        {
            query = query.Where(p => p.InvoiceDate >= request.FromDate.Value);
        }

        if (request.ToDate.HasValue)
        {
            query = query.Where(p => p.InvoiceDate <= request.ToDate.Value);
        }

        if (string.Equals(request.Status, "Draft", StringComparison.OrdinalIgnoreCase))
        {
            query = query.OrderByDescending(p => p.LastModifiedAtUtc ?? p.CreatedAtUtc);
        }
        else
        {
            query = query.OrderByDescending(p => p.InvoiceDate);
        }

        return await query
            .Select(p => new PurchaseInvoiceSummaryDto(
                p.Id,
                p.InvoiceNumber,
                p.SupplierId,
                p.Supplier != null ? p.Supplier.Name : string.Empty,
                p.InvoiceDate,
                p.TotalAmount,
                p.Status,
                p.Items.Count,
                p.CreatedAtUtc,
                p.LastModifiedAtUtc))
            .ToListAsync(cancellationToken);
    }
}
