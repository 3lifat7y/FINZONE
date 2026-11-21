using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Infrastructure.Services;

public class EmailNotificationService : IEmailNotificationService
{
    private readonly ILogger<EmailNotificationService> _logger;
    private readonly IConfiguration _configuration;

    public EmailNotificationService(
        ILogger<EmailNotificationService> logger,
        IConfiguration configuration)
    {
        _logger = logger;
        _configuration = configuration;
    }

    public Task SendAdminPaymentReviewAlertAsync(
        string transactionReference,
        string tenantName,
        string methodCode,
        decimal amount,
        string currency,
        string senderIdentifier,
        string externalReference,
        string proofUrl,
        CancellationToken ct = default)
    {
        var adminEmail = _configuration["AdminEmail"] ?? "admin@finzone.app";

        _logger.LogInformation(
            "SUPERADMIN PAYMENT ALERT: New manual payment submitted for review. TxRef: {TxRef}, Store: {TenantName}, Method: {Method}, Amount: {Amount} {Currency}, Sender: {Sender}, ExtRef: {ExtRef}, ProofUrl: {ProofUrl}, SentTo: {AdminEmail}",
            transactionReference,
            tenantName,
            methodCode,
            amount,
            currency,
            senderIdentifier,
            externalReference,
            proofUrl,
            adminEmail);

        return Task.CompletedTask;
    }
}
