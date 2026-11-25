using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Auth.Commands.SwitchActiveStore;

public record SwitchActiveStoreCommand(
    Guid OperationId,
    Guid TargetTenantId,
    string RecoveryChallenge,
    string? DeviceId = null
) : IRequest<SwitchStoreResponseDto>;

public class SwitchActiveStoreCommandValidator : AbstractValidator<SwitchActiveStoreCommand>
{
    public SwitchActiveStoreCommandValidator()
    {
        RuleFor(x => x.OperationId)
            .NotEmpty().WithMessage("معرف العملية (OperationId) مطلوب لضمان تكرار العملية بأمان.");

        RuleFor(x => x.TargetTenantId)
            .NotEmpty().WithMessage("معرف المتجر المستهدف مطلوب.");

        RuleFor(x => x.RecoveryChallenge)
            .NotEmpty().WithMessage("رمز التحدي للاسترداد (RecoveryChallenge) مطلوب.")
            .MinimumLength(16).WithMessage("يجب أن يحتوي رمز التحدي على 16 حرفاً على الأقل.");
    }
}

public class SwitchActiveStoreCommandHandler : IRequestHandler<SwitchActiveStoreCommand, SwitchStoreResponseDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;
    private readonly IStoreSwitchLockCoordinator _lockCoordinator;
    private readonly IRefreshTokenService _refreshTokenService;
    private readonly IJwtTokenService _jwtTokenService;

    public SwitchActiveStoreCommandHandler(
        IApplicationDbContext context,
        ICurrentUserService currentUserService,
        IStoreSwitchLockCoordinator lockCoordinator,
        IRefreshTokenService refreshTokenService,
        IJwtTokenService jwtTokenService)
    {
        _context = context;
        _currentUserService = currentUserService;
        _lockCoordinator = lockCoordinator;
        _refreshTokenService = refreshTokenService;
        _jwtTokenService = jwtTokenService;
    }

    public async Task<SwitchStoreResponseDto> Handle(SwitchActiveStoreCommand request, CancellationToken cancellationToken)
    {
        // 1. Acquire distributed lock with 5000ms timeout
        await using var lockHandle = await _lockCoordinator.TryAcquireLockAsync(request.OperationId, 5000, cancellationToken);
        if (lockHandle == null)
        {
            throw new BusinessRuleValidationException("OPERATION_IN_PROGRESS", "Store switch operation is currently in progress. Please wait.");
        }

        // 2. Check for existing operation using authoritative SQL primary
        var existingOp = await _context.StoreSwitchOperations
            .FirstOrDefaultAsync(o => o.OperationId == request.OperationId, cancellationToken);

        if (existingOp != null)
        {
            if (existingOp.Status == StoreSwitchStatus.Committed)
            {
                throw new BusinessRuleValidationException("OPERATION_ALREADY_COMMITTED",
                    "Store switch operation has already been committed. Use the recovery endpoint to retrieve session tokens.");
            }

            if (existingOp.Status == StoreSwitchStatus.Completed)
            {
                throw new BusinessRuleValidationException("OPERATION_ALREADY_COMPLETED",
                    "Store switch operation has already completed.");
            }

            if (existingOp.Status == StoreSwitchStatus.Compromised)
            {
                throw new BusinessRuleValidationException("OPERATION_COMPROMISED",
                    "Store switch operation has been marked compromised due to invalid recovery attempts.");
            }
        }

        // 3. Validate authenticated caller
        var userId = _currentUserService.UserId;
        if (!userId.HasValue)
        {
            throw new UnauthorizedAccessException("يجب تسجيل الدخول لتبديل المتجر.");
        }

        var user = await _context.AppUsers
            .Include(u => u.SectionPermissions)
            .FirstOrDefaultAsync(u => u.Id == userId.Value, cancellationToken);

        if (user == null || !user.IsActive)
        {
            throw new UnauthorizedAccessException("المستخدم غير موجود أو تم تعطيل حسابه.");
        }

        // 4. Validate target store membership
        var targetMembership = await _context.TenantMemberships
            .FirstOrDefaultAsync(m => m.UserId == userId.Value && m.TenantId == request.TargetTenantId && m.IsActive, cancellationToken);

        if (targetMembership == null)
        {
            throw new BusinessRuleValidationException("MEMBERSHIP_NOT_FOUND", "ليس لديك عضوية نشطة في المتجر المستهدف.");
        }

        var sourceTenantId = _currentUserService.TenantId ?? Guid.Empty;
        var sourceSessionId = _currentUserService.SessionId;

        // 5. Revoke source session and tokens if active
        if (sourceSessionId.HasValue && sourceSessionId.Value != Guid.Empty)
        {
            var sourceSession = await _context.TerminalSessions
                .FirstOrDefaultAsync(s => s.Id == sourceSessionId.Value, cancellationToken);

            if (sourceSession != null && sourceSession.IsActive)
            {
                sourceSession.Terminate("Store switch to " + request.TargetTenantId);
                await _refreshTokenService.RevokeSessionRefreshTokensAsync(sourceSessionId.Value, "Store switch", cancellationToken);
            }
        }

        // 6. Create target session
        var targetSession = new TerminalSession(
            request.TargetTenantId,
            userId.Value,
            targetMembership.Id,
            request.DeviceId ?? "DefaultDevice");

        _context.TerminalSessions.Add(targetSession);

        // 7. Create target refresh token
        var (rawTargetRt, targetRefreshToken) = _refreshTokenService.CreateRefreshToken(
            targetSession.Id,
            userId.Value,
            request.TargetTenantId);

        _context.RefreshTokens.Add(targetRefreshToken);

        // 8. Record StoreSwitchOperation with challenge hash
        var challengeHash = _refreshTokenService.ComputeSha256Hash(request.RecoveryChallenge);
        var op = new StoreSwitchOperation(
            request.OperationId,
            userId.Value,
            sourceSessionId ?? Guid.Empty,
            sourceTenantId,
            request.TargetTenantId,
            targetMembership.Id,
            targetSession.Id,
            challengeHash,
            DateTime.UtcNow.AddMinutes(5));

        op.MarkCommitted();
        _context.StoreSwitchOperations.Add(op);

        // 9. Atomic commit
        await _context.SaveChangesAsync(cancellationToken);

        // 10. Mint access token
        var (accessToken, expiresAtUtc) = _jwtTokenService.GenerateSessionToken(user, targetMembership, targetSession);

        var targetCurrency = await _context.TenantBrandings
            .AsNoTracking()
            .IgnoreQueryFilters()
            .Where(b => b.TenantId == request.TargetTenantId)
            .Select(b => b.Currency)
            .FirstOrDefaultAsync(cancellationToken) ?? "EGP";

        var targetTimezone = await _context.TenantSettings
            .AsNoTracking()
            .IgnoreQueryFilters()
            .Where(s => s.TenantId == request.TargetTenantId)
            .Select(s => s.Timezone)
            .FirstOrDefaultAsync(cancellationToken) ?? "Africa/Cairo";

        return new SwitchStoreResponseDto(
            accessToken,
            rawTargetRt,
            expiresAtUtc,
            request.TargetTenantId,
            request.OperationId,
            targetSession.Id,
            targetCurrency,
            targetTimezone);
    }
}
