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

    public GetUsersQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<UserListResponseDto> Handle(GetUsersQuery request, CancellationToken cancellationToken)
    {
        var page = request.PageNumber <= 0 ? 1 : request.PageNumber;
        var pageSize = request.PageSize <= 0 || request.PageSize > 100 ? 50 : request.PageSize;

        var query = _context.AppUsers
            .AsNoTracking()
            .Include(u => u.SectionPermissions)
            .AsQueryable();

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

        var items = users.Select(u => new UserSummaryDto(
            u.Id,
            u.FullName,
            u.PhoneNumber,
            u.Role,
            u.IsActive,
            u.Role == Roles.Admin
                ? Sections.All.ToList()
                : u.SectionPermissions.Select(p => p.SectionKey).Distinct().ToList(),
            u.CreatedAtUtc,
            u.Username
        )).ToList();

        return new UserListResponseDto(totalCount, items, page, pageSize);
    }
}
