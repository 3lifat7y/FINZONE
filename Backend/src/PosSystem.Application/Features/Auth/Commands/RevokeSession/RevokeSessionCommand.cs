using FluentValidation;
using MediatR;
using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Application.Features.Auth.Commands.RevokeSession;

public record RevokeSessionCommand(Guid SessionId, string Reason) : IRequest;

public class RevokeSessionCommandValidator : AbstractValidator<RevokeSessionCommand>
{
    public RevokeSessionCommandValidator()
    {
        RuleFor(x => x.SessionId)
            .NotEmpty().WithMessage("معرف الجلسة مطلوب لإنهائها.");

        RuleFor(x => x.Reason)
            .NotEmpty().WithMessage("سبب إنهاء الجلسة مطلوب.");
    }
}

public class RevokeSessionCommandHandler : IRequestHandler<RevokeSessionCommand>
{
    private readonly ITerminalSessionService _sessionService;
    private readonly ICurrentUserService _currentUserService;

    public RevokeSessionCommandHandler(
        ITerminalSessionService sessionService,
        ICurrentUserService currentUserService)
    {
        _sessionService = sessionService;
        _currentUserService = currentUserService;
    }

    public async Task Handle(RevokeSessionCommand request, CancellationToken cancellationToken)
    {
        var currentUserId = _currentUserService.UserId;
        if (!currentUserId.HasValue)
        {
            throw new UnauthorizedAccessException("يجب تسجيل الدخول لإنهاء الجلسة.");
        }

        await _sessionService.RevokeSessionAsync(request.SessionId, currentUserId.Value, request.Reason, cancellationToken);
    }
}
