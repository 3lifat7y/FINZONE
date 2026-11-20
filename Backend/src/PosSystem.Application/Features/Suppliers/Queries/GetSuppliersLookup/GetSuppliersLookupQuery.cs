using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Common.DTOs;

namespace PosSystem.Application.Features.Suppliers.Queries.GetSuppliersLookup;

public record GetSuppliersLookupQuery() : IRequest<IReadOnlyList<LookupDto>>;

public class GetSuppliersLookupQueryHandler : IRequestHandler<GetSuppliersLookupQuery, IReadOnlyList<LookupDto>>
{
    private readonly IApplicationDbContext _context;

    public GetSuppliersLookupQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<LookupDto>> Handle(GetSuppliersLookupQuery request, CancellationToken cancellationToken)
    {
        // Lightweight lookup for dropdowns: strictly Id and Name of active non-deleted suppliers
        return await _context.Suppliers
            .AsNoTracking()
            .OrderBy(s => s.Name)
            .Select(s => new LookupDto(s.Id, s.Name))
            .ToListAsync(cancellationToken);
    }
}
