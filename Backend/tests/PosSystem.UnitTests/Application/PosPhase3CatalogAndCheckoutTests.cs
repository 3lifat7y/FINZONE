using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using NSubstitute;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.Commands.CompleteSale;
using PosSystem.Application.Features.Pos.Commands.SaveSalesDraft;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Pos.Queries.GetPosCatalog;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Persistence.Interceptors;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Application;

public class PosPhase3CatalogAndCheckoutTests
{
    private static ApplicationDbContext CreateInMemoryContext(Guid? tenantId = null)
    {
        var dbName = "PosPhase3Db_" + Guid.NewGuid();
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(dbName)
            .ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        var currentUser = Substitute.For<ICurrentUserService>();
        currentUser.UserId.Returns(1);

        var interceptor = new AuditableEntitySaveChangesInterceptor(currentUser, new DateTimeProvider());
        var tenantCtx = new TenantContext();
        tenantCtx.SetTenant(tenantId ?? Guid.Parse("55555555-5555-5555-5555-555555555555"));
        var tenantInterceptor = new TenantSaveChangesInterceptor(tenantCtx);

        return new ApplicationDbContext(options, interceptor, tenantCtx, tenantInterceptor);
    }

    [Fact]
    public async Task GetPosCatalog_ShouldReturnNormalizedIndustryCategoriesProductsStockAndActiveDrafts()
    {
        var tenantId = Guid.Parse("55555555-5555-5555-5555-555555555555");
        await using var context = CreateInMemoryContext(tenantId);

        context.TenantIndustryProfiles.Add(new TenantIndustryProfile(tenantId, "FOOD_GROCERY", "SUPERMARKET"));
        var category = new Category("ألبان وأجبان");
        context.Categories.Add(category);
        await context.SaveChangesAsync();

        var scaleProd = new Product("جبنة رومي قديمة", category.Id, null, 280m, 340m, "{\"isScaleItem\":true,\"pluCode\":\"20101\"}");
        var dishProd = new Product("تغليف هدايا", null, null, 0m, 0m, "{\"productKind\":\"Service\",\"isService\":true,\"allowOpenPrice\":true}");
        context.Products.AddRange(scaleProd, dishProd);
        await context.SaveChangesAsync();

        context.InventoryItems.Add(new InventoryItem(scaleProd.Id, 18.5m, DateTime.UtcNow) { TenantId = tenantId });
        var draft = new SalesInvoice("DFT-3001", 1, DateTime.UtcNow);
        draft.SetOrderType("DineIn");
        draft.AddItem(scaleProd.Id, scaleProd.Name, 1m, 340m);
        context.SalesInvoices.Add(draft);
        await context.SaveChangesAsync();

        var handler = new GetPosCatalogQueryHandler(context);
        var catalog = await handler.Handle(new GetPosCatalogQuery(), CancellationToken.None);

        catalog.IndustryCode.Should().Be("RETAIL_FOOD");
        catalog.Categories.Should().ContainSingle(c => c.Name == "ألبان وأجبان");
        catalog.Products.Should().HaveCount(2);

        var cheeseItem = catalog.Products.Single(p => p.Id == scaleProd.Id);
        cheeseItem.AvailableStock.Should().Be(18.5m);
        cheeseItem.IsStockExempt.Should().BeFalse();

        var serviceItem = catalog.Products.Single(p => p.Id == dishProd.Id);
        serviceItem.ProductKind.Should().Be("Service");
        serviceItem.AllowOpenPrice.Should().BeTrue();
        serviceItem.IsStockExempt.Should().BeTrue();

        catalog.ActiveDrafts.Should().ContainSingle(d => d.InvoiceNumber == "DFT-3001" && d.OrderType == "DineIn");
    }

    [Fact]
    public async Task SaveSalesDraft_ShouldAllowUnitSellingPriceOverrideForOpenPriceOrMenuDish_AndRejectForFixedStockItem()
    {
        var tenantId = Guid.Parse("66666666-6666-6666-6666-666666666666");
        await using var context = CreateInMemoryContext(tenantId);

        var openService = new Product("تغليف هدايا خاص", null, null, 5m, 0m, "{\"productKind\":\"Service\",\"allowOpenPrice\":true}");
        var fixedPerfume = new Product("عطر ثابت السعر", null, null, 100m, 250m);
        context.Products.AddRange(openService, fixedPerfume);
        await context.SaveChangesAsync();

        var currentUser = Substitute.For<ICurrentUserService>();
        currentUser.UserId.Returns(1);
        var numGen = Substitute.For<ISalesInvoiceNumberGenerator>();
        numGen.GenerateInvoiceNumberAsync(Arg.Any<CancellationToken>()).Returns("DFT-3002", "DFT-3003");

        var handler = new SaveSalesDraftCommandHandler(context, currentUser, numGen);

        // 1. Open price allowed
        var okDraft = await handler.Handle(
            new SaveSalesDraftCommand(null, null, new List<DraftItemInput> { new(openService.Id, 2m, null, 45m) }),
            CancellationToken.None);
        okDraft.TotalAmount.Should().Be(90m);

        // 2. Fixed price rejects override
        var act = async () => await handler.Handle(
            new SaveSalesDraftCommand(null, null, new List<DraftItemInput> { new(fixedPerfume.Id, 1m, null, 10m) }),
            CancellationToken.None);
        await act.Should().ThrowAsync<BusinessRuleValidationException>();
    }

    [Fact]
    public async Task CompleteSale_ShouldBlockMissingSerialOnSerializedDevice_AndAllowOnceSerialProvided()
    {
        var tenantId = Guid.Parse("77777777-7777-7777-7777-777777777777");
        await using var context = CreateInMemoryContext(tenantId);

        var phone = new Product("آيفون 16 برو", null, null, 45000m, 55000m, "{\"requiresSerial\":true,\"warrantyMonths\":12}");
        context.Products.Add(phone);
        await context.SaveChangesAsync();

        var draftMissing = new SalesInvoice("DFT-SN-01", 1, DateTime.UtcNow);
        draftMissing.AddItem(phone.Id, phone.Name, 1m, 55000m, 45000m, "{\"requiresSerial\":true}");
        context.SalesInvoices.Add(draftMissing);

        var draftValid = new SalesInvoice("DFT-SN-02", 1, DateTime.UtcNow);
        draftValid.AddItem(phone.Id, phone.Name, 1m, 55000m, 45000m, "{\"serialNumber\":\"SN-16PRO-8899\"}");
        context.SalesInvoices.Add(draftValid);
        await context.SaveChangesAsync();

        var inventoryService = Substitute.For<IInventoryService>();
        var currentUser = Substitute.For<ICurrentUserService>();
        currentUser.UserId.Returns(1);

        var handler = new CompleteSaleCommandHandler(context, inventoryService, currentUser);

        var failAct = async () => await handler.Handle(
            new CompleteSaleCommand(draftMissing.Id, new List<PaymentInput> { new(55000m, PaymentMethod.Cash) }),
            CancellationToken.None);
        await failAct.Should().ThrowAsync<BusinessRuleValidationException>();

        var result = await handler.Handle(
            new CompleteSaleCommand(draftValid.Id, new List<PaymentInput> { new(55000m, PaymentMethod.Cash) }),
            CancellationToken.None);
        result.Status.Should().Be(SalesInvoiceStatus.Completed);
    }
}
