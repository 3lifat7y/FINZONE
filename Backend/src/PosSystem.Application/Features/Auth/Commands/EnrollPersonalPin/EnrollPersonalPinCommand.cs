using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Auth.Commands.EnrollPersonalPin;

public record EnrollPersonalPinCommand(Guid MembershipId, string Pin) : IRequest<EnrollPersonalPinResponseDto>;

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
                if (trimmed.Length < 4 || trimmed.Length > 6) return false;
                return trimmed.All(ch =>
                    (ch >= '0' && ch <= '9') ||
                    (ch >= '\u0660' && ch <= '\u0669') ||
                    (ch >= '\u06F0' && ch <= '\u06F9'));
            }).WithMessage("يجب أن يتكون رمز PIN من 4 إلى 6 أرقام وبدون مسافات.");
    }
}

public class EnrollPersonalPinCommandHandler : IRequestHandler<EnrollPersonalPinCommand, EnrollPersonalPinResponseDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;
    private readonly IPersonalPinService _pinService;
    private readonly IRefreshTokenService? _refreshTokenService;
    private readonly IJwtTokenService _jwtTokenService;

    public EnrollPersonalPinCommandHandler(
        IApplicationDbContext context,
        ICurrentUserService currentUserService,
        IPersonalPinService pinService,
        IJwtTokenService jwtTokenService,
        IRefreshTokenService? refreshTokenService = null)
    {
        _context = context;
        _currentUserService = currentUserService;
        _pinService = pinService;
        _jwtTokenService = jwtTokenService;
        _refreshTokenService = refreshTokenService;
    }

    public async Task<EnrollPersonalPinResponseDto> Handle(EnrollPersonalPinCommand request, CancellationToken cancellationToken)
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
        if (membership.UserId != currentUserId.Value)
        {
            var isTenantAdmin = (_currentUserService.Role == StoreRoles.TenantOwner || _currentUserService.Role == Roles.Admin)
                && (!_currentUserService.TenantId.HasValue || _currentUserService.TenantId.Value == membership.TenantId);

            if (!isTenantAdmin)
            {
                throw new UnauthorizedAccessException("ليس لديك صلاحية لتعيين رمز PIN لهذا المستخدم.");
            }
        }
        else
        {
            if (_currentUserService.TenantId.HasValue && _currentUserService.TenantId.Value != Guid.Empty &&
                membership.TenantId != _currentUserService.TenantId.Value)
            {
                throw new UnauthorizedAccessException("عضوية المتجر المحددة لا تتطابق مع المتجر النشط حالياً.");
            }
        }

        var normalizedPin = _pinService.NormalizeAndValidatePin(request.Pin);
        var (pinHash, salt, pepperVersion) = _pinService.HashPin(normalizedPin);

        membership.EnrollPin(pinHash, salt, "SHA512", 220000, pepperVersion, (byte)normalizedPin.Length);

        // If enrolling for the current authenticated user, establish the persistent terminal session and refresh token
        if (membership.UserId == currentUserId.Value)
        {
            var user = await _context.AppUsers
                .Include(u => u.SectionPermissions)
                .FirstOrDefaultAsync(u => u.Id == currentUserId.Value, cancellationToken);

            if (user != null)
            {
                var session = new TerminalSession(membership.TenantId, user.Id, membership.Id, "DefaultDevice");
                _context.TerminalSessions.Add(session);

                string rawRt = string.Empty;
                if (_refreshTokenService != null)
                {
                    var (token, entity) = _refreshTokenService.CreateRefreshToken(session.Id, user.Id, membership.TenantId);
                    rawRt = token;
                    _context.RefreshTokens.Add(entity);
                }

                await _context.SaveChangesAsync(cancellationToken);

                var (sessionToken, expiresAtUtc) = _jwtTokenService.GenerateSessionToken(user, membership, session);

                return new EnrollPersonalPinResponseDto(
                    sessionToken,
                    rawRt,
                    expiresAtUtc,
                    session.Id,
                    membership.Id,
                    membership.TenantId);
            }
        }

        await _context.SaveChangesAsync(cancellationToken);

        return new EnrollPersonalPinResponseDto(
            string.Empty,
            string.Empty,
            DateTime.MinValue,
            Guid.Empty,
            membership.Id,
            membership.TenantId);
    }
}
