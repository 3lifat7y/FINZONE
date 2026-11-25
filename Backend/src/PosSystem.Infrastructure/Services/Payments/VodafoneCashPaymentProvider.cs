using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Contracts.Payment;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.Infrastructure.Services.Payments;

public class VodafoneCashPaymentProvider : IManualPaymentProvider
{
    private readonly ApplicationDbContext _context;

    public VodafoneCashPaymentProvider(ApplicationDbContext context)
    {
        _context = context;
    }

    public string ProviderCode => ManualPaymentMethodCodes.VodafoneCash;
    public string DisplayName => "المحفظة الإلكترونية (E-Wallet)";
    public string ProviderType => PaymentProviderType.Manual;

    public async Task<PaymentInstructions> GetPaymentInstructionsAsync(
        Guid tenantId,
        decimal amount,
        string currency,
        CancellationToken ct = default)
    {
        var config = await _context.ManualPaymentConfigurations
            .IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.MethodCode == ProviderCode && c.IsActive, ct)
            ?? throw new BusinessRuleValidationException("METHOD_UNAVAILABLE", "Vodafone Cash payment method is currently disabled.");

        return new PaymentInstructions(
            ProviderCode,
            config.DisplayName,
            config.AccountIdentifier,
            config.AccountName,
            config.Instructions,
            amount,
            currency);
    }

    public Task<ProofValidationResult> ValidateProofSubmissionAsync(
        PaymentProofSubmission submission,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(submission.SenderIdentifier))
        {
            return Task.FromResult(new ProofValidationResult(false, "رقم هاتف المحفظة الإلكترونية المحول منها مطلوب."));
        }

        var normalizedPhone = AppUser.NormalizePhoneNumber(submission.SenderIdentifier);
        if (string.IsNullOrWhiteSpace(normalizedPhone) || normalizedPhone.Length != 11)
        {
            return Task.FromResult(new ProofValidationResult(false, "رقم الهاتف المحول منه غير صالح (يجب أن يكون مكوناً من 11 رقماً)."));
        }

        if (string.IsNullOrWhiteSpace(submission.ExternalReference))
        {
            return Task.FromResult(new ProofValidationResult(false, "رقم العملية المرجعي من رسالة التحويل مطلوب."));
        }

        if (string.IsNullOrWhiteSpace(submission.ProofAttachmentUrl))
        {
            return Task.FromResult(new ProofValidationResult(false, "صورة إيصال التحويل مطلوبة لإتمام المراجعة."));
        }

        return Task.FromResult(new ProofValidationResult(true));
    }
}
