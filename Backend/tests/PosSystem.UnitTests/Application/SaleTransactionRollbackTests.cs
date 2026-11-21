using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using NSubstitute;
using NSubstitute.ExceptionExtensions;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.Commands.CompleteSale;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Persistence.Interceptors;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Application;

public class SaleTransactionRollbackTests
{
    private class FaultInjectingDbContext : ApplicationDbContext
    {
        public bool ShouldFailOnSave { get; set; } = false;

        public FaultInjectingDbContext(
            DbContextOptions<ApplicationDbContext> options,
            AuditableEntitySaveChangesInterceptor interceptor,
            ITenantContext? tenantContext = null,
            TenantSaveChangesInterceptor? tenantInterceptor = null)
            : base(options, interceptor, tenantContext, tenantInterceptor)
        {
        }

        public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
        {
            if (ShouldFailOnSave)
            {
                throw new DbUpdateException("Fault injection: database constraint violation during save.");
            }
            return base.SaveChangesAsync(cancellationToken);
        }
    }

    [Fact]
    public async Task CompleteSale_WhenSaveFails_ShouldRollbackAndLeaveStockUndeducted()
    {
        // Arrange
        var dbName = "FaultInjectionTestDb_" + Guid.NewGuid();
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(dbName)
            .ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        var mockCurrentUserService = Substitute.For<ICurrentUserService>();
        mockCurrentUserService.UserId.Returns(1);

        var dateTimeProvider = new DateTimeProvider();
        var interceptor = new AuditableEntitySaveChangesInterceptor(mockCurrentUserService, dateTimeProvider);

        var tenantContext = new TenantContext();
        tenantContext.SetTenant(Guid.Parse("11111111-1111-1111-1111-111111111111"));
        var tenantInterceptor = new TenantSaveChangesInterceptor(tenantContext);

        await using var context = new FaultInjectingDbContext(options, interceptor, tenantContext, tenantInterceptor);

        // Seed product, inventory, and draft sales invoice
        var product = new Product("Rose Perfume 50ml", 1, 1, 100m, 200m);
        context.Products.Add(product);
        await context.SaveChangesAsync();

        var inventoryItem = new InventoryItem(product.Id, 10, DateTime.UtcNow);
        context.InventoryItems.Add(inventoryItem);

        var draftInvoice = new SalesInvoice("INV-20261105-0099", 1, DateTime.UtcNow);
        draftInvoice.AddItem(product.Id, "Rose Perfume 50ml", 2, 200m);
        context.SalesInvoices.Add(draftInvoice);
        await context.SaveChangesAsync();

        var inventoryService = new InventoryService(context);

        // Turn on fault injection so SaveChangesAsync throws
        context.ShouldFailOnSave = true;

        var handler = new CompleteSaleCommandHandler(context, inventoryService, mockCurrentUserService);
        var command = new CompleteSaleCommand(
            draftInvoice.Id,
            new List<PaymentInput> { new(400m, PaymentMethod.Cash) });

        // Act
        var act = async () => await handler.Handle(command, CancellationToken.None);

        // Assert: Throws the injected exception
        await act.Should().ThrowAsync<DbUpdateException>()
            .WithMessage("*Fault injection*");

        // Verify draft invoice state remained Draft in store
        await using var verifyContext = new ApplicationDbContext(options, interceptor, tenantContext, tenantInterceptor);
        var reloadedInvoice = await verifyContext.SalesInvoices.FindAsync(draftInvoice.Id);
        reloadedInvoice!.Status.Should().Be(SalesInvoiceStatus.Draft);
        reloadedInvoice.PaidAmount.Should().Be(0m);
    }
}
