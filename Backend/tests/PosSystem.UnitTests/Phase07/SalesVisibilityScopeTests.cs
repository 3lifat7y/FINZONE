using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging.Abstractions;
using NSubstitute;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Sales.Queries.GetSalesInvoiceDetails;
using PosSystem.Application.Features.Users.Commands.CreateUser;
using PosSystem.Application.Features.Users.Commands.UpdateUser;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Phase07;

public class SalesVisibilityScopeTests
{
    private static ApplicationDbContext CreateInMemoryContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase("SalesVisibilityTestDb_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        return new ApplicationDbContext(options);
    }

    [Fact]
    public void TenantMembership_DefaultsTo_OwnSalesOnly()
    {
        var tenantId = Guid.NewGuid();
        var membership = new TenantMembership(
            tenantId: tenantId,
            userId: 10,
            role: StoreRoles.Cashier,
            status: MembershipStatus.Active);

        Assert.Equal(SalesVisibilityScope.OwnSalesOnly, membership.SalesVisibilityScope);
    }

    [Fact]
    public void TenantMembership_SetSalesVisibilityScope_ValidatesAllowedValues()
    {
        var tenantId = Guid.NewGuid();
        var membership = new TenantMembership(
            tenantId: tenantId,
            userId: 10,
            role: StoreRoles.Cashier,
            status: MembershipStatus.Active);

        membership.SetSalesVisibilityScope(SalesVisibilityScope.AllSales);
        Assert.Equal(SalesVisibilityScope.AllSales, membership.SalesVisibilityScope);

        membership.SetSalesVisibilityScope(SalesVisibilityScope.OwnSalesOnly);
        Assert.Equal(SalesVisibilityScope.OwnSalesOnly, membership.SalesVisibilityScope);

        Assert.Throws<BusinessRuleValidationException>(() => membership.SetSalesVisibilityScope("InvalidScopeName"));
    }

    [Theory]
    [InlineData("Admin", StoreRoles.Cashier, "OwnSalesOnly", SalesVisibilityScope.AllSales)]
    [InlineData("User", StoreRoles.TenantOwner, "OwnSalesOnly", SalesVisibilityScope.AllSales)]
    [InlineData("User", StoreRoles.Cashier, "AllSales", SalesVisibilityScope.AllSales)]
    [InlineData("User", StoreRoles.Cashier, "OwnSalesOnly", SalesVisibilityScope.OwnSalesOnly)]
    public async Task SalesVisibilityService_ResolvesEffectiveScopeCorrectly(string userRole, string storeRole, string membershipScope, string expectedEffectiveScope)
    {
        using var context = CreateInMemoryContext();
        var tenantId = Guid.NewGuid();

        var currentUserService = Substitute.For<ICurrentUserService>();
        currentUserService.UserId.Returns(42);
        currentUserService.TenantId.Returns(tenantId);
        currentUserService.Role.Returns(userRole);

        var membership = new TenantMembership(
            tenantId,
            42,
            storeRole,
            status: MembershipStatus.Active,
            salesVisibilityScope: membershipScope);

        context.TenantMemberships.Add(membership);
        await context.SaveChangesAsync();

        var service = new SalesVisibilityService(context, currentUserService, NullLogger<SalesVisibilityService>.Instance);

        var effectiveScope = await service.GetEffectiveScopeAsync();

        Assert.Equal(expectedEffectiveScope, effectiveScope);
    }

    [Fact]
    public async Task SalesVisibilityService_ApplySalesFilter_FiltersInvoices_WhenOwnSalesOnly()
    {
        using var context = CreateInMemoryContext();
        var tenantId = Guid.NewGuid();

        var currentUserService = Substitute.For<ICurrentUserService>();
        currentUserService.UserId.Returns(10); // User 10
        currentUserService.TenantId.Returns(tenantId);
        currentUserService.Role.Returns(Roles.User);

        var membership = new TenantMembership(
            tenantId,
            10,
            StoreRoles.Cashier,
            status: MembershipStatus.Active,
            salesVisibilityScope: SalesVisibilityScope.OwnSalesOnly);

        context.TenantMemberships.Add(membership);

        // Invoices
        var invoice1 = new SalesInvoice("INV-001", 10, DateTime.UtcNow); // Own invoice (Cashier 10)
        var invoice2 = new SalesInvoice("INV-002", 20, DateTime.UtcNow); // Other cashier 20
        var invoice3 = new SalesInvoice("INV-003", 20, DateTime.UtcNow); // Cashier 20, completed by 10
        invoice3.AddItem(1, "عطر فاخر", 1, 150m, 100m);
        invoice3.Complete(DateTime.UtcNow, 10);

        context.SalesInvoices.AddRange(invoice1, invoice2, invoice3);
        await context.SaveChangesAsync();

        var service = new SalesVisibilityService(context, currentUserService, NullLogger<SalesVisibilityService>.Instance);

        var filtered = await service.ApplySalesFilterAsync(context.SalesInvoices.AsQueryable());
        var results = await filtered.ToListAsync();

        Assert.Equal(2, results.Count);
        Assert.Contains(results, i => i.InvoiceNumber == "INV-001");
        Assert.Contains(results, i => i.InvoiceNumber == "INV-003");
        Assert.DoesNotContain(results, i => i.InvoiceNumber == "INV-002");
    }

    [Fact]
    public async Task SalesVisibilityService_ApplySalesFilter_ReturnsAll_WhenAllSales()
    {
        using var context = CreateInMemoryContext();
        var tenantId = Guid.NewGuid();

        var currentUserService = Substitute.For<ICurrentUserService>();
        currentUserService.UserId.Returns(10);
        currentUserService.TenantId.Returns(tenantId);
        currentUserService.Role.Returns(Roles.User);

        var membership = new TenantMembership(
            tenantId,
            10,
            StoreRoles.Cashier,
            status: MembershipStatus.Active,
            salesVisibilityScope: SalesVisibilityScope.AllSales);

        context.TenantMemberships.Add(membership);

        var invoice1 = new SalesInvoice("INV-001", 10, DateTime.UtcNow);
        var invoice2 = new SalesInvoice("INV-002", 20, DateTime.UtcNow);

        context.SalesInvoices.AddRange(invoice1, invoice2);
        await context.SaveChangesAsync();

        var service = new SalesVisibilityService(context, currentUserService, NullLogger<SalesVisibilityService>.Instance);

        var filtered = await service.ApplySalesFilterAsync(context.SalesInvoices.AsQueryable());
        var results = await filtered.ToListAsync();

        Assert.Equal(2, results.Count);
    }

    [Fact]
    public async Task CanAccessInvoice_ReturnsFalse_WhenOwnSalesOnly_AndDifferentUser()
    {
        using var context = CreateInMemoryContext();
        var tenantId = Guid.NewGuid();

        var currentUserService = Substitute.For<ICurrentUserService>();
        currentUserService.UserId.Returns(10);
        currentUserService.TenantId.Returns(tenantId);
        currentUserService.Role.Returns(Roles.User);

        var membership = new TenantMembership(
            tenantId,
            10,
            StoreRoles.Cashier,
            status: MembershipStatus.Active,
            salesVisibilityScope: SalesVisibilityScope.OwnSalesOnly);

        context.TenantMemberships.Add(membership);
        await context.SaveChangesAsync();

        var invoiceOther = new SalesInvoice("INV-OTHER", 99, DateTime.UtcNow);
        var invoiceOwn = new SalesInvoice("INV-OWN", 10, DateTime.UtcNow);

        var service = new SalesVisibilityService(context, currentUserService, NullLogger<SalesVisibilityService>.Instance);

        Assert.False(await service.CanAccessInvoiceAsync(invoiceOther));
        Assert.True(await service.CanAccessInvoiceAsync(invoiceOwn));
    }

    [Fact]
    public async Task GetSalesInvoiceDetailsQuery_ThrowsEntityNotFoundException_WhenUserCannotAccessInvoice()
    {
        using var context = CreateInMemoryContext();
        var tenantId = Guid.NewGuid();

        var currentUserService = Substitute.For<ICurrentUserService>();
        currentUserService.UserId.Returns(10);
        currentUserService.TenantId.Returns(tenantId);
        currentUserService.Role.Returns(Roles.User);

        var membership = new TenantMembership(
            tenantId,
            10,
            StoreRoles.Cashier,
            status: MembershipStatus.Active,
            salesVisibilityScope: SalesVisibilityScope.OwnSalesOnly);

        context.TenantMemberships.Add(membership);

        var invoiceOther = new SalesInvoice("INV-OTHER", 99, DateTime.UtcNow);
        context.SalesInvoices.Add(invoiceOther);
        await context.SaveChangesAsync();

        var service = new SalesVisibilityService(context, currentUserService, NullLogger<SalesVisibilityService>.Instance);
        var timeZoneService = Substitute.For<ITimeZoneService>();
        var handler = new GetSalesInvoiceDetailsQueryHandler(context, timeZoneService, service);

        // Attempting to query another user's invoice by ID must throw EntityNotFoundException (404)
        await Assert.ThrowsAsync<EntityNotFoundException>(() =>
            handler.Handle(new GetSalesInvoiceDetailsQuery(invoiceOther.Id), CancellationToken.None));
    }

    [Fact]
    public void CreateUserCommandValidator_Validates_SalesVisibilityScope()
    {
        var validator = new CreateUserCommandValidator();

        var validCommand1 = new CreateUserCommand(
            "أحمد محمد",
            "01001234567",
            "Password123",
            null,
            Roles.User,
            SalesVisibilityScope.OwnSalesOnly);

        var result1 = validator.Validate(validCommand1);
        Assert.True(result1.IsValid);

        var validCommand2 = new CreateUserCommand(
            "أحمد محمد",
            "01001234567",
            "Password123",
            null,
            Roles.User,
            SalesVisibilityScope.AllSales);

        var result2 = validator.Validate(validCommand2);
        Assert.True(result2.IsValid);

        var invalidCommand = new CreateUserCommand(
            "أحمد محمد",
            "01001234567",
            "Password123",
            null,
            Roles.User,
            "InvalidScope");

        var resultInvalid = validator.Validate(invalidCommand);
        Assert.False(resultInvalid.IsValid);
        Assert.Contains(resultInvalid.Errors, e => e.PropertyName == nameof(CreateUserCommand.SalesVisibilityScope));
    }

    [Fact]
    public void UpdateUserCommandValidator_Validates_SalesVisibilityScope()
    {
        var validator = new UpdateUserCommandValidator();

        var validCommand = new UpdateUserCommand(
            5,
            "أحمد محمد",
            "01001234567",
            null,
            null,
            null,
            SalesVisibilityScope.AllSales);

        var result = validator.Validate(validCommand);
        Assert.True(result.IsValid);

        var invalidCommand = new UpdateUserCommand(
            5,
            "أحمد محمد",
            "01001234567",
            null,
            null,
            null,
            "InvalidScope");

        var resultInvalid = validator.Validate(invalidCommand);
        Assert.False(resultInvalid.IsValid);
        Assert.Contains(resultInvalid.Errors, e => e.PropertyName == nameof(UpdateUserCommand.SalesVisibilityScope));
    }
}
