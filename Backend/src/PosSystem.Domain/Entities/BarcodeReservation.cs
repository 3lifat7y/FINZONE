using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Unified master reservation registry permanently locking every assigned barcode number against reassignment.
/// </summary>
public class BarcodeReservation : ITenantEntity
{
    public const string StatusActive = "Active";
    public const string StatusHistorical = "Historical";
    public const string StatusReleased = "Released";

    public Guid TenantId { get; set; }
    public string BarcodeNumber { get; private set; } = string.Empty;
    public int ProductId { get; private set; }
    public string Status { get; private set; } = StatusActive;
    public DateTime ReservedAtUtc { get; private set; } = DateTime.UtcNow;
    public int CreatedByUserId { get; private set; }

    // Navigation properties
    public virtual Product? Product { get; private set; }
    public virtual AppUser? CreatedByUser { get; private set; }
    public virtual Barcode? Barcode { get; private set; }

    // EF Core parameterless constructor
    protected BarcodeReservation() { }

    public BarcodeReservation(string barcodeNumber, int productId, int createdByUserId, string status = StatusActive)
    {
        if (string.IsNullOrWhiteSpace(barcodeNumber))
        {
            throw new BusinessRuleValidationException("BARCODE_NUMBER_REQUIRED", "Barcode number is required for reservation.");
        }

        if (productId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_PRODUCT_ID", "Valid product ID is required for barcode reservation.");
        }

        if (createdByUserId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_USER_ID", "Valid user ID is required for barcode reservation.");
        }

        BarcodeNumber = barcodeNumber.Trim();
        ProductId = productId;
        CreatedByUserId = createdByUserId;
        Status = status;
        ReservedAtUtc = DateTime.UtcNow;
    }

    public void MarkAsHistorical()
    {
        Status = StatusHistorical;
    }

    public void Release()
    {
        Status = StatusReleased;
    }

    public void ReassignToProduct(int productId, int createdByUserId)
    {
        if (productId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_PRODUCT_ID", "Valid product ID is required for barcode reservation.");
        }

        if (createdByUserId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_USER_ID", "Valid user ID is required for barcode reservation.");
        }

        ProductId = productId;
        CreatedByUserId = createdByUserId;
        Status = StatusActive;
        ReservedAtUtc = DateTime.UtcNow;
    }
}
