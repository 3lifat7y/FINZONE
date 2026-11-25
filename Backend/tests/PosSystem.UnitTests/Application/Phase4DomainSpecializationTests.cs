using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using NSubstitute;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Dashboard.Queries.GetLowStockAlerts;
using PosSystem.Application.Features.Industry.PromotionsAndVariants;
using PosSystem.Application.Features.Industry.Restaurant;
using PosSystem.Application.Features.Industry.Tracking;
using PosSystem.Application.Features.Inventory.Queries.GetInventoryList;
using PosSystem.Application.Features.Pos.Commands.CompleteSale;
using PosSystem.Application.Features.Pos.Commands.SaveSalesDraft;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Purchases.Commands.ConfirmPurchaseReceiving;
using PosSystem.Application.Features.Purchases.Commands.CreatePurchaseInvoice;
using PosSystem.Application.Features.Purchases.DTOs;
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

public class Phase4DomainSpecializationTests
{
    private static (ApplicationDbContext Context, Guid TenantId, ICurrentUserService UserService) CreateContext(
        string industryCode,
        string role = StoreRoles.TenantOwner)
    {
        var tenantId = Guid.Parse("77777777-7777-7777-7777-777777777777");
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase("Phase4Db_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        var currentUser = Substitute.For<ICurrentUserService>();
        currentUser.UserId.Returns(1);
        currentUser.Role.Returns(role);

        var interceptor = new AuditableEntitySaveChangesInterceptor(currentUser, new DateTimeProvider());
        var tenantCtx = new TenantContext();
        tenantCtx.SetTenant(tenantId);
        var tenantInterceptor = new TenantSaveChangesInterceptor(tenantCtx);

        var ctx = new ApplicationDbContext(options, interceptor, tenantCtx, tenantInterceptor);
        ctx.TenantIndustryProfiles.Add(new TenantIndustryProfile(tenantId, industryCode, industryCode));
        ctx.SaveChanges();
        return (ctx, tenantId, currentUser);
    }

    [Fact]
    public async Task Restaurant_TableLifecycle_Kds_And_MenuDishReturnMarkedWasteWithoutRestock()
    {
        var (ctx, _, user) = CreateContext("RESTAURANT_CAFE");
        var invService = new InventoryService(ctx);
        var dish = new Product("برجر لحم مشوي", null, null, 45m, 120m, "{\"productKind\":\"MenuDish\"}");
        ctx.Products.Add(dish);
        await ctx.SaveChangesAsync();

        var table = await new UpsertRestaurantTableCommandHandler(ctx)
            .Handle(new UpsertRestaurantTableCommand(null, "T-1", "طاولة 1", "الصالة", 4), CancellationToken.None);

        var draft = await new SaveSalesDraftCommandHandler(ctx, user, new SalesInvoiceNumberGenerator(ctx))
            .Handle(new SaveSalesDraftCommand(null, null, new() { new DraftItemInput(dish.Id, 2m) }, "DineIn", null, table.Id), CancellationToken.None);

        var occupiedTable = await ctx.RestaurantTables.FirstAsync(t => t.Id == table.Id);
        occupiedTable.Status.Should().Be(RestaurantTableStatus.Occupied);
        occupiedTable.ActiveDraftId.Should().Be(draft.Id);

        var kot = await new CreateKitchenOrderTicketCommandHandler(ctx)
            .Handle(new CreateKitchenOrderTicketCommand("[{\"name\":\"برجر لحم مشوي\",\"qty\":2}]", "الشواية", draft.Id, table.Id, table.Name), CancellationToken.None);
        kot.Status.Should().Be(KitchenOrderStatus.Pending);

        await new CompleteSaleCommandHandler(ctx, invService, user)
            .Handle(new CompleteSaleCommand(draft.Id, new() { new PaymentInput(240m, PaymentMethod.Cash) }), CancellationToken.None);

        (await ctx.RestaurantTables.FirstAsync(t => t.Id == table.Id)).Status.Should().Be(RestaurantTableStatus.Available);
        (await ctx.InventoryItems.AnyAsync(i => i.ProductId == dish.Id)).Should().BeFalse();

        var soldLineId = (await ctx.SalesInvoiceItems.FirstAsync(i => i.SalesInvoiceId == draft.Id)).Id;
        var returnResult = await new ProcessSaleReturnCommandHandler(ctx, invService, new ReturnInvoiceNumberGenerator(ctx), user)
            .Handle(new ProcessSaleReturnCommand(draft.Id, PaymentMethod.Cash, "طلب ملغي من الصالة", new() { new ProcessReturnItemInput(soldLineId, 1m) }), CancellationToken.None);

        returnResult.TotalRefundAmount.Should().Be(120m);
        var retItem = await ctx.ReturnItems.FirstAsync();
        retItem.Disposition.Should().Be(ReturnDisposition.Waste);
        retItem.RestockToInventory.Should().BeFalse();
        (await ctx.InventoryItems.AnyAsync(i => i.ProductId == dish.Id)).Should().BeFalse();
    }

    [Fact]
    public async Task Supermarket_ReceiveWithExpiry_ShouldDeductFefoOnSale()
    {
        var (ctx, _, user) = CreateContext("RETAIL_FOOD");
        var supplier = new Supplier("المراعي", "01000000001");
        var prod = new Product("حليب طازج 1 لتر", null, null, 30m, 45m, "{\"requiresExpiry\":true}");
        ctx.Suppliers.Add(supplier);
        ctx.Products.Add(prod);
        await ctx.SaveChangesAsync();

        var nearExp = DateTime.UtcNow.Date.AddDays(10);
        var farExp = DateTime.UtcNow.Date.AddDays(40);

        var pur1 = await new CreatePurchaseInvoiceCommandHandler(ctx)
            .Handle(new CreatePurchaseInvoiceCommand("PUR-F-1", supplier.Id, DateTime.UtcNow,
                new() { new PurchaseItemInputDto(prod.Id, 5m, 30m, BatchNumber: "LOT-FAR", ExpiryDate: farExp) }), CancellationToken.None);
        await new ConfirmPurchaseReceivingCommandHandler(ctx, user).Handle(new ConfirmPurchaseReceivingCommand(pur1.Id), CancellationToken.None);

        var pur2 = await new CreatePurchaseInvoiceCommandHandler(ctx)
            .Handle(new CreatePurchaseInvoiceCommand("PUR-F-2", supplier.Id, DateTime.UtcNow,
                new() { new PurchaseItemInputDto(prod.Id, 3m, 30m, BatchNumber: "LOT-NEAR", ExpiryDate: nearExp) }), CancellationToken.None);
        await new ConfirmPurchaseReceivingCommandHandler(ctx, user).Handle(new ConfirmPurchaseReceivingCommand(pur2.Id), CancellationToken.None);

        var draft = await new SaveSalesDraftCommandHandler(ctx, user, new SalesInvoiceNumberGenerator(ctx))
            .Handle(new SaveSalesDraftCommand(null, null, new() { new DraftItemInput(prod.Id, 4m) }), CancellationToken.None);

        await new CompleteSaleCommandHandler(ctx, new InventoryService(ctx), user)
            .Handle(new CompleteSaleCommand(draft.Id, new() { new PaymentInput(180m, PaymentMethod.Cash) }), CancellationToken.None);

        var nearBatch = await ctx.InventoryBatches.FirstAsync(b => b.BatchNumber == "LOT-NEAR");
        var farBatch = await ctx.InventoryBatches.FirstAsync(b => b.BatchNumber == "LOT-FAR");
        nearBatch.RemainingQuantity.Should().Be(0m);
        farBatch.RemainingQuantity.Should().Be(4m);
    }

    [Fact]
    public async Task Pharmacy_ShouldRequireBatchExpiryOnReceive_BlockExpiredSale_AndProtectColdChainReturn()
    {
        var (ctx, _, user) = CreateContext("HEALTHCARE_PHARMACY", StoreRoles.Cashier);
        var supplier = new Supplier("مخزن الدواء", "01100000001");
        var expiredMed = new Product("مضاد حيوي شراب", null, null, 50m, 80m, "{\"requiresExpiry\":true}");
        var insulin = new Product("أنسولين قلم", null, null, 100m, 150m, "{\"isColdChain\":true,\"requiresExpiry\":true}");
        ctx.Suppliers.Add(supplier);
        ctx.Products.AddRange(expiredMed, insulin);
        await ctx.SaveChangesAsync();

        var missingBatchInv = await new CreatePurchaseInvoiceCommandHandler(ctx)
            .Handle(new CreatePurchaseInvoiceCommand("PUR-PH-1", supplier.Id, DateTime.UtcNow,
                new() { new PurchaseItemInputDto(expiredMed.Id, 2m, 50m) }), CancellationToken.None);

        Func<Task> actReceiveMissing = () => new ConfirmPurchaseReceivingCommandHandler(ctx, user)
            .Handle(new ConfirmPurchaseReceivingCommand(missingBatchInv.Id), CancellationToken.None);
        await actReceiveMissing.Should().ThrowAsync<BusinessRuleValidationException>().Where(e => e.ErrorCode == "BATCH_AND_EXPIRY_REQUIRED");

        // Seed an expired batch directly in DB to verify strict checkout blocker
        ctx.InventoryItems.Add(new InventoryItem(expiredMed.Id, 5m, DateTime.UtcNow));
        ctx.InventoryBatches.Add(new InventoryBatch(expiredMed.Id, "EXP-100", DateTime.UtcNow.Date.AddDays(-1), 5m, missingBatchInv.Id, DateTime.UtcNow));
        await ctx.SaveChangesAsync();

        var draft = await new SaveSalesDraftCommandHandler(ctx, user, new SalesInvoiceNumberGenerator(ctx))
            .Handle(new SaveSalesDraftCommand(null, null, new() { new DraftItemInput(expiredMed.Id, 1m) }), CancellationToken.None);

        Func<Task> actSellExpired = () => new CompleteSaleCommandHandler(ctx, new InventoryService(ctx), user)
            .Handle(new CompleteSaleCommand(draft.Id, new() { new PaymentInput(80m, PaymentMethod.Cash) }), CancellationToken.None);
        await actSellExpired.Should().ThrowAsync<BusinessRuleValidationException>().Where(e => e.ErrorCode == "MEDICINE_EXPIRED_SALE_BLOCKED");

        // Cold chain return by Cashier without ManagerOverride must be rejected
        var insulinDraft = await new SaveSalesDraftCommandHandler(ctx, user, new SalesInvoiceNumberGenerator(ctx))
            .Handle(new SaveSalesDraftCommand(null, null, new() { new DraftItemInput(insulin.Id, 1m) }), CancellationToken.None);
        await new CompleteSaleCommandHandler(ctx, new InventoryService(ctx), user)
            .Handle(new CompleteSaleCommand(insulinDraft.Id, new() { new PaymentInput(150m, PaymentMethod.Cash) }), CancellationToken.None);

        var lineId = (await ctx.SalesInvoiceItems.FirstAsync(i => i.SalesInvoiceId == insulinDraft.Id)).Id;
        Func<Task> actColdChain = () => new ProcessSaleReturnCommandHandler(ctx, new InventoryService(ctx), new ReturnInvoiceNumberGenerator(ctx), user)
            .Handle(new ProcessSaleReturnCommand(insulinDraft.Id, PaymentMethod.Cash, "تراجع عميل", new() { new ProcessReturnItemInput(lineId, 1m) }), CancellationToken.None);
        await actColdChain.Should().ThrowAsync<BusinessRuleValidationException>().Where(e => e.ErrorCode == "COLD_CHAIN_MANAGER_REQUIRED");
    }

    [Fact]
    public async Task Fashion_Variants_PurchaseSale_And_DirectExchangeWorkflow()
    {
        var (ctx, _, user) = CreateContext("RETAIL_FASHION");
        var supplier = new Supplier("مصنع النسيج", "01200000001");
        var shirt = new Product("قميص كتان", null, null, 200m, 400m);
        ctx.Suppliers.Add(supplier);
        ctx.Products.Add(shirt);
        await ctx.SaveChangesAsync();

        var variants = await new SaveProductVariantsCommandHandler(ctx).Handle(
            new SaveProductVariantsCommand(shirt.Id, new()
            {
                new ProductVariantInput("M", "أبيض", "SH-M-WHT"),
                new ProductVariantInput("L", "كحلي", "SH-L-NVY", PriceOverride: 450m)
            }),
            CancellationToken.None);

        var vM = variants.Single(v => v.Size == "M");
        var vL = variants.Single(v => v.Size == "L");

        var pur = await new CreatePurchaseInvoiceCommandHandler(ctx)
            .Handle(new CreatePurchaseInvoiceCommand("PUR-FA-1", supplier.Id, DateTime.UtcNow, new()
            {
                new PurchaseItemInputDto(shirt.Id, 4m, 200m, ProductVariantId: vM.Id),
                new PurchaseItemInputDto(shirt.Id, 2m, 220m, ProductVariantId: vL.Id)
            }), CancellationToken.None);
        await new ConfirmPurchaseReceivingCommandHandler(ctx, user).Handle(new ConfirmPurchaseReceivingCommand(pur.Id), CancellationToken.None);

        var invService = new InventoryService(ctx);
        var draft = await new SaveSalesDraftCommandHandler(ctx, user, new SalesInvoiceNumberGenerator(ctx))
            .Handle(new SaveSalesDraftCommand(null, null, new() { new DraftItemInput(shirt.Id, 1m, ProductVariantId: vM.Id) }), CancellationToken.None);
        await new CompleteSaleCommandHandler(ctx, invService, user)
            .Handle(new CompleteSaleCommand(draft.Id, new() { new PaymentInput(400m, PaymentMethod.Cash) }), CancellationToken.None);

        (await ctx.InventoryItems.FirstAsync(i => i.ProductVariantId == vM.Id)).AvailableQuantity.Should().Be(3m);

        var soldLine = await ctx.SalesInvoiceItems.FirstAsync(i => i.SalesInvoiceId == draft.Id);
        var exchangeResult = await new ExchangeFashionItemCommandHandler(
                ctx, invService, new ReturnInvoiceNumberGenerator(ctx), new SalesInvoiceNumberGenerator(ctx), user)
            .Handle(new ExchangeFashionItemCommand(draft.Id, soldLine.Id, 1m, shirt.Id, vL.Id, PaymentMethod.Cash), CancellationToken.None);

        exchangeResult.SettlementDirection.Should().Be("CustomerPays");
        exchangeResult.NetDifferenceAmount.Should().Be(50m);
        (await ctx.InventoryItems.FirstAsync(i => i.ProductVariantId == vM.Id)).AvailableQuantity.Should().Be(4m);
        (await ctx.InventoryItems.FirstAsync(i => i.ProductVariantId == vL.Id)).AvailableQuantity.Should().Be(1m);
    }

    [Fact]
    public async Task Electronics_SerialUnits_ShouldGenerateOnReceive_TrackWarrantyOnSale_AndHandleDefectiveReturn()
    {
        var (ctx, _, user) = CreateContext("ELECTRONICS");
        var supplier = new Supplier("توكيل سامسونج", "01500000001");
        var customer = new Customer("أحمد علي", "01099887766");
        var phone = new Product("Samsung A55", null, null, 14000m, 17500m, "{\"requiresSerial\":true,\"warrantyMonths\":12}");
        ctx.Suppliers.Add(supplier);
        ctx.Customers.Add(customer);
        ctx.Products.Add(phone);
        await ctx.SaveChangesAsync();

        var pur = await new CreatePurchaseInvoiceCommandHandler(ctx)
            .Handle(new CreatePurchaseInvoiceCommand("PUR-EL-1", supplier.Id, DateTime.UtcNow, new()
            {
                new PurchaseItemInputDto(phone.Id, 2m, 14000m, SerialNumbers: new() { "SN-A55-001", "SN-A55-002" })
            }), CancellationToken.None);
        await new ConfirmPurchaseReceivingCommandHandler(ctx, user).Handle(new ConfirmPurchaseReceivingCommand(pur.Id), CancellationToken.None);

        var draft = await new SaveSalesDraftCommandHandler(ctx, user, new SalesInvoiceNumberGenerator(ctx))
            .Handle(new SaveSalesDraftCommand(null, customer.Id, new() { new DraftItemInput(phone.Id, 1m, SerialNumber: "SN-A55-001") }), CancellationToken.None);
        await new CompleteSaleCommandHandler(ctx, new InventoryService(ctx), user)
            .Handle(new CompleteSaleCommand(draft.Id, new() { new PaymentInput(17500m, PaymentMethod.Cash) }), CancellationToken.None);

        var warranty = await new LookupWarrantyBySerialQueryHandler(ctx)
            .Handle(new LookupWarrantyBySerialQuery("SN-A55-001"), CancellationToken.None);
        warranty.Status.Should().Be(SerialUnitStatus.Sold);
        warranty.IsWarrantyActive.Should().BeTrue();
        warranty.CustomerName.Should().Be("أحمد علي");

        var soldLineId = (await ctx.SalesInvoiceItems.FirstAsync(i => i.SalesInvoiceId == draft.Id)).Id;
        await new ProcessSaleReturnCommandHandler(ctx, new InventoryService(ctx), new ReturnInvoiceNumberGenerator(ctx), user)
            .Handle(new ProcessSaleReturnCommand(draft.Id, PaymentMethod.Cash, "شاشة مكسورة",
                new() { new ProcessReturnItemInput(soldLineId, 1m, SerialNumber: "SN-A55-001", Disposition: ReturnDisposition.Defective) }), CancellationToken.None);

        var unit = await ctx.InventorySerialUnits.FirstAsync(u => u.SerialNumber == "SN-A55-001");
        unit.Status.Should().Be(SerialUnitStatus.Defective);
        (await ctx.InventoryItems.FirstAsync(i => i.ProductId == phone.Id)).AvailableQuantity.Should().Be(1m);
    }

    [Fact]
    public async Task GeneralRetail_Services_ShouldBeExcludedFromLowStockAndInventoryLists()
    {
        var (ctx, _, _) = CreateContext("GENERAL_RETAIL");
        var svc = new Product("تصوير مستندات", null, null, 0m, 2m, "{\"productKind\":\"Service\",\"isService\":true}", isService: true);
        var pen = new Product("قلم جاف", null, null, 3m, 7m);
        ctx.Products.AddRange(svc, pen);
        await ctx.SaveChangesAsync();

        ctx.InventoryItems.Add(new InventoryItem(svc.Id, 0m, DateTime.UtcNow));
        ctx.InventoryItems.Add(new InventoryItem(pen.Id, 2m, DateTime.UtcNow));
        await ctx.SaveChangesAsync();

        var alerts = await new GetLowStockAlertsQueryHandler(ctx).Handle(new GetLowStockAlertsQuery(5), CancellationToken.None);
        var invList = await new GetInventoryListQueryHandler(ctx).Handle(new GetInventoryListQuery(), CancellationToken.None);

        alerts.Should().ContainSingle(a => a.ProductId == pen.Id);
        invList.Should().ContainSingle(i => i.ProductId == pen.Id);
    }
}
