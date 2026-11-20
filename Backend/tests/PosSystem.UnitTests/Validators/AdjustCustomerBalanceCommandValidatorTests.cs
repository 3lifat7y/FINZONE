using FluentAssertions;
using PosSystem.Application.Features.Customers.Commands.AdjustCustomerBalance;
using Xunit;

namespace PosSystem.UnitTests.Validators;

public class AdjustCustomerBalanceCommandValidatorTests
{
    private readonly AdjustCustomerBalanceCommandValidator _validator = new();

    [Fact]
    public void Validate_WhenCommandIsValid_ShouldPass()
    {
        var command = new AdjustCustomerBalanceCommand(1, 150.50m, "Manual credit adjustment");
        var result = _validator.Validate(command);

        result.IsValid.Should().BeTrue();
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void Validate_WhenCustomerIdIsZeroOrNegative_ShouldFail(int invalidId)
    {
        var command = new AdjustCustomerBalanceCommand(invalidId, 50m, "Valid reason");
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(AdjustCustomerBalanceCommand.CustomerId));
    }

    [Theory]
    [InlineData("")]
    [InlineData(" ")]
    [InlineData(null)]
    public void Validate_WhenReasonIsEmpty_ShouldFail(string? invalidReason)
    {
        var command = new AdjustCustomerBalanceCommand(1, 50m, invalidReason!);
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(AdjustCustomerBalanceCommand.Reason));
    }

    [Fact]
    public void Validate_WhenReasonExceeds250Characters_ShouldFail()
    {
        var longReason = new string('R', 251);
        var command = new AdjustCustomerBalanceCommand(1, 50m, longReason);
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(AdjustCustomerBalanceCommand.Reason));
    }
}
