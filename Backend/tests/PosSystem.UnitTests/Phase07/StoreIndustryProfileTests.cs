using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using NSubstitute;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.Queries.GetStoreIndustryProfile;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;
using Xunit;

namespace PosSystem.UnitTests.Phase07;

public class StoreIndustryProfileTests
{
    private static ApplicationDbContext CreateInMemoryContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase("StoreIndustryProfileTestDb_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        return new ApplicationDbContext(options);
    }

    [Fact]
    public async Task Handle_WhenTenantContextEmpty_ReturnsInvalidProfile()
    {
        // Arrange
        using var context = CreateInMemoryContext();
        var tenantContext = Substitute.For<ITenantContext>();
        tenantContext.TenantId.Returns((Guid?)null);

        var handler = new GetStoreIndustryProfileQueryHandler(context, tenantContext);

        // Act
        var result = await handler.Handle(new GetStoreIndustryProfileQuery(), CancellationToken.None);

        // Assert
        result.Should().NotBeNull();
        result.HasValidProfile.Should().BeFalse();
        result.TenantId.Should().Be(Guid.Empty);
        result.IndustryCode.Should().BeEmpty();
        result.Capabilities.Should().BeEmpty();
    }

    [Fact]
    public async Task Handle_WhenTenantProfileNotFound_ReturnsInvalidProfileWithStoreName()
    {
        // Arrange
        using var context = CreateInMemoryContext();
        var tenantId = Guid.NewGuid();
        var tenant = new Tenant(tenantId, "مطعم الفيروز", "fayrouz", true);
        context.Tenants.Add(tenant);
        await context.SaveChangesAsync();

        var tenantContext = Substitute.For<ITenantContext>();
        tenantContext.TenantId.Returns(tenantId);

        var handler = new GetStoreIndustryProfileQueryHandler(context, tenantContext);

        // Act
        var result = await handler.Handle(new GetStoreIndustryProfileQuery(), CancellationToken.None);

        // Assert
        result.Should().NotBeNull();
        result.HasValidProfile.Should().BeFalse();
        result.TenantId.Should().Be(tenantId);
        result.StoreName.Should().Be("مطعم الفيروز");
        result.IndustryCode.Should().BeEmpty();
        result.Capabilities.Should().BeEmpty();
    }

    [Fact]
    public async Task Handle_WhenTenantProfileExists_ReturnsMappedIndustrySubtypeAndCapabilities()
    {
        // Arrange
        using var context = CreateInMemoryContext();
        var tenantId = Guid.NewGuid();
        var tenant = new Tenant(tenantId, "كافيه وكوفي شوب الرواق", "alrewak", true);
        context.Tenants.Add(tenant);

        var industry = new Industry(
            code: "RESTAURANT_CAFE",
            name: "Restaurants & Cafes",
            nameAr: "المطاعم والمقاهي",
            description: "Cafes and dining",
            icon: "utensils",
            displayOrder: 1);
        context.Industries.Add(industry);

        var subtype = new BusinessSubtype(
            code: "REST_CAFE",
            industryCode: "RESTAURANT_CAFE",
            name: "Cafe & Coffee Shop",
            nameAr: "مقهى وكافيه",
            description: "Coffee and drinks",
            descriptionAr: "مشروبات وقهوة",
            displayOrder: 1,
            isActive: true,
            defaultCapabilitiesJson: "[\"KitchenOrders\", \"QuickCheckout\"]",
            defaultConfigurationsJson: "{}");
        context.BusinessSubtypes.Add(subtype);

        var profile = new TenantIndustryProfile(
            tenantId: tenantId,
            industryCode: "RESTAURANT_CAFE",
            subtypeCode: "REST_CAFE",
            configuredCapabilitiesJson: "[\"KitchenOrders\", \"DeliveryOrders\", \"TableManagement\"]",
            customConfigurationsJson: "{\"enableOrderTypes\": true}");
        context.TenantIndustryProfiles.Add(profile);

        await context.SaveChangesAsync();

        var tenantContext = Substitute.For<ITenantContext>();
        tenantContext.TenantId.Returns(tenantId);

        var handler = new GetStoreIndustryProfileQueryHandler(context, tenantContext);

        // Act
        var result = await handler.Handle(new GetStoreIndustryProfileQuery(), CancellationToken.None);

        // Assert
        result.Should().NotBeNull();
        result.HasValidProfile.Should().BeTrue();
        result.TenantId.Should().Be(tenantId);
        result.StoreName.Should().Be("كافيه وكوفي شوب الرواق");
        result.IndustryCode.Should().Be("RESTAURANT_CAFE");
        result.IndustryNameAr.Should().Be("المطاعم والمقاهي");
        result.IndustryNameEn.Should().Be("Restaurants & Cafes");
        result.SubtypeCode.Should().Be("REST_CAFE");
        result.SubtypeNameAr.Should().Be("مقهى وكافيه");
        result.Icon.Should().Be("utensils");
        result.Capabilities.Should().BeEquivalentTo(new[] { "KitchenOrders", "DeliveryOrders", "TableManagement" });
        result.CustomConfigurationsJson.Should().Be("{\"enableOrderTypes\": true}");
    }

    [Fact]
    public async Task Handle_WhenConfiguredCapabilitiesJsonCorrupt_ReturnsEmptyCapabilitiesWithoutThrowing()
    {
        // Arrange
        using var context = CreateInMemoryContext();
        var tenantId = Guid.NewGuid();
        var profile = new TenantIndustryProfile(
            tenantId: tenantId,
            industryCode: "RETAIL_GENERAL",
            subtypeCode: "RETAIL_GENERAL",
            configuredCapabilitiesJson: "{INVALID_JSON_ARRAY}");
        context.TenantIndustryProfiles.Add(profile);
        await context.SaveChangesAsync();

        var tenantContext = Substitute.For<ITenantContext>();
        tenantContext.TenantId.Returns(tenantId);

        var handler = new GetStoreIndustryProfileQueryHandler(context, tenantContext);

        // Act
        var result = await handler.Handle(new GetStoreIndustryProfileQuery(), CancellationToken.None);

        // Assert
        result.Should().NotBeNull();
        result.HasValidProfile.Should().BeTrue();
        result.Capabilities.Should().BeEmpty();
    }
}
