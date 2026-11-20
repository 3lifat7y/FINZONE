using FluentAssertions;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using Xunit;

namespace PosSystem.UnitTests.Domain;

public class InventoryItemDomainTests
{
    [Fact]
    public void InitializeInventoryItem_ShouldSetQuantityCorrectly()
    {
        var now = DateTime.UtcNow;
        var item = new InventoryItem(productId: 1, initialQuantity: 25, now);

        item.ProductId.Should().Be(1);
        item.AvailableQuantity.Should().Be(25);
        item.LastUpdatedUtc.Should().Be(now);
    }

    [Fact]
    public void Increment_ShouldIncreaseQuantity()
    {
        var item = new InventoryItem(1, 10, DateTime.UtcNow);
        var now = DateTime.UtcNow;

        item.Increment(15, now);

        item.AvailableQuantity.Should().Be(25);
        item.LastUpdatedUtc.Should().Be(now);
    }

    [Fact]
    public void Decrement_WhenSufficientStock_ShouldDecreaseQuantity()
    {
        var item = new InventoryItem(1, 20, DateTime.UtcNow);
        var now = DateTime.UtcNow;

        item.Decrement(15, now);

        item.AvailableQuantity.Should().Be(5);
        item.LastUpdatedUtc.Should().Be(now);
    }

    [Fact]
    public void Decrement_WhenInsufficientStock_ShouldThrowBusinessRuleValidationException()
    {
        var item = new InventoryItem(1, 5, DateTime.UtcNow);

        var act = () => item.Decrement(10, DateTime.UtcNow);

        act.Should().Throw<BusinessRuleValidationException>();
    }
}
