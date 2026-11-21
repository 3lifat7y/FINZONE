using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Auth.Commands.EnrollPersonalPin;

public record EnrollPersonalPinCommand(Guid MembershipId, string Pin) : IRequest;

public class EnrollPersonalPinCommandValidator : AbstractValidator<EnrollPersonalPinCommand>
{
    public EnrollPersonalPinCommandValidator()
    {
        RuleFor(x => x.MembershipId)
            .NotEmpty().WithMessage("معرف العضوية مطلوب.");

        RuleFor(x => x.Pin)
            .NotEmpty().WithMessage("رمز PIN الشخصي مطلوب.")
            .Must(pin =>
            {
                if (string.IsNullOrWhiteSpace(pin)) return false;
                var trimmed = pin.Trim();
                if (trimmed.Length != 6) return false;
                return trimmed.All(ch =>
                    (ch >= '0' && ch <= '9') ||
                    (ch >= '\u0660' && ch <= '\u0669') ||
                    (ch >= '\u06F0' && ch <= '\u06F9'));
            }).WithMessage("يجب أن يتكون رمز PIN من 6 أرقام تماماً وبدون مسافات.");
    }
}

public class EnrollPersonalPinCommandHandler : IRequestHandler<EnrollPersonalPinCommand>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;
    private readonly IPersonalPinService _pinService;

    public EnrollPersonalPinCommandHandler(
        IApplicationDbContext context,
        ICurrentUserService currentUserService,
        IPersonalPinService pinService)
    {
        _context = context;
        _currentUserService = currentUserService;
        _pinService = pinService;
    }

    public async Task Handle(EnrollPersonalPinCommand request, CancellationToken cancellationToken)
    {
        var currentUserId = _currentUserService.UserId;
        if (!currentUserId.HasValue)
        {
            throw new UnauthorizedAccessException("يجب تسجيل الدخول لتعيين رمز PIN.");
        }

        var membership = await _context.TenantMemberships
            .FirstOrDefaultAsync(m => m.Id == request.MembershipId, cancellationToken);

        if (membership == null)
        {
            throw new EntityNotFoundException("TenantMembership", request.MembershipId);
        }

        // Caller must be the member themselves OR a TenantOwner/Admin of that tenant
        if (membership.UserId != currentUserId.Value &&
            _currentUserService.Role != StoreRoles.TenantOwner &&
            _currentUserService.Role != Roles.Admin)
        {
            throw new UnauthorizedAccessException("ليس لديك صلاحية لتعيين رمز PIN لهذا المستخدم.");
        }

        var (pinHash, salt, pepperVersion) = _pinService.HashPin(request.Pin);

        membership.EnrollPin(pinHash, salt, "SHA512", 220000, pepperVersion);

        await _context.SaveChangesAsync(cancellationToken);
    }
}
