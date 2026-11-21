using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Subscription.Models;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Api.Controllers;

[ApiController]
[Route("api/tenant")]
public class TenantSubscriptionController : ControllerBase
{
    private readonly ITenantContext _tenantContext;
    private readonly ISubscriptionLifecycleService _lifecycleService;
    private readonly IUsageTrackingService _usageService;
    private readonly IPaymentService _paymentService;
    private readonly IApplicationDbContext _context;

    public TenantSubscriptionController(
        ITenantContext tenantContext,
        ISubscriptionLifecycleService lifecycleService,
        IUsageTrackingService usageService,
        IPaymentService paymentService,
        IApplicationDbContext context)
    {
        _tenantContext = tenantContext;
        _lifecycleService = lifecycleService;
        _usageService = usageService;
        _paymentService = paymentService;
        _context = context;
    }

    private Guid RequireTenantId()
    {
        if (!_tenantContext.IsResolved || !_tenantContext.TenantId.HasValue || _tenantContext.TenantId.Value == Guid.Empty)
        {
            throw new BusinessRuleValidationException("TENANT_REQUIRED", "Tenant context could not be resolved.");
        }
        return _tenantContext.TenantId.Value;
    }

    [HttpGet("subscription")]
    [Authorize(Policy = "Tenant.Staff")]
    public async Task<ActionResult<SubscriptionDetailsDto>> GetCurrentSubscription(CancellationToken ct)
    {
        var tenantId = RequireTenantId();
        var details = await _lifecycleService.GetCurrentSubscriptionAsync(tenantId, ct);
        if (details == null)
        {
            return NotFound(new { message = "No subscription found for this tenant." });
        }
        return Ok(details);
    }

    [HttpGet("usage/summary")]
    [Authorize(Policy = "Tenant.Staff")]
    public async Task<ActionResult<UsageSummaryDto>> GetUsageSummary(CancellationToken ct)
    {
        var tenantId = RequireTenantId();
        var summary = await _usageService.GetTenantUsageSummaryAsync(tenantId, ct);
        return Ok(summary);
    }

    [HttpGet("invoices")]
    [Authorize(Policy = "Tenant.OwnerOnly")]
    public async Task<ActionResult<IReadOnlyCollection<BillingInvoiceDto>>> GetInvoices(CancellationToken ct)
    {
        var tenantId = RequireTenantId();
        var invoices = await _context.BillingInvoices
            .AsNoTracking()
            .Where(i => i.TenantId == tenantId)
            .OrderByDescending(i => i.CreatedAtUtc)
            .Select(i => new BillingInvoiceDto(
                i.Id,
                i.InvoiceNumber,
                i.Amount,
                i.TaxAmount,
                i.TotalAmount,
                i.Currency,
                i.Status,
                i.BillingPeriodStartUtc,
                i.BillingPeriodEndUtc,
                i.DueDateUtc,
                i.PaidAtUtc,
                i.PaymentMethod,
                i.InvoicePdfUrl,
                i.CreatedAtUtc))
            .ToListAsync(ct);

        return Ok(invoices);
    }

    [HttpGet("payments/methods")]
    [Authorize(Policy = "Tenant.OwnerOnly")]
    public async Task<ActionResult<IReadOnlyCollection<ManualPaymentConfigurationDto>>> GetPaymentMethods(CancellationToken ct)
    {
        var methods = await _paymentService.GetActivePaymentMethodsAsync(ct);
        return Ok(methods);
    }

    [HttpPost("invoices/{id:guid}/initiate-payment")]
    [Authorize(Policy = "Tenant.OwnerOnly")]
    public async Task<ActionResult<PaymentTransactionDto>> InitiatePayment(
        [FromRoute] Guid id,
        [FromBody] InitiatePaymentRequestDto request,
        CancellationToken ct)
    {
        var tenantId = RequireTenantId();
        var result = await _paymentService.InitiateManualPaymentAsync(tenantId, id, request.MethodCode, ct);
        return Ok(result);
    }

    [HttpPost("payments/{transactionRef}/submit-proof")]
    [Authorize(Policy = "Tenant.OwnerOnly")]
    public async Task<ActionResult<PaymentTransactionDto>> SubmitProof(
        [FromRoute] string transactionRef,
        [FromBody] SubmitPaymentProofRequest request,
        CancellationToken ct)
    {
        var tenantId = RequireTenantId();
        var txn = await _context.PaymentTransactions
            .FirstOrDefaultAsync(t => t.TransactionReference == transactionRef && t.TenantId == tenantId, ct)
            ?? throw new EntityNotFoundException(nameof(PaymentTransaction), transactionRef);

        var result = await _paymentService.SubmitPaymentProofAsync(tenantId, txn.Id, request, ct);
        return Ok(result);
    }

    [HttpGet("payments/{transactionRef}")]
    [Authorize(Policy = "Tenant.OwnerOnly")]
    public async Task<ActionResult<PaymentTransactionDto>> GetPaymentTransaction(
        [FromRoute] string transactionRef,
        CancellationToken ct)
    {
        var tenantId = RequireTenantId();
        var txn = await _context.PaymentTransactions
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.TransactionReference == transactionRef && t.TenantId == tenantId, ct);

        if (txn == null)
        {
            return NotFound(new { message = $"Payment transaction '{transactionRef}' was not found." });
        }

        var dto = new PaymentTransactionDto(
            txn.Id,
            txn.TenantId,
            txn.InvoiceId,
            txn.TransactionReference,
            txn.ProviderCode,
            txn.ProviderType,
            txn.Amount,
            txn.Currency,
            txn.Status,
            txn.SenderIdentifier,
            txn.ExternalReference,
            txn.ProofAttachmentUrl,
            txn.SubmissionNotes,
            txn.SubmittedAtUtc,
            txn.ReviewedByUserId,
            txn.ReviewedAtUtc,
            txn.ReviewNotes,
            txn.CreatedAtUtc);

        return Ok(dto);
    }

    [HttpGet("payments/whatsapp-inquiry")]
    [Authorize(Policy = "Tenant.OwnerOnly")]
    public async Task<ActionResult<WhatsAppInquiryDto>> GetWhatsAppInquiry(
        [FromQuery] string planCode,
        CancellationToken ct)
    {
        var tenantId = RequireTenantId();
        var inquiry = await _paymentService.GenerateWhatsAppInquiryUrlAsync(tenantId, planCode, ct);
        return Ok(inquiry);
    }
}

public record InitiatePaymentRequestDto(string MethodCode);

public record BillingInvoiceDto(
    Guid Id,
    string InvoiceNumber,
    decimal Amount,
    decimal TaxAmount,
    decimal TotalAmount,
    string Currency,
    string Status,
    DateTime BillingPeriodStartUtc,
    DateTime BillingPeriodEndUtc,
    DateTime DueDateUtc,
    DateTime? PaidAtUtc,
    string? PaymentMethod,
    string? InvoicePdfUrl,
    DateTime CreatedAtUtc);
