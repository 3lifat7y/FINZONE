using System.Collections.Concurrent;
using FluentAssertions;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.SqlServerTests;

[Collection("SqlServerCollection")]
public class TenantSqlServerIsolationTests
{
    private readonly SqlServerTestFixture _fixture;

    private static readonly Guid TenantAId = Guid.Parse("aaaaaaaa-1111-2222-3333-aaaaaaaaaaaa");
    private static readonly Guid TenantBId = Guid.Parse("bbbbbbbb-1111-2222-3333-bbbbbbbbbbbb");

    public TenantSqlServerIsolationTests(SqlServerTestFixture fixture)
    {
        _fixture = fixture;
    }

    private async Task EnsureTestTenantsAsync()
    {
        await using var context = _fixture.CreateContext();

        if (!await context.Tenants.IgnoreQueryFilters().AnyAsync(t => t.Id == TenantAId))
        {
            context.Tenants.Add(new Tenant(TenantAId, "متجر أ - سيكول", "sql-store-a", true));
            context.TenantBarcodeCounters.Add(new TenantBarcodeCounter(TenantAId, 100000));
            context.TenantInvoiceCounters.Add(new TenantInvoiceCounter(TenantAId, 100000, 100000));
        }

        if (!await context.Tenants.IgnoreQueryFilters().AnyAsync(t => t.Id == TenantBId))
        {
            context.Tenants.Add(new Tenant(TenantBId, "متجر ب - سيكول", "sql-store-b", true));
            context.TenantBarcodeCounters.Add(new TenantBarcodeCounter(TenantBId, 100000));
            context.TenantInvoiceCounters.Add(new TenantInvoiceCounter(TenantBId, 100000, 100000));
        }

        await context.SaveChangesAsync();
    }

    [Fact]
    public async Task TenantAtomicBarcodeCounter_ConcurrentGeneration_ProducesExactSequentialUniqueNumbers()
    {
        await EnsureTestTenantsAsync();

        const int concurrencyLevel = 25;
        var generatedNumbers = new ConcurrentBag<string>();
        var exceptions = new ConcurrentBag<Exception>();

        var tasks = Enumerable.Range(0, concurrencyLevel).Select(async _ =>
        {
            try
            {
                await using var threadContext = _fixture.CreateContext(tenantId: TenantAId);
                var generator = new BarcodeSequenceGenerator(threadContext);
                var number = await generator.GetNextBarcodeNumberAsync();
                generatedNumbers.Add(number);
            }
            catch (Exception ex)
            {
                exceptions.Add(ex);
            }
        });

        await Task.WhenAll(tasks);

        exceptions.Should().BeEmpty();
        generatedNumbers.Should().HaveCount(concurrencyLevel);

        // Every number must be unique - 0 duplicates
        var distinctCount = generatedNumbers.Distinct().Count();
        distinctCount.Should().Be(concurrencyLevel);

        // All numbers must be contiguous integers >= 100001
        var parsedNumbers = generatedNumbers.Select(long.Parse).OrderBy(n => n).ToList();
        for (int i = 0; i < parsedNumbers.Count - 1; i++)
        {
            (parsedNumbers[i + 1] - parsedNumbers[i]).Should().Be(1, "Sequence numbers must be strictly contiguous without gaps");
        }
    }

    [Fact]
    public async Task TenantAtomicCounters_IndependentSequences_PerTenant()
    {
        await EnsureTestTenantsAsync();

        // Create independent dedicated tenant contexts
        var isolatedTenantXId = Guid.NewGuid();
        var isolatedTenantYId = Guid.NewGuid();

        await using (var seedContext = _fixture.CreateContext())
        {
            seedContext.Tenants.Add(new Tenant(isolatedTenantXId, "متجر س", $"store-x-{Guid.NewGuid():N}"[..20], true));
            seedContext.Tenants.Add(new Tenant(isolatedTenantYId, "متجر ص", $"store-y-{Guid.NewGuid():N}"[..20], true));

            seedContext.TenantBarcodeCounters.Add(new TenantBarcodeCounter(isolatedTenantXId, 100000));
            seedContext.TenantBarcodeCounters.Add(new TenantBarcodeCounter(isolatedTenantYId, 100000));

            await seedContext.SaveChangesAsync();
        }

        await using var contextX = _fixture.CreateContext(tenantId: isolatedTenantXId);
        var genX = new BarcodeSequenceGenerator(contextX);

        await using var contextY = _fixture.CreateContext(tenantId: isolatedTenantYId);
        var genY = new BarcodeSequenceGenerator(contextY);

        var x1 = await genX.GetNextBarcodeNumberAsync();
        var x2 = await genX.GetNextBarcodeNumberAsync();

        var y1 = await genY.GetNextBarcodeNumberAsync();
        var y2 = await genY.GetNextBarcodeNumberAsync();

        // Both stores must independently start at 100001 and increment without collision or crosstalk
        x1.Should().Be("100001");
        x2.Should().Be("100002");

        y1.Should().Be("100001");
        y2.Should().Be("100002");
    }

    [Fact]
    public async Task Rule4_PurchaseInvoiceNumber_GlobalUniquenessEnforcedAcrossTenants()
    {
        await EnsureTestTenantsAsync();

        var globalInvoiceNum = $"PO-GLOBAL-{Guid.NewGuid():N}"[..20];

        // 1. Tenant A creates Purchase Invoice with its own supplier and global number
        await using (var contextA = _fixture.CreateContext(tenantId: TenantAId))
        {
            var supplierA = new Supplier($"SupplierA_{Guid.NewGuid():N}"[..18]);
            contextA.Suppliers.Add(supplierA);
            await contextA.SaveChangesAsync();

            var invoiceA = new PurchaseInvoice(globalInvoiceNum, supplierA.Id, DateTime.UtcNow);
            contextA.PurchaseInvoices.Add(invoiceA);
            await contextA.SaveChangesAsync();
        }

        // 2. Tenant B creates its own supplier and attempts to create Purchase Invoice with the exact same invoice number
        await using (var contextB = _fixture.CreateContext(tenantId: TenantBId))
        {
            var supplierB = new Supplier($"SupplierB_{Guid.NewGuid():N}"[..18]);
            contextB.Suppliers.Add(supplierB);
            await contextB.SaveChangesAsync();

            var invoiceB = new PurchaseInvoice(globalInvoiceNum, supplierB.Id, DateTime.UtcNow);
            contextB.PurchaseInvoices.Add(invoiceB);

            var act = async () => await contextB.SaveChangesAsync();

            // SQL Server unique index UX_PurchaseInvoices_InvoiceNumber must reject across tenants
            await act.Should().ThrowAsync<DbUpdateException>();
        }
    }

    [Fact]
    public async Task PhysicalCompositeForeignKey_CrossTenantReference_RejectedBySqlServer()
    {
        await EnsureTestTenantsAsync();

        int catAId;
        await using (var contextA = _fixture.CreateContext(tenantId: TenantAId))
        {
            var catA = new Category($"CatA_{Guid.NewGuid():N}"[..18]);
            contextA.Categories.Add(catA);
            await contextA.SaveChangesAsync();
            catAId = catA.Id;
        }

        // Attempt direct cross-tenant FK violation via raw SQL:
        // Inserting a product belonging to Tenant B referencing Category belonging to Tenant A
        await using var directContext = _fixture.CreateContext(tenantId: TenantBId);
        var conn = directContext.Database.GetDbConnection();
        if (conn.State != System.Data.ConnectionState.Open)
        {
            await conn.OpenAsync();
        }

        using var cmd = conn.CreateCommand();
        cmd.CommandText = @"
            INSERT INTO Products (TenantId, Name, CategoryId, SupplierId, DefaultPurchasePrice, SellingPrice, IsDeleted, CreatedAtUtc)
            VALUES (@TenantId, @Name, @CategoryId, @SupplierId, 10, 20, 0, GETUTCDATE());";

        cmd.Parameters.Add(new SqlParameter("@TenantId", TenantBId));
        cmd.Parameters.Add(new SqlParameter("@Name", $"MaliciousCrossProduct_{Guid.NewGuid():N}"[..20]));
        cmd.Parameters.Add(new SqlParameter("@CategoryId", catAId)); // Belongs to Tenant A!
        cmd.Parameters.Add(new SqlParameter("@SupplierId", DBNull.Value));

        // Must fail with SQL Server foreign key constraint violation
        Func<Task> execute = async () => await cmd.ExecuteNonQueryAsync();
        await execute.Should().ThrowAsync<SqlException>()
            .WithMessage("*FK_Products_Categories_TenantId_CategoryId*");
    }

    [Fact]
    public async Task RawSqlInventoryDeduction_TenantSafety_CrossTenantStockOperationsPrevented()
    {
        await EnsureTestTenantsAsync();

        int productIdA;
        await using (var contextA = _fixture.CreateContext(tenantId: TenantAId))
        {
            var prodA = new Product($"ProdA_{Guid.NewGuid():N}"[..18], null, null, 50m, 100m);
            contextA.Products.Add(prodA);
            await contextA.SaveChangesAsync();
            productIdA = prodA.Id;

            var invA = new InventoryItem(productIdA, 10, DateTime.UtcNow);
            contextA.InventoryItems.Add(invA);
            await contextA.SaveChangesAsync();
        }

        // 1. In Tenant B context, attempting to deduct stock for Tenant A's product MUST fail with EntityNotFoundException
        await using (var contextB = _fixture.CreateContext(tenantId: TenantBId))
        {
            var invServiceB = new InventoryService(contextB);
            var act = async () => await invServiceB.DeductStockAtomicAsync(new List<StockDeductionItem>
            {
                new(productIdA, 4)
            });

            await act.Should().ThrowAsync<EntityNotFoundException>();
        }

        // 2. In Tenant B context, deduct stock for Tenant B's own product
        int productIdB;
        await using (var contextB = _fixture.CreateContext(tenantId: TenantBId))
        {
            var prodB = new Product($"ProdB_{Guid.NewGuid():N}"[..18], null, null, 60m, 120m);
            contextB.Products.Add(prodB);
            await contextB.SaveChangesAsync();
            productIdB = prodB.Id;

            var invB = new InventoryItem(productIdB, 20, DateTime.UtcNow);
            contextB.InventoryItems.Add(invB);
            await contextB.SaveChangesAsync();

            var invServiceB = new InventoryService(contextB);
            await invServiceB.DeductStockAtomicAsync(new List<StockDeductionItem>
            {
                new(productIdB, 5)
            });

            var invItemB = await contextB.InventoryItems.AsNoTracking().FirstAsync(i => i.ProductId == productIdB);
            invItemB.AvailableQuantity.Should().Be(15);
            invItemB.TenantId.Should().Be(TenantBId);
        }

        // 3. Verify Tenant A's inventory item remained completely untouched at 10
        await using (var verifyContextA = _fixture.CreateContext(tenantId: TenantAId))
        {
            var invItemA = await verifyContextA.InventoryItems.FirstAsync(i => i.ProductId == productIdA);
            invItemA.AvailableQuantity.Should().Be(10, "Tenant A's inventory must remain completely untouched");
            invItemA.TenantId.Should().Be(TenantAId);
        }
    }
}
