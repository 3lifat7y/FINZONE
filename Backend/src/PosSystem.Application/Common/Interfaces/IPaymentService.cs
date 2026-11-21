using PosSystem.Application.Features.Subscription.Models;

namespace PosSystem.Application.Common.Interfaces;

public interface IPaymentService
{
    Task<PaymentTransactionDto> InitiateManualPaymentAsync(Guid tenantId, Guid invoiceId, string methodCode, CancellationToken ct = default);
    Task<PaymentTransactionDto> SubmitPaymentProofAsync(Guid tenantId, Guid transactionId, SubmitPaymentProofRequest request, CancellationToken ct = default);
    Task<PaymentTransactionDto> ApprovePaymentAsync(Guid transactionId, int reviewedByUserId, string? reviewNotes = null, CancellationToken ct = default);
    Task<PaymentTransactionDto> RejectPaymentAsync(Guid transactionId, int reviewedByUserId, string rejectionReason, CancellationToken ct = default);
    Task<WhatsAppInquiryDto> GenerateWhatsAppInquiryUrlAsync(Guid tenantId, string planCode, CancellationToken ct = default);
    Task<IReadOnlyCollection<ManualPaymentConfigurationDto>> GetActivePaymentMethodsAsync(CancellationToken ct = default);
    Task<IReadOnlyCollection<PendingPaymentReviewDto>> GetPendingPaymentReviewsAsync(CancellationToken ct = default);
}
