using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Customers.DTOs;

namespace PosSystem.Application.Features.Customers.Queries.LookupCustomers;

public record LookupCustomersQuery(string? Query = null) : IRequest<IReadOnlyList<CustomerLookupDto>>;

public class LookupCustomersQueryHandler : IRequestHandler<LookupCustomersQuery, IReadOnlyList<CustomerLookupDto>>
{
    private readonly IApplicationDbContext _context;

    public LookupCustomersQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<CustomerLookupDto>> Handle(LookupCustomersQuery request, CancellationToken cancellationToken)
    {
        var dbQuery = _context.Customers.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(request.Query))
        {
            var search = request.Query.Trim().ToLower();
            dbQuery = dbQuery.Where(c => c.Name.ToLower().Contains(search) || c.PhoneNumber.Contains(search));
        }

        return await dbQuery
            .OrderBy(c => c.Name)
            .Take(25)
            .Select(c => new CustomerLookupDto(
                c.Id,
                c.Name,
                c.PhoneNumber,
                c.OutstandingBalance,
                c.Allergies,
                c.ChronicConditions,
                c.InsuranceProvider,
                c.DiscountRate))
            .ToListAsync(cancellationToken);
    }
}
