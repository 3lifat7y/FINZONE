using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Active 1-to-1 barcode associated with a catalog product in Younes Perfumes & Cosmetics.
/// Supports internally generated Code 128 sequences and external manufacturer symbologies (EAN-13, UPC-A, EAN-8).
/// </summary>
public class Barcode : BaseEntity<int>, IAggregateRoot, ITenantEntity
{
    public const string FormatCode128 = "CODE_128";
    public const string FormatEan13 = "EAN_13";
    public const string FormatUpcA = "UPC_A";
    public const string FormatEan8 = "EAN_8";

    public const string SourceGenerated = "Generated";
    public const string SourceManual = "Manual";

    public Guid TenantId { get; set; }
    public int ProductId { get; private set; }
    public string BarcodeNumber { get; private set; } = string.Empty;
    public string BarcodeFormat { get; private set; } = FormatCode128;
    public string Source { get; private set; } = SourceGenerated;
    public DateTime GeneratedAtUtc { get; private set; } = DateTime.UtcNow;
    public DateTime? LastModifiedAtUtc { get; private set; }

    // Navigation properties
    public virtual Product? Product { get; private set; }
    public virtual BarcodeReservation? Reservation { get; private set; }

    // EF Core parameterless constructor
    protected Barcode() { }

    public Barcode(
        int productId,
        string barcodeNumber,
        string barcodeFormat = FormatCode128,
        string source = SourceGenerated)
    {
        if (productId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_PRODUCT_ID", "Valid product ID is required.");
        }

        if (string.IsNullOrWhiteSpace(barcodeNumber))
        {
            throw new BusinessRuleValidationException("BARCODE_NUMBER_REQUIRED", "Barcode number is required.");
        }

        ProductId = productId;
        BarcodeNumber = barcodeNumber.Trim();
        BarcodeFormat = string.IsNullOrWhiteSpace(barcodeFormat) ? FormatCode128 : barcodeFormat.Trim();
        Source = string.IsNullOrWhiteSpace(source) ? SourceGenerated : source.Trim();
        GeneratedAtUtc = DateTime.UtcNow;
    }

    public void UpdateBarcodeNumber(string newBarcodeNumber, DateTime modifiedAtUtc)
    {
        UpdateBarcodeNumber(newBarcodeNumber, BarcodeFormat, Source, modifiedAtUtc);
    }

    public void UpdateBarcodeNumber(
        string newBarcodeNumber,
        string newFormat,
        string newSource,
        DateTime modifiedAtUtc)
    {
        if (string.IsNullOrWhiteSpace(newBarcodeNumber))
        {
            throw new BusinessRuleValidationException("BARCODE_NUMBER_REQUIRED", "Barcode number is required.");
        }

        BarcodeNumber = newBarcodeNumber.Trim();
        BarcodeFormat = string.IsNullOrWhiteSpace(newFormat) ? FormatCode128 : newFormat.Trim();
        Source = string.IsNullOrWhiteSpace(newSource) ? SourceGenerated : newSource.Trim();
        LastModifiedAtUtc = modifiedAtUtc;
    }
}
