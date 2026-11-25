using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Domain.Constants;

namespace PosSystem.Application.Features.Pos.Queries.GetActiveDrafts;

public record GetActiveDraftsQuery : IRequest<IReadOnlyList<SalesInvoiceDraftSummaryDto>>;

public class GetActiveDraftsQueryHandler : IRequestHandler<GetActiveDraftsQuery, IReadOnlyList<SalesInvoiceDraftSummaryDto>>
{
    private readonly IApplicationDbContext _context;

    public GetActiveDraftsQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<SalesInvoiceDraftSummaryDto>> Handle(GetActiveDraftsQuery request, CancellationToken cancellationToken)
    {
        return await _context.SalesInvoices
            .AsNoTracking()
            .Where(i => i.Status == SalesInvoiceStatus.Draft)
            .OrderByDescending(i => i.CreatedAtUtc)
            .Select(i => new SalesInvoiceDraftSummaryDto(
                i.Id,
                i.InvoiceNumber,
                i.CustomerId,
                i.Customer != null ? i.Customer.Name : null,
                i.TotalAmount,
                i.Items.Count,
                i.CreatedAtUtc,
                i.OrderType))
            .ToListAsync(cancellationToken);
    }
}
