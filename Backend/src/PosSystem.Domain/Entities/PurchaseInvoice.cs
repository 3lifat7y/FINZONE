using PosSystem.Domain.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Supplier purchase invoice entity with globally unique invoice number (Decision 05)
/// and reversible/cancellable lifecycle (Decisions 06 & 09 + Correction 3).
/// </summary>
public class PurchaseInvoice : AuditableEntity<int>, IAggregateRoot, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string InvoiceNumber { get; private set; } = string.Empty;
    public int SupplierId { get; private set; }
    public DateTime InvoiceDate { get; private set; }
    public decimal TotalAmount { get; private set; }
    public string Status { get; private set; } = PurchaseInvoiceStatus.Draft;
    public DateTime? ReceivedAtUtc { get; private set; }
    public int? ReceivedByUserId { get; private set; }
    public DateTime? CancelledAtUtc { get; private set; }
    public int? CancelledByUserId { get; private set; }
    public string? CancellationReason { get; private set; }

    // Navigation properties
    public virtual Supplier? Supplier { get; private set; }
    public virtual AppUser? CreatedByUser { get; private set; }
    public virtual AppUser? ReceivedByUser { get; private set; }
    public virtual AppUser? CancelledByUser { get; private set; }
    public virtual ICollection<PurchaseInvoiceItem> Items { get; private set; } = new List<PurchaseInvoiceItem>();

    // EF Core parameterless constructor
    protected PurchaseInvoice() { }

    public PurchaseInvoice(
        string invoiceNumber,
        int supplierId,
        DateTime invoiceDate)
    {
        SetInvoiceNumber(invoiceNumber);
        SetSupplier(supplierId);
        InvoiceDate = invoiceDate;
        Status = PurchaseInvoiceStatus.Draft;
        TotalAmount = 0m;
    }

    public void AddItem(
        int productId,
        string productNameSnapshot,
        decimal quantity,
        decimal actualPurchasePricePerUnit,
        int? productVariantId = null,
        string? batchNumber = null,
        DateTime? expiryDate = null,
        string? serialNumbersJson = null)
    {
        if (Status != PurchaseInvoiceStatus.Draft && Status != PurchaseInvoiceStatus.Received)
        {
            throw new BusinessRuleValidationException("INVALID_INVOICE_STATE", $"Cannot add items to invoice with status '{Status}'.");
        }

        var item = new PurchaseInvoiceItem(
            productId,
            productNameSnapshot,
            quantity,
            actualPurchasePricePerUnit,
            productVariantId,
            batchNumber,
            expiryDate,
            serialNumbersJson);
        Items.Add(item);
        RecalculateTotal();
    }

    public void ClearItems()
    {
        Items.Clear();
        TotalAmount = 0m;
    }

    public void ConfirmReceiving(DateTime receivedAtUtc, int? receivedByUserId = null)
    {
        if (Status != PurchaseInvoiceStatus.Draft)
        {
            throw new BusinessRuleValidationException("INVOICE_ALREADY_PROCESSED", $"Only Draft invoices can be received. Current status: '{Status}'.");
        }

        if (!Items.Any())
        {
            throw new BusinessRuleValidationException("EMPTY_INVOICE_ITEMS", "Cannot confirm receiving a purchase invoice with zero items.");
        }

        if (receivedByUserId.HasValue && receivedByUserId.Value <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_USER_ID", "User ID must be positive.");
        }

        Status = PurchaseInvoiceStatus.Received;
        ReceivedAtUtc = receivedAtUtc;
        ReceivedByUserId = receivedByUserId;
    }

    public void Cancel(int cancelledByUserId, string? reason, DateTime cancelledAtUtc)
    {
        if (Status != PurchaseInvoiceStatus.Received)
        {
            throw new BusinessRuleValidationException("INVOICE_NOT_CANCELLABLE", $"Only Received invoices can be cancelled. Current status: '{Status}'.");
        }

        if (cancelledByUserId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_USER_ID", "Admin user ID is required to cancel a received invoice.");
        }

        Status = PurchaseInvoiceStatus.Cancelled;
        CancelledByUserId = cancelledByUserId;
        CancellationReason = string.IsNullOrWhiteSpace(reason) ? null : reason.Trim();
        CancelledAtUtc = cancelledAtUtc;

        if (CancellationReason?.Length > 250)
        {
            throw new BusinessRuleValidationException("INVALID_REASON_LENGTH", "Cancellation reason cannot exceed 250 characters.");
        }
    }

    public void RecalculateTotal()
    {
        TotalAmount = Items.Sum(i => i.LineTotal);
    }

    public void UpdateHeader(int supplierId, DateTime invoiceDate)
    {
        SetSupplier(supplierId);
        InvoiceDate = invoiceDate;
    }

    public void UpdateDraft(string invoiceNumber, int supplierId, DateTime invoiceDate)
    {
        if (Status != PurchaseInvoiceStatus.Draft)
        {
            throw new BusinessRuleValidationException("INVALID_INVOICE_STATE", $"Cannot update invoice number for invoice with status '{Status}'. Only Draft invoices allow invoice number changes.");
        }

        SetInvoiceNumber(invoiceNumber);
        SetSupplier(supplierId);
        InvoiceDate = invoiceDate;
    }

    private void SetInvoiceNumber(string invoiceNumber)
    {
        if (string.IsNullOrWhiteSpace(invoiceNumber))
        {
            throw new BusinessRuleValidationException("INVOICE_NUMBER_REQUIRED", "Purchase invoice number is required.");
        }

        var trimmed = invoiceNumber.Trim();
        if (trimmed.Length < 2 || trimmed.Length > 100)
        {
            throw new BusinessRuleValidationException("INVALID_INVOICE_NUMBER_LENGTH", "Invoice number must be between 2 and 100 characters.");
        }

        InvoiceNumber = trimmed;
    }

    private void SetSupplier(int supplierId)
    {
        if (supplierId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_SUPPLIER_ID", "Valid supplier ID is required.");
        }

        SupplierId = supplierId;
    }
}
