namespace PosSystem.Application.Contracts.Payment;

public record GatewayPaymentRequest(
    Guid TenantId,
    Guid InvoiceId,
    string TransactionReference,
    decimal Amount,
    string Currency,
    string ReturnUrl);

public record GatewayPaymentResponse(
    bool IsSuccess,
    string? RedirectUrl,
    string? ExternalTransactionId,
    string? ErrorMessage);

public record WebhookProcessingRequest(
    string RawBody,
    IReadOnlyDictionary<string, string> Headers);

public record WebhookProcessingResponse(
    bool Handled,
    string? TransactionReference,
    string? Status,
    string? ErrorMessage);

/// <summary>
/// Segregated interface contract for automated payment gateways (e.g. Paymob, Fawry, Stripe, Tap).
/// Deferred to future phases; kept isolated from manual payment flows.
/// </summary>
public interface IAutomatedPaymentGateway : IPaymentProvider
{
    Task<GatewayPaymentResponse> InitiateGatewayPaymentAsync(GatewayPaymentRequest request, CancellationToken ct = default);
    Task<WebhookProcessingResponse> ProcessWebhookAsync(WebhookProcessingRequest request, CancellationToken ct = default);
}
