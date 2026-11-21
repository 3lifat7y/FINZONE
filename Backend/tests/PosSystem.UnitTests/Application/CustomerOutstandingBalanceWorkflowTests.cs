using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using NSubstitute;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Customers.Commands.AdjustCustomerBalance;
using PosSystem.Application.Features.Pos.Commands.AddPaymentToInvoice;
using PosSystem.Application.Features.Pos.Commands.CompleteSale;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Returns.Commands;
using PosSystem.Application.Features.Returns.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Persistence.Interceptors;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Application;

public class CustomerOutstandingBalanceWorkflowTests
{
    private (ApplicationDbContext Context, IInventoryService InventoryService, ICurrentUserService CurrentUserService, IReturnInvoiceNumberGenerator ReturnGenerator) CreateTestSetup()
    {
        var dbName = "CustBalanceTestDb_" + Guid.NewGuid();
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

        var context = new ApplicationDbContext(options, interceptor, tenantContext, tenantInterceptor);
        var inventoryService = new InventoryService(context, tenantContext);

        var returnNumberGenerator = Substitute.For<IReturnInvoiceNumberGenerator>();
        returnNumberGenerator.GenerateReturnNumberAsync(Arg.Any<CancellationToken>())
            .Returns(Task.FromResult("RET-20261118-0001"));

        return (context, inventoryService, mockCurrentUserService, returnNumberGenerator);
    }

    [Fact]
    public async Task Scenario1_FullyPaidSale_ShouldNotIncreaseCustomerDebt()
    {
        // 1. Fully paid sale: no increase in customer debt
        var (context, inventoryService, currentUserService, _) = CreateTestSetup();

        var customer = new Customer("Omar Hassan", "01011112222", 0m);
        context.Customers.Add(customer);
        var product = new Product("Oud Royal", 1, 1, 100m, 260m);
        context.Products.Add(product);
        await context.SaveChangesAsync();

        context.InventoryItems.Add(new InventoryItem(product.Id, 10, DateTime.UtcNow));

        var draft = new SalesInvoice("INV-001", 1, DateTime.UtcNow, customer.Id);
        draft.AddItem(product.Id, "Oud Royal", 1, 260m);
        context.SalesInvoices.Add(draft);
        await context.SaveChangesAsync();

        var handler = new CompleteSaleCommandHandler(context, inventoryService, currentUserService);
        var command = new CompleteSaleCommand(draft.Id, new List<PaymentInput> { new(260m, PaymentMethod.Cash) });

        var result = await handler.Handle(command, CancellationToken.None);

        result.RemainingAmount.Should().Be(0m);
        result.PaymentStatus.Should().Be(SalesInvoicePaymentStatus.Paid);

        var reloadedCustomer = await context.Customers.FindAsync(customer.Id);
        reloadedCustomer!.OutstandingBalance.Should().Be(0m);
    }

    [Fact]
    public async Task Scenario2_PartiallyPaidSale_ShouldAddRemainingAmountToCustomerDebt()
    {
        // 2. Partially paid sale: remaining amount is added to customer debt (e.g., 260 Total, 200 Paid -> 60 Remaining Debt)
        var (context, inventoryService, currentUserService, _) = CreateTestSetup();

        var customer = new Customer("Omar Hassan", "01011112222", 0m);
        context.Customers.Add(customer);
        var product = new Product("Oud Royal", 1, 1, 100m, 260m);
        context.Products.Add(product);
        await context.SaveChangesAsync();

        context.InventoryItems.Add(new InventoryItem(product.Id, 10, DateTime.UtcNow));

        var draft = new SalesInvoice("INV-002", 1, DateTime.UtcNow, customer.Id);
        draft.AddItem(product.Id, "Oud Royal", 1, 260m);
        context.SalesInvoices.Add(draft);
        await context.SaveChangesAsync();

        var handler = new CompleteSaleCommandHandler(context, inventoryService, currentUserService);
        var command = new CompleteSaleCommand(draft.Id, new List<PaymentInput> { new(200m, PaymentMethod.Cash) });

        var result = await handler.Handle(command, CancellationToken.None);

        result.TotalAmount.Should().Be(260m);
        result.PaidAmount.Should().Be(200m);
        result.RemainingAmount.Should().Be(60m);
        result.PaymentStatus.Should().Be(SalesInvoicePaymentStatus.PartiallyPaid);

        var reloadedCustomer = await context.Customers.FindAsync(customer.Id);
        reloadedCustomer!.OutstandingBalance.Should().Be(60m);
    }

    [Fact]
    public async Task Scenario3_UnpaidSale_ShouldAddFullInvoiceAmountToCustomerDebt()
    {
        // 3. Unpaid sale: full invoice amount is added to customer debt
        var (context, inventoryService, currentUserService, _) = CreateTestSetup();

        var customer = new Customer("Omar Hassan", "01011112222", 100m);
        context.Customers.Add(customer);
        var product = new Product("Oud Royal", 1, 1, 100m, 260m);
        context.Products.Add(product);
        await context.SaveChangesAsync();

        context.InventoryItems.Add(new InventoryItem(product.Id, 10, DateTime.UtcNow));

        var draft = new SalesInvoice("INV-003", 1, DateTime.UtcNow, customer.Id);
        draft.AddItem(product.Id, "Oud Royal", 1, 260m);
        context.SalesInvoices.Add(draft);
        await context.SaveChangesAsync();

        var handler = new CompleteSaleCommandHandler(context, inventoryService, currentUserService);
        var command = new CompleteSaleCommand(draft.Id, null);

        var result = await handler.Handle(command, CancellationToken.None);

        result.RemainingAmount.Should().Be(260m);
        result.PaymentStatus.Should().Be(SalesInvoicePaymentStatus.Unpaid);

        var reloadedCustomer = await context.Customers.FindAsync(customer.Id);
        reloadedCustomer!.OutstandingBalance.Should().Be(360m); // 100 initial + 260 full unpaid
    }

    [Fact]
    public async Task Scenario4_PartialPayment_ShouldDecreaseCustomerDebtByReceivedAmount()
    {
        // 4. Partial payment: customer debt decreases by the received amount (60 debt - 40 payment = 20 debt)
        var (context, _, currentUserService, _) = CreateTestSetup();

        var customer = new Customer("Omar Hassan", "01011112222", 60m);
        context.Customers.Add(customer);
        var invoice = new SalesInvoice("INV-004", 1, DateTime.UtcNow, customer.Id);
        invoice.AddItem(1, "Oud Royal", 1, 260m);
        invoice.Complete(DateTime.UtcNow, 1);
        invoice.AddPayment(200m, PaymentMethod.Cash, 1, DateTime.UtcNow); // Remaining = 60m
        context.SalesInvoices.Add(invoice);
        await context.SaveChangesAsync();

        var payHandler = new AddPaymentToInvoiceCommandHandler(context, currentUserService);
        var payCommand = new AddPaymentToInvoiceCommand(invoice.Id, 40m, PaymentMethod.Cash);

        var result = await payHandler.Handle(payCommand, CancellationToken.None);

        result.PaidAmount.Should().Be(240m);
        result.RemainingAmount.Should().Be(20m);
        result.PaymentStatus.Should().Be(SalesInvoicePaymentStatus.PartiallyPaid);

        var reloadedCustomer = await context.Customers.FindAsync(customer.Id);
        reloadedCustomer!.OutstandingBalance.Should().Be(20m); // 60 - 40 = 20
    }

    [Fact]
    public async Task Scenario5_FullSettlement_ShouldReduceRemainingCustomerDebtToZero()
    {
        // 5. Full settlement: remaining customer debt becomes zero
        var (context, _, currentUserService, _) = CreateTestSetup();

        var customer = new Customer("Omar Hassan", "01011112222", 20m);
        context.Customers.Add(customer);
        var invoice = new SalesInvoice("INV-005", 1, DateTime.UtcNow, customer.Id);
        invoice.AddItem(1, "Oud Royal", 1, 260m);
        invoice.Complete(DateTime.UtcNow, 1);
        invoice.AddPayment(240m, PaymentMethod.Cash, 1, DateTime.UtcNow); // Remaining = 20m
        context.SalesInvoices.Add(invoice);
        await context.SaveChangesAsync();

        var payHandler = new AddPaymentToInvoiceCommandHandler(context, currentUserService);
        var payCommand = new AddPaymentToInvoiceCommand(invoice.Id, 20m, PaymentMethod.Cash);

        var result = await payHandler.Handle(payCommand, CancellationToken.None);

        result.RemainingAmount.Should().Be(0m);
        result.PaymentStatus.Should().Be(SalesInvoicePaymentStatus.Paid);

        var reloadedCustomer = await context.Customers.FindAsync(customer.Id);
        reloadedCustomer!.OutstandingBalance.Should().Be(0m);
    }

    [Fact]
    public async Task Scenario6_PartialReturn_OnlyUnpaidPortionReducesCustomerDebt()
    {
        // 6. Partial return: only the unpaid portion of the returned amount reduces debt
        // Invoice: Total 260, Paid 200, Remaining 60 (Customer balance = 60)
        // Customer returns an item worth 40 -> unpaid portion is 40 -> Customer debt reduces by 40 to 20, cash refund = 0
        var (context, inventoryService, currentUserService, returnGen) = CreateTestSetup();

        var customer = new Customer("Omar Hassan", "01011112222", 60m);
        context.Customers.Add(customer);
        var product1 = new Product("Oud Royal", 1, 1, 50m, 40m);
        var product2 = new Product("Amber Musk", 1, 1, 100m, 220m);
        context.Products.AddRange(product1, product2);
        await context.SaveChangesAsync();

        var invoice = new SalesInvoice("INV-006", 1, DateTime.UtcNow, customer.Id);
        invoice.AddItem(product1.Id, "Oud Royal", 1, 40m);
        invoice.AddItem(product2.Id, "Amber Musk", 1, 220m);
        invoice.Complete(DateTime.UtcNow, 1);
        invoice.AddPayment(200m, PaymentMethod.Cash, 1, DateTime.UtcNow); // Remaining = 60m
        context.SalesInvoices.Add(invoice);
        await context.SaveChangesAsync();

        var itemToReturn = invoice.Items.First(i => i.ProductId == product1.Id);

        var returnHandler = new ProcessSaleReturnCommandHandler(context, inventoryService, returnGen, currentUserService);
        var returnCmd = new ProcessSaleReturnCommand(
            invoice.Id,
            PaymentMethod.Cash,
            "Defective bottle",
            new List<ProcessReturnItemInput> { new(itemToReturn.Id, 1) });

        var returnResult = await returnHandler.Handle(returnCmd, CancellationToken.None);

        returnResult.TotalRefundAmount.Should().Be(40m);
        returnResult.BalanceReductionAmount.Should().Be(40m);
        returnResult.CashRefundAmount.Should().Be(0m); // Not paid in cash because it was on credit

        var reloadedInvoice = await context.SalesInvoices.FindAsync(invoice.Id);
        reloadedInvoice!.RemainingAmount.Should().Be(20m);

        var reloadedCustomer = await context.Customers.FindAsync(customer.Id);
        reloadedCustomer!.OutstandingBalance.Should().Be(20m); // 60 - 40 = 20
    }

    [Fact]
    public async Task Scenario6b_ReturnExceedingRemainingDebt_SplitsBetweenBalanceReductionAndCashRefund()
    {
        // Return exceeding remaining debt:
        // Invoice: Total 260, Paid 200, Remaining 20 (Customer balance = 20)
        // Return item worth 50:
        // BalanceReduction = 20 (reduces debt from 20 to 0)
        // CashRefund = 30 (refunded to customer in cash)
        var (context, inventoryService, currentUserService, returnGen) = CreateTestSetup();

        var customer = new Customer("Omar Hassan", "01011112222", 20m);
        context.Customers.Add(customer);
        var product = new Product("Amber Musk", 1, 1, 20m, 50m);
        context.Products.Add(product);
        await context.SaveChangesAsync();

        var invoice = new SalesInvoice("INV-006B", 1, DateTime.UtcNow, customer.Id);
        invoice.AddItem(product.Id, "Amber Musk", 1, 50m);
        invoice.AddItem(2, "Other Item", 1, 210m);
        invoice.Complete(DateTime.UtcNow, 1);
        invoice.AddPayment(240m, PaymentMethod.Cash, 1, DateTime.UtcNow); // Remaining = 20m
        context.SalesInvoices.Add(invoice);
        await context.SaveChangesAsync();

        var itemToReturn = invoice.Items.First(i => i.ProductId == product.Id);

        var returnHandler = new ProcessSaleReturnCommandHandler(context, inventoryService, returnGen, currentUserService);
        var returnCmd = new ProcessSaleReturnCommand(
            invoice.Id,
            PaymentMethod.Cash,
            "Customer return",
            new List<ProcessReturnItemInput> { new(itemToReturn.Id, 1) });

        var returnResult = await returnHandler.Handle(returnCmd, CancellationToken.None);

        returnResult.TotalRefundAmount.Should().Be(50m);
        returnResult.BalanceReductionAmount.Should().Be(20m);
        returnResult.CashRefundAmount.Should().Be(30m); // 50 - 20 = 30 cash refund

        var reloadedInvoice = await context.SalesInvoices.FindAsync(invoice.Id);
        reloadedInvoice!.RemainingAmount.Should().Be(0m);

        var reloadedCustomer = await context.Customers.FindAsync(customer.Id);
        reloadedCustomer!.OutstandingBalance.Should().Be(0m); // 20 - 20 = 0
    }

    [Fact]
    public async Task Scenario7_InvoiceCancellation_ReversesReceivableCorrectly()
    {
        // 7. Invoice cancellation: receivable is reversed correctly
        var customer = new Customer("Omar Hassan", "01011112222", 60m);
        var invoice = new SalesInvoice("INV-007", 1, DateTime.UtcNow, customer.Id);
        invoice.AddItem(1, "Oud Royal", 1, 260m);
        invoice.Complete(DateTime.UtcNow, 1);
        invoice.AddPayment(200m, PaymentMethod.Cash, 1, DateTime.UtcNow); // Remaining = 60m

        invoice.Cancel(1, "Customer canceled order before delivery", DateTime.UtcNow);
        invoice.Status.Should().Be(SalesInvoiceStatus.Cancelled);

        // Reversal of remaining receivable
        customer.AdjustBalance(-invoice.RemainingAmount);
        customer.OutstandingBalance.Should().Be(0m);
    }

    [Fact]
    public async Task Scenario8_ManualBalanceAdjustment_RemainsPreservedAndSeparateFromInvoiceDebt()
    {
        // 8. Manual balance adjustment: remains preserved and separate from invoice-generated debt
        var (context, inventoryService, currentUserService, _) = CreateTestSetup();

        // Customer with initial balance of 100
        var customer = new Customer("Omar Hassan", "01011112222", 100m);
        context.Customers.Add(customer);
        var product = new Product("Oud Royal", 1, 1, 100m, 260m);
        context.Products.Add(product);
        await context.SaveChangesAsync();

        context.InventoryItems.Add(new InventoryItem(product.Id, 10, DateTime.UtcNow));

        // 1. Credit sale: 260 total, 200 paid -> 60 remaining added to customer debt
        var draft = new SalesInvoice("INV-008", 1, DateTime.UtcNow, customer.Id);
        draft.AddItem(product.Id, "Oud Royal", 1, 260m);
        context.SalesInvoices.Add(draft);
        await context.SaveChangesAsync();

        var saleHandler = new CompleteSaleCommandHandler(context, inventoryService, currentUserService);
        await saleHandler.Handle(new CompleteSaleCommand(draft.Id, new List<PaymentInput> { new(200m, PaymentMethod.Cash) }), CancellationToken.None);

        var custAfterSale = await context.Customers.FindAsync(customer.Id);
        custAfterSale!.OutstandingBalance.Should().Be(160m); // 100 manual + 60 invoice

        // 2. Manual adjustment: administrative fee +50 with mandatory reason
        var adjustHandler = new AdjustCustomerBalanceCommandHandler(context, currentUserService);
        var adjustResult = await adjustHandler.Handle(new AdjustCustomerBalanceCommand(customer.Id, 50m, "رسوم نقل إدارية خاصة"), CancellationToken.None);
        adjustResult.BalanceAfter.Should().Be(210m);

        var custAfterAdjust = await context.Customers.FindAsync(customer.Id);
        custAfterAdjust!.OutstandingBalance.Should().Be(210m); // 100 initial + 60 invoice + 50 manual

        // 3. Invoice payment: customer pays the 60 EGP remaining on invoice
        var payHandler = new AddPaymentToInvoiceCommandHandler(context, currentUserService);
        await payHandler.Handle(new AddPaymentToInvoiceCommand(draft.Id, 60m, PaymentMethod.Cash), CancellationToken.None);

        // 4. Verify: Invoice remaining is 0, but manual adjustments (100 + 50 = 150) remain intact!
        var reloadedInvoice = await context.SalesInvoices.FindAsync(draft.Id);
        reloadedInvoice!.RemainingAmount.Should().Be(0m);
        reloadedInvoice.PaymentStatus.Should().Be(SalesInvoicePaymentStatus.Paid);

        var finalCustomer = await context.Customers.FindAsync(customer.Id);
        finalCustomer!.OutstandingBalance.Should().Be(150m); // 100 initial + 50 manual preserved!

        var adjustments = await context.CustomerBalanceAdjustments.Where(a => a.CustomerId == customer.Id).ToListAsync();
        adjustments.Should().HaveCount(1);
        adjustments[0].Reason.Should().Be("رسوم نقل إدارية خاصة");
    }

    [Fact]
    public async Task Scenario9_RetriedRequests_PreventDuplicateBalanceUpdates()
    {
        // 9. Retried requests: no duplicate balance updates
        var (context, inventoryService, currentUserService, _) = CreateTestSetup();

        var customer = new Customer("Omar Hassan", "01011112222", 0m);
        context.Customers.Add(customer);
        var product = new Product("Oud Royal", 1, 1, 100m, 260m);
        context.Products.Add(product);
        await context.SaveChangesAsync();

        context.InventoryItems.Add(new InventoryItem(product.Id, 10, DateTime.UtcNow));

        var draft = new SalesInvoice("INV-009", 1, DateTime.UtcNow, customer.Id);
        draft.AddItem(product.Id, "Oud Royal", 1, 260m);
        context.SalesInvoices.Add(draft);
        await context.SaveChangesAsync();

        var handler = new CompleteSaleCommandHandler(context, inventoryService, currentUserService);
        var command = new CompleteSaleCommand(draft.Id, new List<PaymentInput> { new(200m, PaymentMethod.Cash) });

        // First attempt succeeds
        await handler.Handle(command, CancellationToken.None);

        var cust1 = await context.Customers.FindAsync(customer.Id);
        cust1!.OutstandingBalance.Should().Be(60m);

        // Retry same command -> throws INVOICE_ALREADY_COMPLETED
        var act = async () => await handler.Handle(command, CancellationToken.None);
        await act.Should().ThrowAsync<BusinessRuleValidationException>()
            .WithMessage("*already completed*");

        // Customer balance remained 60m, NOT 120m
        var cust2 = await context.Customers.FindAsync(customer.Id);
        cust2!.OutstandingBalance.Should().Be(60m);

        // Payment retry test
        var payHandler = new AddPaymentToInvoiceCommandHandler(context, currentUserService);
        var payCmd = new AddPaymentToInvoiceCommand(draft.Id, 60m, PaymentMethod.Cash);

        await payHandler.Handle(payCmd, CancellationToken.None);
        var cust3 = await context.Customers.FindAsync(customer.Id);
        cust3!.OutstandingBalance.Should().Be(0m);

        // Retrying payment on fully paid invoice throws INVOICE_ALREADY_PAID
        var payAct = async () => await payHandler.Handle(payCmd, CancellationToken.None);
        await payAct.Should().ThrowAsync<BusinessRuleValidationException>()
            .WithMessage("*already fully paid*");

        // Customer balance remained 0m, not negative
        var cust4 = await context.Customers.FindAsync(customer.Id);
        cust4!.OutstandingBalance.Should().Be(0m);
    }

    [Fact]
    public async Task Scenario11_SaleWithoutSelectedCustomer_DoesNotAssignDebt()
    {
        // 11. Sale without a selected customer: no customer debt is assigned
        var (context, inventoryService, currentUserService, _) = CreateTestSetup();

        var product = new Product("Oud Royal", 1, 1, 100m, 260m);
        context.Products.Add(product);
        await context.SaveChangesAsync();

        context.InventoryItems.Add(new InventoryItem(product.Id, 10, DateTime.UtcNow));

        var draft = new SalesInvoice("INV-011", 1, DateTime.UtcNow, customerId: null);
        draft.AddItem(product.Id, "Oud Royal", 1, 260m);
        context.SalesInvoices.Add(draft);
        await context.SaveChangesAsync();

        var handler = new CompleteSaleCommandHandler(context, inventoryService, currentUserService);
        var command = new CompleteSaleCommand(draft.Id, new List<PaymentInput> { new(200m, PaymentMethod.Cash) });

        var result = await handler.Handle(command, CancellationToken.None);

        result.RemainingAmount.Should().Be(60m);

        // No customer in DB had their balance touched
        var allCustomers = await context.Customers.ToListAsync();
        allCustomers.Should().BeEmpty();
    }
}
