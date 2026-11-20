using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Auth.Commands.UpdatePersonalProfile;

public record UpdatePersonalProfileRequest(
    string FullName,
    string PhoneNumber,
    string? NewPassword = null
);

public record UpdatePersonalProfileCommand(
    string FullName,
    string PhoneNumber,
    string? NewPassword = null
) : IRequest<UserProfileDto>;

public class UpdatePersonalProfileCommandValidator : AbstractValidator<UpdatePersonalProfileCommand>
{
    public const string EgyptianPhonePattern = @"^(?:\+?20|0020)?0?1[0125][0-9]{8}$";

    public UpdatePersonalProfileCommandValidator()
    {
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
    }
}

public class UpdatePersonalProfileCommandHandler : IRequestHandler<UpdatePersonalProfileCommand, UserProfileDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;
    private readonly IPasswordHasher _passwordHasher;

    public UpdatePersonalProfileCommandHandler(
        IApplicationDbContext context,
        ICurrentUserService currentUserService,
        IPasswordHasher passwordHasher)
    {
        _context = context;
        _currentUserService = currentUserService;
        _passwordHasher = passwordHasher;
    }

    public async Task<UserProfileDto> Handle(UpdatePersonalProfileCommand request, CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (!userId.HasValue)
        {
            throw new UnauthorizedAccessException("جلسة العمل غير مصرحة.");
        }

        var user = await _context.AppUsers
            .Include(u => u.SectionPermissions)
            .FirstOrDefaultAsync(u => u.Id == userId.Value, cancellationToken);

        if (user == null || !user.IsActive)
        {
            throw new UnauthorizedAccessException("المستخدم غير موجود أو تم تعطيل حسابه.");
        }

        var normalizedPhone = AppUser.NormalizePhoneNumber(request.PhoneNumber);

        var phoneExistsOnOther = await _context.AppUsers
            .AnyAsync(u => u.Id != user.Id && u.PhoneNumber == normalizedPhone, cancellationToken);

        if (phoneExistsOnOther)
        {
            throw new BusinessRuleValidationException("DUPLICATE_PHONE_NUMBER", "رقم الهاتف المحمول مسجل بالفعل لمستخدم آخر.");
        }

        user.UpdateProfile(request.FullName.Trim(), normalizedPhone);

        if (!string.IsNullOrWhiteSpace(request.NewPassword))
        {
            user.SetPasswordHash(_passwordHasher.HashPassword(request.NewPassword.Trim()));
        }

        await _context.SaveChangesAsync(cancellationToken);

        var assignedSections = user.Role == Roles.Admin
            ? Sections.All.ToList()
            : user.SectionPermissions.Select(p => p.SectionKey).ToList();

        return new UserProfileDto(
            user.Id,
            user.FullName,
            user.PhoneNumber,
            user.Role,
            user.IsActive,
            assignedSections,
            user.CreatedAtUtc,
            user.Username
        );
    }
}
