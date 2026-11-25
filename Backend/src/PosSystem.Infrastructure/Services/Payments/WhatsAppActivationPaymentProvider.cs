using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Contracts.Payment;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.Infrastructure.Services.Payments;

public class WhatsAppActivationPaymentProvider : IManualPaymentProvider
{
    private readonly ApplicationDbContext _context;

    public WhatsAppActivationPaymentProvider(ApplicationDbContext context)
    {
        _context = context;
    }

    public string ProviderCode => ManualPaymentMethodCodes.WhatsApp;
    public string DisplayName => "تواصل عبر واتساب (WhatsApp Direct)";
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
            ?? throw new BusinessRuleValidationException("METHOD_UNAVAILABLE", "WhatsApp activation method is currently disabled.");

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
        return Task.FromResult(new ProofValidationResult(
            false,
            "قناة واتساب مخصصة للاستفسار والتواصل المباشر فقط. لتسجيل تحويل مالي، يرجى اختيار المحفظة الإلكترونية أو انستاباي."));
    }
}
