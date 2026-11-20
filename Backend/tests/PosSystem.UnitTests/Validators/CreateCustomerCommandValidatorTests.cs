using FluentAssertions;
using PosSystem.Application.Features.Customers.Commands.CreateCustomer;
using Xunit;

namespace PosSystem.UnitTests.Validators;

public class CreateCustomerCommandValidatorTests
{
    private readonly CreateCustomerCommandValidator _validator = new();

    [Fact]
    public void Validate_WhenCustomerDataIsValid_ShouldPass()
    {
        var command = new CreateCustomerCommand("Mohamed Ali", "01012345678", 500m);
        var result = _validator.Validate(command);

        result.IsValid.Should().BeTrue();
    }

    [Theory]
    [InlineData("")]
    [InlineData(" ")]
    [InlineData(null)]
    public void Validate_WhenCustomerNameIsEmpty_ShouldFail(string? invalidName)
    {
        var command = new CreateCustomerCommand(invalidName!, "01012345678");
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateCustomerCommand.Name));
    }

    [Fact]
    public void Validate_WhenCustomerNameTooShort_ShouldFail()
    {
        var command = new CreateCustomerCommand("M", "01012345678");
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateCustomerCommand.Name));
    }

    [Fact]
    public void Validate_WhenCustomerNameExceeds150Characters_ShouldFail()
    {
        var longName = new string('M', 151);
        var command = new CreateCustomerCommand(longName, "01012345678");
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateCustomerCommand.Name));
    }

    [Theory]
    [InlineData("")]
    [InlineData(" ")]
    [InlineData(null)]
    public void Validate_WhenPhoneNumberIsEmpty_ShouldFail(string? invalidPhone)
    {
        var command = new CreateCustomerCommand("Mohamed Ali", invalidPhone!);
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateCustomerCommand.PhoneNumber));
    }

    [Fact]
    public void Validate_WhenPhoneNumberTooShort_ShouldFail()
    {
        var command = new CreateCustomerCommand("Mohamed Ali", "12");
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateCustomerCommand.PhoneNumber));
    }

    [Fact]
    public void Validate_WhenPhoneNumberExceeds20Characters_ShouldFail()
    {
        var command = new CreateCustomerCommand("Mohamed Ali", new string('0', 21));
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateCustomerCommand.PhoneNumber));
    }
}
