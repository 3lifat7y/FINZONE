using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Auth.Commands.ChangeSharedPin;

/// <summary>
/// Command to update the single shared System PIN across all POS terminals.
/// Current PIN is mandatory and verified against stored hash before replacing.
/// </summary>
public record ChangeSharedPinCommand(string CurrentPin, string NewPin) : IRequest<Unit>;

public class ChangeSharedPinCommandValidator : AbstractValidator<ChangeSharedPinCommand>
{
    public const string PinPattern = "^[0-9]{6,8}$";

    public ChangeSharedPinCommandValidator()
    {
        RuleFor(x => x.CurrentPin)
            .NotEmpty().WithMessage("Current PIN is required.")
            .Matches(PinPattern).WithMessage("Current PIN must be strictly between 6 and 8 numeric digits.");

        RuleFor(x => x.NewPin)
            .NotEmpty().WithMessage("New PIN is required.")
            .Matches(PinPattern).WithMessage("New PIN must be strictly between 6 and 8 numeric digits.")
            .NotEqual(x => x.CurrentPin).WithMessage("New PIN must be different from current PIN.");
    }
}

public class ChangeSharedPinCommandHandler : IRequestHandler<ChangeSharedPinCommand, Unit>
{
    private readonly IApplicationDbContext _context;
    private readonly IPasswordHasher _passwordHasher;
    private readonly IDateTimeProvider _dateTimeProvider;

    public ChangeSharedPinCommandHandler(
        IApplicationDbContext context,
        IPasswordHasher passwordHasher,
        IDateTimeProvider dateTimeProvider)
    {
        _context = context;
        _passwordHasher = passwordHasher;
        _dateTimeProvider = dateTimeProvider;
    }

    public async Task<Unit> Handle(ChangeSharedPinCommand request, CancellationToken cancellationToken)
    {
        var authSetting = await _context.SystemAuthSettings
            .FirstOrDefaultAsync(cancellationToken);

        if (authSetting == null)
        {
            throw new BusinessRuleValidationException("SYSTEM_AUTH_NOT_INITIALIZED", "System authentication settings have not been initialized.");
        }

        var currentPin = request.CurrentPin?.Trim() ?? string.Empty;
        var newPin = request.NewPin?.Trim() ?? string.Empty;

        if (!_passwordHasher.VerifyPassword(authSetting.PinHash, currentPin))
        {
            throw new BusinessRuleValidationException("INVALID_CURRENT_PIN", "Current PIN is incorrect.");
        }

        var newPinHash = _passwordHasher.HashPassword(newPin);
        authSetting.SetPinHash(newPinHash, _dateTimeProvider.UtcNow);

        await _context.SaveChangesAsync(cancellationToken);
        return Unit.Value;
    }
}
