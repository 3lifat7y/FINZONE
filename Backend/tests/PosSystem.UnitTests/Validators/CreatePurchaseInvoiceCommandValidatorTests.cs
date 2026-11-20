using FluentAssertions;
using PosSystem.Application.Features.Purchases.Commands.CreatePurchaseInvoice;
using PosSystem.Application.Features.Purchases.DTOs;
using Xunit;

namespace PosSystem.UnitTests.Validators;

public class CreatePurchaseInvoiceCommandValidatorTests
{
    private readonly CreatePurchaseInvoiceCommandValidator _validator = new();

    [Fact]
    public void Validate_WhenCommandIsValid_ShouldPass()
    {
        var command = new CreatePurchaseInvoiceCommand(
            "INV-2026-001",
            SupplierId: 1,
            InvoiceDate: DateTime.UtcNow,
            Items: new List<PurchaseItemInputDto>
            {
                new(ProductId: 1, Quantity: 10, ActualPurchasePricePerUnit: 150m)
            });

        var result = _validator.Validate(command);

        result.IsValid.Should().BeTrue();
    }

    [Theory]
    [InlineData("")]
    [InlineData(" ")]
    [InlineData(null)]
    public void Validate_WhenInvoiceNumberIsEmpty_ShouldFail(string? invalidNumber)
    {
        var command = new CreatePurchaseInvoiceCommand(
            invalidNumber!,
            SupplierId: 1,
            InvoiceDate: DateTime.UtcNow,
            Items: new List<PurchaseItemInputDto> { new(1, 10, 100m) });

        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreatePurchaseInvoiceCommand.InvoiceNumber));
    }

    [Fact]
    public void Validate_WhenItemsAreEmpty_ShouldFail()
    {
        var command = new CreatePurchaseInvoiceCommand(
            "INV-001",
            SupplierId: 1,
            InvoiceDate: DateTime.UtcNow,
            Items: new List<PurchaseItemInputDto>());

        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreatePurchaseInvoiceCommand.Items));
    }

    [Fact]
    public void Validate_WhenItemQuantityIsZeroOrNegative_ShouldFail()
    {
        var command = new CreatePurchaseInvoiceCommand(
            "INV-001",
            SupplierId: 1,
            InvoiceDate: DateTime.UtcNow,
            Items: new List<PurchaseItemInputDto> { new(1, 0, 100m) });

        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validate_WhenItemPurchasePriceIsNegative_ShouldFail()
    {
        var command = new CreatePurchaseInvoiceCommand(
            "INV-001",
            SupplierId: 1,
            InvoiceDate: DateTime.UtcNow,
            Items: new List<PurchaseItemInputDto> { new(1, 5, -20m) });

        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
    }
}
