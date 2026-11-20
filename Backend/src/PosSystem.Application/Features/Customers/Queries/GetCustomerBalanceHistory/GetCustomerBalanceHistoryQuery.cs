using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Customers.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Customers.Queries.GetCustomerBalanceHistory;

public record GetCustomerBalanceHistoryQuery(int CustomerId) : IRequest<IReadOnlyList<CustomerBalanceAdjustmentDto>>;

public class GetCustomerBalanceHistoryQueryHandler : IRequestHandler<GetCustomerBalanceHistoryQuery, IReadOnlyList<CustomerBalanceAdjustmentDto>>
{
    private readonly IApplicationDbContext _context;

    public GetCustomerBalanceHistoryQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<CustomerBalanceAdjustmentDto>> Handle(GetCustomerBalanceHistoryQuery request, CancellationToken cancellationToken)
    {
        var exists = await _context.Customers
            .AnyAsync(c => c.Id == request.CustomerId, cancellationToken);

        if (!exists)
        {
            throw new EntityNotFoundException(nameof(Customer), request.CustomerId);
        }

        return await _context.CustomerBalanceAdjustments
            .AsNoTracking()
            .Where(a => a.CustomerId == request.CustomerId)
            .OrderByDescending(a => a.AdjustedAtUtc)
            .Select(a => new CustomerBalanceAdjustmentDto(
                a.Id,
                a.CustomerId,
                a.BalanceBefore,
                a.AdjustmentAmount,
                a.BalanceAfter,
                a.Reason,
                a.AdjustedAtUtc,
                a.AdjustedByUserId))
            .ToListAsync(cancellationToken);
    }
}
