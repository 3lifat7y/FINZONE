using PosSystem.Domain.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Sales return transaction entity representing returned products, inventory restoral,
/// and financial customer refunds for FINZONE POS.
/// </summary>
public class Return : AuditableEntity<int>, IAggregateRoot, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string ReturnNumber { get; private set; } = string.Empty;
    public int SalesInvoiceId { get; private set; }
    public int ProcessedByUserId { get; private set; }
    public DateTime ReturnDateUtc { get; private set; }
    public decimal TotalRefundAmount { get; private set; }
    public string RefundPaymentMethod { get; private set; } = PaymentMethod.Cash;
    public string? Reason { get; private set; }

    // Navigation properties
    public virtual SalesInvoice? SalesInvoice { get; private set; }
    public virtual AppUser? ProcessedByUser { get; private set; }
    public virtual ICollection<ReturnItem> Items { get; private set; } = new List<ReturnItem>();

    // EF Core parameterless constructor
    protected Return() { }

    public Return(
        string returnNumber,
        int salesInvoiceId,
        int processedByUserId,
        DateTime returnDateUtc,
        string refundPaymentMethod,
        string? reason = null)
    {
        SetReturnNumber(returnNumber);

        if (salesInvoiceId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_SALES_INVOICE_ID", "Valid sales invoice ID is required.");
        }

        if (processedByUserId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_USER_ID", "Valid processor user ID is required.");
        }

        if (string.IsNullOrWhiteSpace(refundPaymentMethod) || !PaymentMethod.All.Contains(refundPaymentMethod))
        {
            throw new BusinessRuleValidationException("UNSUPPORTED_REFUND_METHOD", $"Refund method '{refundPaymentMethod}' is not supported. Supported: Cash, ElectronicWallet.");
        }

        SalesInvoiceId = salesInvoiceId;
        ProcessedByUserId = processedByUserId;
        ReturnDateUtc = returnDateUtc;
        RefundPaymentMethod = refundPaymentMethod;
        Reason = reason?.Trim();
        TotalRefundAmount = 0m;
    }

    public void AddItem(
        int salesInvoiceItemId,
        int productId,
        string productNameSnapshot,
        decimal quantityReturned,
        decimal unitRefundPrice,
        int? productVariantId = null,
        string? serialNumber = null,
        string? disposition = null,
        bool restockToInventory = true)
    {
        var item = new ReturnItem(
            salesInvoiceItemId,
            productId,
            productNameSnapshot,
            quantityReturned,
            unitRefundPrice,
            productVariantId,
            serialNumber,
            disposition,
            restockToInventory);
        Items.Add(item);
        RecalculateTotal();
    }

    public void RecalculateTotal()
    {
        TotalRefundAmount = Items.Sum(i => i.LineTotalRefund);
    }

    private void SetReturnNumber(string returnNumber)
    {
        if (string.IsNullOrWhiteSpace(returnNumber))
        {
            throw new BusinessRuleValidationException("RETURN_NUMBER_REQUIRED", "Return number is required.");
        }

        ReturnNumber = returnNumber.Trim().ToUpperInvariant();
    }
}
