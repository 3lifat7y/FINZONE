using FluentValidation;
using MediatR;
using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Application.Features.Auth.Commands.LockTerminal;

public record LockTerminalCommand(Guid SessionId) : IRequest;

public class LockTerminalCommandValidator : AbstractValidator<LockTerminalCommand>
{
    public LockTerminalCommandValidator()
    {
        RuleFor(x => x.SessionId)
            .NotEmpty().WithMessage("معرف الجلسة مطلوب لقفل نقطة البيع.");
    }
}

public class LockTerminalCommandHandler : IRequestHandler<LockTerminalCommand>
{
    private readonly ITerminalSessionService _sessionService;
    private readonly ICurrentUserService _currentUserService;

    public LockTerminalCommandHandler(
        ITerminalSessionService sessionService,
        ICurrentUserService currentUserService)
    {
        _sessionService = sessionService;
        _currentUserService = currentUserService;
    }

    public async Task Handle(LockTerminalCommand request, CancellationToken cancellationToken)
    {
        var currentUserId = _currentUserService.UserId;
        if (!currentUserId.HasValue)
        {
            throw new UnauthorizedAccessException("يجب تسجيل الدخول لقفل نقطة البيع.");
        }

        await _sessionService.LockSessionAsync(request.SessionId, currentUserId.Value, cancellationToken);
    }
}
