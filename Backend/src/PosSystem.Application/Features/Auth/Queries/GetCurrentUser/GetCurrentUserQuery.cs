using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Domain.Constants;

namespace PosSystem.Application.Features.Auth.Queries.GetCurrentUser;

public record GetCurrentUserQuery : IRequest<UserProfileDto>;

public class GetCurrentUserQueryHandler : IRequestHandler<GetCurrentUserQuery, UserProfileDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;

    public GetCurrentUserQueryHandler(IApplicationDbContext context, ICurrentUserService currentUserService)
    {
        _context = context;
        _currentUserService = currentUserService;
    }

    public async Task<UserProfileDto> Handle(GetCurrentUserQuery request, CancellationToken cancellationToken)
    {
        var currentUserId = _currentUserService.UserId;
        if (!currentUserId.HasValue)
        {
            throw new UnauthorizedAccessException("Authentication is required.");
        }

        var user = await _context.AppUsers
            .AsNoTracking()
            .Include(u => u.SectionPermissions)
            .FirstOrDefaultAsync(u => u.Id == currentUserId.Value, cancellationToken);

        if (user == null)
        {
            throw new UnauthorizedAccessException("المستخدم غير موجود أو تم حذفه.");
        }

        if (!user.IsActive)
        {
            throw new UnauthorizedAccessException("تم تعطيل هذا الحساب. يرجى التواصل مع إدارة النظام.");
        }

        var effectiveRole = user.Role;
        var assignedSections = new List<string>();

        if (_currentUserService.TenantId.HasValue && _currentUserService.TenantId.Value != Guid.Empty)
        {
            var membership = await _context.TenantMemberships
                .AsNoTracking()
                .FirstOrDefaultAsync(m => m.TenantId == _currentUserService.TenantId.Value && m.UserId == user.Id && (m.IsActive || m.Status == MembershipStatus.PendingPinEnrollment), cancellationToken);

            if (membership != null)
            {
                effectiveRole = (user.Role == Roles.Admin) ? Roles.Admin : membership.Role;
                if (membership.Role == StoreRoles.TenantOwner || user.Role == Roles.Admin)
                {
                    assignedSections = Sections.All.ToList();
                }
            }
        }

        if (!assignedSections.Any())
        {
            assignedSections = (effectiveRole == Roles.Admin || effectiveRole == StoreRoles.TenantOwner)
                ? Sections.All.ToList()
                : user.SectionPermissions.Select(p => p.SectionKey).Distinct().ToList();
        }

        return new UserProfileDto(
            user.Id,
            string.IsNullOrWhiteSpace(user.FullName) ? user.Username : user.FullName,
            user.PhoneNumber,
            effectiveRole,
            user.IsActive,
            assignedSections,
            user.CreatedAtUtc,
            user.Username);
    }
}
