using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Users.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Users.Commands.CreateUser;

public record CreateUserCommand(
    string FullName,
    string PhoneNumber,
    string Password,
    IReadOnlyList<string>? AssignedSections = null,
    string Role = Roles.User,
    string SalesVisibilityScope = Domain.Constants.SalesVisibilityScope.OwnSalesOnly
) : IRequest<UserSummaryDto>;

public class CreateUserCommandValidator : AbstractValidator<CreateUserCommand>
{
    public const string EgyptianPhonePattern = @"^(?:\+?20|0020)?0?1[0125][0-9]{8}$";

    public CreateUserCommandValidator()
    {
        RuleFor(x => x.FullName)
            .NotEmpty().WithMessage("اسم المستخدم بالكامل مطلوب.")
            .MinimumLength(2).WithMessage("اسم المستخدم يجب ألا يقل عن حرفين.")
            .MaximumLength(100).WithMessage("اسم المستخدم لا يمكن أن يتجاوز 100 حرف.");

        RuleFor(x => x.PhoneNumber)
            .NotEmpty().WithMessage("رقم الهاتف المحمول مطلوب.")
            .Matches(EgyptianPhonePattern).WithMessage("يرجى إدخال رقم هاتف محمول مصري صحيح (مثال: 01004799796).");

        RuleFor(x => x.Password)
            .NotEmpty().WithMessage("كلمة المرور مطلوبة.")
            .MinimumLength(8).WithMessage("كلمة المرور يجب ألا تقل عن 8 أحرف.");

        RuleForEach(x => x.AssignedSections)
            .Must(s => Sections.All.Contains(s))
            .WithMessage("أحد الأقسام المحددة غير صالح في النظام.");

        RuleFor(x => x.SalesVisibilityScope)
            .Must(s => Domain.Constants.SalesVisibilityScope.All.Contains(s))
            .WithMessage("نطاق الوصول إلى المبيعات والأرباح غير صالح.");
    }
}

public class CreateUserCommandHandler : IRequestHandler<CreateUserCommand, UserSummaryDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IPasswordHasher _passwordHasher;
    private readonly ICurrentUserService _currentUserService;
    private readonly IDateTimeProvider _dateTimeProvider;

    public CreateUserCommandHandler(
        IApplicationDbContext context,
        IPasswordHasher passwordHasher,
        ICurrentUserService currentUserService,
        IDateTimeProvider dateTimeProvider)
    {
        _context = context;
        _passwordHasher = passwordHasher;
        _currentUserService = currentUserService;
        _dateTimeProvider = dateTimeProvider;
    }

    public async Task<UserSummaryDto> Handle(CreateUserCommand request, CancellationToken cancellationToken)
    {
        var normalizedPhone = AppUser.NormalizePhoneNumber(request.PhoneNumber);

        var phoneExists = await _context.AppUsers
            .AnyAsync(u => u.PhoneNumber == normalizedPhone, cancellationToken);

        if (phoneExists)
        {
            throw new BusinessRuleValidationException(
                "PHONE_ALREADY_EXISTS",
                $"رقم الهاتف '{request.PhoneNumber}' مسجل بالفعل لمستخدم آخر.");
        }

        var username = "user_" + normalizedPhone;
        var role = request.Role == Roles.Admin ? Roles.Admin : Roles.User;
        var passwordHash = _passwordHasher.HashPassword(request.Password);

        await using var transaction = await _context.BeginTransactionAsync(cancellationToken);
        try
        {
            var user = new AppUser(username, normalizedPhone, request.FullName.Trim(), passwordHash, role);
            _context.AppUsers.Add(user);
            await _context.SaveChangesAsync(cancellationToken);

            var now = _dateTimeProvider.UtcNow;
            var adminId = _currentUserService.UserId;
            var sectionList = new List<string>();

            if (role == Roles.Admin)
            {
                sectionList.AddRange(Sections.All);
            }
            else if (request.AssignedSections != null && request.AssignedSections.Any())
            {
                var validSections = request.AssignedSections.Distinct().Where(s => Sections.All.Contains(s)).ToList();
                foreach (var sectionKey in validSections)
                {
                    var permission = new UserSectionPermission(user.Id, sectionKey, now, adminId);
                    _context.UserSectionPermissions.Add(permission);
                    sectionList.Add(sectionKey);
                }
            }

            var effectiveScope = Domain.Constants.SalesVisibilityScope.All.Contains(request.SalesVisibilityScope)
                ? request.SalesVisibilityScope
                : Domain.Constants.SalesVisibilityScope.OwnSalesOnly;

            // Phase 04: If creating within an active store (tenant), establish TenantMembership in PendingPinEnrollment
            if (_currentUserService.TenantId.HasValue && _currentUserService.TenantId.Value != Guid.Empty)
            {
                var tenantId = _currentUserService.TenantId.Value;
                var storeRole = StoreRoles.All.Contains(request.Role)
                    ? request.Role
                    : (request.Role == Roles.Admin ? StoreRoles.TenantOwner : StoreRoles.Cashier);

                var membership = new TenantMembership(
                    tenantId,
                    user.Id,
                    storeRole,
                    MembershipStatus.PendingPinEnrollment,
                    effectiveScope);

                _context.TenantMemberships.Add(membership);
            }

            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return new UserSummaryDto(
                user.Id,
                user.FullName,
                user.PhoneNumber,
                user.Role,
                user.IsActive,
                sectionList,
                user.CreatedAtUtc,
                user.Username,
                effectiveScope);
        }
        catch
        {
            await transaction.RollbackAsync(cancellationToken);
            throw;
        }
    }
}
