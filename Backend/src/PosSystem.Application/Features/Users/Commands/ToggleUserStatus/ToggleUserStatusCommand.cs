using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Users.Commands.ToggleUserStatus;

public record ToggleUserStatusCommand(int Id, bool IsActive) : IRequest<Unit>;

public class ToggleUserStatusCommandHandler : IRequestHandler<ToggleUserStatusCommand, Unit>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;

    public ToggleUserStatusCommandHandler(IApplicationDbContext context, ICurrentUserService currentUserService)
    {
        _context = context;
        _currentUserService = currentUserService;
    }

    public async Task<Unit> Handle(ToggleUserStatusCommand request, CancellationToken cancellationToken)
    {
        var user = await _context.AppUsers
            .FirstOrDefaultAsync(u => u.Id == request.Id, cancellationToken);

        if (user == null)
        {
            throw new EntityNotFoundException(nameof(AppUser), request.Id);
        }

        if (!request.IsActive && user.Role == Roles.Admin)
        {
            var otherActiveAdmins = await _context.AppUsers
                .CountAsync(u => u.Id != request.Id && u.Role == Roles.Admin && u.IsActive && !u.IsDeleted, cancellationToken);

            if (otherActiveAdmins == 0)
            {
                throw new BusinessRuleValidationException(
                    "CANNOT_DEACTIVATE_LAST_ADMIN",
                    "لا يمكن تعطيل حساب المشرف العام الأخير النشط في النظام.");
            }
        }

        // Phase 04 / Multi-Tenant: Store-scoped status toggling
        if (_currentUserService.TenantId.HasValue && _currentUserService.TenantId.Value != Guid.Empty)
        {
            var tenantId = _currentUserService.TenantId.Value;
            var membership = await _context.TenantMemberships
                .FirstOrDefaultAsync(m => m.TenantId == tenantId && m.UserId == request.Id, cancellationToken);

            if (membership == null)
            {
                throw new EntityNotFoundException(nameof(AppUser), request.Id);
            }

            if (!request.IsActive && membership.Role == StoreRoles.TenantOwner && membership.IsActive)
            {
                var otherActiveOwners = await _context.TenantMemberships
                    .CountAsync(m => m.TenantId == tenantId && m.UserId != request.Id && m.Role == StoreRoles.TenantOwner && m.IsActive, cancellationToken);

                if (otherActiveOwners == 0)
                {
                    throw new BusinessRuleValidationException(
                        "CANNOT_DEACTIVATE_LAST_TENANT_OWNER",
                        "لا يمكن تعطيل مالك المتجر الأخير في هذا المتجر.");
                }
            }

            if (request.IsActive)
            {
                if (membership.Status == MembershipStatus.Deactivated)
                {
                    if (!string.IsNullOrWhiteSpace(membership.PinHash))
                    {
                        membership.Activate();
                    }
                    else
                    {
                        membership.RestorePendingPinEnrollment();
                    }
                }
                user.Activate();
            }
            else
            {
                membership.Deactivate();

                var otherActiveMemberships = await _context.TenantMemberships
                    .AnyAsync(m => m.TenantId != tenantId && m.UserId == request.Id && m.IsActive, cancellationToken);

                if (!otherActiveMemberships && user.Role != Roles.Admin)
                {
                    user.Deactivate();
                }
            }

            await _context.SaveChangesAsync(cancellationToken);
            return Unit.Value;
        }

        if (request.IsActive)
        {
            user.Activate();
        }
        else
        {
            user.Deactivate();
        }

        await _context.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}
