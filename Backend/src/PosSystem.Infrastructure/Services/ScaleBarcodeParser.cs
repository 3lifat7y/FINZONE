using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// EAN-13 Scale Barcode Parser.
/// Standard structure:
/// - Digits 0..1 (2 chars): In-store prefix (20-29, 99)
/// - Digits 2..6 (5 chars): Product PLU / internal code
/// - Digits 7..11 (5 chars): Weight in grams (e.g. 01250 = 1.250 kg)
/// - Digit 12 (1 char): EAN-13 Check Digit
/// </summary>
public class ScaleBarcodeParser : IScaleBarcodeParser
{
    private static readonly HashSet<string> ValidPrefixes = new(StringComparer.Ordinal)
    {
        "20", "21", "22", "23", "24", "25", "26", "27", "28", "29", "99"
    };

    public ScaleBarcodeParseResult Parse(string? barcode)
    {
        if (string.IsNullOrWhiteSpace(barcode))
        {
            return new ScaleBarcodeParseResult(false);
        }

        var trimmed = barcode.Trim();

        if (trimmed.Length != 13 || !trimmed.All(char.IsDigit))
        {
            return new ScaleBarcodeParseResult(false, RawBarcode: trimmed);
        }

        var prefix = trimmed[..2];
        if (!ValidPrefixes.Contains(prefix))
        {
            return new ScaleBarcodeParseResult(false, Prefix: prefix, RawBarcode: trimmed);
        }

        // Validate EAN-13 check digit
        if (!IsValidEan13CheckDigit(trimmed))
        {
            return new ScaleBarcodeParseResult(false, Prefix: prefix, RawBarcode: trimmed);
        }

        var productCode = trimmed.Substring(2, 5);
        int? productId = int.TryParse(productCode, out var parsedId) && parsedId > 0 ? parsedId : null;

        var weightStr = trimmed.Substring(7, 5);
        if (!int.TryParse(weightStr, out var grams) || grams <= 0)
        {
            return new ScaleBarcodeParseResult(false, Prefix: prefix, ProductCode: productCode, ProductId: productId, RawBarcode: trimmed);
        }

        var weightKg = Math.Round(grams / 1000m, 3, MidpointRounding.AwayFromZero);

        return new ScaleBarcodeParseResult(
            IsScaleBarcode: true,
            Prefix: prefix,
            ProductCode: productCode,
            ProductId: productId,
            WeightKg: weightKg,
            RawBarcode: trimmed);
    }

    private static bool IsValidEan13CheckDigit(string barcode)
    {
        int sum = 0;
        for (int i = 0; i < 12; i++)
        {
            int digit = barcode[i] - '0';
            sum += (i % 2 == 0) ? digit : digit * 3;
        }

        int calculatedCheckDigit = (10 - (sum % 10)) % 10;
        int actualCheckDigit = barcode[12] - '0';

        return calculatedCheckDigit == actualCheckDigit;
    }
}
