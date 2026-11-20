using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Application.Features.Auth.Commands.ChangePassword;

public record ChangePasswordCommand(
    string CurrentPassword,
    string NewPassword,
    string ConfirmNewPassword
) : IRequest<Unit>;

public class ChangePasswordCommandValidator : AbstractValidator<ChangePasswordCommand>
{
    public ChangePasswordCommandValidator()
    {
        RuleFor(x => x.CurrentPassword)
            .NotEmpty().WithMessage("كلمة المرور الحالية مطلوبة.");

        RuleFor(x => x.NewPassword)
            .NotEmpty().WithMessage("كلمة المرور الجديدة مطلوبة.")
            .MinimumLength(8).WithMessage("كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف.")
            .Matches(@"[A-Z]").WithMessage("كلمة المرور الجديدة يجب أن تحتوي على حرف كبير واحد على الأقل (A-Z).")
            .Matches(@"[a-z]").WithMessage("كلمة المرور الجديدة يجب أن تحتوي على حرف صغير واحد على الأقل (a-z).")
            .Matches(@"[0-9]").WithMessage("كلمة المرور الجديدة يجب أن تحتوي على رقم واحد على الأقل (0-9).")
            .Matches(@"[^a-zA-Z0-9]").WithMessage("كلمة المرور الجديدة يجب أن تحتوي على رمز خاص واحد على الأقل.")
            .NotEqual(x => x.CurrentPassword).WithMessage("كلمة المرور الجديدة يجب أن تختلف عن كلمة المرور الحالية.");

        RuleFor(x => x.ConfirmNewPassword)
            .NotEmpty().WithMessage("تأكيد كلمة المرور الجديدة مطلوب.")
            .Equal(x => x.NewPassword).WithMessage("تأكيد كلمة المرور لا يطابق كلمة المرور الجديدة.");
    }
}

public class ChangePasswordCommandHandler : IRequestHandler<ChangePasswordCommand, Unit>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;
    private readonly IPasswordHasher _passwordHasher;

    public ChangePasswordCommandHandler(
        IApplicationDbContext context,
        ICurrentUserService currentUserService,
        IPasswordHasher passwordHasher)
    {
        _context = context;
        _currentUserService = currentUserService;
        _passwordHasher = passwordHasher;
    }

    public async Task<Unit> Handle(ChangePasswordCommand request, CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (!userId.HasValue)
        {
            throw new UnauthorizedAccessException("جلسة العمل غير مصرحة.");
        }

        var user = await _context.AppUsers
            .FirstOrDefaultAsync(u => u.Id == userId.Value, cancellationToken);

        if (user == null || !user.IsActive)
        {
            throw new UnauthorizedAccessException("المستخدم غير موجود أو تم تعطيل حسابه.");
        }

        if (!_passwordHasher.VerifyPassword(user.PasswordHash, request.CurrentPassword))
        {
            throw new UnauthorizedAccessException("كلمة المرور الحالية غير صحيحة.");
        }

        user.SetPasswordHash(_passwordHasher.HashPassword(request.NewPassword));
        await _context.SaveChangesAsync(cancellationToken);

        return Unit.Value;
    }
}
