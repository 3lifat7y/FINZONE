using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Historical record of superseded barcode numbers, permanently preserving replacement audit trails.
/// </summary>
public class BarcodeHistory : BaseEntity<int>, ITenantEntity
{
    public Guid TenantId { get; set; }
    public int ProductId { get; private set; }
    public string OldBarcodeNumber { get; private set; } = string.Empty;
    public string NewBarcodeNumber { get; private set; } = string.Empty;
    public string? Reason { get; private set; }
    public DateTime ReplacedAtUtc { get; private set; } = DateTime.UtcNow;
    public int ReplacedByUserId { get; private set; }

    // Navigation properties
    public virtual Product? Product { get; private set; }
    public virtual BarcodeReservation? OldReservation { get; private set; }
    public virtual AppUser? ReplacedByUser { get; private set; }

    // EF Core parameterless constructor
    protected BarcodeHistory() { }

    public BarcodeHistory(
        int productId,
        string oldBarcodeNumber,
        string newBarcodeNumber,
        int replacedByUserId,
        string? reason = null)
    {
        if (productId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_PRODUCT_ID", "Valid product ID is required.");
        }

        if (string.IsNullOrWhiteSpace(oldBarcodeNumber))
        {
            throw new BusinessRuleValidationException("BARCODE_NUMBER_REQUIRED", "Old barcode number is required.");
        }

        if (string.IsNullOrWhiteSpace(newBarcodeNumber))
        {
            throw new BusinessRuleValidationException("BARCODE_NUMBER_REQUIRED", "New barcode number is required.");
        }

        if (replacedByUserId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_USER_ID", "Valid user ID is required.");
        }

        ProductId = productId;
        OldBarcodeNumber = oldBarcodeNumber.Trim();
        NewBarcodeNumber = newBarcodeNumber.Trim();
        ReplacedByUserId = replacedByUserId;
        Reason = string.IsNullOrWhiteSpace(reason) ? null : reason.Trim();
        ReplacedAtUtc = DateTime.UtcNow;

        if (Reason?.Length > 250)
        {
            throw new BusinessRuleValidationException("INVALID_REASON_LENGTH", "Reason cannot exceed 250 characters.");
        }
    }
}
