using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Users.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;

namespace PosSystem.Application.Features.Users.Queries.GetUsers;

public record GetUsersQuery(
    string? SearchTerm = null,
    bool? IsActive = null,
    int PageNumber = 1,
    int PageSize = 50
) : IRequest<UserListResponseDto>;

public class GetUsersQueryHandler : IRequestHandler<GetUsersQuery, UserListResponseDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;

    public GetUsersQueryHandler(IApplicationDbContext context, ICurrentUserService currentUserService)
    {
        _context = context;
        _currentUserService = currentUserService;
    }

    public async Task<UserListResponseDto> Handle(GetUsersQuery request, CancellationToken cancellationToken)
    {
        var page = request.PageNumber <= 0 ? 1 : request.PageNumber;
        var pageSize = request.PageSize <= 0 || request.PageSize > 100 ? 50 : request.PageSize;

        var query = _context.AppUsers
            .AsNoTracking()
            .Include(u => u.SectionPermissions)
            .AsQueryable();

        // Phase 04: If active tenant context exists, scope user roster to members of this store
        Guid? tenantId = _currentUserService.TenantId;
        if (tenantId.HasValue && tenantId.Value != Guid.Empty)
        {
            query = query.Where(u => _context.TenantMemberships.Any(m => m.TenantId == tenantId.Value && m.UserId == u.Id && (m.IsActive || m.Status == MembershipStatus.PendingPinEnrollment)));
        }

        if (request.IsActive.HasValue)
        {
            query = query.Where(u => u.IsActive == request.IsActive.Value);
        }

        if (!string.IsNullOrWhiteSpace(request.SearchTerm))
        {
            var term = request.SearchTerm.Trim();
            var normalizedTerm = AppUser.NormalizePhoneNumber(term);

            query = query.Where(u =>
                u.FullName.Contains(term) ||
                u.Username.Contains(term) ||
                u.PhoneNumber.Contains(term) ||
                (!string.IsNullOrEmpty(normalizedTerm) && u.PhoneNumber.Contains(normalizedTerm)));
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var users = await query
            .OrderByDescending(u => u.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        Dictionary<int, (string Role, string Scope)>? membershipInfo = null;
        if (tenantId.HasValue && tenantId.Value != Guid.Empty && users.Any())
        {
            var userIds = users.Select(u => u.Id).ToList();
            membershipInfo = await _context.TenantMemberships
                .Where(m => m.TenantId == tenantId.Value && userIds.Contains(m.UserId) && (m.IsActive || m.Status == MembershipStatus.PendingPinEnrollment))
                .ToDictionaryAsync(m => m.UserId, m => (m.Role, m.SalesVisibilityScope), cancellationToken);
        }

        var items = users.Select(u =>
        {
            var effectiveRole = (membershipInfo != null && membershipInfo.TryGetValue(u.Id, out var mInfo))
                ? mInfo.Role
                : u.Role;

            var effectiveScope = (membershipInfo != null && membershipInfo.TryGetValue(u.Id, out var sInfo))
                ? sInfo.Scope
                : (effectiveRole == Roles.Admin || effectiveRole == StoreRoles.TenantOwner
                    ? Domain.Constants.SalesVisibilityScope.AllSales
                    : Domain.Constants.SalesVisibilityScope.OwnSalesOnly);

            var assignedSections = (effectiveRole == Roles.Admin || effectiveRole == StoreRoles.TenantOwner)
                ? Sections.All.ToList()
                : u.SectionPermissions.Select(p => p.SectionKey).Distinct().ToList();

            return new UserSummaryDto(
                u.Id,
                u.FullName,
                u.PhoneNumber,
                effectiveRole,
                u.IsActive,
                assignedSections,
                u.CreatedAtUtc,
                u.Username,
                effectiveScope
            );
        }).ToList();

        return new UserListResponseDto(totalCount, items, page, pageSize);
    }
}
