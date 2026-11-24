using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Users.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Users.Commands.UpdateUser;

public record UpdateUserCommand(
    int Id,
    string FullName,
    string PhoneNumber,
    string? NewPassword = null,
    IReadOnlyList<string>? AssignedSections = null,
    bool? IsActive = null,
    string? SalesVisibilityScope = null
) : IRequest<UserSummaryDto>;

public class UpdateUserCommandValidator : AbstractValidator<UpdateUserCommand>
{
    public const string EgyptianPhonePattern = @"^(?:\+?20|0020)?0?1[0125][0-9]{8}$";

    public UpdateUserCommandValidator()
    {
        RuleFor(x => x.Id)
            .GreaterThan(0).WithMessage("معرف المستخدم غير صحيح.");

        RuleFor(x => x.FullName)
            .NotEmpty().WithMessage("اسم المستخدم بالكامل مطلوب.")
            .MinimumLength(2).WithMessage("اسم المستخدم يجب ألا يقل عن حرفين.")
            .MaximumLength(100).WithMessage("اسم المستخدم لا يمكن أن يتجاوز 100 حرف.");

        RuleFor(x => x.PhoneNumber)
            .NotEmpty().WithMessage("رقم الهاتف المحمول مطلوب.")
            .Matches(EgyptianPhonePattern).WithMessage("يرجى إدخال رقم هاتف محمول مصري صحيح (مثال: 01004799796).");

        When(x => !string.IsNullOrWhiteSpace(x.NewPassword), () =>
        {
            RuleFor(x => x.NewPassword!)
                .MinimumLength(8).WithMessage("كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف.");
        });

        When(x => x.AssignedSections != null, () =>
        {
            RuleForEach(x => x.AssignedSections!)
                .Must(s => Domain.Constants.Sections.All.Contains(s))
                .WithMessage("أحد الأقسام المحددة غير صالح في النظام.");
        });

        When(x => !string.IsNullOrWhiteSpace(x.SalesVisibilityScope), () =>
        {
            RuleFor(x => x.SalesVisibilityScope!)
                .Must(s => Domain.Constants.SalesVisibilityScope.All.Contains(s))
                .WithMessage("نطاق الوصول إلى المبيعات والأرباح غير صالح.");
        });
    }
}

public class UpdateUserCommandHandler : IRequestHandler<UpdateUserCommand, UserSummaryDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IPasswordHasher _passwordHasher;
    private readonly ICurrentUserService _currentUserService;
    private readonly IDateTimeProvider _dateTimeProvider;

    public UpdateUserCommandHandler(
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

    public async Task<UserSummaryDto> Handle(UpdateUserCommand request, CancellationToken cancellationToken)
    {
        if (_currentUserService.UserId.HasValue)
        {
            var caller = await _context.AppUsers
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.Id == _currentUserService.UserId.Value, cancellationToken);

            if (caller != null && caller.Role != Roles.Admin && _currentUserService.Role != StoreRoles.TenantOwner)
            {
                throw new UnauthorizedAccessException("غير مصرح لغير المشرفين أو ملاك المتاجر بتعديل بيانات المستخدمين.");
            }
        }

        var user = await _context.AppUsers
            .Include(u => u.SectionPermissions)
            .FirstOrDefaultAsync(u => u.Id == request.Id, cancellationToken);

        if (user == null)
        {
            throw new EntityNotFoundException(nameof(AppUser), request.Id);
        }

        TenantMembership? membership = null;
        if (_currentUserService.TenantId.HasValue && _currentUserService.TenantId.Value != Guid.Empty)
        {
            var tenantId = _currentUserService.TenantId.Value;
            membership = await _context.TenantMemberships
                .FirstOrDefaultAsync(m => m.TenantId == tenantId && m.UserId == user.Id, cancellationToken);

            if (membership == null)
            {
                throw new EntityNotFoundException(nameof(AppUser), request.Id);
            }
        }

        var normalizedPhone = AppUser.NormalizePhoneNumber(request.PhoneNumber);

        var phoneExistsOnOther = await _context.AppUsers
            .AnyAsync(u => u.Id != request.Id && u.PhoneNumber == normalizedPhone, cancellationToken);

        if (phoneExistsOnOther)
        {
            throw new BusinessRuleValidationException(
                "PHONE_ALREADY_EXISTS",
                $"رقم الهاتف '{request.PhoneNumber}' مسجل بالفعل لمستخدم آخر.");
        }

        user.UpdateProfile(request.FullName.Trim(), normalizedPhone);

        if (!string.IsNullOrWhiteSpace(request.NewPassword))
        {
            user.SetPasswordHash(_passwordHasher.HashPassword(request.NewPassword.Trim()));
        }

        if (request.IsActive.HasValue && request.IsActive.Value != user.IsActive)
        {
            if (!request.IsActive.Value && user.Role == Roles.Admin)
            {
                var otherActiveAdmins = await _context.AppUsers
                    .CountAsync(u => u.Id != request.Id && u.Role == Roles.Admin && u.IsActive && !u.IsDeleted, cancellationToken);

                if (otherActiveAdmins == 0)
                {
                    throw new BusinessRuleValidationException(
                        "CANNOT_DEACTIVATE_LAST_ADMIN",
                        "لا يمكن تعطيل حساب المشرف العام الأخير النشط في النظام.");
                }
            }

            if (request.IsActive.Value)
            {
                user.Activate();
            }
            else
            {
                user.Deactivate();
            }
        }

        List<string> assignedSections;
        if (user.Role == Roles.Admin)
        {
            assignedSections = Sections.All.ToList();
        }
        else if (request.AssignedSections != null)
        {
            _context.UserSectionPermissions.RemoveRange(user.SectionPermissions);

            var now = _dateTimeProvider.UtcNow;
            var adminId = _currentUserService.UserId;
            var validSections = request.AssignedSections.Distinct()
                .Where(s => Sections.All.Contains(s))
                .ToList();

            foreach (var sectionKey in validSections)
            {
                var perm = new UserSectionPermission(user.Id, sectionKey, now, adminId);
                _context.UserSectionPermissions.Add(perm);
            }

            assignedSections = validSections;
        }
        else
        {
            assignedSections = user.SectionPermissions.Select(p => p.SectionKey).Distinct().ToList();
        }

        string currentScope = Domain.Constants.SalesVisibilityScope.OwnSalesOnly;
        if (membership != null)
        {
            if (!string.IsNullOrWhiteSpace(request.SalesVisibilityScope))
            {
                membership.SetSalesVisibilityScope(request.SalesVisibilityScope);
            }
            currentScope = membership.SalesVisibilityScope;
        }
        else if (user.Role == Roles.Admin)
        {
            currentScope = Domain.Constants.SalesVisibilityScope.AllSales;
        }

        await _context.SaveChangesAsync(cancellationToken);

        return new UserSummaryDto(
            user.Id,
            user.FullName,
            user.PhoneNumber,
            user.Role,
            user.IsActive,
            assignedSections,
            user.CreatedAtUtc,
            user.Username,
            currentScope);
    }
}
