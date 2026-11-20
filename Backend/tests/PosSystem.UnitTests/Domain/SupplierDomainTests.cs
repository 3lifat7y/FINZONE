using FluentAssertions;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using Xunit;

namespace PosSystem.UnitTests.Domain;

public class SupplierDomainTests
{
    [Fact]
    public void CreateSupplier_WithValidData_ShouldInitializeCorrectly()
    {
        var supplier = new Supplier("Swiss Arabian", "Tareq", "01234567890", "Dubai");

        supplier.Name.Should().Be("Swiss Arabian");
        supplier.ContactPerson.Should().Be("Tareq");
        supplier.PhoneNumber.Should().Be("01234567890");
        supplier.Address.Should().Be("Dubai");
        supplier.IsDeleted.Should().BeFalse();
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("A")]
    public void CreateSupplier_WithInvalidName_ShouldThrowBusinessRuleValidationException(string invalidName)
    {
        var act = () => new Supplier(invalidName);

        act.Should().Throw<BusinessRuleValidationException>();
    }

    [Fact]
    public void UpdateDetails_ShouldUpdateFieldsCorrectly()
    {
        var supplier = new Supplier("Original Name", "Old Contact", "010", "Old Address");
        supplier.UpdateDetails("Updated Name", "New Contact", "011", "New Address");

        supplier.Name.Should().Be("Updated Name");
        supplier.ContactPerson.Should().Be("New Contact");
        supplier.PhoneNumber.Should().Be("011");
        supplier.Address.Should().Be("New Address");
    }
}
