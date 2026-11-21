namespace PosSystem.Application.Features.Subscription.Models;

public record PaymentTransactionDto(
    Guid Id,
    Guid TenantId,
    Guid InvoiceId,
    string TransactionReference,
    string ProviderCode,
    string ProviderType,
    decimal Amount,
    string Currency,
    string Status,
    string? SenderIdentifier,
    string? ExternalReference,
    string? ProofAttachmentUrl,
    string? SubmissionNotes,
    DateTime? SubmittedAtUtc,
    int? ReviewedByUserId,
    DateTime? ReviewedAtUtc,
    string? ReviewNotes,
    DateTime CreatedAtUtc);

public record SubmitPaymentProofRequest(
    string SenderIdentifier,
    string ExternalReference,
    string ProofAttachmentUrl,
    string? SubmissionNotes);

public record WhatsAppInquiryDto(
    string PlanCode,
    string PlanName,
    string StoreName,
    string TargetPhoneNumber,
    string DeepLinkUrl,
    string FormattedMessage);

public record ManualPaymentConfigurationDto(
    Guid Id,
    string MethodCode,
    string DisplayName,
    string AccountIdentifier,
    string AccountName,
    string Instructions,
    bool IsActive);

public record PendingPaymentReviewDto(
    Guid TransactionId,
    Guid TenantId,
    string TenantName,
    Guid InvoiceId,
    string InvoiceNumber,
    string TransactionReference,
    string ProviderCode,
    decimal Amount,
    string Currency,
    string? SenderIdentifier,
    string? ExternalReference,
    string? ProofAttachmentUrl,
    DateTime? SubmittedAtUtc,
    string? SubmissionNotes);

public record UpdateManualPaymentConfigRequest(
    string AccountIdentifier,
    string AccountName,
    string Instructions,
    bool IsActive);
