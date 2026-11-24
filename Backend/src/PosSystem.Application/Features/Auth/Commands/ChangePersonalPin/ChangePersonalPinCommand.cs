using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Auth.Commands.ChangePersonalPin;

public record ChangePersonalPinCommand(
    string CurrentPin,
    string NewPin,
    string ConfirmNewPin
) : IRequest;

public class ChangePersonalPinCommandValidator : AbstractValidator<ChangePersonalPinCommand>
{
    public ChangePersonalPinCommandValidator()
    {
        RuleFor(x => x.CurrentPin)
            .NotEmpty().WithMessage("رمز PIN الحالي مطلوب.")
            .Must(pin =>
            {
                if (string.IsNullOrWhiteSpace(pin)) return false;
                var trimmed = pin.Trim();
                return trimmed.Length >= 4 && trimmed.Length <= 6 && trimmed.All(ch =>
                    (ch >= '0' && ch <= '9') ||
                    (ch >= '\u0660' && ch <= '\u0669') ||
                    (ch >= '\u06F0' && ch <= '\u06F9'));
            }).WithMessage("يجب أن يتكون رمز PIN الحالي من 4 إلى 6 أرقام.");

        RuleFor(x => x.NewPin)
            .NotEmpty().WithMessage("رمز PIN الجديد مطلوب.")
            .Must(pin =>
            {
                if (string.IsNullOrWhiteSpace(pin)) return false;
                var trimmed = pin.Trim();
                return trimmed.Length >= 4 && trimmed.Length <= 6 && trimmed.All(ch =>
                    (ch >= '0' && ch <= '9') ||
                    (ch >= '\u0660' && ch <= '\u0669') ||
                    (ch >= '\u06F0' && ch <= '\u06F9'));
            }).WithMessage("يجب أن يتكون رمز PIN الجديد من 4 إلى 6 أرقام تماماً وبدون مسافات.");

        RuleFor(x => x.ConfirmNewPin)
            .NotEmpty().WithMessage("تأكيد رمز PIN الجديد مطلوب.")
            .Equal(x => x.NewPin).WithMessage("رمز PIN الجديد وتأكيد الرمز غير متطابقين.");
    }
}

public class ChangePersonalPinCommandHandler : IRequestHandler<ChangePersonalPinCommand>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;
    private readonly IPersonalPinService _pinService;

    public ChangePersonalPinCommandHandler(
        IApplicationDbContext context,
        ICurrentUserService currentUserService,
        IPersonalPinService pinService)
    {
        _context = context;
        _currentUserService = currentUserService;
        _pinService = pinService;
    }

    public async Task Handle(ChangePersonalPinCommand request, CancellationToken cancellationToken)
    {
        var currentUserId = _currentUserService.UserId;
        if (!currentUserId.HasValue)
        {
            throw new UnauthorizedAccessException("يجب تسجيل الدخول لتغيير رمز PIN.");
        }

        // Resolve user's membership strictly from authenticated context
        TenantMembership? membership = null;

        if (_currentUserService.MembershipId.HasValue && _currentUserService.MembershipId.Value != Guid.Empty)
        {
            membership = await _context.TenantMemberships
                .FirstOrDefaultAsync(m => m.Id == _currentUserService.MembershipId.Value && m.UserId == currentUserId.Value, cancellationToken);
        }

        if (membership == null && _currentUserService.TenantId.HasValue && _currentUserService.TenantId.Value != Guid.Empty)
        {
            membership = await _context.TenantMemberships
                .FirstOrDefaultAsync(m => m.TenantId == _currentUserService.TenantId.Value && m.UserId == currentUserId.Value, cancellationToken);
        }

        if (membership == null)
        {
            membership = await _context.TenantMemberships
                .FirstOrDefaultAsync(m => m.UserId == currentUserId.Value && m.IsActive, cancellationToken);
        }

        if (membership == null)
        {
            throw new BusinessRuleValidationException("MEMBERSHIP_NOT_FOUND", "لم يتم العثور على عضوية متجر للمستخدم الحالي.");
        }

        // Ensure user can only change their own membership PIN
        if (membership.UserId != currentUserId.Value)
        {
            throw new UnauthorizedAccessException("لا يمكنك تغيير رمز PIN لعضوية مستخدم آخر.");
        }

        // If user is operating within an active tenant, ensure the membership belongs to that tenant
        if (_currentUserService.TenantId.HasValue && _currentUserService.TenantId.Value != Guid.Empty &&
            membership.TenantId != _currentUserService.TenantId.Value)
        {
            throw new UnauthorizedAccessException("عضوية المتجر لا تتطابق مع المتجر النشط حالياً.");
        }

        var utcNow = DateTime.UtcNow;

        // Check lockout
        if (membership.IsLockedOut(utcNow))
        {
            var remainingMinutes = (int)Math.Ceiling((membership.LockoutEndUtc!.Value - utcNow).TotalMinutes);
            throw new BusinessRuleValidationException("MEMBERSHIP_LOCKED_OUT", $"تم قفل رمز PIN مؤقتاً لتكرار المحاولات الخاطئة. يرجى المحاولة بعد {remainingMinutes} دقيقة.");
        }

        // Verify current PIN credentials exist
        if (string.IsNullOrWhiteSpace(membership.PinHash) || string.IsNullOrWhiteSpace(membership.PinSalt))
        {
            throw new BusinessRuleValidationException("PIN_NOT_ENROLLED", "لم يتم تعيين رمز PIN مسبقاً. يرجى تسجيل رمز PIN أولاً.");
        }

        bool isCurrentPinValid = _pinService.VerifyPin(
            request.CurrentPin,
            membership.PinHash,
            membership.PinSalt,
            membership.PepperVersion,
            membership.Iterations);

        if (!isCurrentPinValid)
        {
            membership.RecordFailedPinAttempt(utcNow);
            await _context.SaveChangesAsync(cancellationToken);

            if (membership.IsLockedOut(utcNow))
            {
                throw new BusinessRuleValidationException("MEMBERSHIP_LOCKED_OUT", "تم قفل رمز PIN لمدة 15 دقيقة بسبب تكرار المحاولات الخاطئة.");
            }

            throw new BusinessRuleValidationException("INVALID_CURRENT_PIN", "رمز PIN الحالي غير صحيح.");
        }

        // Reset failed PIN attempts on successful verification
        membership.ResetFailedPinAttempts();

        // Normalize and validate 4-6 digit numeric format on new PIN (allowing any digit pattern)
        var normalizedNewPin = _pinService.NormalizeAndValidatePin(request.NewPin);

        // Normalize current PIN for comparison
        var normalizedCurrentPin = _pinService.NormalizeAndValidatePin(request.CurrentPin);
        if (normalizedNewPin == normalizedCurrentPin)
        {
            throw new BusinessRuleValidationException("PIN_CANNOT_BE_SAME", "رمز PIN الجديد يجب أن يكون مختلفاً عن الرمز الحالي.");
        }

        // Hash new PIN using existing PBKDF2-HMAC-SHA512 (220,000 iterations, 128-bit salt, current pepper)
        var (pinHash, salt, pepperVersion) = _pinService.HashPin(normalizedNewPin);
        membership.EnrollPin(pinHash, salt, "SHA512", 220000, pepperVersion, (byte)normalizedNewPin.Length);

        // Record audit event in SecurityOutboxMessages (never storing plaintext PIN)
        _context.SecurityOutboxMessages.Add(new SecurityOutboxMessage(
            "PersonalPinChanged",
            System.Text.Json.JsonSerializer.Serialize(new
            {
                MembershipId = membership.Id,
                TenantId = membership.TenantId,
                UserId = currentUserId.Value,
                TokenVersion = membership.TokenVersion,
                TimestampUtc = utcNow
            })));

        await _context.SaveChangesAsync(cancellationToken);
    }
}
