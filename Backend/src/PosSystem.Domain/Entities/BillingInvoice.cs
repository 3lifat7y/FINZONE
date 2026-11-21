using PosSystem.Domain.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Represents a commercial SaaS subscription billing charge for a tenant.
/// Completely segregated from cashier retail POS SalesInvoices.
/// </summary>
public class BillingInvoice : AuditableEntity<Guid>, IAggregateRoot
{
    public Guid TenantId { get; private set; }
    public Guid SubscriptionId { get; private set; }
    public string InvoiceNumber { get; private set; } = string.Empty;
    public decimal Amount { get; private set; }
    public decimal TaxAmount { get; private set; } = 0.00m;
    public decimal TotalAmount { get; private set; }
    public string Currency { get; private set; } = "EGP";
    public string Status { get; private set; } = BillingInvoiceStatus.Draft;
    public DateTime BillingPeriodStartUtc { get; private set; }
    public DateTime BillingPeriodEndUtc { get; private set; }
    public DateTime DueDateUtc { get; private set; }
    public DateTime? PaidAtUtc { get; private set; }
    public string? PaymentMethod { get; private set; }
    public string? InvoicePdfUrl { get; private set; }

    // Navigation
    public virtual TenantSubscription? Subscription { get; private set; }

    protected BillingInvoice() { }

    public BillingInvoice(
        Guid tenantId,
        Guid subscriptionId,
        string invoiceNumber,
        decimal amount,
        decimal taxAmount = 0.00m,
        string currency = "EGP",
        string status = BillingInvoiceStatus.Draft,
        DateTime? billingPeriodStartUtc = null,
        DateTime? billingPeriodEndUtc = null,
        DateTime? dueDateUtc = null)
    {
        if (tenantId == Guid.Empty)
            throw new BusinessRuleValidationException("TENANT_ID_REQUIRED", "TenantId is required.");
        if (subscriptionId == Guid.Empty)
            throw new BusinessRuleValidationException("SUBSCRIPTION_ID_REQUIRED", "SubscriptionId is required.");
        if (string.IsNullOrWhiteSpace(invoiceNumber))
            throw new BusinessRuleValidationException("INVOICE_NUMBER_REQUIRED", "InvoiceNumber is required.");
        if (amount < 0 || taxAmount < 0)
            throw new BusinessRuleValidationException("INVALID_INVOICE_AMOUNT", "Invoice amounts cannot be negative.");

        Id = Guid.NewGuid();
        TenantId = tenantId;
        SubscriptionId = subscriptionId;
        InvoiceNumber = invoiceNumber.Trim();
        Amount = amount;
        TaxAmount = taxAmount;
        TotalAmount = amount + taxAmount;
        Currency = currency.Trim().ToUpperInvariant();
        Status = status;
        BillingPeriodStartUtc = billingPeriodStartUtc ?? DateTime.UtcNow;
        BillingPeriodEndUtc = billingPeriodEndUtc ?? BillingPeriodStartUtc.AddMonths(1);
        DueDateUtc = dueDateUtc ?? DateTime.UtcNow;
    }

    public void MarkPendingReview()
    {
        Status = BillingInvoiceStatus.PendingReview;
    }

    public void MarkPaid(DateTime? paidAt = null, string? paymentMethod = null)
    {
        Status = BillingInvoiceStatus.Paid;
        PaidAtUtc = paidAt ?? DateTime.UtcNow;
        if (!string.IsNullOrWhiteSpace(paymentMethod))
        {
            PaymentMethod = paymentMethod.Trim();
        }
    }

    public void MarkFailed()
    {
        Status = BillingInvoiceStatus.Failed;
    }

    public void Void()
    {
        Status = BillingInvoiceStatus.Void;
    }

    public void SetPdfUrl(string pdfUrl)
    {
        InvoicePdfUrl = pdfUrl?.Trim();
    }
}
