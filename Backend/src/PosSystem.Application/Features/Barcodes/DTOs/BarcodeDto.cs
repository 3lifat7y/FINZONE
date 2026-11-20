namespace PosSystem.Application.Features.Barcodes.DTOs;

/// <summary>
/// Data transfer object representing the active barcode assignment for a product.
/// </summary>
public record BarcodeDto(
    int ProductId,
    string BarcodeNumber,
    string BarcodeFormat,
    string BarcodeImageBase64,
    bool IsNewlyAssigned,
    string BarcodeSource = "Generated");
