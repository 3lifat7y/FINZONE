using FluentAssertions;
using PosSystem.Application.Features.Pos.Commands.SaveSalesDraft;
using PosSystem.Application.Features.Pos.DTOs;
using Xunit;

namespace PosSystem.UnitTests.Validators;

public class SaveSalesDraftCommandValidatorTests
{
    private readonly SaveSalesDraftCommandValidator _validator = new();

    [Fact]
    public void Validate_WhenCommandIsValid_ShouldPass()
    {
        var command = new SaveSalesDraftCommand(
            null,
            1,
            new List<DraftItemInput>
            {
                new DraftItemInput(10, 2),
                new DraftItemInput(12, 1)
            });

        var result = _validator.Validate(command);
        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WhenItemsNull_ShouldFail()
    {
        var command = new SaveSalesDraftCommand(null, 1, null!);
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(SaveSalesDraftCommand.Items));
    }

    [Fact]
    public void Validate_WhenItemQuantityZeroOrNegative_ShouldFail()
    {
        var command = new SaveSalesDraftCommand(
            null,
            1,
            new List<DraftItemInput>
            {
                new DraftItemInput(10, 0)
            });

        var result = _validator.Validate(command);
        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validate_WhenItemProductIdZeroOrNegative_ShouldFail()
    {
        var command = new SaveSalesDraftCommand(
            null,
            1,
            new List<DraftItemInput>
            {
                new DraftItemInput(0, 1)
            });

        var result = _validator.Validate(command);
        result.IsValid.Should().BeFalse();
    }
}
