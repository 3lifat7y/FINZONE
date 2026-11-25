using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Customers.DTOs;

namespace PosSystem.Application.Features.Customers.Queries.GetCustomers;

public record GetCustomersQuery(string? SearchTerm = null) : IRequest<IReadOnlyList<CustomerDto>>;

public class GetCustomersQueryHandler : IRequestHandler<GetCustomersQuery, IReadOnlyList<CustomerDto>>
{
    private readonly IApplicationDbContext _context;

    public GetCustomersQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<CustomerDto>> Handle(GetCustomersQuery request, CancellationToken cancellationToken)
    {
        var query = _context.Customers.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(request.SearchTerm))
        {
            var search = request.SearchTerm.Trim().ToLower();
            query = query.Where(c => c.Name.ToLower().Contains(search) || c.PhoneNumber.Contains(search));
        }

        return await query
            .OrderBy(c => c.Name)
            .Select(c => new CustomerDto(
                c.Id,
                c.Name,
                c.PhoneNumber,
                c.OutstandingBalance,
                c.CreatedAtUtc,
                c.LastModifiedAtUtc,
                c.Allergies,
                c.ChronicConditions,
                c.InsuranceProvider,
                c.DiscountRate))
            .ToListAsync(cancellationToken);
    }
}
