using System.Buffers.Binary;
using System.IO.Compression;
using PosSystem.Application.Common.Interfaces;
using ZXing;
using ZXing.Common;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// Barcode generation service rendering standard linear 1D PNG images (Code 128, EAN-13, UPC-A, EAN-8).
/// </summary>
public class BarcodeService : IBarcodeService
{
    public string GenerateCode128PngBase64(string barcodeNumber, int width = 360, int height = 90)
    {
        return GenerateBarcodeImagePngBase64(barcodeNumber, "CODE_128", width, height);
    }

    public string DetectSymbology(string barcodeNumber)
    {
        if (string.IsNullOrWhiteSpace(barcodeNumber))
        {
            return "CODE_128";
        }

        var code = barcodeNumber.Trim();
        if (code.All(char.IsDigit))
        {
            if (code.Length == 13 && IsValidEan13Checksum(code)) return "EAN_13";
            if (code.Length == 12 && IsValidUpcAChecksum(code)) return "UPC_A";
            if (code.Length == 8 && IsValidEan8Checksum(code)) return "EAN_8";
        }

        return "CODE_128";
    }

    public string GenerateBarcodeImagePngBase64(string barcodeNumber, string? format = null, int width = 360, int height = 90)
    {
        var targetFormat = string.IsNullOrWhiteSpace(format) ? DetectSymbology(barcodeNumber) : format.Trim();

        try
        {
            var zxingFormat = targetFormat.ToUpperInvariant() switch
            {
                "EAN_13" or "EAN13" => BarcodeFormat.EAN_13,
                "UPC_A" or "UPCA" => BarcodeFormat.UPC_A,
                "EAN_8" or "EAN8" => BarcodeFormat.EAN_8,
                _ => BarcodeFormat.CODE_128
            };

            return RenderBarcode(barcodeNumber, zxingFormat, width, height);
        }
        catch
        {
            // Resilient fallback to Code 128 if format-specific encoding throws
            return RenderBarcode(barcodeNumber, BarcodeFormat.CODE_128, width, height);
        }
    }

    private string RenderBarcode(string barcodeNumber, BarcodeFormat format, int width, int height)
    {
        var writer = new BarcodeWriterPixelData
        {
            Format = format,
            Options = new EncodingOptions
            {
                Width = width,
                Height = height,
                Margin = 5
            }
        };

        var pixelData = writer.Write(barcodeNumber.Trim());
        var pngBytes = EncodeRgbaToPng(pixelData.Width, pixelData.Height, pixelData.Pixels);
        return "data:image/png;base64," + Convert.ToBase64String(pngBytes);
    }

    private static bool IsValidEan13Checksum(string code)
    {
        if (code.Length != 13 || !code.All(char.IsDigit)) return false;
        int sum = 0;
        for (int i = 0; i < 12; i++)
        {
            int digit = code[i] - '0';
            sum += (i % 2 == 0) ? digit : digit * 3;
        }
        int checksum = (10 - (sum % 10)) % 10;
        return checksum == (code[12] - '0');
    }

    private static bool IsValidUpcAChecksum(string code)
    {
        if (code.Length != 12 || !code.All(char.IsDigit)) return false;
        int sum = 0;
        for (int i = 0; i < 11; i++)
        {
            int digit = code[i] - '0';
            sum += (i % 2 == 0) ? digit * 3 : digit;
        }
        int checksum = (10 - (sum % 10)) % 10;
        return checksum == (code[11] - '0');
    }

    private static bool IsValidEan8Checksum(string code)
    {
        if (code.Length != 8 || !code.All(char.IsDigit)) return false;
        int sum = 0;
        for (int i = 0; i < 7; i++)
        {
            int digit = code[i] - '0';
            sum += (i % 2 == 0) ? digit * 3 : digit;
        }
        int checksum = (10 - (sum % 10)) % 10;
        return checksum == (code[7] - '0');
    }

    private static byte[] EncodeRgbaToPng(int width, int height, byte[] rgbaPixels)
    {
        using var ms = new MemoryStream();
        // PNG 8-byte signature
        ms.Write(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 });

        // IHDR Chunk
        var ihdr = new byte[13];
        BinaryPrimitives.WriteInt32BigEndian(ihdr.AsSpan(0, 4), width);
        BinaryPrimitives.WriteInt32BigEndian(ihdr.AsSpan(4, 4), height);
        ihdr[8] = 8; // Bit depth: 8
        ihdr[9] = 6; // Color type: 6 (RGBA)
        ihdr[10] = 0; // Compression: Deflate
        ihdr[11] = 0; // Filter: Standard
        ihdr[12] = 0; // Interlace: None
        WriteChunk(ms, "IHDR", ihdr);

        // IDAT Chunk
        using var uncompressed = new MemoryStream();
        int rowBytes = width * 4;
        for (int y = 0; y < height; y++)
        {
            uncompressed.WriteByte(0); // Filter byte: None
            uncompressed.Write(rgbaPixels, y * rowBytes, rowBytes);
        }

        using var compressed = new MemoryStream();
        using (var zlib = new ZLibStream(compressed, CompressionLevel.Fastest, leaveOpen: true))
        {
            zlib.Write(uncompressed.ToArray());
        }
        WriteChunk(ms, "IDAT", compressed.ToArray());

        // IEND Chunk
        WriteChunk(ms, "IEND", Array.Empty<byte>());

        return ms.ToArray();
    }

    private static void WriteChunk(Stream stream, string type, byte[] data)
    {
        Span<byte> lengthSpan = stackalloc byte[4];
        BinaryPrimitives.WriteInt32BigEndian(lengthSpan, data.Length);
        stream.Write(lengthSpan);

        var typeBytes = System.Text.Encoding.ASCII.GetBytes(type);
        stream.Write(typeBytes);
        stream.Write(data);

        // Calculate CRC32 over (type + data)
        uint crc = 0xFFFFFFFF;
        for (int i = 0; i < typeBytes.Length; i++)
        {
            crc = UpdateCrc(crc, typeBytes[i]);
        }
        for (int i = 0; i < data.Length; i++)
        {
            crc = UpdateCrc(crc, data[i]);
        }
        crc = ~crc;

        Span<byte> crcSpan = stackalloc byte[4];
        BinaryPrimitives.WriteUInt32BigEndian(crcSpan, crc);
        stream.Write(crcSpan);
    }

    private static uint UpdateCrc(uint crc, byte b)
    {
        crc ^= b;
        for (int i = 0; i < 8; i++)
        {
            crc = (crc >> 1) ^ (0xEDB88320 & ~((crc & 1) - 1));
        }
        return crc;
    }
}
