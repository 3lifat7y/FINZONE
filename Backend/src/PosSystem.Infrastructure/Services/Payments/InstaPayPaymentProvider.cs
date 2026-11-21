using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Contracts.Payment;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.Infrastructure.Services.Payments;

public class InstaPayPaymentProvider : IManualPaymentProvider
{
    private readonly ApplicationDbContext _context;

    public InstaPayPaymentProvider(ApplicationDbContext context)
    {
        _context = context;
    }

    public string ProviderCode => ManualPaymentMethodCodes.InstaPay;
    public string DisplayName => "انستاباي (InstaPay)";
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
            ?? throw new BusinessRuleValidationException("METHOD_UNAVAILABLE", "InstaPay payment method is currently disabled.");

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
            return Task.FromResult(new ProofValidationResult(false, "عنوان الدفع اللحظي (IPA) أو رقم الحساب المحول منه مطلوب."));
        }

        if (string.IsNullOrWhiteSpace(submission.ExternalReference))
        {
            return Task.FromResult(new ProofValidationResult(false, "الرقم المرجعي للتحويل من تطبيق انستاباي مطلوب."));
        }

        if (string.IsNullOrWhiteSpace(submission.ProofAttachmentUrl))
        {
            return Task.FromResult(new ProofValidationResult(false, "صورة إيصال التحويل مطلوبة لإتمام المراجعة."));
        }

        return Task.FromResult(new ProofValidationResult(true));
    }
}
