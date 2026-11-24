using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Users.Commands.DeleteUser;

public record DeleteUserCommand(int Id) : IRequest<Unit>;

public class DeleteUserCommandHandler : IRequestHandler<DeleteUserCommand, Unit>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;

    public DeleteUserCommandHandler(IApplicationDbContext context, ICurrentUserService currentUserService)
    {
        _context = context;
        _currentUserService = currentUserService;
    }

    public async Task<Unit> Handle(DeleteUserCommand request, CancellationToken cancellationToken)
    {
        // 1. Caller cannot delete their own account
        if (_currentUserService.UserId.HasValue && _currentUserService.UserId.Value == request.Id)
        {
            throw new BusinessRuleValidationException(
                "CANNOT_DELETE_SELF",
                "لا يمكنك حذف حسابك الشخصي المسجل به حالياً.");
        }

        // 2. Target user must exist and not already be deleted
        var user = await _context.AppUsers
            .FirstOrDefaultAsync(u => u.Id == request.Id, cancellationToken);

        if (user == null)
        {
            throw new EntityNotFoundException(nameof(AppUser), request.Id);
        }

        // 3. System cannot delete the last active Admin account or last active TenantOwner
        if (user.Role == Roles.Admin)
        {
            var otherActiveAdmins = await _context.AppUsers
                .CountAsync(u => u.Id != request.Id && u.Role == Roles.Admin && u.IsActive && !u.IsDeleted, cancellationToken);

            if (otherActiveAdmins == 0)
            {
                throw new BusinessRuleValidationException(
                    "CANNOT_DELETE_LAST_ADMIN",
                    "لا يمكن حذف المشرف العام الأخير النشط في النظام.");
            }
        }

        if (_currentUserService.TenantId.HasValue && _currentUserService.TenantId.Value != Guid.Empty)
        {
            var tenantId = _currentUserService.TenantId.Value;
            var membership = await _context.TenantMemberships
                .FirstOrDefaultAsync(m => m.TenantId == tenantId && m.UserId == request.Id, cancellationToken);

            if (membership == null)
            {
                throw new EntityNotFoundException(nameof(AppUser), request.Id);
            }

            if (membership.Role == StoreRoles.TenantOwner && membership.IsActive)
            {
                var otherActiveOwners = await _context.TenantMemberships
                    .CountAsync(m => m.TenantId == tenantId && m.UserId != request.Id && m.Role == StoreRoles.TenantOwner && m.IsActive, cancellationToken);

                if (otherActiveOwners == 0)
                {
                    throw new BusinessRuleValidationException(
                        "CANNOT_DELETE_LAST_TENANT_OWNER",
                        "لا يمكن حذف أو إزالة مالك المتجر الأخير في هذا المتجر.");
                }
            }

            membership.Deactivate();
            _context.TenantMemberships.Remove(membership);

            var otherStoreMemberships = await _context.TenantMemberships
                .AnyAsync(m => m.TenantId != tenantId && m.UserId == request.Id, cancellationToken);

            if (!otherStoreMemberships && user.Role != Roles.Admin)
            {
                user.IsDeleted = true;
                user.Deactivate();
                user.DeletedAtUtc = DateTime.UtcNow;
                user.DeletedByUserId = _currentUserService.UserId;
            }

            await _context.SaveChangesAsync(cancellationToken);
            return Unit.Value;
        }

        // 4. Perform global soft-delete and deactivate
        user.IsDeleted = true;
        user.Deactivate();
        user.DeletedAtUtc = DateTime.UtcNow;
        user.DeletedByUserId = _currentUserService.UserId;

        await _context.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}
