using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Immutable line item snapshot representing a sold product in a sales invoice.
/// No tax is applied to line totals.
/// </summary>
public class SalesInvoiceItem : BaseEntity<int>, ITenantEntity
{
    public Guid TenantId { get; set; }
    public int SalesInvoiceId { get; private set; }
    public int ProductId { get; private set; }
    public string ProductNameSnapshot { get; private set; } = string.Empty;
    public decimal QuantitySold { get; private set; }
    public decimal SellingPricePerUnit { get; private set; }
    public decimal LineTotal { get; private set; }
    public decimal? UnitPurchaseCost { get; private set; }
    public string? AttributesJson { get; private set; }
    public int? ProductVariantId { get; private set; }
    public string? SerialNumber { get; private set; }
    public string? BatchNumber { get; private set; }
    public decimal? UnitRate { get; private set; }

    // Navigation properties
    public virtual SalesInvoice? SalesInvoice { get; private set; }
    public virtual Product? Product { get; private set; }
    public virtual ProductVariant? ProductVariant { get; private set; }

    // EF Core parameterless constructor
    protected SalesInvoiceItem() { }

    public SalesInvoiceItem(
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
        if (productId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_PRODUCT_ID", "Valid product ID is required.");
        }

        if (string.IsNullOrWhiteSpace(productNameSnapshot))
        {
            throw new BusinessRuleValidationException("PRODUCT_NAME_SNAPSHOT_REQUIRED", "Product name snapshot is required.");
        }

        if (quantitySold <= 0m)
        {
            throw new BusinessRuleValidationException("INVALID_QUANTITY", "Quantity sold must be greater than zero.");
        }

        if (sellingPricePerUnit < 0m)
        {
            throw new BusinessRuleValidationException("INVALID_SELLING_PRICE", "Selling price cannot be negative.");
        }

        if (unitPurchaseCost.HasValue && unitPurchaseCost.Value < 0m)
        {
            throw new BusinessRuleValidationException("INVALID_PURCHASE_COST", "Unit purchase cost cannot be negative.");
        }

        if (attributesJson != null && attributesJson.Length > 2048)
        {
            throw new BusinessRuleValidationException("ATTRIBUTES_JSON_TOO_LONG", "AttributesJson must not exceed 2,048 characters.");
        }

        ProductId = productId;
        ProductNameSnapshot = productNameSnapshot.Trim();
        QuantitySold = quantitySold;
        SellingPricePerUnit = sellingPricePerUnit;
        LineTotal = Math.Round(quantitySold * sellingPricePerUnit, 2, MidpointRounding.AwayFromZero);
        UnitPurchaseCost = unitPurchaseCost;
        AttributesJson = attributesJson;
        ProductVariantId = productVariantId;
        SerialNumber = string.IsNullOrWhiteSpace(serialNumber) ? null : serialNumber.Trim().ToUpperInvariant();
        BatchNumber = string.IsNullOrWhiteSpace(batchNumber) ? null : batchNumber.Trim();
        UnitRate = unitRate;
    }

    public void SetBatchNumber(string? batchNumber)
    {
        BatchNumber = string.IsNullOrWhiteSpace(batchNumber) ? null : batchNumber.Trim();
    }

    public void SetUnitPurchaseCost(decimal? unitPurchaseCost)
    {
        if (unitPurchaseCost.HasValue && unitPurchaseCost.Value < 0)
        {
            throw new BusinessRuleValidationException("INVALID_PURCHASE_COST", "Unit purchase cost cannot be negative.");
        }

        UnitPurchaseCost = unitPurchaseCost;
    }
}
