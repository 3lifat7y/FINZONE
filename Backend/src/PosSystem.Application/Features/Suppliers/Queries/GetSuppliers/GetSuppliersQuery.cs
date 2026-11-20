using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Suppliers.DTOs;

namespace PosSystem.Application.Features.Suppliers.Queries.GetSuppliers;

public record GetSuppliersQuery(string? SearchTerm = null) : IRequest<IReadOnlyList<SupplierDto>>;

public class GetSuppliersQueryHandler : IRequestHandler<GetSuppliersQuery, IReadOnlyList<SupplierDto>>
{
    private readonly IApplicationDbContext _context;

    public GetSuppliersQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<SupplierDto>> Handle(GetSuppliersQuery request, CancellationToken cancellationToken)
    {
        var query = _context.Suppliers.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(request.SearchTerm))
        {
            var search = request.SearchTerm.Trim().ToLower();
            query = query.Where(s => s.Name.ToLower().Contains(search) ||
                                     (s.ContactPerson != null && s.ContactPerson.ToLower().Contains(search)) ||
                                     (s.PhoneNumber != null && s.PhoneNumber.Contains(search)));
        }

        return await query
            .OrderBy(s => s.Name)
            .Select(s => new SupplierDto(
                s.Id,
                s.Name,
                s.ContactPerson,
                s.PhoneNumber,
                s.Address,
                s.CreatedAtUtc,
                s.LastModifiedAtUtc))
            .ToListAsync(cancellationToken);
    }
}
