using PosSystem.Domain.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Tenant-scoped payment attempt and proof tracking record.
/// Enforces that only administratively approved transactions activate subscriptions.
/// </summary>
public class PaymentTransaction : BaseEntity<Guid>, IAggregateRoot
{
    public Guid TenantId { get; private set; }
    public Guid InvoiceId { get; private set; }
    public string TransactionReference { get; private set; } = string.Empty;
    public string ProviderCode { get; private set; } = string.Empty;
    public string ProviderType { get; private set; } = PaymentProviderType.Manual;
    public decimal Amount { get; private set; }
    public string Currency { get; private set; } = "EGP";
    public string Status { get; private set; } = PaymentTransactionStatus.PendingSubmission;

    // Manual Proof Fields
    public string? SenderIdentifier { get; private set; }
    public string? ExternalReference { get; private set; }
    public string? ProofAttachmentUrl { get; private set; }
    public string? SubmissionNotes { get; private set; }
    public DateTime? SubmittedAtUtc { get; private set; }

    // Admin Review Fields
    public int? ReviewedByUserId { get; private set; }
    public DateTime? ReviewedAtUtc { get; private set; }
    public string? ReviewNotes { get; private set; }

    public DateTime CreatedAtUtc { get; private set; } = DateTime.UtcNow;
    public DateTime? UpdatedAtUtc { get; private set; }
    public byte[] RowVersion { get; private set; } = [];

    // Navigation
    public virtual BillingInvoice? Invoice { get; private set; }

    protected PaymentTransaction() { }

    public PaymentTransaction(
        Guid tenantId,
        Guid invoiceId,
        string transactionReference,
        string providerCode,
        string providerType,
        decimal amount,
        string currency = "EGP",
        string status = PaymentTransactionStatus.PendingSubmission)
    {
        if (tenantId == Guid.Empty)
            throw new BusinessRuleValidationException("TENANT_ID_REQUIRED", "TenantId is required.");
        if (invoiceId == Guid.Empty)
            throw new BusinessRuleValidationException("INVOICE_ID_REQUIRED", "InvoiceId is required.");
        if (string.IsNullOrWhiteSpace(transactionReference))
            throw new BusinessRuleValidationException("TRANSACTION_REF_REQUIRED", "TransactionReference is required.");
        if (string.IsNullOrWhiteSpace(providerCode))
            throw new BusinessRuleValidationException("PROVIDER_CODE_REQUIRED", "ProviderCode is required.");
        if (amount < 0)
            throw new BusinessRuleValidationException("INVALID_AMOUNT", "Payment amount cannot be negative.");

        Id = Guid.NewGuid();
        TenantId = tenantId;
        InvoiceId = invoiceId;
        TransactionReference = transactionReference.Trim();
        ProviderCode = providerCode.Trim();
        ProviderType = providerType;
        Amount = amount;
        Currency = currency.Trim().ToUpperInvariant();
        Status = status;
        CreatedAtUtc = DateTime.UtcNow;
    }

    public void SubmitProof(string senderIdentifier, string externalReference, string proofAttachmentUrl, string? notes = null)
    {
        if (string.IsNullOrWhiteSpace(senderIdentifier))
            throw new BusinessRuleValidationException("SENDER_ID_REQUIRED", "Sender identifier (phone/address) is required.");
        if (string.IsNullOrWhiteSpace(externalReference))
            throw new BusinessRuleValidationException("EXTERNAL_REF_REQUIRED", "External reference/transaction number is required.");
        if (string.IsNullOrWhiteSpace(proofAttachmentUrl))
            throw new BusinessRuleValidationException("PROOF_URL_REQUIRED", "Proof attachment URL is required.");

        SenderIdentifier = senderIdentifier.Trim();
        ExternalReference = externalReference.Trim();
        ProofAttachmentUrl = proofAttachmentUrl.Trim();
        SubmissionNotes = notes?.Trim();
        SubmittedAtUtc = DateTime.UtcNow;
        Status = PaymentTransactionStatus.PendingReview;
        UpdatedAtUtc = DateTime.UtcNow;
    }

    public void Approve(int reviewedByUserId, string? reviewNotes = null)
    {
        if (Status != PaymentTransactionStatus.PendingReview && Status != PaymentTransactionStatus.PendingSubmission)
            throw new InvalidSubscriptionStateException(Status, PaymentTransactionStatus.Approved, "Only pending transactions can be approved.");

        Status = PaymentTransactionStatus.Approved;
        ReviewedByUserId = reviewedByUserId;
        ReviewedAtUtc = DateTime.UtcNow;
        ReviewNotes = reviewNotes?.Trim();
        UpdatedAtUtc = DateTime.UtcNow;
    }

    public void Reject(int reviewedByUserId, string rejectionReason)
    {
        if (string.IsNullOrWhiteSpace(rejectionReason))
            throw new BusinessRuleValidationException("REJECTION_REASON_REQUIRED", "Rejection reason is required.");

        Status = PaymentTransactionStatus.Rejected;
        ReviewedByUserId = reviewedByUserId;
        ReviewedAtUtc = DateTime.UtcNow;
        ReviewNotes = rejectionReason.Trim();
        UpdatedAtUtc = DateTime.UtcNow;
    }

    public void Cancel()
    {
        if (Status == PaymentTransactionStatus.Approved)
            throw new BusinessRuleValidationException("CANNOT_CANCEL_APPROVED", "Cannot cancel an already approved payment transaction.");

        Status = PaymentTransactionStatus.Cancelled;
        UpdatedAtUtc = DateTime.UtcNow;
    }
}
