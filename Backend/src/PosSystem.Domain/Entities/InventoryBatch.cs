using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Per-batch inventory lot tracking BatchNumber, ExpiryDate, and FEFO deduction balances
/// for Grocery (Sub-Phase 4.2) and Pharmacy (Sub-Phase 4.4).
/// </summary>
public class InventoryBatch : AuditableEntity<int>, IAggregateRoot, ITenantEntity
{
    public Guid TenantId { get; set; }
    public int ProductId { get; private set; }
    public string BatchNumber { get; private set; } = string.Empty;
    public DateTime? ExpiryDate { get; private set; }
    public decimal InitialQuantity { get; private set; }
    public decimal RemainingQuantity { get; private set; }
    public int PurchaseInvoiceId { get; private set; }
    public DateTime ReceivedAtUtc { get; private set; }

    public virtual Product? Product { get; private set; }
    public virtual PurchaseInvoice? PurchaseInvoice { get; private set; }

    protected InventoryBatch() { }

    public InventoryBatch(
        int productId,
        string batchNumber,
        DateTime? expiryDate,
        decimal initialQuantity,
        int purchaseInvoiceId,
        DateTime receivedAtUtc)
    {
        if (productId <= 0)
            throw new BusinessRuleValidationException("INVALID_PRODUCT_ID", "معرف الصنف غير صالح.");
        if (string.IsNullOrWhiteSpace(batchNumber))
            throw new BusinessRuleValidationException("BATCH_NUMBER_REQUIRED", "رقم التشغيلة (Batch Number) مطلوب.");
        if (initialQuantity <= 0m)
            throw new BusinessRuleValidationException("INVALID_BATCH_QUANTITY", "كمية التشغيلة يجب أن تكون أكبر من الصفر.");
        if (purchaseInvoiceId <= 0)
            throw new BusinessRuleValidationException("INVALID_PURCHASE_INVOICE_ID", "معرف فاتورة الشراء مطلوب للتشغيلة.");

        ProductId = productId;
        BatchNumber = batchNumber.Trim();
        ExpiryDate = expiryDate?.Date;
        InitialQuantity = initialQuantity;
        RemainingQuantity = initialQuantity;
        PurchaseInvoiceId = purchaseInvoiceId;
        ReceivedAtUtc = receivedAtUtc;
    }

    public decimal DeductUpTo(decimal requestedQuantity)
    {
        if (requestedQuantity <= 0m || RemainingQuantity <= 0m) return 0m;
        var taken = Math.Min(RemainingQuantity, requestedQuantity);
        RemainingQuantity -= taken;
        return taken;
    }

    public void Restore(decimal quantity)
    {
        if (quantity <= 0m) return;
        RemainingQuantity += quantity;
    }

    public void ReverseOnPurchaseCancel(decimal quantity)
    {
        if (quantity <= 0m) return;
        if (RemainingQuantity < quantity)
        {
            throw new BusinessRuleValidationException(
                "NEGATIVE_STOCK_PREVENTED",
                $"لا يمكن عكس التشغيلة '{BatchNumber}': المتاح بها ({RemainingQuantity}) أقل من الكمية المطلوبة ({quantity}).");
        }
        RemainingQuantity -= quantity;
    }
}
