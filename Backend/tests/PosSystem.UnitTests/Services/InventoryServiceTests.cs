using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using NSubstitute;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Persistence.Interceptors;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Services;

public class InventoryServiceTests
{
    private ApplicationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

        var currentUserService = Substitute.For<ICurrentUserService>();
        currentUserService.UserId.Returns(1);

        var dateTimeProvider = Substitute.For<IDateTimeProvider>();
        dateTimeProvider.UtcNow.Returns(DateTime.UtcNow);

        var tenantContext = new TenantContext();
        tenantContext.SetTenant(Guid.Parse("11111111-1111-1111-1111-111111111111"));
        var tenantInterceptor = new TenantSaveChangesInterceptor(tenantContext);
        var interceptor = new AuditableEntitySaveChangesInterceptor(currentUserService, dateTimeProvider);

        return new ApplicationDbContext(options, interceptor, tenantContext, tenantInterceptor);
    }

    [Fact]
    public async Task InitializeOrIncrementStock_WhenNewProduct_ShouldCreateInventoryRecord()
    {
        using var context = CreateDbContext();
        var service = new InventoryService(context);

        var qty = await service.InitializeOrIncrementStockAsync(productId: 10, quantity: 50);

        qty.Should().Be(50);
        var item = await context.InventoryItems.FirstOrDefaultAsync(i => i.ProductId == 10);
        item.Should().NotBeNull();
        item!.AvailableQuantity.Should().Be(50);
    }

    [Fact]
    public async Task InitializeOrIncrementStock_WhenExistingProduct_ShouldIncrementStock()
    {
        using var context = CreateDbContext();
        var service = new InventoryService(context);

        await service.InitializeOrIncrementStockAsync(productId: 10, quantity: 20);
        var total = await service.InitializeOrIncrementStockAsync(productId: 10, quantity: 30);

        total.Should().Be(50);
        var item = await context.InventoryItems.FirstOrDefaultAsync(i => i.ProductId == 10);
        item!.AvailableQuantity.Should().Be(50);
    }

    [Fact]
    public async Task DeductStockAtomicAsync_WithDuplicateLines_ShouldAggregateQuantitiesBeforeDeduction()
    {
        using var context = CreateDbContext();
        var service = new InventoryService(context);

        // Provision initial stock: 20
        await service.InitializeOrIncrementStockAsync(productId: 5, quantity: 20);

        // Deduct product 5 across 2 separate draft lines (qty 6 and qty 8 = total 14)
        var items = new List<StockDeductionItem>
        {
            new(ProductId: 5, Quantity: 6),
            new(ProductId: 5, Quantity: 8)
        };

        await service.DeductStockAtomicAsync(items);

        var item = await context.InventoryItems.FirstOrDefaultAsync(i => i.ProductId == 5);
        item!.AvailableQuantity.Should().Be(6); // 20 - 14 = 6
    }

    [Fact]
    public async Task DeductStockAtomicAsync_WhenAggregatedQuantityExceedsAvailable_ShouldAllowNegativeInventory()
    {
        using var context = CreateDbContext();
        var service = new InventoryService(context);

        await service.InitializeOrIncrementStockAsync(productId: 5, quantity: 10);

        // Deduct 7 + 5 = 12 (exceeds 10)
        var items = new List<StockDeductionItem>
        {
            new(ProductId: 5, Quantity: 7),
            new(ProductId: 5, Quantity: 5)
        };

        await service.DeductStockAtomicAsync(items);

        var item = await context.InventoryItems.FirstOrDefaultAsync(i => i.ProductId == 5);
        item!.AvailableQuantity.Should().Be(-2); // 10 - 12 = -2
    }

    [Fact]
    public async Task ReverseStockOnCancellationAsync_WhenStockDropsBelowZero_ShouldThrowBusinessRuleValidationException()
    {
        using var context = CreateDbContext();
        var service = new InventoryService(context);

        // Stock was reduced (e.g. items sold), now only 2 remain
        await service.InitializeOrIncrementStockAsync(productId: 8, quantity: 2);

        // Attempting to reverse 5 units from cancelled purchase invoice
        var act = () => service.ReverseStockOnCancellationAsync(productId: 8, quantity: 5);

        await act.Should().ThrowAsync<BusinessRuleValidationException>();
    }
}
