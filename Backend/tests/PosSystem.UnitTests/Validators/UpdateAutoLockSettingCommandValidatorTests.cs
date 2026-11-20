using FluentValidation.TestHelper;
using PosSystem.Application.Features.Settings.Commands;
using Xunit;

namespace PosSystem.UnitTests.Validators;

public class UpdateAutoLockSettingCommandValidatorTests
{
    private readonly UpdateAutoLockSettingCommandValidator _validator = new();

    [Theory]
    [InlineData(1)]
    [InlineData(5)]
    [InlineData(10)]
    [InlineData(15)]
    [InlineData(20)]
    [InlineData(25)]
    [InlineData(30)]
    [InlineData(180)]
    public void Validate_ValidDuration_PassesValidation(int minutes)
    {
        var command = new UpdateAutoLockSettingCommand(minutes);
        var result = _validator.TestValidate(command);
        result.ShouldNotHaveAnyValidationErrors();
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-5)]
    [InlineData(181)]
    [InlineData(500)]
    public void Validate_OutOfRangeDuration_FailsValidation(int minutes)
    {
        var command = new UpdateAutoLockSettingCommand(minutes);
        var result = _validator.TestValidate(command);
        result.ShouldHaveValidationErrorFor(x => x.AutoLockTimeoutMinutes);
    }
}
