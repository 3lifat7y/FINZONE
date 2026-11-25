using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Apparel & Fashion variant matrix entity tracking SKU stock per Size/Color combination (Sub-Phase 4.3).
/// </summary>
public class ProductVariant : AuditableEntity<int>, IAggregateRoot, ITenantEntity
{
    public Guid TenantId { get; set; }
    public int ProductId { get; private set; }
    public string Size { get; private set; } = string.Empty;
    public string Color { get; private set; } = string.Empty;
    public string? ColorHex { get; private set; }
    public string VariantSku { get; private set; } = string.Empty;
    public decimal? PriceOverride { get; private set; }
    public int? BarcodeId { get; private set; }
    public bool IsActive { get; private set; } = true;

    public virtual Product? Product { get; private set; }
    public virtual Barcode? Barcode { get; private set; }

    protected ProductVariant() { }

    public ProductVariant(
        int productId,
        string size,
        string color,
        string variantSku,
        string? colorHex = null,
        decimal? priceOverride = null,
        int? barcodeId = null,
        bool isActive = true)
    {
        if (productId <= 0)
            throw new BusinessRuleValidationException("INVALID_PRODUCT_ID", "معرف الموديل غير صالح.");

        ProductId = productId;
        UpdateDetails(size, color, variantSku, colorHex, priceOverride, barcodeId, isActive);
    }

    public void UpdateDetails(
        string size,
        string color,
        string variantSku,
        string? colorHex = null,
        decimal? priceOverride = null,
        int? barcodeId = null,
        bool isActive = true)
    {
        if (string.IsNullOrWhiteSpace(size))
            throw new BusinessRuleValidationException("VARIANT_SIZE_REQUIRED", "المقاس مطلوب للمتغير.");
        if (string.IsNullOrWhiteSpace(color))
            throw new BusinessRuleValidationException("VARIANT_COLOR_REQUIRED", "اللون مطلوب للمتغير.");
        if (string.IsNullOrWhiteSpace(variantSku))
            throw new BusinessRuleValidationException("VARIANT_SKU_REQUIRED", "كود SKU الفرعي مطلوب للمتغير.");
        if (priceOverride.HasValue && priceOverride.Value < 0m)
            throw new BusinessRuleValidationException("INVALID_PRICE_OVERRIDE", "سعر المتغير لا يمكن أن يكون سالباً.");

        Size = size.Trim();
        Color = color.Trim();
        ColorHex = string.IsNullOrWhiteSpace(colorHex) ? null : colorHex.Trim();
        VariantSku = variantSku.Trim().ToUpperInvariant();
        PriceOverride = priceOverride;
        BarcodeId = barcodeId;
        IsActive = isActive;
    }
}
