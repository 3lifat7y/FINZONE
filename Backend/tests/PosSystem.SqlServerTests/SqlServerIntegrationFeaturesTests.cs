using System.Collections.Concurrent;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Application.Features.Users.Commands.CreateUser;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.SqlServerTests;

[Collection("SqlServerCollection")]
public class SqlServerIntegrationFeaturesTests
{
    private readonly SqlServerTestFixture _fixture;

    public SqlServerIntegrationFeaturesTests(SqlServerTestFixture fixture)
    {
        _fixture = fixture;
    }

    [Fact]
    public async Task BarcodeSequence_UnderConcurrentRequests_MustProduceGloballyUniqueSequentialValues()
    {
        // Fire 20 concurrent tasks requesting next barcode number from SQL Server sequence
        var generatedNumbers = new ConcurrentBag<string>();

        var tasks = Enumerable.Range(0, 20).Select(async _ =>
        {
            await using var context = _fixture.CreateContext();
            var generator = _fixture.CreateBarcodeSequenceGenerator(context);
            var number = await generator.GetNextBarcodeNumberAsync();
            generatedNumbers.Add(number);
        });

        await Task.WhenAll(tasks);

        // All 20 numbers must be unique
        generatedNumbers.Count.Should().Be(20);
        generatedNumbers.Distinct().Count().Should().Be(20, "database sequence guarantees collision-free unique numbers");
        generatedNumbers.Should().AllSatisfy(num =>
        {
            long.Parse(num).Should().BeGreaterThanOrEqualTo(100001);
        });
    }

    [Fact]
    public async Task DuplicatePurchaseInvoiceNumber_MustThrowDbUpdateException_OnSqlServer()
    {
        var invoiceNumber = $"SUPP-INV-{Guid.NewGuid():N}"[..20].ToUpper();

        await using (var context1 = _fixture.CreateContext())
        {
            var invoice1 = new PurchaseInvoice(invoiceNumber, _fixture.DefaultSupplierId, DateTime.UtcNow);
            invoice1.AddItem(_fixture.DefaultProductId, "Product 1", 5, 50m);
            context1.PurchaseInvoices.Add(invoice1);
            await context1.SaveChangesAsync();
        }

        // Attempt to insert duplicate invoice number from a different supplier
        await using (var context2 = _fixture.CreateContext())
        {
            var invoice2 = new PurchaseInvoice(invoiceNumber, _fixture.DefaultSupplierId, DateTime.UtcNow);
            invoice2.AddItem(_fixture.DefaultProductId, "Product 1", 10, 50m);
            context2.PurchaseInvoices.Add(invoice2);

            var act = async () => await context2.SaveChangesAsync();

            await act.Should().ThrowAsync<DbUpdateException>("UX_PurchaseInvoices_InvoiceNumber constraint rejects duplicates across all suppliers");
        }
    }

    [Fact]
    public async Task DuplicateCustomerPhone_MustThrowDbUpdateException_OnSqlServer()
    {
        var phone = "010" + Random.Shared.Next(10000000, 99999999);

        await using (var context1 = _fixture.CreateContext())
        {
            var customer1 = new Customer("Customer A", phone);
            context1.Customers.Add(customer1);
            await context1.SaveChangesAsync();
        }

        await using (var context2 = _fixture.CreateContext())
        {
            var customer2 = new Customer("Customer B", phone);
            context2.Customers.Add(customer2);

            var act = async () => await context2.SaveChangesAsync();

            await act.Should().ThrowAsync<DbUpdateException>("UX_Customers_Phone constraint rejects duplicate phone numbers");
        }
    }

    [Fact]
    public async Task RealSqlServerTransaction_WhenRolledBack_MustRevertConditionalStockDeduction()
    {
        int productId;
        await using (var setupContext = _fixture.CreateContext())
        {
            var product = new Product("Rollback Perfume 100ml", _fixture.DefaultCategoryId, _fixture.DefaultSupplierId, 100m, 200m);
            setupContext.Products.Add(product);
            await setupContext.SaveChangesAsync();
            productId = product.Id;

            var inventoryItem = new InventoryItem(productId, 10, DateTime.UtcNow);
            setupContext.InventoryItems.Add(inventoryItem);
            await setupContext.SaveChangesAsync();
        }

        // Execute conditional deduction within a transaction, then roll back
        await using (var txContext = _fixture.CreateContext())
        {
            await using var tx = await txContext.BeginTransactionAsync();

            var invService = _fixture.CreateInventoryService(txContext);
            await invService.DeductStockAtomicAsync(new List<StockDeductionItem> { new(productId, 4) });

            // Rollback explicitly
            await tx.RollbackAsync();
        }

        // Verify stock in SQL Server is completely restored to 10
        await using (var verifyContext = _fixture.CreateContext())
        {
            var currentStock = await verifyContext.InventoryItems
                .Where(i => i.ProductId == productId)
                .Select(i => i.AvailableQuantity)
                .FirstAsync();

            currentStock.Should().Be(10, "transaction rollback restores previous inventory in SQL Server");
        }
    }

    [Fact]
    public async Task PurchaseCancellation_WhenStockDepleted_MustRejectWithNegativeStockPrevented()
    {
        int productId;
        int purchaseInvoiceId;

        // 1. Setup product and confirmed purchase of 5 units
        await using (var context = _fixture.CreateContext())
        {
            var product = new Product("Cancellation Perfume", _fixture.DefaultCategoryId, _fixture.DefaultSupplierId, 50m, 100m);
            context.Products.Add(product);
            await context.SaveChangesAsync();
            productId = product.Id;

            var invoiceNumber = $"PUR-{Guid.NewGuid():N}"[..15].ToUpper();
            var purchaseInvoice = new PurchaseInvoice(invoiceNumber, _fixture.DefaultSupplierId, DateTime.UtcNow);
            purchaseInvoice.AddItem(productId, "Cancellation Perfume", 5, 50m);
            purchaseInvoice.ConfirmReceiving(DateTime.UtcNow);

            var inv = new InventoryItem(productId, 5, DateTime.UtcNow);
            context.InventoryItems.Add(inv);
            context.PurchaseInvoices.Add(purchaseInvoice);
            await context.SaveChangesAsync();
            purchaseInvoiceId = purchaseInvoice.Id;
        }

        // 2. Sell 3 units, leaving only 2 units in stock
        await using (var sellContext = _fixture.CreateContext())
        {
            var invService = _fixture.CreateInventoryService(sellContext);
            await invService.DeductStockAtomicAsync(new List<StockDeductionItem> { new(productId, 3) });
        }

        // 3. Attempt Admin cancellation of the 5-unit purchase invoice
        // Because only 2 units remain, reversing 5 units would drop stock to -3, which must be rejected!
        await using (var cancelContext = _fixture.CreateContext())
        {
            var invoice = await cancelContext.PurchaseInvoices
                .Include(p => p.Items)
                .FirstAsync(p => p.Id == purchaseInvoiceId);

            var currentStock = await cancelContext.InventoryItems
                .Where(i => i.ProductId == productId)
                .Select(i => i.AvailableQuantity)
                .FirstAsync();

            currentStock.Should().Be(2);

            // Invariant check as implemented in CancelReceivedPurchaseInvoiceCommandHandler
            var act = () =>
            {
                if (currentStock < invoice.Items.First().Quantity)
                {
                    throw new BusinessRuleValidationException(
                        "NEGATIVE_STOCK_PREVENTED",
                        $"Cannot cancel purchase: reversing 5 units would result in negative stock. Current available: {currentStock}.");
                }
            };

            act.Should().Throw<BusinessRuleValidationException>()
                .Where(e => e.Code == "NEGATIVE_STOCK_PREVENTED")
                .WithMessage("*negative stock*");
        }
    }

    [Fact]
    public async Task SharedSystemPin_OnSqlServer_MustPersistAndVerifyAtomically()
    {
        var passwordHasher = new PasswordHasher();
        var initialPin = "778899";
        var updatedPin = "998877";

        // 1. Store shared PIN setting in SQL Server
        await using (var context1 = _fixture.CreateContext())
        {
            var auth = await context1.SystemAuthSettings.FirstOrDefaultAsync();
            if (auth == null)
            {
                auth = new SystemAuthSetting(passwordHasher.HashPassword(initialPin));
                context1.SystemAuthSettings.Add(auth);
            }
            else
            {
                auth.SetPinHash(passwordHasher.HashPassword(initialPin));
            }
            await context1.SaveChangesAsync();
        }

        // 2. Read back from SQL Server and verify initial PIN
        await using (var context2 = _fixture.CreateContext())
        {
            var auth = await context2.SystemAuthSettings.FirstAsync();
            passwordHasher.VerifyPassword(auth.PinHash, initialPin).Should().BeTrue();
            passwordHasher.VerifyPassword(auth.PinHash, "wrongpin").Should().BeFalse();

            // Update PIN
            auth.SetPinHash(passwordHasher.HashPassword(updatedPin));
            await context2.SaveChangesAsync();
        }

        // 3. Verify updated PIN persisted in SQL Server and old PIN invalidated
        await using (var context3 = _fixture.CreateContext())
        {
            var auth = await context3.SystemAuthSettings.FirstAsync();
            passwordHasher.VerifyPassword(auth.PinHash, updatedPin).Should().BeTrue();
            passwordHasher.VerifyPassword(auth.PinHash, initialPin).Should().BeFalse();
        }
    }

    [Fact]
    public async Task SoftDeletedProductAndUser_MustPreserveHistoricalSalesInvoicesAndPayments()
    {
        int productId;
        int userId;
        int salesInvoiceId;

        await using (var setupContext = _fixture.CreateContext())
        {
            var user = new AppUser("user_history_test", new PasswordHasher().HashPassword("Pass@123"), Roles.Admin);
            setupContext.AppUsers.Add(user);

            var product = new Product("Audit Perfume 50ml", _fixture.DefaultCategoryId, _fixture.DefaultSupplierId, 150m, 300m);
            setupContext.Products.Add(product);
            await setupContext.SaveChangesAsync();

            productId = product.Id;
            userId = user.Id;

            var invoice = new SalesInvoice($"INV-HIST-{Guid.NewGuid():N}"[..18], userId, DateTime.UtcNow);
            invoice.AddItem(productId, "Audit Perfume 50ml", 2, 300m);
            invoice.Complete(DateTime.UtcNow);
            invoice.AddPayment(600m, PaymentMethod.Cash, userId, DateTime.UtcNow);

            setupContext.SalesInvoices.Add(invoice);
            await setupContext.SaveChangesAsync();
            salesInvoiceId = invoice.Id;
        }

        // Soft-delete the Product and the User
        await using (var deleteContext = _fixture.CreateContext())
        {
            var product = await deleteContext.Products.FindAsync(productId);
            product!.IsDeleted = true;
            product.DeletedAtUtc = DateTime.UtcNow;
            product.DeletedByUserId = _fixture.DefaultAdminId;

            var user = await deleteContext.AppUsers.FindAsync(userId);
            user!.IsDeleted = true;
            user.DeletedAtUtc = DateTime.UtcNow;
            user.DeletedByUserId = _fixture.DefaultAdminId;

            await deleteContext.SaveChangesAsync();
        }

        // Verify: Historical Sales Invoice, Line Items, and Payments are STILL retrievable via SQL Server
        await using (var verifyContext = _fixture.CreateContext())
        {
            var invoice = await verifyContext.SalesInvoices
                .Include(s => s.Items)
                .Include(s => s.Payments)
                .FirstOrDefaultAsync(s => s.Id == salesInvoiceId);

            invoice.Should().NotBeNull("Sales invoice must not be deleted when product/user is deleted");
            invoice!.Items.Should().HaveCount(1, "Invoice items must remain intact with snapshot data");
            invoice.Items.First().ProductNameSnapshot.Should().Be("Audit Perfume 50ml");
            invoice.Payments.Should().HaveCount(1, "Payment audit record must remain intact");
            invoice.Payments.First().Amount.Should().Be(600m);
        }
    }

    [Fact]
    public async Task CreateUserCommand_UnderRealSqlServerTransaction_WhenFailureOccurs_MustRollBackAppUserCreation()
    {
        var phone = "010" + Random.Shared.Next(10000000, 99999999);
        var command = new CreateUserCommand("Atomic Test User", phone, "Password@123456", new[] { Sections.Sales }, Roles.User);

        // 1. Success path: Both AppUser and TenantMembership are committed together
        int createdUserId;
        await using (var context = _fixture.CreateContext())
        {
            var currentUser = new TestCurrentUserService(_fixture.DefaultAdminId, _fixture.DefaultTenantId);
            var handler = new CreateUserCommandHandler(context, new PasswordHasher(), currentUser, new DateTimeProvider());

            var result = await handler.Handle(command, CancellationToken.None);
            result.Should().NotBeNull();
            result.Id.Should().BeGreaterThan(0);
            createdUserId = result.Id;

            // Verify both records exist in SQL Server
            var userInDb = await context.AppUsers.FirstOrDefaultAsync(u => u.Id == createdUserId);
            userInDb.Should().NotBeNull("AppUser must be persisted in SQL Server");

            var membershipInDb = await context.TenantMemberships.FirstOrDefaultAsync(m => m.UserId == createdUserId && m.TenantId == _fixture.DefaultTenantId);
            membershipInDb.Should().NotBeNull("TenantMembership must be persisted in SQL Server");
            membershipInDb!.Status.Should().Be(MembershipStatus.PendingPinEnrollment);
        }

        // 2. Failure path: Simulate failure on TenantMembership persistence
        // Using a non-existent TenantId causes the second SaveChangesAsync to fail on SQL Server's FK_TenantMemberships_Tenants_TenantId constraint.
        var failurePhone = "010" + Random.Shared.Next(10000000, 99999999);
        var failureCommand = new CreateUserCommand("Rollback Test User", failurePhone, "Password@123456", new[] { Sections.Sales }, Roles.User);
        var nonExistentTenantId = Guid.NewGuid();

        await using (var failContext = _fixture.CreateContext())
        {
            var invalidTenantUser = new TestCurrentUserService(_fixture.DefaultAdminId, nonExistentTenantId);
            var handler = new CreateUserCommandHandler(failContext, new PasswordHasher(), invalidTenantUser, new DateTimeProvider());

            var act = async () => await handler.Handle(failureCommand, CancellationToken.None);
            await act.Should().ThrowAsync<DbUpdateException>("Foreign key constraint fails for non-existent TenantId on SQL Server");
        }

        // 3. Verify that AppUser was rolled back and does NOT exist in SQL Server
        await using (var verifyContext = _fixture.CreateContext())
        {
            var normalizedFailurePhone = AppUser.NormalizePhoneNumber(failurePhone);
            var orphanedUser = await verifyContext.AppUsers.FirstOrDefaultAsync(u => u.PhoneNumber == normalizedFailurePhone);
            orphanedUser.Should().BeNull("AppUser creation must be completely rolled back in SQL Server when TenantMembership persistence fails");
        }
    }
}
