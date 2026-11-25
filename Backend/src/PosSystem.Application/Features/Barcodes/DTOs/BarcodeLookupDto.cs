namespace PosSystem.Application.Features.Barcodes.DTOs;

/// <summary>
/// Data transfer object returned when scanning a barcode with a scanner.
/// </summary>
public record BarcodeLookupDto(
    int ProductId,
    string ProductName,
    int? CategoryId,
    string? CategoryName,
    int? SupplierId,
    string? SupplierName,
    decimal SellingPrice,
    decimal DefaultPurchasePrice,
    string BarcodeNumber,
    decimal ScannedQuantity = 1.000m,
    bool IsScaleBarcode = false,
    string? AttributesJson = null);
