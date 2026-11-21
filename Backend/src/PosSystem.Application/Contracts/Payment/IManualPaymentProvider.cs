namespace PosSystem.Application.Contracts.Payment;

public record PaymentInstructions(
    string MethodCode,
    string DisplayName,
    string AccountIdentifier,
    string AccountName,
    string Instructions,
    decimal Amount,
    string Currency);

public record PaymentProofSubmission(
    string SenderIdentifier,
    string ExternalReference,
    string ProofAttachmentUrl,
    string? Notes);

public record ProofValidationResult(
    bool IsValid,
    string? ErrorMessage = null);

public interface IManualPaymentProvider : IPaymentProvider
{
    Task<PaymentInstructions> GetPaymentInstructionsAsync(Guid tenantId, decimal amount, string currency, CancellationToken ct = default);
    Task<ProofValidationResult> ValidateProofSubmissionAsync(PaymentProofSubmission submission, CancellationToken ct = default);
}
