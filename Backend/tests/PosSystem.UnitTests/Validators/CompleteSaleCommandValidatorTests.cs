using FluentAssertions;
using PosSystem.Application.Features.Pos.Commands.CompleteSale;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Domain.Constants;
using Xunit;

namespace PosSystem.UnitTests.Validators;

public class CompleteSaleCommandValidatorTests
{
    private readonly CompleteSaleCommandValidator _validator = new();

    [Fact]
    public void Validate_WhenCommandIsValidWithoutPayments_ShouldPass()
    {
        var command = new CompleteSaleCommand(1);
        var result = _validator.Validate(command);

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WhenCommandIsValidWithPayments_ShouldPass()
    {
        var command = new CompleteSaleCommand(
            1,
            new List<PaymentInput>
            {
                new PaymentInput(250m, PaymentMethod.Cash),
                new PaymentInput(150m, PaymentMethod.ElectronicWallet)
            });

        var result = _validator.Validate(command);
        result.IsValid.Should().BeTrue();
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void Validate_WhenDraftInvoiceIdIsZeroOrNegative_ShouldFail(int invalidId)
    {
        var command = new CompleteSaleCommand(invalidId);
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CompleteSaleCommand.DraftInvoiceId));
    }

    [Fact]
    public void Validate_WhenPaymentAmountZeroOrNegative_ShouldFail()
    {
        var command = new CompleteSaleCommand(
            1,
            new List<PaymentInput>
            {
                new PaymentInput(0m, PaymentMethod.Cash)
            });

        var result = _validator.Validate(command);
        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validate_WhenPaymentMethodUnsupported_ShouldFail()
    {
        var command = new CompleteSaleCommand(
            1,
            new List<PaymentInput>
            {
                new PaymentInput(100m, "BitCoin")
            });

        var result = _validator.Validate(command);
        result.IsValid.Should().BeFalse();
    }
}
