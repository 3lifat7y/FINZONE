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

    public GetUserByIdQueryHandler(IApplicationDbContext context)
    {
        _context = context;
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

        var assignedSections = user.Role == Roles.Admin
            ? Sections.All.ToList()
            : user.SectionPermissions.Select(p => p.SectionKey).Distinct().ToList();

        return new UserSummaryDto(
            user.Id,
            user.FullName,
            user.PhoneNumber,
            user.Role,
            user.IsActive,
            assignedSections,
            user.CreatedAtUtc,
            user.Username);
    }
}
