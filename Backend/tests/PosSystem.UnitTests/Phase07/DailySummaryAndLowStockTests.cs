using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using NSubstitute;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Dashboard.Queries.GetLowStockAlerts;
using PosSystem.Application.Features.Pos.Queries.GetDailySummary;
using PosSystem.Application.Features.Pos.Queries.GetSimpleReceipt;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;
using Xunit;

namespace PosSystem.UnitTests.Phase07;

public class DailySummaryAndLowStockTests
{
    private static ApplicationDbContext CreateInMemoryContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase("DailySummaryTestDb_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        return new ApplicationDbContext(options);
    }

    [Theory]
    [InlineData(Roles.Admin)]
    [InlineData(StoreRoles.TenantOwner)]
    [InlineData(StoreRoles.StoreManager)]
    public async Task GetDailySummary_AuthorizedRole_CalculatesProfitAndCost(string role)
    {
        // Arrange
        using var context = CreateInMemoryContext();
        var currentUserService = Substitute.For<ICurrentUserService>();
        currentUserService.Role.Returns(role);

        var salesVisibilityService = Substitute.For<ISalesVisibilityService>();
        salesVisibilityService.ApplySalesFilterAsync(Arg.Any<IQueryable<SalesInvoice>>(), Arg.Any<CancellationToken>())
            .Returns(x => x.Arg<IQueryable<SalesInvoice>>());
        salesVisibilityService.GetEffectiveScopeAsync(Arg.Any<CancellationToken>())
            .Returns(SalesVisibilityScope.AllSales);

        var cairoZone = GetSimpleReceiptQueryHandler.GetCairoTimeZone();
        var cairoNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, cairoZone);
        var todayUtc = TimeZoneInfo.ConvertTimeToUtc(cairoNow.Date.AddHours(12), cairoZone);

        // Create completed invoice today with items
        var invoice = new SalesInvoice(
            invoiceNumber: "INV-20261124-001",
            cashierUserId: 1,
            invoiceDate: todayUtc,
            customerId: null);

        invoice.AddItem(productId: 1, productNameSnapshot: "Item 1", quantitySold: 2, sellingPricePerUnit: 100m, unitPurchaseCost: 60m);
        invoice.AddItem(productId: 2, productNameSnapshot: "Item 2", quantitySold: 1, sellingPricePerUnit: 50m, unitPurchaseCost: 30m);
        invoice.Complete(todayUtc, 1);
        invoice.AddPayment(250m, PaymentMethod.Cash, 1, todayUtc);

        context.SalesInvoices.Add(invoice);
        await context.SaveChangesAsync();

        var handler = new GetDailySummaryQueryHandler(context, salesVisibilityService, currentUserService);

        // Act
        var result = await handler.Handle(new GetDailySummaryQuery(), CancellationToken.None);

        // Assert
        Assert.NotNull(result.TotalCost);
        Assert.NotNull(result.TotalProfit);
        Assert.NotNull(result.ProfitMarginPercentage);

        // Cost = (2 * 60) + (1 * 30) = 150
        // Revenue = (2 * 100) + (1 * 50) = 250
        // Profit = 250 - 150 = 100
        // Margin = (100 / 250) * 100 = 40%
        Assert.Equal(150m, result.TotalCost.Value);
        Assert.Equal(100m, result.TotalProfit.Value);
        Assert.Equal(40m, result.ProfitMarginPercentage.Value);
    }

    [Theory]
    [InlineData(StoreRoles.Cashier)]
    [InlineData(StoreRoles.StockClerk)]
    [InlineData("Guest")]
    public async Task GetDailySummary_UnauthorizedRole_ReturnsNullProfit(string role)
    {
        // Arrange
        using var context = CreateInMemoryContext();
        var currentUserService = Substitute.For<ICurrentUserService>();
        currentUserService.Role.Returns(role);

        var salesVisibilityService = Substitute.For<ISalesVisibilityService>();
        salesVisibilityService.ApplySalesFilterAsync(Arg.Any<IQueryable<SalesInvoice>>(), Arg.Any<CancellationToken>())
            .Returns(x => x.Arg<IQueryable<SalesInvoice>>());
        salesVisibilityService.GetEffectiveScopeAsync(Arg.Any<CancellationToken>())
            .Returns(SalesVisibilityScope.OwnSalesOnly);

        var cairoZone = GetSimpleReceiptQueryHandler.GetCairoTimeZone();
        var cairoNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, cairoZone);
        var todayUtc = TimeZoneInfo.ConvertTimeToUtc(cairoNow.Date.AddHours(12), cairoZone);

        var invoice = new SalesInvoice(
            invoiceNumber: "INV-20261124-002",
            cashierUserId: 1,
            invoiceDate: todayUtc,
            customerId: null);

        invoice.AddItem(productId: 1, productNameSnapshot: "Item 1", quantitySold: 1, sellingPricePerUnit: 100m, unitPurchaseCost: 60m);
        invoice.Complete(todayUtc, 1);
        invoice.AddPayment(100m, PaymentMethod.Cash, 1, todayUtc);

        context.SalesInvoices.Add(invoice);
        await context.SaveChangesAsync();

        var handler = new GetDailySummaryQueryHandler(context, salesVisibilityService, currentUserService);

        // Act
        var result = await handler.Handle(new GetDailySummaryQuery(), CancellationToken.None);

        // Assert - strictly null for Cashier & unauthorized roles
        Assert.Null(result.TotalCost);
        Assert.Null(result.TotalProfit);
        Assert.Null(result.ProfitMarginPercentage);
    }

    [Fact]
    public async Task GetLowStockAlerts_FiltersByThreshold_AndOrdersAscending()
    {
        // Arrange
        using var context = CreateInMemoryContext();

        var p1 = new Product("Product Normal", null, null, 10m, 20m);
        var p2 = new Product("Product Low 1", null, null, 10m, 20m);
        var p3 = new Product("Product Low 2", null, null, 10m, 20m);
        var p4 = new Product("Product Negative", null, null, 10m, 20m);
        var pDeleted = new Product("Product Deleted", null, null, 10m, 20m);
        pDeleted.IsDeleted = true;

        context.Products.AddRange(p1, p2, p3, p4, pDeleted);
        await context.SaveChangesAsync();

        var inv1 = new InventoryItem(p1.Id, 15, DateTime.UtcNow);
        var inv2 = new InventoryItem(p2.Id, 5, DateTime.UtcNow);
        var inv3 = new InventoryItem(p3.Id, 2, DateTime.UtcNow);
        var inv4 = new InventoryItem(p4.Id, -1, DateTime.UtcNow);
        var invDeleted = new InventoryItem(pDeleted.Id, 1, DateTime.UtcNow);

        context.InventoryItems.AddRange(inv1, inv2, inv3, inv4, invDeleted);
        await context.SaveChangesAsync();

        var handler = new GetLowStockAlertsQueryHandler(context);

        // Act
        var results = await handler.Handle(new GetLowStockAlertsQuery(Threshold: 5), CancellationToken.None);

        // Assert
        // Should include p4 (-1), p3 (2), p2 (5) - total 3 items. p1 (15) and pDeleted should NOT be included.
        Assert.Equal(3, results.Count);
        Assert.Equal(-1, results[0].AvailableQuantity);
        Assert.Equal(p4.Id, results[0].ProductId);

        Assert.Equal(2, results[1].AvailableQuantity);
        Assert.Equal(p3.Id, results[1].ProductId);

        Assert.Equal(5, results[2].AvailableQuantity);
        Assert.Equal(p2.Id, results[2].ProductId);
    }
}
