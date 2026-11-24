using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Distributed;
using Microsoft.Extensions.Logging;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Auth.Commands.UnlockTerminalWithPassword;

public record UnlockTerminalWithPasswordCommand(Guid SessionId, string Password) : IRequest;

public class UnlockTerminalWithPasswordCommandValidator : AbstractValidator<UnlockTerminalWithPasswordCommand>
{
    public UnlockTerminalWithPasswordCommandValidator()
    {
        RuleFor(x => x.SessionId)
            .NotEmpty().WithMessage("معرف الجلسة مطلوب لإلغاء القفل.");

        RuleFor(x => x.Password)
            .NotEmpty().WithMessage("كلمة المرور مطلوبة لإلغاء القفل.");
    }
}

public class UnlockTerminalWithPasswordCommandHandler : IRequestHandler<UnlockTerminalWithPasswordCommand>
{
    private readonly IApplicationDbContext _context;
    private readonly ITerminalSessionService _sessionService;
    private readonly ICurrentUserService _currentUserService;
    private readonly IPasswordHasher _passwordHasher;
    private readonly IDistributedCache _cache;
    private readonly ILogger<UnlockTerminalWithPasswordCommandHandler> _logger;

    public UnlockTerminalWithPasswordCommandHandler(
        IApplicationDbContext context,
        ITerminalSessionService sessionService,
        ICurrentUserService currentUserService,
        IPasswordHasher passwordHasher,
        IDistributedCache cache,
        ILogger<UnlockTerminalWithPasswordCommandHandler> logger)
    {
        _context = context;
        _sessionService = sessionService;
        _currentUserService = currentUserService;
        _passwordHasher = passwordHasher;
        _cache = cache;
        _logger = logger;
    }

    public async Task Handle(UnlockTerminalWithPasswordCommand request, CancellationToken cancellationToken)
    {
        var currentUserId = _currentUserService.UserId;
        if (!currentUserId.HasValue)
        {
            throw new UnauthorizedAccessException("يجب تسجيل الدخول لإلغاء قفل نقطة البيع.");
        }

        var session = await _sessionService.GetSessionAsync(request.SessionId, cancellationToken);

        if (session.UserId != currentUserId.Value)
        {
            throw new BusinessRuleValidationException("UNAUTHORIZED_SESSION_ACCESS", "لا يمكن إلغاء قفل جلسة تابعة لمشغل آخر.");
        }

        var currentTenantId = _currentUserService.TenantId;
        if (currentTenantId.HasValue && session.TenantId != currentTenantId.Value)
        {
            throw new BusinessRuleValidationException("CROSS_TENANT_SESSION_ACCESS", "لا يمكن إلغاء قفل جلسة تابعة لمتجر آخر.");
        }

        if (!session.IsActive)
        {
            throw new SessionTerminatedException("تم إنهاء هذه الجلسة مسبقاً. يرجى تسجيل الدخول مجدداً.");
        }

        var membership = await _context.TenantMemberships
            .FirstOrDefaultAsync(m => m.Id == session.TenantMembershipId, cancellationToken);

        if (membership == null || !membership.IsActive || membership.Status != MembershipStatus.Active)
        {
            throw new BusinessRuleValidationException("MEMBERSHIP_INACTIVE", "عضوية المشغل غير موجودة أو غير نشطة في هذا المتجر.");
        }

        if (membership.TenantId != session.TenantId || membership.UserId != currentUserId.Value)
        {
            throw new BusinessRuleValidationException("MEMBERSHIP_SESSION_MISMATCH", "عضوية المشغل غير متطابقة مع جلسة نقطة البيع.");
        }

        var user = await _context.AppUsers
            .FirstOrDefaultAsync(u => u.Id == currentUserId.Value && u.IsActive, cancellationToken);

        if (user == null)
        {
            throw new UnauthorizedAccessException("المستخدم غير موجود أو غير نشط.");
        }

        var isPasswordValid = _passwordHasher.VerifyPassword(user.PasswordHash, request.Password);
        if (!isPasswordValid)
        {
            _logger.LogWarning("Failed password unlock attempt for session {SessionId} by User {UserId}", session.Id, currentUserId.Value);
            throw new UnauthorizedAccessException("كلمة المرور غير صحيحة.");
        }

        membership.ResetFailedPinAttempts();
        session.Unlock();

        _context.SecurityOutboxMessages.Add(new SecurityOutboxMessage(
            "SessionUnlockedWithPassword",
            System.Text.Json.JsonSerializer.Serialize(new
            {
                SessionId = session.Id,
                UserId = currentUserId.Value,
                TenantId = session.TenantId,
                Version = session.SessionVersion,
                TimestampUtc = DateTime.UtcNow
            })));

        await _context.SaveChangesAsync(cancellationToken);

        // Invalidate fast-path cache key in distributed cache
        await _cache.RemoveAsync($"session:{session.Id}:locked", cancellationToken);

        _logger.LogInformation("Terminal session {SessionId} successfully unlocked using primary password verification for User {UserId} in Tenant {TenantId}",
            session.Id, currentUserId.Value, session.TenantId);
    }
}
