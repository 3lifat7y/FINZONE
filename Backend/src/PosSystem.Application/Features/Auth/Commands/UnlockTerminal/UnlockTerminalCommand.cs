using FluentValidation;
using MediatR;
using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Application.Features.Auth.Commands.UnlockTerminal;

public record UnlockTerminalCommand(Guid SessionId, string Pin) : IRequest;

public class UnlockTerminalCommandValidator : AbstractValidator<UnlockTerminalCommand>
{
    public UnlockTerminalCommandValidator()
    {
        RuleFor(x => x.SessionId)
            .NotEmpty().WithMessage("معرف الجلسة مطلوب لإلغاء القفل.");

        RuleFor(x => x.Pin)
            .NotEmpty().WithMessage("رمز PIN الشخصي مطلوب لإلغاء القفل.")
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

public class UnlockTerminalCommandHandler : IRequestHandler<UnlockTerminalCommand>
{
    private readonly ITerminalSessionService _sessionService;
    private readonly ICurrentUserService _currentUserService;

    public UnlockTerminalCommandHandler(
        ITerminalSessionService sessionService,
        ICurrentUserService currentUserService)
    {
        _sessionService = sessionService;
        _currentUserService = currentUserService;
    }

    public async Task Handle(UnlockTerminalCommand request, CancellationToken cancellationToken)
    {
        var currentUserId = _currentUserService.UserId;
        if (!currentUserId.HasValue)
        {
            throw new UnauthorizedAccessException("يجب تسجيل الدخول لإلغاء قفل نقطة البيع.");
        }

        await _sessionService.UnlockSessionAsync(request.SessionId, currentUserId.Value, request.Pin, cancellationToken);
    }
}
