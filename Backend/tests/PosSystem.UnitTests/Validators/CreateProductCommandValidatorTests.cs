using FluentAssertions;
using PosSystem.Application.Features.Products.Commands.CreateProduct;
using Xunit;

namespace PosSystem.UnitTests.Validators;

public class CreateProductCommandValidatorTests
{
    private readonly CreateProductCommandValidator _validator = new();

    [Fact]
    public void Validate_WhenProductIsValid_ShouldPass()
    {
        var command = new CreateProductCommand(
            "Royal Amber EDP 100ml",
            CategoryId: 1,
            SupplierId: 1,
            DefaultPurchasePrice: 200m,
            SellingPrice: 400m);

        var result = _validator.Validate(command);

        result.IsValid.Should().BeTrue();
    }

    [Theory]
    [InlineData("")]
    [InlineData(" ")]
    [InlineData(null)]
    public void Validate_WhenProductNameIsEmpty_ShouldFail(string? invalidName)
    {
        var command = new CreateProductCommand(
            invalidName!,
            CategoryId: 1,
            SupplierId: 1,
            DefaultPurchasePrice: 100m,
            SellingPrice: 200m);

        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateProductCommand.Name));
    }

    [Fact]
    public void Validate_WhenPurchasePriceIsNegative_ShouldFail()
    {
        var command = new CreateProductCommand(
            "Valid Perfume",
            CategoryId: 1,
            SupplierId: 1,
            DefaultPurchasePrice: -10m,
            SellingPrice: 200m);

        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateProductCommand.DefaultPurchasePrice));
    }

    [Fact]
    public void Validate_WhenSellingPriceIsNegative_ShouldFail()
    {
        var command = new CreateProductCommand(
            "Valid Perfume",
            CategoryId: 1,
            SupplierId: 1,
            DefaultPurchasePrice: 100m,
            SellingPrice: -50m);

        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateProductCommand.SellingPrice));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void Validate_WhenCategoryIdIsInvalid_ShouldFail(int invalidCatId)
    {
        var command = new CreateProductCommand(
            "Valid Perfume",
            CategoryId: invalidCatId,
            SupplierId: 1,
            DefaultPurchasePrice: 100m,
            SellingPrice: 200m);

        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateProductCommand.CategoryId));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void Validate_WhenSupplierIdIsInvalid_ShouldFail(int invalidSupId)
    {
        var command = new CreateProductCommand(
            "Valid Perfume",
            CategoryId: 1,
            SupplierId: invalidSupId,
            DefaultPurchasePrice: 100m,
            SellingPrice: 200m);

        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateProductCommand.SupplierId));
    }

    [Fact]
    public void Validate_WhenCategoryIdAndSupplierIdAreNull_ShouldPass()
    {
        var command = new CreateProductCommand(
            "Standalone Perfume",
            CategoryId: null,
            SupplierId: null,
            DefaultPurchasePrice: 100m,
            SellingPrice: 200m);

        var result = _validator.Validate(command);

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WhenCategoryIdIsNullAndSupplierIdIsValid_ShouldPass()
    {
        var command = new CreateProductCommand(
            "Supplier Only Perfume",
            CategoryId: null,
            SupplierId: 1,
            DefaultPurchasePrice: 100m,
            SellingPrice: 200m);

        var result = _validator.Validate(command);

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WhenCategoryIdIsValidAndSupplierIdIsNull_ShouldPass()
    {
        var command = new CreateProductCommand(
            "Category Only Perfume",
            CategoryId: 1,
            SupplierId: null,
            DefaultPurchasePrice: 100m,
            SellingPrice: 200m);

        var result = _validator.Validate(command);

        result.IsValid.Should().BeTrue();
    }
}
