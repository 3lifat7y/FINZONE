using FluentAssertions;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using Xunit;

namespace PosSystem.UnitTests.Domain;

public class ProductDomainTests
{
    [Fact]
    public void CreateProduct_WithValidData_ShouldInitializeCorrectly()
    {
        var product = new Product("Oud Al-Malaki", categoryId: 2, supplierId: 3, defaultPurchasePrice: 150m, sellingPrice: 300m);

        product.Name.Should().Be("Oud Al-Malaki");
        product.CategoryId.Should().Be(2);
        product.SupplierId.Should().Be(3);
        product.DefaultPurchasePrice.Should().Be(150m);
        product.SellingPrice.Should().Be(300m);
        product.Barcode.Should().BeNull();
        product.IsDeleted.Should().BeFalse();
    }

    [Fact]
    public void CreateProduct_WithCategoryOnly_ShouldInitializeCorrectly()
    {
        var product = new Product("Perfume Category Only", categoryId: 5, supplierId: null, defaultPurchasePrice: 100m, sellingPrice: 200m);

        product.Name.Should().Be("Perfume Category Only");
        product.CategoryId.Should().Be(5);
        product.SupplierId.Should().BeNull();
    }

    [Fact]
    public void CreateProduct_WithSupplierOnly_ShouldInitializeCorrectly()
    {
        var product = new Product("Perfume Supplier Only", categoryId: null, supplierId: 7, defaultPurchasePrice: 100m, sellingPrice: 200m);

        product.Name.Should().Be("Perfume Supplier Only");
        product.CategoryId.Should().BeNull();
        product.SupplierId.Should().Be(7);
    }

    [Fact]
    public void CreateProduct_WithoutCategoryOrSupplier_ShouldInitializeCorrectly()
    {
        var product = new Product("Standalone Product", categoryId: null, supplierId: null, defaultPurchasePrice: 80m, sellingPrice: 160m);

        product.Name.Should().Be("Standalone Product");
        product.CategoryId.Should().BeNull();
        product.SupplierId.Should().BeNull();
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void CreateProduct_WithInvalidCategoryId_ShouldThrow(int invalidCatId)
    {
        var act = () => new Product("Test", invalidCatId, null, 10m, 20m);
        act.Should().Throw<BusinessRuleValidationException>();
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void CreateProduct_WithInvalidSupplierId_ShouldThrow(int invalidSupId)
    {
        var act = () => new Product("Test", null, invalidSupId, 10m, 20m);
        act.Should().Throw<BusinessRuleValidationException>();
    }

    [Fact]
    public void UpdateDetails_AllCombinations_ShouldUpdateCorrectly()
    {
        var product = new Product("Initial", 1, 1, 100m, 200m);

        // Update to Category only
        product.UpdateDetails("Name 2", 2, null, 110m, 220m);
        product.CategoryId.Should().Be(2);
        product.SupplierId.Should().BeNull();

        // Update to Supplier only
        product.UpdateDetails("Name 3", null, 3, 120m, 240m);
        product.CategoryId.Should().BeNull();
        product.SupplierId.Should().Be(3);

        // Update to Neither
        product.UpdateDetails("Name 4", null, null, 130m, 260m);
        product.CategoryId.Should().BeNull();
        product.SupplierId.Should().BeNull();

        // Update to Both
        product.UpdateDetails("Name 5", 4, 5, 140m, 280m);
        product.CategoryId.Should().Be(4);
        product.SupplierId.Should().Be(5);
    }

    [Fact]
    public void CreateProduct_WithNegativePrice_ShouldThrowBusinessRuleValidationException()
    {
        var act = () => new Product("Oud Al-Malaki", categoryId: 1, supplierId: 1, defaultPurchasePrice: -10m, sellingPrice: 100m);
        act.Should().Throw<BusinessRuleValidationException>();
    }

    [Fact]
    public void UpdateDetails_WithValidData_ShouldUpdateCorrectly()
    {
        var product = new Product("Old Name", 1, 1, 100m, 200m);
        product.UpdateDetails("New Name", 2, 3, 120m, 250m);

        product.Name.Should().Be("New Name");
        product.CategoryId.Should().Be(2);
        product.SupplierId.Should().Be(3);
        product.DefaultPurchasePrice.Should().Be(120m);
        product.SellingPrice.Should().Be(250m);
    }
}
