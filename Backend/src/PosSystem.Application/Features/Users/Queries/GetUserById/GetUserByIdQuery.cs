using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Users.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Users.Queries.GetUserById;

public record GetUserByIdQuery(int Id) : IRequest<UserSummaryDto>;

public class GetUserByIdQueryHandler : IRequestHandler<GetUserByIdQuery, UserSummaryDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;

    public GetUserByIdQueryHandler(IApplicationDbContext context, ICurrentUserService currentUserService)
    {
        _context = context;
        _currentUserService = currentUserService;
    }

    public async Task<UserSummaryDto> Handle(GetUserByIdQuery request, CancellationToken cancellationToken)
    {
        var user = await _context.AppUsers
            .AsNoTracking()
            .Include(u => u.SectionPermissions)
            .FirstOrDefaultAsync(u => u.Id == request.Id, cancellationToken);

        if (user == null)
        {
            throw new EntityNotFoundException(nameof(AppUser), request.Id);
        }

        var effectiveRole = user.Role;
        var effectiveScope = Domain.Constants.SalesVisibilityScope.OwnSalesOnly;

        if (_currentUserService.TenantId.HasValue && _currentUserService.TenantId.Value != Guid.Empty)
        {
            var membership = await _context.TenantMemberships
                .AsNoTracking()
                .FirstOrDefaultAsync(m => m.TenantId == _currentUserService.TenantId.Value && m.UserId == user.Id, cancellationToken);

            if (membership == null)
            {
                throw new EntityNotFoundException(nameof(AppUser), request.Id);
            }

            effectiveRole = membership.Role;
            effectiveScope = membership.SalesVisibilityScope;
        }
        else if (user.Role == Roles.Admin)
        {
            effectiveScope = Domain.Constants.SalesVisibilityScope.AllSales;
        }

        var assignedSections = (effectiveRole == Roles.Admin || effectiveRole == StoreRoles.TenantOwner)
            ? Sections.All.ToList()
            : user.SectionPermissions.Select(p => p.SectionKey).Distinct().ToList();

        return new UserSummaryDto(
            user.Id,
            user.FullName,
            user.PhoneNumber,
            effectiveRole,
            user.IsActive,
            assignedSections,
            user.CreatedAtUtc,
            user.Username,
            effectiveScope);
    }
}
