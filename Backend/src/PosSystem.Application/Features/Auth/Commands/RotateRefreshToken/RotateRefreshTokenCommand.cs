using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Auth.Commands.RotateRefreshToken;

public record RotateRefreshTokenCommand(string RefreshToken) : IRequest<RotateRefreshTokenResponseDto>;

public class RotateRefreshTokenCommandValidator : AbstractValidator<RotateRefreshTokenCommand>
{
    public RotateRefreshTokenCommandValidator()
    {
        RuleFor(x => x.RefreshToken)
            .NotEmpty().WithMessage("رمز التحديث مطلوب لتجديد الجلسة.");
    }
}

public class RotateRefreshTokenCommandHandler : IRequestHandler<RotateRefreshTokenCommand, RotateRefreshTokenResponseDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IRefreshTokenService _refreshTokenService;
    private readonly IJwtTokenService _jwtTokenService;

    public RotateRefreshTokenCommandHandler(
        IApplicationDbContext context,
        IRefreshTokenService refreshTokenService,
        IJwtTokenService jwtTokenService)
    {
        _context = context;
        _refreshTokenService = refreshTokenService;
        _jwtTokenService = jwtTokenService;
    }

    public async Task<RotateRefreshTokenResponseDto> Handle(RotateRefreshTokenCommand request, CancellationToken cancellationToken)
    {
        var rotationResult = await _refreshTokenService.RotateRefreshTokenAsync(request.RefreshToken, cancellationToken);
        if (rotationResult == null)
        {
            throw new UnauthorizedAccessException("رمز التحديث غير صالح أو منتهي الصلاحية أو تم إلغاؤه لأسباب أمنية.");
        }

        var (newPlaintextToken, newTokenEntity) = rotationResult.Value;

        var session = await _context.TerminalSessions
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(s => s.Id == newTokenEntity.TerminalSessionId, cancellationToken);

        if (session == null || !session.IsActive || session.TenantId != newTokenEntity.TenantId)
        {
            throw new SessionTerminatedException("تم إنهاء الجلسة. يرجى تسجيل الدخول مجدداً برقم الهاتف وكلمة المرور.");
        }

        var membership = await _context.TenantMemberships
            .FirstOrDefaultAsync(m => m.Id == session.TenantMembershipId, cancellationToken);

        if (membership == null || !membership.IsActive || membership.Status != MembershipStatus.Active)
        {
            throw new UnauthorizedAccessException("عضوية المستخدم في هذا المتجر غير نشطة.");
        }

        var user = await _context.AppUsers
            .Include(u => u.SectionPermissions)
            .FirstOrDefaultAsync(u => u.Id == session.UserId, cancellationToken);

        if (user == null || !user.IsActive)
        {
            throw new UnauthorizedAccessException("المستخدم غير نشط أو تم حذفه.");
        }

        var (accessToken, expiresAtUtc) = _jwtTokenService.GenerateSessionToken(user, membership, session);

        return new RotateRefreshTokenResponseDto(accessToken, newPlaintextToken, expiresAtUtc);
    }
}
