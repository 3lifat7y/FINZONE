using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Auth.Commands.RecoverStoreSwitch;

public record RecoverStoreSwitchCommand(
    Guid OperationId,
    string RecoveryChallenge
) : IRequest<RecoverStoreSwitchResponseDto>;

public class RecoverStoreSwitchCommandValidator : AbstractValidator<RecoverStoreSwitchCommand>
{
    public RecoverStoreSwitchCommandValidator()
    {
        RuleFor(x => x.OperationId)
            .NotEmpty().WithMessage("معرف العملية مطلوب.");

        RuleFor(x => x.RecoveryChallenge)
            .NotEmpty().WithMessage("رمز التحدي مطلوب لاسترداد الجلسة.");
    }
}

public class RecoverStoreSwitchCommandHandler : IRequestHandler<RecoverStoreSwitchCommand, RecoverStoreSwitchResponseDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IStoreSwitchLockCoordinator _lockCoordinator;
    private readonly IRefreshTokenService _refreshTokenService;
    private readonly IJwtTokenService _jwtTokenService;

    public RecoverStoreSwitchCommandHandler(
        IApplicationDbContext context,
        IStoreSwitchLockCoordinator lockCoordinator,
        IRefreshTokenService refreshTokenService,
        IJwtTokenService jwtTokenService)
    {
        _context = context;
        _lockCoordinator = lockCoordinator;
        _refreshTokenService = refreshTokenService;
        _jwtTokenService = jwtTokenService;
    }

    public async Task<RecoverStoreSwitchResponseDto> Handle(RecoverStoreSwitchCommand request, CancellationToken cancellationToken)
    {
        // 1. Acquire distributed lock with 5000ms timeout
        await using var lockHandle = await _lockCoordinator.TryAcquireLockAsync(request.OperationId, 5000, cancellationToken);
        if (lockHandle == null)
        {
            throw new BusinessRuleValidationException("OPERATION_IN_PROGRESS",
                "Store switch operation is currently in progress. Please wait before retrying recovery.");
        }

        // 2. Read authoritative state from SQL primary
        var op = await _context.StoreSwitchOperations
            .FirstOrDefaultAsync(o => o.OperationId == request.OperationId, cancellationToken);

        if (op == null)
        {
            throw new EntityNotFoundException("StoreSwitchOperation", request.OperationId);
        }

        // 3. Status checks
        if (op.Status == StoreSwitchStatus.Completed)
        {
            throw new BusinessRuleValidationException("OPERATION_ALREADY_COMPLETED",
                "Store switch recovery has already been completed.");
        }

        if (op.Status == StoreSwitchStatus.Compromised)
        {
            throw new BusinessRuleValidationException("OPERATION_COMPROMISED",
                "Store switch operation is compromised due to excessive failed recovery attempts.");
        }

        var utcNow = DateTime.UtcNow;
        if (op.Status == StoreSwitchStatus.Expired || op.IsExpired(utcNow))
        {
            throw new BusinessRuleValidationException("OPERATION_EXPIRED",
                "Store switch operation has expired. Please initiate a new store switch.");
        }

        // 4. Verify recovery challenge using constant-time comparison
        var isChallengeValid = _refreshTokenService.VerifyHash(request.RecoveryChallenge, op.RecoverySecretHash);
        if (!isChallengeValid)
        {
            op.RecordFailedAttempt();
            await _context.SaveChangesAsync(cancellationToken);

            if (op.Status == StoreSwitchStatus.Compromised)
            {
                throw new BusinessRuleValidationException("OPERATION_COMPROMISED",
                    "Invalid recovery challenge. Maximum attempts exceeded; operation marked compromised.");
            }

            throw new BusinessRuleValidationException("INVALID_RECOVERY_CHALLENGE", "Invalid recovery challenge.");
        }

        // 5. Retrieve target session and membership
        var targetSession = await _context.TerminalSessions
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(s => s.Id == op.TargetSessionId, cancellationToken);

        if (targetSession == null || !targetSession.IsActive || targetSession.TenantId != op.TargetTenantId)
        {
            throw new SessionTerminatedException("Target session is terminated or invalid.");
        }

        var targetMembership = await _context.TenantMemberships
            .FirstOrDefaultAsync(m => m.Id == targetSession.TenantMembershipId, cancellationToken);

        if (targetMembership == null || !targetMembership.IsActive)
        {
            throw new BusinessRuleValidationException("MEMBERSHIP_INACTIVE", "Target membership is inactive.");
        }

        var user = await _context.AppUsers
            .Include(u => u.SectionPermissions)
            .FirstOrDefaultAsync(u => u.Id == op.UserId, cancellationToken);

        if (user == null || !user.IsActive)
        {
            throw new UnauthorizedAccessException("User is inactive or deleted.");
        }

        // 6. Revoke existing target refresh tokens to prevent replay
        await _refreshTokenService.RevokeSessionRefreshTokensAsync(targetSession.Id, "Recovery rotation", cancellationToken);

        // 7. Issue a fresh target refresh token
        var (rawFreshRt, freshRt) = _refreshTokenService.CreateRefreshToken(
            targetSession.Id,
            op.UserId,
            op.TargetTenantId);

        _context.RefreshTokens.Add(freshRt);

        // 8. Mark operation Completed
        op.MarkCompleted();

        // 9. Atomic commit
        await _context.SaveChangesAsync(cancellationToken);

        // 10. Generate fresh session JWT
        var (accessToken, expiresAtUtc) = _jwtTokenService.GenerateSessionToken(user, targetMembership, targetSession);

        return new RecoverStoreSwitchResponseDto(
            accessToken,
            rawFreshRt,
            expiresAtUtc,
            op.TargetTenantId,
            op.OperationId,
            targetSession.Id);
    }
}
