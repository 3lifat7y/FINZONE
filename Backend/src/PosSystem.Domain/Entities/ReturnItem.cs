using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Line item snapshot of a returned product in a sales return transaction.
/// Restores available stock and references original sale line item.
/// </summary>
public class ReturnItem : BaseEntity<int>, ITenantEntity
{
    public Guid TenantId { get; set; }
    public int ReturnId { get; private set; }
    public int SalesInvoiceItemId { get; private set; }
    public int ProductId { get; private set; }
    public string ProductNameSnapshot { get; private set; } = string.Empty;
    public decimal QuantityReturned { get; private set; }
    public decimal UnitRefundPrice { get; private set; }
    public decimal LineTotalRefund { get; private set; }
    public int? ProductVariantId { get; private set; }
    public string? SerialNumber { get; private set; }
    public string Disposition { get; private set; } = PosSystem.Domain.Constants.ReturnDisposition.Restock;
    public bool RestockToInventory { get; private set; } = true;

    // Navigation properties
    public virtual Return? Return { get; private set; }
    public virtual SalesInvoiceItem? SalesInvoiceItem { get; private set; }
    public virtual Product? Product { get; private set; }
    public virtual ProductVariant? ProductVariant { get; private set; }

    // EF Core parameterless constructor
    protected ReturnItem() { }

    public ReturnItem(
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
        if (salesInvoiceItemId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_SALES_INVOICE_ITEM_ID", "Valid sales invoice item ID is required.");
        }

        if (productId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_PRODUCT_ID", "Valid product ID is required.");
        }

        if (string.IsNullOrWhiteSpace(productNameSnapshot))
        {
            throw new BusinessRuleValidationException("PRODUCT_NAME_SNAPSHOT_REQUIRED", "Product name snapshot is required.");
        }

        if (quantityReturned <= 0m)
        {
            throw new BusinessRuleValidationException("INVALID_RETURN_QUANTITY", "Return quantity must be greater than zero.");
        }

        if (unitRefundPrice < 0m)
        {
            throw new BusinessRuleValidationException("INVALID_REFUND_PRICE", "Unit refund price cannot be negative.");
        }

        var normalizedDisposition = string.IsNullOrWhiteSpace(disposition)
            ? PosSystem.Domain.Constants.ReturnDisposition.Restock
            : disposition.Trim();

        if (!PosSystem.Domain.Constants.ReturnDisposition.All.Contains(normalizedDisposition))
        {
            throw new BusinessRuleValidationException("INVALID_RETURN_DISPOSITION", $"حالة التصرف في المرتجع '{normalizedDisposition}' غير صالحة.");
        }

        SalesInvoiceItemId = salesInvoiceItemId;
        ProductId = productId;
        ProductNameSnapshot = productNameSnapshot.Trim();
        QuantityReturned = quantityReturned;
        UnitRefundPrice = unitRefundPrice;
        LineTotalRefund = Math.Round(quantityReturned * unitRefundPrice, 2, MidpointRounding.AwayFromZero);
        ProductVariantId = productVariantId;
        SerialNumber = string.IsNullOrWhiteSpace(serialNumber) ? null : serialNumber.Trim().ToUpperInvariant();
        Disposition = normalizedDisposition;
        RestockToInventory = restockToInventory;
    }
}
