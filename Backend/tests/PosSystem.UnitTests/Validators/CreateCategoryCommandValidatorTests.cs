using FluentAssertions;
using PosSystem.Application.Features.Categories.Commands.CreateCategory;
using Xunit;

namespace PosSystem.UnitTests.Validators;

public class CreateCategoryCommandValidatorTests
{
    private readonly CreateCategoryCommandValidator _validator = new();

    [Fact]
    public void Validate_WhenCategoryNameIsValid_ShouldPass()
    {
        var command = new CreateCategoryCommand("French Perfumes", "Premium imported french fragrances");
        var result = _validator.Validate(command);

        result.IsValid.Should().BeTrue();
    }

    [Theory]
    [InlineData("")]
    [InlineData(" ")]
    [InlineData(null)]
    public void Validate_WhenCategoryNameIsEmpty_ShouldFail(string? invalidName)
    {
        var command = new CreateCategoryCommand(invalidName!);
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateCategoryCommand.Name));
    }

    [Fact]
    public void Validate_WhenCategoryNameTooShort_ShouldFail()
    {
        var command = new CreateCategoryCommand("A");
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateCategoryCommand.Name));
    }

    [Fact]
    public void Validate_WhenCategoryNameExceeds100Characters_ShouldFail()
    {
        var longName = new string('C', 101);
        var command = new CreateCategoryCommand(longName);
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateCategoryCommand.Name));
    }

    [Fact]
    public void Validate_WhenDescriptionExceeds500Characters_ShouldFail()
    {
        var longDesc = new string('D', 501);
        var command = new CreateCategoryCommand("Valid Category", longDesc);
        var result = _validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateCategoryCommand.Description));
    }
}
