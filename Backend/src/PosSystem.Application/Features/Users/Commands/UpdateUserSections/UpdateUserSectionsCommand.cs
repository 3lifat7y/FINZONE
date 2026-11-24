using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Users.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Users.Commands.UpdateUserSections;

public record UpdateUserSectionsCommand(int Id, IReadOnlyList<string> Sections) : IRequest<UserSummaryDto>;

public class UpdateUserSectionsCommandValidator : AbstractValidator<UpdateUserSectionsCommand>
{
    public UpdateUserSectionsCommandValidator()
    {
        RuleFor(x => x.Id)
            .GreaterThan(0).WithMessage("معرف المستخدم غير صحيح.");

        RuleForEach(x => x.Sections)
            .Must(s => Domain.Constants.Sections.All.Contains(s))
            .WithMessage("أحد الأقسام المحددة غير صالح في النظام.");
    }
}

public class UpdateUserSectionsCommandHandler : IRequestHandler<UpdateUserSectionsCommand, UserSummaryDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;
    private readonly IDateTimeProvider _dateTimeProvider;

    public UpdateUserSectionsCommandHandler(
        IApplicationDbContext context,
        ICurrentUserService currentUserService,
        IDateTimeProvider dateTimeProvider)
    {
        _context = context;
        _currentUserService = currentUserService;
        _dateTimeProvider = dateTimeProvider;
    }

    public async Task<UserSummaryDto> Handle(UpdateUserSectionsCommand request, CancellationToken cancellationToken)
    {
        var user = await _context.AppUsers
            .Include(u => u.SectionPermissions)
            .FirstOrDefaultAsync(u => u.Id == request.Id, cancellationToken);

        if (user == null)
        {
            throw new EntityNotFoundException(nameof(AppUser), request.Id);
        }

        // Remove existing section permissions
        _context.UserSectionPermissions.RemoveRange(user.SectionPermissions);

        var now = _dateTimeProvider.UtcNow;
        var adminId = _currentUserService.UserId;
        var newSections = new List<string>();

        bool isStoreOwner = false;
        if (_currentUserService.TenantId.HasValue && _currentUserService.TenantId.Value != Guid.Empty)
        {
            var membership = await _context.TenantMemberships
                .FirstOrDefaultAsync(m => m.TenantId == _currentUserService.TenantId.Value && m.UserId == user.Id, cancellationToken);

            if (membership == null)
            {
                throw new EntityNotFoundException(nameof(AppUser), request.Id);
            }

            if (membership.Role == StoreRoles.TenantOwner)
            {
                isStoreOwner = true;
            }
        }

        if (user.Role == Roles.Admin || isStoreOwner)
        {
            newSections.AddRange(Domain.Constants.Sections.All);
        }
        else if (request.Sections != null && request.Sections.Any())
        {
            var validSections = request.Sections.Distinct()
                .Where(s => Domain.Constants.Sections.All.Contains(s))
                .ToList();

            foreach (var sectionKey in validSections)
            {
                var perm = new UserSectionPermission(user.Id, sectionKey, now, adminId);
                _context.UserSectionPermissions.Add(perm);
                newSections.Add(sectionKey);
            }
        }

        await _context.SaveChangesAsync(cancellationToken);

        return new UserSummaryDto(
            user.Id,
            user.FullName,
            user.PhoneNumber,
            user.Role,
            user.IsActive,
            newSections,
            user.CreatedAtUtc,
            user.Username);
    }
}
