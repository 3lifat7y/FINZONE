using FluentAssertions;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Services;

public class BarcodeServiceTests
{
    private readonly BarcodeService _barcodeService = new();

    [Fact]
    public void GenerateCode128PngBase64_ShouldReturnValidPngDataUri()
    {
        var base64 = _barcodeService.GenerateCode128PngBase64("100001");

        base64.Should().StartWith("data:image/png;base64,");

        // Verify valid PNG binary signature
        var rawBase64 = base64.Replace("data:image/png;base64,", "");
        var bytes = Convert.FromBase64String(rawBase64);

        bytes.Length.Should().BeGreaterThan(30);
        // Standard PNG 8-byte magic header
        bytes[0].Should().Be(137);
        bytes[1].Should().Be((byte)'P');
        bytes[2].Should().Be((byte)'N');
        bytes[3].Should().Be((byte)'G');
        bytes[4].Should().Be(13);
        bytes[5].Should().Be(10);
        bytes[6].Should().Be(26);
        bytes[7].Should().Be(10);
    }

    [Fact]
    public void GenerateCode128_PixelData_ShouldBeScannableByBarcodeReader()
    {
        var barcodeNumber = "100045";
        var writer = new ZXing.BarcodeWriterPixelData
        {
            Format = ZXing.BarcodeFormat.CODE_128,
            Options = new ZXing.Common.EncodingOptions
            {
                Width = 300,
                Height = 100,
                Margin = 10
            }
        };

        var pixelData = writer.Write(barcodeNumber);
        var reader = new ZXing.BarcodeReaderGeneric();
        var luminance = new ZXing.RGBLuminanceSource(pixelData.Pixels, pixelData.Width, pixelData.Height, ZXing.RGBLuminanceSource.BitmapFormat.RGBA32);
        var result = reader.Decode(luminance);

        result.Should().NotBeNull();
        result!.Text.Should().Be(barcodeNumber);
        result.BarcodeFormat.Should().Be(ZXing.BarcodeFormat.CODE_128);
    }

    [Theory]
    [InlineData("100001", ZXing.BarcodeFormat.CODE_128)]
    [InlineData("100002", ZXing.BarcodeFormat.CODE_128)]
    [InlineData("100050", ZXing.BarcodeFormat.CODE_128)]
    [InlineData("5298005550629", ZXing.BarcodeFormat.EAN_13)]
    [InlineData("8698623900238", ZXing.BarcodeFormat.EAN_13)]
    [InlineData("4006381333931", ZXing.BarcodeFormat.EAN_13)]
    [InlineData("012345678905", ZXing.BarcodeFormat.UPC_A)]
    public void GenerateBarcode_PixelData_ShouldBeScannableAcrossSymbologies(string barcodeNumber, ZXing.BarcodeFormat expectedFormat)
    {
        var writer = new ZXing.BarcodeWriterPixelData
        {
            Format = expectedFormat,
            Options = new ZXing.Common.EncodingOptions
            {
                Width = 300,
                Height = 100,
                Margin = 10
            }
        };

        var pixelData = writer.Write(barcodeNumber);
        var reader = new ZXing.BarcodeReaderGeneric();
        var luminance = new ZXing.RGBLuminanceSource(pixelData.Pixels, pixelData.Width, pixelData.Height, ZXing.RGBLuminanceSource.BitmapFormat.RGBA32);
        var result = reader.Decode(luminance);

        result.Should().NotBeNull();
        result!.Text.Should().Be(barcodeNumber);
        result.BarcodeFormat.Should().Be(expectedFormat);
    }

    [Theory]
    [InlineData("4006381333931", "EAN_13")]
    [InlineData("012345678905", "UPC_A")]
    [InlineData("96385074", "EAN_8")]
    [InlineData("100001", "CODE_128")]
    [InlineData("ABC-12345", "CODE_128")]
    [InlineData("00012345", "CODE_128")] // Invalid EAN-8 checksum falls back to CODE_128
    public void DetectSymbology_ShouldIdentifyCorrectSymbology(string code, string expectedFormat)
    {
        var detected = _barcodeService.DetectSymbology(code);
        detected.Should().Be(expectedFormat);
    }

    [Fact]
    public void GenerateBarcodeImage_WithLeadingZeros_ShouldPreserveAndRenderValidDataUri()
    {
        var codeWithZeros = "012345678905";
        var base64 = _barcodeService.GenerateBarcodeImagePngBase64(codeWithZeros);

        base64.Should().StartWith("data:image/png;base64,");
        base64.Length.Should().BeGreaterThan(100);
    }

    [Fact]
    public void GenerateBarcodeImage_Ean13_ShouldRenderValidPng()
    {
        var ean13 = "4006381333931";
        var base64 = _barcodeService.GenerateBarcodeImagePngBase64(ean13, "EAN_13");

        base64.Should().StartWith("data:image/png;base64,");
    }
}
