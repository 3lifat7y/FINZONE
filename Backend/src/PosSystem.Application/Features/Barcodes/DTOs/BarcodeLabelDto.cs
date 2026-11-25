namespace PosSystem.Application.Features.Barcodes.DTOs;

/// <summary>
/// Printable barcode label payload strictly displaying the product's Selling Price (Decision 01),
/// Product Name, Barcode Image, and Barcode Number. Purchase Price and Supplier Name are excluded.
/// </summary>
public record BarcodeLabelDto(
    string ProductName,
    decimal SellingPrice,
    string BarcodeImageBase64,
    string BarcodeNumber,
    string BarcodeFormat = "CODE_128",
    string BarcodeSource = "Generated",
    string? AttributesJson = null);
