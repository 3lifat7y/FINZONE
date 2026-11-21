using FluentValidation;

namespace PosSystem.Application.Features.Onboarding.Commands.RegisterTenant;

public class RegisterTenantCommandValidator : AbstractValidator<RegisterTenantCommand>
{
    private static readonly string[] AllowedPlans = ["Starter", "Professional", "Enterprise"];

    public RegisterTenantCommandValidator()
    {
        RuleFor(x => x.ServiceCode)
            .NotEmpty().WithMessage("رمز الخدمة مطلوب.")
            .Equal("POS").WithMessage("خدمة نقاط البيع (POS) هي الخدمة المتاحة حالياً.");

        RuleFor(x => x.IndustryCode)
            .NotEmpty().WithMessage("قطاع النشاط التجاري مطلوب.")
            .MaximumLength(50).WithMessage("رمز قطاع النشاط التجاري يجب ألا يتجاوز 50 حرفاً.");

        RuleFor(x => x.BusinessSubtypeCode)
            .NotEmpty().WithMessage("النشاط الفرعي مطلوب.")
            .MaximumLength(50).WithMessage("رمز النشاط الفرعي يجب ألا يتجاوز 50 حرفاً.");

        RuleFor(x => x.PlanCode)
            .NotEmpty().WithMessage("خطة الاشتراك مطلوبة.")
            .Must(code => AllowedPlans.Contains(code))
            .WithMessage("خطة الاشتراك المختارة غير صالحة. يرجى اختيار Starter أو Professional أو Enterprise.");

        RuleFor(x => x.FullName)
            .NotEmpty().WithMessage("الاسم بالكامل مطلوب.")
            .Length(2, 100).WithMessage("الاسم يجب أن يكون بين 2 و 100 حرف.");

        RuleFor(x => x.PhoneNumber)
            .NotEmpty().WithMessage("رقم الهاتف المحمول مطلوب.")
            .Matches(@"^(01[0125]\d{8}|\+?[1-9]\d{7,14})$")
            .WithMessage("صيغة رقم الهاتف غير صالحة.");

        RuleFor(x => x.VerificationToken)
            .NotEmpty().WithMessage("رمز التحقق من الهاتف مطلوب.");

        RuleFor(x => x.Password)
            .NotEmpty().WithMessage("كلمة المرور مطلوبة.")
            .MinimumLength(6).WithMessage("كلمة المرور يجب ألا تقل عن 6 أحرف.");

        RuleFor(x => x.StoreName)
            .NotEmpty().WithMessage("اسم المتجر مطلوب.")
            .Length(2, 150).WithMessage("اسم المتجر يجب أن يكون بين 2 و 150 حرفاً.");

        RuleFor(x => x.Currency)
            .NotEmpty().WithMessage("العملة مطلوبة.")
            .Length(3, 10).WithMessage("رمز العملة يجب أن يكون بين 3 و 10 أحرف.");

        RuleFor(x => x.Timezone)
            .NotEmpty().WithMessage("المنطقة الزمنية مطلوبة.")
            .MaximumLength(100).WithMessage("المنطقة الزمنية يجب ألا تتجاوز 100 حرف.");

        RuleFor(x => x.PersonalPin)
            .NotEmpty().WithMessage("رمز PIN الشخصي مطلوب.")
            .Length(6).WithMessage("رمز PIN الشخصي يجب أن يتكون من 6 أرقام تماماً.")
            .Matches(@"^\d{6}$").WithMessage("رمز PIN يجب أن يحتوي على أرقام فقط.");

        RuleFor(x => x.ConfirmPersonalPin)
            .Equal(x => x.PersonalPin).WithMessage("تأكيد رمز PIN غير متطابق مع رمز PIN المدخل.");
    }
}
