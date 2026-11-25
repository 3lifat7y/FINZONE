namespace PosSystem.Application.Common.Interfaces;

public record ScaleBarcodeParseResult(
    bool IsScaleBarcode,
    string? Prefix = null,
    string? ProductCode = null,
    int? ProductId = null,
    decimal? WeightKg = null,
    string? RawBarcode = null);

/// <summary>
/// Parser for embedded-weight EAN-13 scale barcodes (prefixes 20-29 and 99).
/// Extracts 5-digit product PLU/ID and 5-digit weight in grams (converted to kilograms decimal(18,3)).
/// </summary>
public interface IScaleBarcodeParser
{
    ScaleBarcodeParseResult Parse(string? barcode);
}
