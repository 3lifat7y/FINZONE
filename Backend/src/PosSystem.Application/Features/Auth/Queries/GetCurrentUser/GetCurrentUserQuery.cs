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

        var assignedSections = user.Role == Roles.Admin
            ? Sections.All.ToList()
            : user.SectionPermissions.Select(p => p.SectionKey).Distinct().ToList();

        return new UserProfileDto(
            user.Id,
            string.IsNullOrWhiteSpace(user.FullName) ? user.Username : user.FullName,
            user.PhoneNumber,
            user.Role,
            user.IsActive,
            assignedSections,
            user.CreatedAtUtc,
            user.Username);
    }
}
