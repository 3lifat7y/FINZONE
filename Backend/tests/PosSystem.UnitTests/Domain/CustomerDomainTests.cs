using FluentAssertions;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using Xunit;

namespace PosSystem.UnitTests.Domain;

public class CustomerDomainTests
{
    [Fact]
    public void CreateCustomer_WithValidData_ShouldInitializeCorrectly()
    {
        var customer = new Customer("Omar Sherif", "01099887766", 250m);

        customer.Name.Should().Be("Omar Sherif");
        customer.PhoneNumber.Should().Be("01099887766");
        customer.OutstandingBalance.Should().Be(250m);
        customer.IsDeleted.Should().BeFalse();
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("O")]
    public void CreateCustomer_WithInvalidName_ShouldThrowBusinessRuleValidationException(string invalidName)
    {
        var act = () => new Customer(invalidName, "01099887766");

        act.Should().Throw<BusinessRuleValidationException>();
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("12")]
    public void CreateCustomer_WithInvalidPhone_ShouldThrowBusinessRuleValidationException(string invalidPhone)
    {
        var act = () => new Customer("Omar Sherif", invalidPhone);

        act.Should().Throw<BusinessRuleValidationException>();
    }

    [Fact]
    public void UpdateDetails_WithValidData_ShouldUpdateCorrectly()
    {
        var customer = new Customer("Omar Sherif", "01099887766");
        customer.UpdateDetails("Omar S. Al-Din", "01122334455");

        customer.Name.Should().Be("Omar S. Al-Din");
        customer.PhoneNumber.Should().Be("01122334455");
    }

    [Fact]
    public void AdjustBalance_ShouldModifyBalance_PositivelyAndNegatively()
    {
        var customer = new Customer("Omar Sherif", "01099887766", 100m);

        customer.AdjustBalance(50m);
        customer.OutstandingBalance.Should().Be(150m);

        customer.AdjustBalance(-80m);
        customer.OutstandingBalance.Should().Be(70m);
    }
}
