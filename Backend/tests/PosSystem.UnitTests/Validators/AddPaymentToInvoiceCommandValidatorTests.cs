using FluentAssertions;
using PosSystem.Application.Features.Pos.Commands.AddPaymentToInvoice;
using PosSystem.Domain.Constants;
using Xunit;

namespace PosSystem.UnitTests.Validators;

public class AddPaymentToInvoiceCommandValidatorTests
{
    private readonly AddPaymentToInvoiceCommandValidator _validator = new();

    [Fact]
    public void Validate_WhenCommandIsValid_ShouldPass()
    {
        var command = new AddPaymentToInvoiceCommand(1, 450m, PaymentMethod.Cash);
        var result = _validator.Validate(command);

        result.IsValid.Should().BeTrue();
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void Validate_WhenInvoiceIdIsZeroOrNegative_ShouldFail(int invalidId)
    {
        var command = new AddPaymentToInvoiceCommand(invalidId, 100m, PaymentMethod.Cash);
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(AddPaymentToInvoiceCommand.InvoiceId));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-50)]
    public void Validate_WhenAmountIsZeroOrNegative_ShouldFail(decimal invalidAmount)
    {
        var command = new AddPaymentToInvoiceCommand(1, invalidAmount, PaymentMethod.Cash);
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(AddPaymentToInvoiceCommand.Amount));
    }

    [Fact]
    public void Validate_WhenPaymentMethodIsInvalid_ShouldFail()
    {
        var command = new AddPaymentToInvoiceCommand(1, 100m, "Cheque");
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(AddPaymentToInvoiceCommand.PaymentMethod));
    }
}
