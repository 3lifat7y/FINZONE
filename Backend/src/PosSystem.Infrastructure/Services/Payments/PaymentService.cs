using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Contracts.Payment;
using PosSystem.Application.Features.Subscription.Models;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.Infrastructure.Services.Payments;

public class PaymentService : IPaymentService
{
    private readonly ApplicationDbContext _context;
    private readonly IPaymentProviderRegistry _providerRegistry;
    private readonly IEmailNotificationService _emailNotificationService;
    private readonly IEntitlementService _entitlementService;
    private readonly ILogger<PaymentService> _logger;

    public PaymentService(
        ApplicationDbContext context,
        IPaymentProviderRegistry providerRegistry,
        IEmailNotificationService emailNotificationService,
        IEntitlementService entitlementService,
        ILogger<PaymentService> logger)
    {
        _context = context;
        _providerRegistry = providerRegistry;
        _emailNotificationService = emailNotificationService;
        _entitlementService = entitlementService;
        _logger = logger;
    }

    public async Task<PaymentTransactionDto> InitiateManualPaymentAsync(
        Guid tenantId,
        Guid invoiceId,
        string methodCode,
        CancellationToken ct = default)
    {
        if (tenantId == Guid.Empty)
            throw new BusinessRuleValidationException("TENANT_ID_REQUIRED", "TenantId is required.");
        if (invoiceId == Guid.Empty)
            throw new BusinessRuleValidationException("INVOICE_ID_REQUIRED", "InvoiceId is required.");
        if (string.IsNullOrWhiteSpace(methodCode))
            throw new BusinessRuleValidationException("METHOD_CODE_REQUIRED", "MethodCode is required.");

        var normalizedMethod = methodCode.Trim();

        // 1. Verify payment method is registered and actively configured
        var provider = _providerRegistry.GetProvider<IManualPaymentProvider>(normalizedMethod);
        var config = await _context.ManualPaymentConfigurations
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(c => c.MethodCode == normalizedMethod && c.IsActive, ct)
            ?? throw new BusinessRuleValidationException("METHOD_DISABLED", $"Payment method '{normalizedMethod}' is inactive or unavailable.");

        // 2. Verify billing invoice
        var invoice = await _context.BillingInvoices
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(i => i.Id == invoiceId && i.TenantId == tenantId, ct)
            ?? throw new EntityNotFoundException(nameof(BillingInvoice), invoiceId);

        if (invoice.Status == BillingInvoiceStatus.Paid)
        {
            throw new BusinessRuleValidationException("INVOICE_ALREADY_PAID", "Invoice is already paid.");
        }

        // 3. Re-use existing pending submission if one is open for this method
        var existingTxn = await _context.PaymentTransactions
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(t => t.TenantId == tenantId && t.InvoiceId == invoiceId &&
                                      t.ProviderCode == normalizedMethod &&
                                      t.Status == PaymentTransactionStatus.PendingSubmission, ct);

        if (existingTxn != null)
        {
            return MapToDto(existingTxn);
        }

        // 4. Create new payment transaction record
        var reference = $"TXN-SUB-{DateTime.UtcNow:yyyyMMdd}-{Guid.NewGuid():N}"[..26].ToUpperInvariant();
        var txn = new PaymentTransaction(
            tenantId,
            invoiceId,
            reference,
            normalizedMethod,
            provider.ProviderType,
            invoice.TotalAmount,
            invoice.Currency);

        await _context.PaymentTransactions.AddAsync(txn, ct);

        var auditLog = new PaymentAuditLog(
            txn.Id,
            null,
            txn.Status,
            "Initiated",
            details: $"Initiated manual payment via {provider.DisplayName}.");
        await _context.PaymentAuditLogs.AddAsync(auditLog, ct);

        await _context.SaveChangesAsync(ct);
        _logger.LogInformation("Initiated payment transaction {TxRef} for tenant {TenantId}.", txn.TransactionReference, tenantId);

        return MapToDto(txn);
    }

    public async Task<PaymentTransactionDto> SubmitPaymentProofAsync(
        Guid tenantId,
        Guid transactionId,
        SubmitPaymentProofRequest request,
        CancellationToken ct = default)
    {
        if (tenantId == Guid.Empty)
            throw new BusinessRuleValidationException("TENANT_ID_REQUIRED", "TenantId is required.");
        if (transactionId == Guid.Empty)
            throw new BusinessRuleValidationException("TRANSACTION_ID_REQUIRED", "TransactionId is required.");

        var txn = await _context.PaymentTransactions
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(t => t.Id == transactionId && t.TenantId == tenantId, ct)
            ?? throw new EntityNotFoundException(nameof(PaymentTransaction), transactionId);

        if (txn.Status == PaymentTransactionStatus.Approved)
        {
            throw new BusinessRuleValidationException("TRANSACTION_ALREADY_APPROVED", "This payment has already been approved.");
        }

        // Validate via provider
        var provider = _providerRegistry.GetProvider<IManualPaymentProvider>(txn.ProviderCode);
        var validation = await provider.ValidateProofSubmissionAsync(
            new PaymentProofSubmission(request.SenderIdentifier, request.ExternalReference, request.ProofAttachmentUrl, request.SubmissionNotes),
            ct);

        if (!validation.IsValid)
        {
            throw new BusinessRuleValidationException("PROOF_VALIDATION_FAILED", validation.ErrorMessage ?? "Invalid payment proof submission.");
        }

        var previousStatus = txn.Status;
        txn.SubmitProof(request.SenderIdentifier, request.ExternalReference, request.ProofAttachmentUrl, request.SubmissionNotes);

        var invoice = await _context.BillingInvoices
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(i => i.Id == txn.InvoiceId, ct);
        invoice?.MarkPendingReview();

        var auditLog = new PaymentAuditLog(
            txn.Id,
            previousStatus,
            txn.Status,
            "ProofSubmitted",
            details: $"Sender: {request.SenderIdentifier}, ExtRef: {request.ExternalReference}");
        await _context.PaymentAuditLogs.AddAsync(auditLog, ct);

        await _context.SaveChangesAsync(ct);
        _logger.LogInformation("Proof submitted for payment transaction {TxRef} by tenant {TenantId}.", txn.TransactionReference, tenantId);

        // Dispatch SuperAdmin review notification
        var tenant = await _context.Tenants.IgnoreQueryFilters().FirstOrDefaultAsync(t => t.Id == tenantId, ct);
        await _emailNotificationService.SendAdminPaymentReviewAlertAsync(
            txn.TransactionReference,
            tenant?.Name ?? "Unknown Store",
            txn.ProviderCode,
            txn.Amount,
            txn.Currency,
            request.SenderIdentifier,
            request.ExternalReference,
            request.ProofAttachmentUrl,
            ct);

        return MapToDto(txn);
    }

    public async Task<PaymentTransactionDto> ApprovePaymentAsync(
        Guid transactionId,
        int reviewedByUserId,
        string? reviewNotes = null,
        CancellationToken ct = default)
    {
        if (transactionId == Guid.Empty)
            throw new BusinessRuleValidationException("TRANSACTION_ID_REQUIRED", "TransactionId is required.");

        var txn = await _context.PaymentTransactions
            .IgnoreQueryFilters()
            .Include(t => t.Invoice)
                .ThenInclude(i => i!.Subscription)
            .FirstOrDefaultAsync(t => t.Id == transactionId, ct)
            ?? throw new EntityNotFoundException(nameof(PaymentTransaction), transactionId);

        var previousStatus = txn.Status;
        txn.Approve(reviewedByUserId, reviewNotes);

        if (txn.Invoice != null)
        {
            txn.Invoice.MarkPaid(DateTime.UtcNow, txn.ProviderCode);

            if (txn.Invoice.Subscription != null)
            {
                var sub = txn.Invoice.Subscription;
                var now = DateTime.UtcNow;
                var startDate = sub.IsOperational(now) ? sub.StartDateUtc : now;
                var baseEnd = sub.EndDateUtc > now ? sub.EndDateUtc : now;
                var endDate = sub.BillingCycle == BillingCycle.Annual
                    ? baseEnd.AddYears(1)
                    : baseEnd.AddMonths(1);

                sub.Activate(startDate, endDate);
                _logger.LogInformation("Activated/Renewed subscription {SubId} for tenant {TenantId} until {EndDate}.", sub.Id, txn.TenantId, endDate);
            }
        }

        var auditLog = new PaymentAuditLog(
            txn.Id,
            previousStatus,
            txn.Status,
            "Approved",
            reviewedByUserId,
            reviewNotes);
        await _context.PaymentAuditLogs.AddAsync(auditLog, ct);

        await _context.SaveChangesAsync(ct);

        // Evict cached entitlements so active features unlock immediately
        _entitlementService.InvalidateCache(txn.TenantId);
        _logger.LogInformation("SuperAdmin {UserId} approved payment transaction {TxRef}.", reviewedByUserId, txn.TransactionReference);

        return MapToDto(txn);
    }

    public async Task<PaymentTransactionDto> RejectPaymentAsync(
        Guid transactionId,
        int reviewedByUserId,
        string rejectionReason,
        CancellationToken ct = default)
    {
        if (transactionId == Guid.Empty)
            throw new BusinessRuleValidationException("TRANSACTION_ID_REQUIRED", "TransactionId is required.");

        var txn = await _context.PaymentTransactions
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(t => t.Id == transactionId, ct)
            ?? throw new EntityNotFoundException(nameof(PaymentTransaction), transactionId);

        var previousStatus = txn.Status;
        txn.Reject(reviewedByUserId, rejectionReason);

        var auditLog = new PaymentAuditLog(
            txn.Id,
            previousStatus,
            txn.Status,
            "Rejected",
            reviewedByUserId,
            rejectionReason);
        await _context.PaymentAuditLogs.AddAsync(auditLog, ct);

        await _context.SaveChangesAsync(ct);
        _logger.LogInformation("SuperAdmin {UserId} rejected payment transaction {TxRef}. Reason: {Reason}", reviewedByUserId, txn.TransactionReference, rejectionReason);

        return MapToDto(txn);
    }

    public async Task<WhatsAppInquiryDto> GenerateWhatsAppInquiryUrlAsync(
        Guid tenantId,
        string planCode,
        CancellationToken ct = default)
    {
        var tenant = await _context.Tenants.IgnoreQueryFilters().FirstOrDefaultAsync(t => t.Id == tenantId, ct)
            ?? throw new EntityNotFoundException(nameof(Tenant), tenantId);

        var plan = await _context.SubscriptionPlans.IgnoreQueryFilters().FirstOrDefaultAsync(p => p.Code == planCode, ct)
            ?? throw new EntityNotFoundException(nameof(SubscriptionPlan), planCode);

        var whatsAppConfig = await _context.ManualPaymentConfigurations
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(c => c.MethodCode == ManualPaymentMethodCodes.WhatsApp && c.IsActive, ct)
            ?? throw new BusinessRuleValidationException("WHATSAPP_UNAVAILABLE", "WhatsApp channel is currently disabled.");

        // Clean target phone (digits only, e.g. 201000000000)
        var cleanTargetPhone = new string(whatsAppConfig.AccountIdentifier.Where(char.IsDigit).ToArray());
        if (cleanTargetPhone.StartsWith("01") && cleanTargetPhone.Length == 11)
        {
            cleanTargetPhone = "2" + cleanTargetPhone;
        }

        var message = $"مرحباً، أود الاستفسار عن تفعيل باقة {plan.Name} لمتجر {tenant.Name} (كود المتجر: {tenant.Slug}).";
        var deepLinkUrl = $"https://wa.me/{cleanTargetPhone}?text={Uri.EscapeDataString(message)}";

        return new WhatsAppInquiryDto(
            plan.Code,
            plan.Name,
            tenant.Name,
            whatsAppConfig.AccountIdentifier,
            deepLinkUrl,
            message);
    }

    public async Task<IReadOnlyCollection<ManualPaymentConfigurationDto>> GetActivePaymentMethodsAsync(CancellationToken ct = default)
    {
        return await _context.ManualPaymentConfigurations
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(c => c.IsActive)
            .OrderBy(c => c.MethodCode)
            .Select(c => new ManualPaymentConfigurationDto(
                c.Id,
                c.MethodCode,
                c.DisplayName,
                c.AccountIdentifier,
                c.AccountName,
                c.Instructions,
                c.IsActive))
            .ToListAsync(ct);
    }

    public async Task<IReadOnlyCollection<PendingPaymentReviewDto>> GetPendingPaymentReviewsAsync(CancellationToken ct = default)
    {
        var query = from txn in _context.PaymentTransactions.IgnoreQueryFilters()
                    join inv in _context.BillingInvoices.IgnoreQueryFilters() on txn.InvoiceId equals inv.Id
                    join t in _context.Tenants.IgnoreQueryFilters() on txn.TenantId equals t.Id
                    where txn.Status == PaymentTransactionStatus.PendingReview
                    orderby txn.SubmittedAtUtc descending
                    select new PendingPaymentReviewDto(
                        txn.Id,
                        txn.TenantId,
                        t.Name,
                        inv.Id,
                        inv.InvoiceNumber,
                        txn.TransactionReference,
                        txn.ProviderCode,
                        txn.Amount,
                        txn.Currency,
                        txn.SenderIdentifier,
                        txn.ExternalReference,
                        txn.ProofAttachmentUrl,
                        txn.SubmittedAtUtc,
                        txn.SubmissionNotes);

        return await query.ToListAsync(ct);
    }

    private static PaymentTransactionDto MapToDto(PaymentTransaction t) => new(
        t.Id,
        t.TenantId,
        t.InvoiceId,
        t.TransactionReference,
        t.ProviderCode,
        t.ProviderType,
        t.Amount,
        t.Currency,
        t.Status,
        t.SenderIdentifier,
        t.ExternalReference,
        t.ProofAttachmentUrl,
        t.SubmissionNotes,
        t.SubmittedAtUtc,
        t.ReviewedByUserId,
        t.ReviewedAtUtc,
        t.ReviewNotes,
        t.CreatedAtUtc);
}
