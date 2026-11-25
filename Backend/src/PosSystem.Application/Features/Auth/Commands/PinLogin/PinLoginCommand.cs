using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Domain.Constants;

namespace PosSystem.Application.Features.Auth.Commands.PinLogin;

public record PinLoginCommand(string Pin) : IRequest<LoginResponseDto>;

public class PinLoginCommandValidator : AbstractValidator<PinLoginCommand>
{
    public const string PinPattern = "^[0-9]{6,8}$";

    public PinLoginCommandValidator()
    {
        RuleFor(x => x.Pin)
            .NotEmpty().WithMessage("PIN is required.")
            .Matches(PinPattern).WithMessage("PIN must be strictly between 6 and 8 numeric digits.");
    }
}

public class PinLoginCommandHandler : IRequestHandler<PinLoginCommand, LoginResponseDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IPasswordHasher _passwordHasher;
    private readonly IJwtTokenService _jwtTokenService;

    public PinLoginCommandHandler(
        IApplicationDbContext context,
        IPasswordHasher passwordHasher,
        IJwtTokenService jwtTokenService)
    {
        _context = context;
        _passwordHasher = passwordHasher;
        _jwtTokenService = jwtTokenService;
    }

    public async Task<LoginResponseDto> Handle(PinLoginCommand request, CancellationToken cancellationToken)
    {
        var pin = request.Pin.Trim();

        var authSetting = await _context.SystemAuthSettings
            .FirstOrDefaultAsync(cancellationToken);

        if (authSetting == null || string.IsNullOrWhiteSpace(authSetting.PinHash))
        {
            throw new UnauthorizedAccessException("System PIN authentication is not configured.");
        }

        if (!_passwordHasher.VerifyPassword(authSetting.PinHash, pin))
        {
            throw new UnauthorizedAccessException("Invalid PIN.");
        }

        var adminUser = await _context.AppUsers
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Role == Roles.Admin && u.IsActive, cancellationToken);

        var activeMembership = adminUser != null
            ? await _context.TenantMemberships
                .AsNoTracking()
                .FirstOrDefaultAsync(m => m.UserId == adminUser.Id && m.IsActive, cancellationToken)
            : null;

        var (token, expiresAtUtc) = _jwtTokenService.GenerateSystemToken(adminUser, activeMembership?.TenantId);

        string activeCurrency = "EGP";
        string activeTimezone = "Africa/Cairo";
        if (activeMembership != null)
        {
            var brandingCurrency = await _context.TenantBrandings
                .AsNoTracking()
                .IgnoreQueryFilters()
                .Where(b => b.TenantId == activeMembership.TenantId)
                .Select(b => b.Currency)
                .FirstOrDefaultAsync(cancellationToken);
            if (!string.IsNullOrWhiteSpace(brandingCurrency))
                activeCurrency = brandingCurrency;

            var settingTimezone = await _context.TenantSettings
                .AsNoTracking()
                .IgnoreQueryFilters()
                .Where(s => s.TenantId == activeMembership.TenantId)
                .Select(s => s.Timezone)
                .FirstOrDefaultAsync(cancellationToken);
            if (!string.IsNullOrWhiteSpace(settingTimezone))
                activeTimezone = settingTimezone;
        }

        return new LoginResponseDto(
            token,
            adminUser?.Id ?? 1,
            adminUser?.FullName ?? "المدير العام",
            adminUser?.PhoneNumber ?? "01004799796",
            Roles.Admin,
            Sections.All.ToList(),
            expiresAtUtc,
            "System",
            TenantId: activeMembership?.TenantId,
            MembershipId: activeMembership?.Id,
            Currency: activeCurrency,
            Timezone: activeTimezone);
    }
}
