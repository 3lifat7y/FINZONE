using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using NSubstitute;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.Commands.CompleteSale;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Products.Commands.CreateProduct;
using PosSystem.Application.Features.Products.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Persistence.Interceptors;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Application;

public class ProductIndustryAttributesTests
{
    private static ApplicationDbContext CreateInMemoryContext(Guid? tenantId = null)
    {
        var dbName = "IndustryAttrsDb_" + Guid.NewGuid();
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(dbName)
            .ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        var currentUser = Substitute.For<ICurrentUserService>();
        currentUser.UserId.Returns(1);

        var interceptor = new AuditableEntitySaveChangesInterceptor(currentUser, new DateTimeProvider());
        var tenantCtx = new TenantContext();
        tenantCtx.SetTenant(tenantId ?? Guid.Parse("11111111-1111-1111-1111-111111111111"));
        var tenantInterceptor = new TenantSaveChangesInterceptor(tenantCtx);

        return new ApplicationDbContext(options, interceptor, tenantCtx, tenantInterceptor);
    }

    [Fact]
    public void ValidateAndNormalize_ShouldMergeProductKindAndAllowOpenPrice_AndReturnCompactJson()
    {
        var json = "{ \"unitOfMeasure\": \"ورقة\", \"isService\": true }";

        var normalized = ProductAttributesSchema.ValidateAndNormalize(
            json,
            "GENERAL_RETAIL",
            explicitProductKind: "Service",
            explicitAllowOpenPrice: true);

        normalized.Should().NotBeNullOrWhiteSpace();
        ProductAttributesSchema.ExtractProductKind(normalized).Should().Be("Service");
        ProductAttributesSchema.ExtractAllowOpenPrice(normalized).Should().BeTrue();
        ProductAttributesSchema.IsStockExempt(normalized).Should().BeTrue();
    }

    [Theory]
    [InlineData("not-json")]
    [InlineData("[1, 2, 3]")]
    public void ValidateAndNormalize_WithMalformedOrNonObjectJson_ShouldThrow(string invalidJson)
    {
        var act = () => ProductAttributesSchema.ValidateAndNormalize(invalidJson, "RETAIL_FOOD");
        act.Should().Throw<BusinessRuleValidationException>();
    }

    [Fact]
    public void ValidateAndNormalize_WhenMenuDishDeclaredOutsideRestaurant_ShouldThrow()
    {
        var act = () => ProductAttributesSchema.ValidateAndNormalize(
            "{\"preparationStation\":\"HotKitchen\"}",
            "HEALTHCARE_PHARMACY",
            explicitProductKind: "MenuDish");

        act.Should().Throw<BusinessRuleValidationException>();
    }

    [Fact]
    public void ValidateAndNormalize_WhenNegativeWarrantyOrInvalidPharmacyStrips_ShouldThrow()
    {
        var warrantyAct = () => ProductAttributesSchema.ValidateAndNormalize("{\"warrantyMonths\": -6}", "ELECTRONICS");
        warrantyAct.Should().Throw<BusinessRuleValidationException>();

        var stripsAct = () => ProductAttributesSchema.ValidateAndNormalize("{\"stripsPerBox\": 0}", "HEALTHCARE_PHARMACY");
        stripsAct.Should().Throw<BusinessRuleValidationException>();
    }

    [Fact]
    public async Task CreateProduct_WithExternalBarcodeInPharmacy_ShouldPersistProductAndManualBarcode()
    {
        var tenantId = Guid.Parse("22222222-2222-2222-2222-222222222222");
        await using var context = CreateInMemoryContext(tenantId);

        context.TenantIndustryProfiles.Add(new TenantIndustryProfile(tenantId, "HEALTHCARE_PHARMACY", "COMMUNITY_PHARMACY"));
        await context.SaveChangesAsync();

        var barcodeService = Substitute.For<IBarcodeService>();
        barcodeService.DetectSymbology("6221007001234").Returns("EAN_13");
        barcodeService.GenerateBarcodeImagePngBase64("6221007001234", "EAN_13").Returns("base64-img");

        var currentUser = Substitute.For<ICurrentUserService>();
        currentUser.UserId.Returns(1);

        var tenantCtx = Substitute.For<ITenantContext>();
        tenantCtx.IsResolved.Returns(true);
        tenantCtx.TenantId.Returns(tenantId);

        var handler = new CreateProductCommandHandler(context, barcodeService, currentUser, tenantCtx);
        var command = new CreateProductCommand(
            Name: "Panadol Extra 500mg",
            CategoryId: null,
            SupplierId: null,
            DefaultPurchasePrice: 40m,
            SellingPrice: 55m,
            AttributesJson: "{\"activeIngredient\":\"Paracetamol\",\"stripsPerBox\":2,\"tabsPerStrip\":12}",
            ProductKind: "StockItem",
            ExternalBarcode: "6221007001234");

        var result = await handler.Handle(command, CancellationToken.None);

        result.BarcodeNumber.Should().Be("6221007001234");
        result.BarcodeSource.Should().Be("Manual");
        result.ProductKind.Should().Be("StockItem");
        result.AttributesJson.Should().Contain("Paracetamol");
    }

    [Fact]
    public async Task CreateProduct_WithExternalBarcodeOnMenuDish_ShouldRejectPerDec03Policy()
    {
        var tenantId = Guid.Parse("33333333-3333-3333-3333-333333333333");
        await using var context = CreateInMemoryContext(tenantId);

        context.TenantIndustryProfiles.Add(new TenantIndustryProfile(tenantId, "RESTAURANT_CAFE", "FAST_FOOD"));
        await context.SaveChangesAsync();

        var handler = new CreateProductCommandHandler(context);
        var command = new CreateProductCommand(
            Name: "Double Smash Burger",
            CategoryId: null,
            SupplierId: null,
            DefaultPurchasePrice: 60m,
            SellingPrice: 130m,
            AttributesJson: "{\"preparationStation\":\"Grill\"}",
            ProductKind: "MenuDish",
            ExternalBarcode: "6221007009999");

        var act = async () => await handler.Handle(command, CancellationToken.None);
        await act.Should().ThrowAsync<BusinessRuleValidationException>();
    }

    [Fact]
    public async Task CompleteSale_ShouldExemptMenuDishesAndServicesFromStockDeduction_WhileDeductingStockItems()
    {
        var tenantId = Guid.Parse("44444444-4444-4444-4444-444444444444");
        await using var context = CreateInMemoryContext(tenantId);

        var dishProduct = new Product("Chicken Burger", null, null, 50m, 120m, "{\"productKind\":\"MenuDish\"}");
        var serviceProduct = new Product("Gift Wrap", null, null, 5m, 25m, "{\"productKind\":\"Service\",\"isService\":true}");
        var colaProduct = new Product("Cola Can 330ml", null, null, 8m, 15m, "{\"productKind\":\"StockItem\"}");

        context.Products.AddRange(dishProduct, serviceProduct, colaProduct);
        await context.SaveChangesAsync();

        var draft = new SalesInvoice("INV-TEST-001", 1, DateTime.UtcNow);
        draft.AddItem(dishProduct.Id, dishProduct.Name, 2m, 120m);
        draft.AddItem(serviceProduct.Id, serviceProduct.Name, 1m, 25m);
        draft.AddItem(colaProduct.Id, colaProduct.Name, 3m, 15m);
        context.SalesInvoices.Add(draft);
        await context.SaveChangesAsync();

        var inventoryService = Substitute.For<IInventoryService>();
        var currentUser = Substitute.For<ICurrentUserService>();
        currentUser.UserId.Returns(1);

        var handler = new CompleteSaleCommandHandler(context, inventoryService, currentUser);
        var command = new CompleteSaleCommand(draft.Id, new List<PaymentInput> { new(310m, PaymentMethod.Cash) });

        await handler.Handle(command, CancellationToken.None);

        await inventoryService.Received(1).DeductStockAtomicAsync(
            Arg.Is<IReadOnlyList<StockDeductionItem>>(list =>
                list.Count == 1 &&
                list[0].ProductId == colaProduct.Id &&
                list[0].Quantity == 3m),
            Arg.Any<CancellationToken>());
    }
}
