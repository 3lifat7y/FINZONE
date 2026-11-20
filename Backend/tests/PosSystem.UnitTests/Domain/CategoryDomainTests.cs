using FluentAssertions;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using Xunit;

namespace PosSystem.UnitTests.Domain;

public class CategoryDomainTests
{
    [Fact]
    public void CreateCategory_WithValidData_ShouldInitializeCorrectly()
    {
        var category = new Category("Oud & Oriental", "Oriental perfumes and concentrated oils");

        category.Name.Should().Be("Oud & Oriental");
        category.Description.Should().Be("Oriental perfumes and concentrated oils");
        category.IsDeleted.Should().BeFalse();
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("X")]
    public void CreateCategory_WithInvalidName_ShouldThrowBusinessRuleValidationException(string invalidName)
    {
        var act = () => new Category(invalidName);

        act.Should().Throw<BusinessRuleValidationException>();
    }

    [Fact]
    public void UpdateDetails_ShouldUpdateFieldsCorrectly()
    {
        var category = new Category("Old Name", "Old Desc");
        category.UpdateDetails("New Name", "New Desc");

        category.Name.Should().Be("New Name");
        category.Description.Should().Be("New Desc");
    }
}
