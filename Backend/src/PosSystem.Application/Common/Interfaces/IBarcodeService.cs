namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Service generating linear barcode PNG images (Code 128, EAN-13, UPC-A, EAN-8).
/// </summary>
public interface IBarcodeService
{
    string GenerateCode128PngBase64(string barcodeNumber, int width = 360, int height = 90);
    string GenerateBarcodeImagePngBase64(string barcodeNumber, string? format = null, int width = 360, int height = 90);
    string DetectSymbology(string barcodeNumber);
}
