using PosSystem.Domain.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Individual serialized hardware unit tracking SerialNumber/IMEI lifecycle and warranty (Sub-Phase 4.5).
/// </summary>
public class InventorySerialUnit : AuditableEntity<int>, IAggregateRoot, ITenantEntity
{
    public Guid TenantId { get; set; }
    public int ProductId { get; private set; }
    public string SerialNumber { get; private set; } = string.Empty;
    public string? Imei { get; private set; }
    public string Status { get; private set; } = SerialUnitStatus.InStock;
    public int? PurchaseInvoiceId { get; private set; }
    public int? SalesInvoiceId { get; private set; }
    public int? CustomerId { get; private set; }
    public DateTime? WarrantyStartUtc { get; private set; }
    public DateTime? WarrantyExpiryUtc { get; private set; }
    public string? Notes { get; private set; }

    public virtual Product? Product { get; private set; }
    public virtual PurchaseInvoice? PurchaseInvoice { get; private set; }
    public virtual SalesInvoice? SalesInvoice { get; private set; }
    public virtual Customer? Customer { get; private set; }

    protected InventorySerialUnit() { }

    public InventorySerialUnit(
        int productId,
        string serialNumber,
        string? imei = null,
        int? purchaseInvoiceId = null,
        string? notes = null)
    {
        if (productId <= 0)
            throw new BusinessRuleValidationException("INVALID_PRODUCT_ID", "معرف الجهاز مطلوب.");
        if (string.IsNullOrWhiteSpace(serialNumber))
            throw new BusinessRuleValidationException("SERIAL_NUMBER_REQUIRED", "رقم السيريال (Serial Number) مطلوب.");

        ProductId = productId;
        SerialNumber = serialNumber.Trim().ToUpperInvariant();
        Imei = string.IsNullOrWhiteSpace(imei) ? null : imei.Trim().ToUpperInvariant();
        PurchaseInvoiceId = purchaseInvoiceId;
        Notes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim();
        Status = SerialUnitStatus.InStock;
    }

    public void MarkSold(int salesInvoiceId, int? customerId, DateTime soldAtUtc, int warrantyMonths)
    {
        if (Status != SerialUnitStatus.InStock && Status != SerialUnitStatus.Returned)
        {
            throw new BusinessRuleValidationException(
                "SERIAL_NOT_AVAILABLE",
                $"السيريال '{SerialNumber}' غير متاح للبيع (الحالة الحالية: {Status}).");
        }

        SalesInvoiceId = salesInvoiceId;
        CustomerId = customerId;
        Status = SerialUnitStatus.Sold;
        WarrantyStartUtc = soldAtUtc;
        WarrantyExpiryUtc = warrantyMonths > 0 ? soldAtUtc.AddMonths(warrantyMonths) : null;
    }

    public void MarkReturned(string targetStatus, string? notes = null)
    {
        if (targetStatus != SerialUnitStatus.InStock &&
            targetStatus != SerialUnitStatus.Returned &&
            targetStatus != SerialUnitStatus.Defective)
        {
            throw new BusinessRuleValidationException("INVALID_SERIAL_RETURN_STATUS", $"حالة الإرجاع '{targetStatus}' غير صالحة للسيريال.");
        }

        Status = targetStatus;
        if (targetStatus == SerialUnitStatus.InStock)
        {
            SalesInvoiceId = null;
            CustomerId = null;
            WarrantyStartUtc = null;
            WarrantyExpiryUtc = null;
        }
        if (!string.IsNullOrWhiteSpace(notes))
        {
            Notes = notes.Trim();
        }
    }
}
