using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Individual line item recorded in a supplier purchase invoice with frozen actual purchase cost.
/// </summary>
public class PurchaseInvoiceItem : BaseEntity<int>, ITenantEntity
{
    public Guid TenantId { get; set; }
    public int PurchaseInvoiceId { get; private set; }
    public int ProductId { get; private set; }
    public string ProductNameSnapshot { get; private set; } = string.Empty;
    public decimal Quantity { get; private set; }
    public decimal ActualPurchasePricePerUnit { get; private set; }
    public decimal LineTotal { get; private set; }
    public int? ProductVariantId { get; private set; }
    public string? BatchNumber { get; private set; }
    public DateTime? ExpiryDate { get; private set; }
    public string? SerialNumbersJson { get; private set; }

    // Navigation properties
    public virtual PurchaseInvoice? PurchaseInvoice { get; private set; }
    public virtual Product? Product { get; private set; }
    public virtual ProductVariant? ProductVariant { get; private set; }

    // EF Core parameterless constructor
    protected PurchaseInvoiceItem() { }

    public PurchaseInvoiceItem(
        int productId,
        string productNameSnapshot,
        decimal quantity,
        decimal actualPurchasePricePerUnit,
        int? productVariantId = null,
        string? batchNumber = null,
        DateTime? expiryDate = null,
        string? serialNumbersJson = null)
    {
        if (productId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_PRODUCT_ID", "Valid product ID is required.");
        }

        if (string.IsNullOrWhiteSpace(productNameSnapshot))
        {
            throw new BusinessRuleValidationException("PRODUCT_NAME_SNAPSHOT_REQUIRED", "Product name snapshot is required.");
        }

        if (quantity <= 0m)
        {
            throw new BusinessRuleValidationException("INVALID_QUANTITY", "Purchase item quantity must be greater than zero.");
        }

        if (actualPurchasePricePerUnit < 0m)
        {
            throw new BusinessRuleValidationException("INVALID_PURCHASE_PRICE", "Actual purchase price per unit cannot be negative.");
        }

        ProductId = productId;
        ProductNameSnapshot = productNameSnapshot.Trim();
        Quantity = quantity;
        ActualPurchasePricePerUnit = actualPurchasePricePerUnit;
        LineTotal = Math.Round(quantity * actualPurchasePricePerUnit, 2, MidpointRounding.AwayFromZero);
        ProductVariantId = productVariantId;
        BatchNumber = string.IsNullOrWhiteSpace(batchNumber) ? null : batchNumber.Trim();
        ExpiryDate = expiryDate?.Date;
        SerialNumbersJson = string.IsNullOrWhiteSpace(serialNumbersJson) ? null : serialNumbersJson.Trim();
    }

    public void UpdateLine(decimal quantity, decimal actualPurchasePricePerUnit)
    {
        if (quantity <= 0m)
        {
            throw new BusinessRuleValidationException("INVALID_QUANTITY", "Purchase item quantity must be greater than zero.");
        }

        if (actualPurchasePricePerUnit < 0m)
        {
            throw new BusinessRuleValidationException("INVALID_PURCHASE_PRICE", "Actual purchase price per unit cannot be negative.");
        }

        Quantity = quantity;
        ActualPurchasePricePerUnit = actualPurchasePricePerUnit;
        LineTotal = Math.Round(quantity * actualPurchasePricePerUnit, 2, MidpointRounding.AwayFromZero);
    }
}
