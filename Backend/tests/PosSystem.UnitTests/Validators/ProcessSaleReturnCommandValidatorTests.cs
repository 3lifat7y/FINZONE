using FluentValidation.TestHelper;
using PosSystem.Application.Features.Returns.Commands;
using PosSystem.Application.Features.Returns.DTOs;
using PosSystem.Domain.Constants;
using Xunit;

namespace PosSystem.UnitTests.Validators;

public class ProcessSaleReturnCommandValidatorTests
{
    private readonly ProcessSaleReturnCommandValidator _validator = new();

    [Fact]
    public void Validate_ValidCommand_PassesValidation()
    {
        var command = new ProcessSaleReturnCommand(
            1,
            PaymentMethod.Cash,
            "Customer request",
            new List<ProcessReturnItemInput>
            {
                new(1, 2)
            });

        var result = _validator.TestValidate(command);
        result.ShouldNotHaveAnyValidationErrors();
    }

    [Fact]
    public void Validate_ZeroOrNegativeInvoiceId_FailsValidation()
    {
        var command = new ProcessSaleReturnCommand(
            0,
            PaymentMethod.Cash,
            null,
            new List<ProcessReturnItemInput> { new(1, 1) });

        var result = _validator.TestValidate(command);
        result.ShouldHaveValidationErrorFor(x => x.SalesInvoiceId);
    }

    [Fact]
    public void Validate_UnsupportedPaymentMethod_FailsValidation()
    {
        var command = new ProcessSaleReturnCommand(
            1,
            "InvalidPayment",
            null,
            new List<ProcessReturnItemInput> { new(1, 1) });

        var result = _validator.TestValidate(command);
        result.ShouldHaveValidationErrorFor(x => x.RefundPaymentMethod);
    }

    [Fact]
    public void Validate_EmptyItemsList_FailsValidation()
    {
        var command = new ProcessSaleReturnCommand(
            1,
            PaymentMethod.ElectronicWallet,
            null,
            new List<ProcessReturnItemInput>());

        var result = _validator.TestValidate(command);
        result.ShouldHaveValidationErrorFor(x => x.Items);
    }

    [Fact]
    public void Validate_ItemWithZeroQuantity_FailsValidation()
    {
        var command = new ProcessSaleReturnCommand(
            1,
            PaymentMethod.Cash,
            null,
            new List<ProcessReturnItemInput> { new(1, 0) });

        var result = _validator.TestValidate(command);
        result.ShouldHaveValidationErrorFor("Items[0].QuantityReturned");
    }
}
