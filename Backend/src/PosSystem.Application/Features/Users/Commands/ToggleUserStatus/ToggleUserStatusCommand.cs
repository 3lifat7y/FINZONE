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

    public ToggleUserStatusCommandHandler(IApplicationDbContext context)
    {
        _context = context;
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
