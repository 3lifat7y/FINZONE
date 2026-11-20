using FluentAssertions;
using PosSystem.Application.Features.Suppliers.Commands.CreateSupplier;
using Xunit;

namespace PosSystem.UnitTests.Validators;

public class CreateSupplierCommandValidatorTests
{
    private readonly CreateSupplierCommandValidator _validator = new();

    [Fact]
    public void Validate_WhenSupplierNameIsValid_ShouldPass()
    {
        var command = new CreateSupplierCommand("Al-Rehab Perfumes", "Ahmed Younes", "01012345678", "Cairo, Egypt");
        var result = _validator.Validate(command);

        result.IsValid.Should().BeTrue();
    }

    [Theory]
    [InlineData("")]
    [InlineData(" ")]
    [InlineData(null)]
    public void Validate_WhenSupplierNameIsEmpty_ShouldFail(string? invalidName)
    {
        var command = new CreateSupplierCommand(invalidName!);
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateSupplierCommand.Name));
    }

    [Fact]
    public void Validate_WhenSupplierNameTooShort_ShouldFail()
    {
        var command = new CreateSupplierCommand("A");
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateSupplierCommand.Name));
    }

    [Fact]
    public void Validate_WhenSupplierNameExceeds150Characters_ShouldFail()
    {
        var longName = new string('A', 151);
        var command = new CreateSupplierCommand(longName);
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateSupplierCommand.Name));
    }

    [Fact]
    public void Validate_WhenPhoneNumberExceeds20Characters_ShouldFail()
    {
        var command = new CreateSupplierCommand("Valid Supplier", PhoneNumber: new string('9', 21));
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateSupplierCommand.PhoneNumber));
    }
}
