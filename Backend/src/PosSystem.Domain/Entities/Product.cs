using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Master catalog product entity representing merchandise in FINZONE POS.
/// Isolated commercial attributes and reference pricing without auto-stock or auto-barcode.
/// </summary>
public class Product : AuditableEntity<int>, IAggregateRoot, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string Name { get; private set; } = string.Empty;
    public int? CategoryId { get; private set; }
    public int? SupplierId { get; private set; }
    public decimal DefaultPurchasePrice { get; private set; }
    public decimal SellingPrice { get; private set; }
    public string? AttributesJson { get; private set; }
    public bool IsService { get; private set; } = false;

    // Navigation properties
    public virtual Category? Category { get; private set; }
    public virtual Supplier? Supplier { get; private set; }
    public virtual Barcode? Barcode { get; private set; }
    public virtual ICollection<InventoryItem> InventoryItems { get; private set; } = new List<InventoryItem>();
    public virtual ICollection<ProductVariant> Variants { get; private set; } = new List<ProductVariant>();
    public virtual ICollection<InventoryBatch> InventoryBatches { get; private set; } = new List<InventoryBatch>();
    public virtual ICollection<BarcodeReservation> BarcodeReservations { get; private set; } = new List<BarcodeReservation>();
    public virtual ICollection<BarcodeHistory> BarcodeHistories { get; private set; } = new List<BarcodeHistory>();
    public virtual ICollection<SalesInvoiceItem> SalesInvoiceItems { get; private set; } = new List<SalesInvoiceItem>();

    // EF Core parameterless constructor
    protected Product() { }

    public Product(
        string name,
        int? categoryId,
        int? supplierId,
        decimal defaultPurchasePrice,
        decimal sellingPrice,
        string? attributesJson = null,
        bool isService = false)
    {
        SetName(name);
        SetCategoryAndSupplier(categoryId, supplierId);
        SetPricing(defaultPurchasePrice, sellingPrice);
        SetAttributesJson(attributesJson);
        IsService = isService;
    }

    public void UpdateDetails(
        string name,
        int? categoryId,
        int? supplierId,
        decimal defaultPurchasePrice,
        decimal sellingPrice,
        string? attributesJson = null,
        bool? isService = null)
    {
        SetName(name);
        SetCategoryAndSupplier(categoryId, supplierId);
        SetPricing(defaultPurchasePrice, sellingPrice);
        SetAttributesJson(attributesJson);
        if (isService.HasValue)
        {
            IsService = isService.Value;
        }
    }

    public void SetIsService(bool isService)
    {
        IsService = isService;
    }

    public void SetAttributesJson(string? attributesJson)
    {
        if (attributesJson != null && attributesJson.Length > 2048)
        {
            throw new BusinessRuleValidationException("ATTRIBUTES_JSON_TOO_LONG", "Attributes JSON cannot exceed 2048 characters.");
        }

        AttributesJson = string.IsNullOrWhiteSpace(attributesJson) ? null : attributesJson.Trim();
    }

    private void SetName(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new BusinessRuleValidationException("PRODUCT_NAME_REQUIRED", "Product name is required.");
        }

        var trimmed = name.Trim();
        if (trimmed.Length < 2 || trimmed.Length > 200)
        {
            throw new BusinessRuleValidationException("INVALID_PRODUCT_NAME_LENGTH", "Product name must be between 2 and 200 characters.");
        }

        Name = trimmed;
    }

    private void SetCategoryAndSupplier(int? categoryId, int? supplierId)
    {
        if (categoryId.HasValue && categoryId.Value <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_CATEGORY_ID", "A valid category ID must be specified.");
        }

        if (supplierId.HasValue && supplierId.Value <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_SUPPLIER_ID", "A valid supplier ID must be specified.");
        }

        CategoryId = categoryId;
        SupplierId = supplierId;
    }

    private void SetPricing(decimal defaultPurchasePrice, decimal sellingPrice)
    {
        if (defaultPurchasePrice < 0)
        {
            throw new BusinessRuleValidationException("INVALID_PURCHASE_PRICE", "Default purchase price cannot be negative.");
        }

        if (sellingPrice < 0)
        {
            throw new BusinessRuleValidationException("INVALID_SELLING_PRICE", "Selling price cannot be negative.");
        }

        DefaultPurchasePrice = defaultPurchasePrice;
        SellingPrice = sellingPrice;
    }
}
