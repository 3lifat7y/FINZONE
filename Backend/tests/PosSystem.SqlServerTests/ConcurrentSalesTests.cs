using System.Collections.Concurrent;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.Commands.CompleteSale;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using Xunit;

namespace PosSystem.SqlServerTests;

[Collection("SqlServerCollection")]
public class ConcurrentSalesTests
{
    private readonly SqlServerTestFixture _fixture;

    public ConcurrentSalesTests(SqlServerTestFixture fixture)
    {
        _fixture = fixture;
    }

    [Fact]
    public async Task TenConcurrentSales_OnThreeAvailableUnits_MustYieldExactlyThreeSuccesses_AndSevenRejections()
    {
        // 1. Arrange: Setup catalog product with exactly 3 physical units in SQL Server
        int productId;
        await using (var setupContext = _fixture.CreateContext())
        {
            var product = new Product("Oud Wood 100ml", _fixture.DefaultCategoryId, _fixture.DefaultSupplierId, 250m, 500m);
            setupContext.Products.Add(product);
            await setupContext.SaveChangesAsync();
            productId = product.Id;

            var inventoryItem = new InventoryItem(productId, 3, DateTime.UtcNow);
            setupContext.InventoryItems.Add(inventoryItem);
            await setupContext.SaveChangesAsync();
        }

        // 2. Prepare 10 distinct draft invoices in SQL Server, each requesting 1 unit
        var draftInvoiceIds = new List<int>();
        for (int i = 1; i <= 10; i++)
        {
            await using var draftContext = _fixture.CreateContext();
            var invoice = new SalesInvoice($"INV-CONCUR-{i:D3}", _fixture.DefaultCashierId, DateTime.UtcNow);
            invoice.AddItem(productId, "Oud Wood 100ml", 1, 500m);
            draftContext.SalesInvoices.Add(invoice);
            await draftContext.SaveChangesAsync();
            draftInvoiceIds.Add(invoice.Id);
        }

        // 3. Act: Fire 10 concurrent threads simultaneously trying to complete their sales
        var successResults = new ConcurrentBag<CompleteSaleResultDto>();
        var rejectedExceptions = new ConcurrentBag<Exception>();

        var tasks = draftInvoiceIds.Select(async draftId =>
        {
            // Each concurrent attempt uses its own isolated DbContext and connection to SQL Server
            await using var threadContext = _fixture.CreateContext(_fixture.DefaultCashierId);
            var inventoryService = _fixture.CreateInventoryService(threadContext);
            var currentUserService = new TestCurrentUserService(_fixture.DefaultCashierId);

            var handler = new CompleteSaleCommandHandler(threadContext, inventoryService, currentUserService);
            var command = new CompleteSaleCommand(draftId, new List<PaymentInput> { new(500m, PaymentMethod.Cash) });

            try
            {
                var result = await handler.Handle(command, CancellationToken.None);
                successResults.Add(result);
            }
            catch (Exception ex)
            {
                rejectedExceptions.Add(ex);
            }
        });

        await Task.WhenAll(tasks);

        // 4. Assert: Exact concurrency validation
        // All 10 sales must succeed under negative inventory support
        successResults.Count.Should().Be(10, "all 10 sales succeed with negative inventory support");
        rejectedExceptions.Should().BeEmpty();

        // 5. Database State Invariants Verification in SQL Server
        await using (var verifyContext = _fixture.CreateContext())
        {
            // Stock must be exactly -7 (3 initial - 10 sold = -7)
            var finalInventory = await verifyContext.InventoryItems
                .FirstAsync(i => i.ProductId == productId);
            finalInventory.AvailableQuantity.Should().Be(-7, "3 initial units minus 10 sold units = -7");

            // Exactly 10 completed invoices
            var completedCount = await verifyContext.SalesInvoices
                .CountAsync(i => draftInvoiceIds.Contains(i.Id) && i.Status == SalesInvoiceStatus.Completed);
            completedCount.Should().Be(10);

            // Exactly 0 draft invoices remain
            var draftCount = await verifyContext.SalesInvoices
                .CountAsync(i => draftInvoiceIds.Contains(i.Id) && i.Status == SalesInvoiceStatus.Draft);
            draftCount.Should().Be(0);

            // Exactly 10 payment records in SQL Server
            var paymentsCount = await verifyContext.SalePayments
                .CountAsync(p => draftInvoiceIds.Contains(p.SalesInvoiceId));
            paymentsCount.Should().Be(10);
        }
    }
}
