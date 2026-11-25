using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Settings.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Settings.Commands;

public record UpdateAutoLockSettingCommand(int AutoLockTimeoutMinutes) : IRequest<AutoLockSettingDto>;

public class UpdateAutoLockSettingCommandValidator : AbstractValidator<UpdateAutoLockSettingCommand>
{
    public UpdateAutoLockSettingCommandValidator()
    {
        RuleFor(x => x.AutoLockTimeoutMinutes)
            .InclusiveBetween(1, 180)
            .WithMessage("Auto lock duration must be between 1 and 180 minutes.");
    }
}

public class UpdateAutoLockSettingCommandHandler : IRequestHandler<UpdateAutoLockSettingCommand, AutoLockSettingDto>
{
    private readonly IApplicationDbContext _context;

    public UpdateAutoLockSettingCommandHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<AutoLockSettingDto> Handle(UpdateAutoLockSettingCommand request, CancellationToken cancellationToken)
    {
        var authSetting = await _context.SystemAuthSettings
            .FirstOrDefaultAsync(cancellationToken);

        if (authSetting == null)
        {
            authSetting = new SystemAuthSetting("UNSET", null, request.AutoLockTimeoutMinutes);
            _context.SystemAuthSettings.Add(authSetting);
        }
        else
        {
            authSetting.SetAutoLockTimeoutMinutes(request.AutoLockTimeoutMinutes);
        }

        await _context.SaveChangesAsync(cancellationToken);

        return new AutoLockSettingDto(authSetting.AutoLockTimeoutMinutes);
    }
}
