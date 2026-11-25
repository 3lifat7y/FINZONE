using FluentAssertions;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Phase07;

public class ScaleBarcodeParserTests
{
    private readonly ScaleBarcodeParser _parser = new();

    [Fact]
    public void Parse_ValidPrefix20WithWeight_ReturnsSuccessfulScaleResult()
    {
        // Arrange: "20" + "00123" + "01250" + "6" (1.250 kg)
        var barcode = "2000123012506";

        // Act
        var result = _parser.Parse(barcode);

        // Assert
        result.IsScaleBarcode.Should().BeTrue();
        result.Prefix.Should().Be("20");
        result.ProductCode.Should().Be("00123");
        result.ProductId.Should().Be(123);
        result.WeightKg.Should().Be(1.250m);
    }

    [Fact]
    public void Parse_ValidPrefix21WithHalfKg_ReturnsSuccessfulScaleResult()
    {
        // Arrange: "21" + "00005" + "00500" + "5" (0.500 kg)
        var barcode = "2100005005005";

        // Act
        var result = _parser.Parse(barcode);

        // Assert
        result.IsScaleBarcode.Should().BeTrue();
        result.Prefix.Should().Be("21");
        result.ProductCode.Should().Be("00005");
        result.ProductId.Should().Be(5);
        result.WeightKg.Should().Be(0.500m);
    }

    [Fact]
    public void Parse_ValidPrefix99_ReturnsSuccessfulScaleResult()
    {
        // Arrange: "99" + "00042" + "02345" + "0" (2.345 kg)
        var barcode = "9900042023450";

        // Act
        var result = _parser.Parse(barcode);

        // Assert
        result.IsScaleBarcode.Should().BeTrue();
        result.Prefix.Should().Be("99");
        result.ProductCode.Should().Be("00042");
        result.ProductId.Should().Be(42);
        result.WeightKg.Should().Be(2.345m);
    }

    [Theory]
    [InlineData("6221234567890")] // Egyptian non-scale prefix
    [InlineData("1234567890128")] // Non-scale prefix
    [InlineData("3012345012505")] // Prefix 30 (not in 20-29 or 99)
    public void Parse_StandardRetailBarcodes_ReturnsIsScaleBarcodeFalse(string standardBarcode)
    {
        // Act
        var result = _parser.Parse(standardBarcode);

        // Assert
        result.IsScaleBarcode.Should().BeFalse();
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("20001230125")] // 11 digits
    [InlineData("20001230125067")] // 14 digits
    [InlineData("2000123ABCD06")] // Non-digit characters
    public void Parse_MalformedInput_ReturnsIsScaleBarcodeFalse(string? malformedBarcode)
    {
        // Act
        var result = _parser.Parse(malformedBarcode);

        // Assert
        result.IsScaleBarcode.Should().BeFalse();
    }

    [Fact]
    public void Parse_InvalidCheckDigit_ReturnsIsScaleBarcodeFalse()
    {
        // Arrange: Valid prefix and weight, but check digit is 9 instead of 6
        var barcode = "2000123012509";

        // Act
        var result = _parser.Parse(barcode);

        // Assert
        result.IsScaleBarcode.Should().BeFalse();
    }

    [Fact]
    public void Parse_ZeroWeight_ReturnsIsScaleBarcodeFalse()
    {
        // 20 + 00123 + 00000 + check digit (2+0+0+0+1+6+3+0+0+0+0+0 = 12 -> check digit 8)
        var barcode = "2000123000008";

        // Act
        var result = _parser.Parse(barcode);

        // Assert
        result.IsScaleBarcode.Should().BeFalse();
    }
}
