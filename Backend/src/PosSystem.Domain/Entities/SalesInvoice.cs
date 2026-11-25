using PosSystem.Domain.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Sales invoice entity representing sales checkout and draft sessions for FINZONE POS.
/// Supports server-side draft persistence (Decision 04), zero sales tax, multi-tender initial and subsequent payments,
/// and automatic customer outstanding balance integration (superseding DEC-08).
/// </summary>
public class SalesInvoice : AuditableEntity<int>, IAggregateRoot, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string InvoiceNumber { get; private set; } = string.Empty;
    public int? CustomerId { get; private set; }
    public int CashierUserId { get; private set; }
    public DateTime InvoiceDate { get; private set; }
    public decimal TotalAmount { get; private set; }
    public decimal PaidAmount { get; private set; }
    public decimal RemainingAmount { get; private set; }
    public string Status { get; private set; } = SalesInvoiceStatus.Draft;
    public string PaymentStatus { get; private set; } = SalesInvoicePaymentStatus.Unpaid;
    public DateTime? CompletedAtUtc { get; private set; }
    public int? CompletedByUserId { get; private set; }
    public string? OrderType { get; private set; }
    public string? Notes { get; private set; }

    // Navigation properties
    public virtual Customer? Customer { get; private set; }
    public virtual AppUser? CashierUser { get; private set; }
    public virtual AppUser? CreatedByUser { get; private set; }
    public virtual AppUser? CompletedByUser { get; private set; }
    public virtual ICollection<SalesInvoiceItem> Items { get; private set; } = new List<SalesInvoiceItem>();
    public virtual ICollection<SalePayment> Payments { get; private set; } = new List<SalePayment>();

    // EF Core parameterless constructor
    protected SalesInvoice() { }

    public SalesInvoice(
        string invoiceNumber,
        int cashierUserId,
        DateTime invoiceDate,
        int? customerId = null,
        string? orderType = null,
        string? notes = null)
    {
        SetInvoiceNumber(invoiceNumber);
        if (cashierUserId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_CASHIER_ID", "Valid cashier user ID is required.");
        }

        CashierUserId = cashierUserId;
        InvoiceDate = invoiceDate;
        CustomerId = customerId;
        OrderType = orderType;
        Notes = notes;
        Status = SalesInvoiceStatus.Draft;
        PaymentStatus = SalesInvoicePaymentStatus.Unpaid;
        TotalAmount = 0m;
        PaidAmount = 0m;
        RemainingAmount = 0m;
    }

    public void SetCustomer(int? customerId)
    {
        if (Status == SalesInvoiceStatus.Completed)
        {
            throw new BusinessRuleValidationException("INVOICE_ALREADY_COMPLETED", "Cannot modify customer on a completed invoice.");
        }

        CustomerId = customerId;
    }

    public void SetOrderType(string? orderType)
    {
        if (Status == SalesInvoiceStatus.Completed)
        {
            throw new BusinessRuleValidationException("INVOICE_ALREADY_COMPLETED", "Cannot modify order type on a completed invoice.");
        }

        OrderType = orderType;
    }

    public void SetNotes(string? notes)
    {
        if (Status == SalesInvoiceStatus.Completed)
        {
            throw new BusinessRuleValidationException("INVOICE_ALREADY_COMPLETED", "Cannot modify notes on a completed invoice.");
        }

        Notes = notes;
    }

    public void AddItem(
        int productId,
        string productNameSnapshot,
        decimal quantitySold,
        decimal sellingPricePerUnit,
        decimal? unitPurchaseCost = null,
        string? attributesJson = null,
        int? productVariantId = null,
        string? serialNumber = null,
        string? batchNumber = null,
        decimal? unitRate = null)
    {
        if (Status == SalesInvoiceStatus.Completed)
        {
            throw new BusinessRuleValidationException("INVOICE_ALREADY_COMPLETED", "Cannot add items to a completed invoice.");
        }

        var item = new SalesInvoiceItem(
            productId,
            productNameSnapshot,
            quantitySold,
            sellingPricePerUnit,
            unitPurchaseCost,
            attributesJson,
            productVariantId,
            serialNumber,
            batchNumber,
            unitRate);
        Items.Add(item);
        RecalculateTotals();
    }

    public void ClearItems()
    {
        if (Status == SalesInvoiceStatus.Completed)
        {
            throw new BusinessRuleValidationException("INVOICE_ALREADY_COMPLETED", "Cannot clear items on a completed invoice.");
        }

        Items.Clear();
        RecalculateTotals();
    }

    public void Complete(DateTime completedAtUtc, int? completedByUserId = null)
    {
        if (Status == SalesInvoiceStatus.Completed)
        {
            throw new BusinessRuleValidationException("INVOICE_ALREADY_COMPLETED", "Invoice is already completed.");
        }

        if (!Items.Any())
        {
            throw new BusinessRuleValidationException("CANNOT_COMPLETE_EMPTY_INVOICE", "Cannot complete a sales invoice without line items.");
        }

        Status = SalesInvoiceStatus.Completed;
        CompletedAtUtc = completedAtUtc;
        CompletedByUserId = completedByUserId;
        RecalculateTotals();
    }

    public void Cancel(int cancelledByUserId, string? reason, DateTime cancelledAtUtc)
    {
        if (Status != SalesInvoiceStatus.Completed)
        {
            throw new BusinessRuleValidationException("CANNOT_CANCEL_NON_COMPLETED_INVOICE", "Only completed sales invoices can be cancelled.");
        }

        Status = SalesInvoiceStatus.Cancelled;
    }

    public SalePayment AddPayment(
        decimal amount,
        string paymentMethod,
        int collectedByUserId,
        DateTime paymentDateTimeUtc)
    {
        if (Status != SalesInvoiceStatus.Completed)
        {
            throw new BusinessRuleValidationException("CANNOT_PAY_DRAFT_INVOICE", "Cannot add payment to a draft invoice; complete the sale first.");
        }

        if (PaymentStatus == SalesInvoicePaymentStatus.Paid || RemainingAmount == 0)
        {
            throw new BusinessRuleValidationException("INVOICE_ALREADY_PAID", "Invoice is already fully paid.");
        }

        if (amount <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_PAYMENT_AMOUNT", "Payment amount must be greater than zero.");
        }

        if (amount > RemainingAmount)
        {
            throw new BusinessRuleValidationException("OVERPAYMENT_NOT_ALLOWED", "Payment amount exceeds remaining balance.");
        }

        var payment = new SalePayment(Id, amount, paymentMethod, collectedByUserId, paymentDateTimeUtc);
        Payments.Add(payment);

        PaidAmount += amount;
        RemainingAmount = TotalAmount - PaidAmount;

        if (RemainingAmount == 0)
        {
            PaymentStatus = SalesInvoicePaymentStatus.Paid;
        }
        else
        {
            PaymentStatus = SalesInvoicePaymentStatus.PartiallyPaid;
        }

        return payment;
    }

    public void ApplyReturnRefund(decimal balanceReduction)
    {
        if (balanceReduction < 0)
        {
            throw new BusinessRuleValidationException("INVALID_REFUND_AMOUNT", "Balance reduction cannot be negative.");
        }

        RemainingAmount = Math.Max(0, RemainingAmount - balanceReduction);

        if (RemainingAmount == 0)
        {
            PaymentStatus = SalesInvoicePaymentStatus.Paid;
        }
        else if (PaidAmount > 0)
        {
            PaymentStatus = SalesInvoicePaymentStatus.PartiallyPaid;
        }
        else
        {
            PaymentStatus = SalesInvoicePaymentStatus.Unpaid;
        }
    }

    public void RecalculateTotals()
    {
        // Zero tax: Total is pure sum of line totals (Decision 01 & No Tax Rule)
        TotalAmount = Items.Sum(i => i.LineTotal);
        RemainingAmount = Math.Max(0, TotalAmount - PaidAmount);

        if (PaidAmount == 0)
        {
            PaymentStatus = SalesInvoicePaymentStatus.Unpaid;
        }
        else if (RemainingAmount == 0)
        {
            PaymentStatus = SalesInvoicePaymentStatus.Paid;
        }
        else
        {
            PaymentStatus = SalesInvoicePaymentStatus.PartiallyPaid;
        }
    }

    private void SetInvoiceNumber(string invoiceNumber)
    {
        if (string.IsNullOrWhiteSpace(invoiceNumber))
        {
            throw new BusinessRuleValidationException("INVOICE_NUMBER_REQUIRED", "Sales invoice number is required.");
        }

        InvoiceNumber = invoiceNumber.Trim().ToUpperInvariant();
    }
}
