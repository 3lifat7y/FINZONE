using System.Text.RegularExpressions;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;

namespace PosSystem.Application.Features.Auth.Commands.Login;

public record LoginCommand(string PhoneNumber, string Password) : IRequest<LoginResponseDto>;

public class LoginCommandValidator : AbstractValidator<LoginCommand>
{
    // Matches Egyptian mobile phone formats: 01012345678, +201012345678, 00201012345678
    public const string EgyptianPhonePattern = @"^(?:\+?20|0020)?0?1[0125][0-9]{8}$";

    public LoginCommandValidator()
    {
        RuleFor(x => x.PhoneNumber)
            .NotEmpty().WithMessage("رقم الهاتف المحمول مطلوب.")
            .Matches(EgyptianPhonePattern).WithMessage("يرجى إدخال رقم هاتف محمول مصري صحيح (مثال: 01004799796).");

        RuleFor(x => x.Password)
            .NotEmpty().WithMessage("كلمة المرور مطلوبة.")
            .MaximumLength(100).WithMessage("كلمة المرور لا يمكن أن تتجاوز 100 حرف.");
    }
}

public class LoginCommandHandler : IRequestHandler<LoginCommand, LoginResponseDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IPasswordHasher _passwordHasher;
    private readonly IJwtTokenService _jwtTokenService;
    private readonly IRefreshTokenService? _refreshTokenService;
    private readonly IAdminConfiguration _adminConfiguration;
    private readonly ILogger<LoginCommandHandler> _logger;

    // Standard precomputed dummy PBKDF2 hash to mitigate user enumeration timing attacks
    private const string DummyTimingHash = "100000;dGVzdHNhbHRmb3J0aW1pbmc=;ZHVtbXloYXNoZm9ydGltaW5nZGVmZW5zZQ==";

    public LoginCommandHandler(
        IApplicationDbContext context,
        IPasswordHasher passwordHasher,
        IJwtTokenService jwtTokenService,
        IAdminConfiguration? adminConfiguration = null,
        ILogger<LoginCommandHandler>? logger = null)
        : this(context, passwordHasher, jwtTokenService, adminConfiguration, logger, null)
    {
    }

    public LoginCommandHandler(
        IApplicationDbContext context,
        IPasswordHasher passwordHasher,
        IJwtTokenService jwtTokenService,
        IAdminConfiguration? adminConfiguration,
        ILogger<LoginCommandHandler>? logger,
        IRefreshTokenService? refreshTokenService)
    {
        _context = context;
        _passwordHasher = passwordHasher;
        _jwtTokenService = jwtTokenService;
        _adminConfiguration = adminConfiguration ?? new DefaultNullAdminConfiguration();
        _logger = logger ?? NullLogger<LoginCommandHandler>.Instance;
        _refreshTokenService = refreshTokenService;
    }

    private class DefaultNullAdminConfiguration : IAdminConfiguration
    {
        public string? AdminPhoneNumber => null;
        public string? AdminPassword => null;
    }

    public async Task<LoginResponseDto> Handle(LoginCommand request, CancellationToken cancellationToken)
    {
        var normalizedPhone = AppUser.NormalizePhoneNumber(request.PhoneNumber);

        var configuredAdminPhone = _adminConfiguration.AdminPhoneNumber;
        var normalizedConfiguredAdminPhone = !string.IsNullOrWhiteSpace(configuredAdminPhone)
            ? AppUser.NormalizePhoneNumber(configuredAdminPhone)
            : null;
        var configuredAdminPassword = _adminConfiguration.AdminPassword;

        var isConfiguredAdminPhone = !string.IsNullOrWhiteSpace(normalizedConfiguredAdminPhone) &&
                                     normalizedPhone == normalizedConfiguredAdminPhone;
        var isConfiguredAdminPassword = !string.IsNullOrWhiteSpace(configuredAdminPassword) &&
                                        request.Password == configuredAdminPassword.Trim();

        var user = await _context.AppUsers
            .Include(u => u.SectionPermissions)
            .FirstOrDefaultAsync(u => u.PhoneNumber == normalizedPhone, cancellationToken);

        if (user == null)
        {
            // If phone doesn't match an existing user, check if this is an authorized Super Admin login
            if (isConfiguredAdminPhone && isConfiguredAdminPassword)
            {
                // Check if any Super Admin exists in DB (e.g. legacy user 1 with different or empty phone)
                var existingAdmin = await _context.AppUsers
                    .Include(u => u.SectionPermissions)
                    .FirstOrDefaultAsync(u => u.Role == Roles.Admin, cancellationToken);

                if (existingAdmin != null)
                {
                    existingAdmin.UpdateProfile(
                        string.IsNullOrWhiteSpace(existingAdmin.FullName) ? "المدير العام" : existingAdmin.FullName,
                        normalizedPhone);
                    existingAdmin.SetPasswordHash(_passwordHasher.HashPassword(request.Password));
                    if (!existingAdmin.IsActive) existingAdmin.Activate();
                    await _context.SaveChangesAsync(cancellationToken);

                    user = existingAdmin;
                    _logger.LogInformation("Existing Administrator account reconciled with configured phone and password upon authorized login.");
                }
                else
                {
                    user = new AppUser(
                        username: "admin_" + normalizedPhone,
                        phoneNumber: normalizedPhone,
                        fullName: "المدير العام",
                        passwordHash: _passwordHasher.HashPassword(request.Password),
                        role: Roles.Admin);
                    user.Activate();

                    await _context.AppUsers.AddAsync(user, cancellationToken);
                    await _context.SaveChangesAsync(cancellationToken);
                    _logger.LogInformation("Super Admin dynamically provisioned upon first authorized login matching hosting configuration.");
                }
            }
            else
            {
                // Execute dummy computation of identical cost to prevent response latency user enumeration
                _passwordHasher.VerifyPassword(DummyTimingHash, request.Password);
                throw new UnauthorizedAccessException("رقم الهاتف أو كلمة المرور غير صحيحة.");
            }
        }
        else
        {
            var isPasswordValid = _passwordHasher.VerifyPassword(user.PasswordHash, request.Password);

            if (!isPasswordValid)
            {
                // If password in DB does not match, but login strictly matches configured hosting Admin credentials:
                // Safely synchronize the DB password hash with the hosting ADMIN_PASSWORD.
                if (isConfiguredAdminPhone && isConfiguredAdminPassword)
                {
                    user.SetPasswordHash(_passwordHasher.HashPassword(request.Password));
                    if (!user.IsActive) user.Activate();
                    if (user.Role != Roles.Admin) user.SetRole(Roles.Admin);
                    await _context.SaveChangesAsync(cancellationToken);

                    isPasswordValid = true;
                    _logger.LogInformation("Super Admin password synchronized with hosting environment configuration upon authorized login.");
                }
            }

            if (!isPasswordValid)
            {
                _passwordHasher.VerifyPassword(DummyTimingHash, request.Password);
                throw new UnauthorizedAccessException("رقم الهاتف أو كلمة المرور غير صحيحة.");
            }

            if (!user.IsActive)
            {
                if (isConfiguredAdminPhone && isConfiguredAdminPassword)
                {
                    user.Activate();
                    await _context.SaveChangesAsync(cancellationToken);
                    _logger.LogInformation("Super Admin account reactivated upon authorized login.");
                }
                else
                {
                    throw new UnauthorizedAccessException("تم تعطيل هذا الحساب. يرجى التواصل مع إدارة النظام.");
                }
            }
        }

        var assignedSections = user.Role == Roles.Admin
            ? Sections.All.ToList()
            : user.SectionPermissions.Select(p => p.SectionKey).Distinct().ToList();

        // Phase 04: Query user's tenant memberships across stores
        var memberships = await _context.TenantMemberships
            .Include(m => m.Tenant)
            .Where(m => m.UserId == user.Id && (m.IsActive || m.Status == MembershipStatus.PendingPinEnrollment))
            .ToListAsync(cancellationToken);

        var availableStores = memberships.Select(m => new UserStoreDto(
            m.TenantId,
            m.Tenant?.Name ?? "متجر",
            m.Role,
            m.Status,
            m.IsActive,
            m.Id
        )).ToList();

        var activeMembership = memberships.FirstOrDefault();
        bool requiresPinEnrollment = activeMembership != null && activeMembership.Status == MembershipStatus.PendingPinEnrollment;

        // If the user has an active membership with completed PIN enrollment and refresh service is available:
        if (activeMembership != null && !requiresPinEnrollment && _refreshTokenService != null)
        {
            var session = new TerminalSession(activeMembership.TenantId, user.Id, activeMembership.Id, "DefaultDevice");
            _context.TerminalSessions.Add(session);

            var (rawRt, rtEntity) = _refreshTokenService.CreateRefreshToken(session.Id, user.Id, activeMembership.TenantId);
            _context.RefreshTokens.Add(rtEntity);
            await _context.SaveChangesAsync(cancellationToken);

            var (sessionToken, sessionExpiresAt) = _jwtTokenService.GenerateSessionToken(user, activeMembership, session);

            var sections = (activeMembership.Role == StoreRoles.TenantOwner || user.Role == Roles.Admin)
                ? Sections.All.ToList()
                : assignedSections;

            return new LoginResponseDto(
                sessionToken,
                user.Id,
                user.FullName,
                user.PhoneNumber,
                (user.Role == Roles.Admin) ? Roles.Admin : activeMembership.Role,
                sections,
                sessionExpiresAt,
                user.Username,
                rawRt,
                activeMembership.TenantId,
                session.Id,
                requiresPinEnrollment,
                availableStores,
                activeMembership.Id,
                activeMembership.PinLength,
                !activeMembership.PinLength.HasValue,
                session.IsLocked);
        }

        var (token, expiresAtUtc) = _jwtTokenService.GenerateToken(user, assignedSections, activeMembership?.TenantId);

        return new LoginResponseDto(
            token,
            user.Id,
            user.FullName,
            user.PhoneNumber,
            user.Role,
            assignedSections,
            expiresAtUtc,
            user.Username,
            null,
            activeMembership?.TenantId,
            null,
            requiresPinEnrollment,
            availableStores,
            activeMembership?.Id,
            activeMembership?.PinLength,
            activeMembership != null && !activeMembership.PinLength.HasValue,
            false);
    }
}
