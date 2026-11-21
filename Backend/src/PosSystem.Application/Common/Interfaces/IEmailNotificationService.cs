namespace PosSystem.Application.Common.Interfaces;

public interface IEmailNotificationService
{
    Task SendAdminPaymentReviewAlertAsync(
        string transactionReference,
        string tenantName,
        string methodCode,
        decimal amount,
        string currency,
        string senderIdentifier,
        string externalReference,
        string proofUrl,
        CancellationToken ct = default);
}
