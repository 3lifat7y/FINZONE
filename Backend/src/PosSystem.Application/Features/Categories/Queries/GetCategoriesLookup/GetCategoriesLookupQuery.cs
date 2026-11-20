using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Common.DTOs;

namespace PosSystem.Application.Features.Categories.Queries.GetCategoriesLookup;

public record GetCategoriesLookupQuery() : IRequest<IReadOnlyList<LookupDto>>;

public class GetCategoriesLookupQueryHandler : IRequestHandler<GetCategoriesLookupQuery, IReadOnlyList<LookupDto>>
{
    private readonly IApplicationDbContext _context;

    public GetCategoriesLookupQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<LookupDto>> Handle(GetCategoriesLookupQuery request, CancellationToken cancellationToken)
    {
        // Lightweight lookup for dropdowns: strictly Id and Name of active non-deleted categories
        return await _context.Categories
            .AsNoTracking()
            .OrderBy(c => c.Name)
            .Select(c => new LookupDto(c.Id, c.Name))
            .ToListAsync(cancellationToken);
    }
}
