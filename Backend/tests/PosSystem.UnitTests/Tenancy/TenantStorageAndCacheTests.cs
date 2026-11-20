using FluentAssertions;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Tenancy;

public class TenantStorageAndCacheTests
{
    private class StaticDateTimeProvider : IDateTimeProvider
    {
        public DateTime UtcNow => new DateTime(2026, 11, 21, 12, 0, 0, DateTimeKind.Utc);
    }

    [Fact]
    public void StorageService_GenerateTenantFilePath_ShouldFollowApprovedPattern()
    {
        var tenantContext = new TenantContext();
        var timeProvider = new StaticDateTimeProvider();
        var storageService = new TenantStorageService(tenantContext, timeProvider);

        var tenantId = Guid.NewGuid();
        var path = storageService.GenerateTenantFilePath(tenantId, "products", "thermal_logo.png");

        path.Should().StartWith($"storage/tenants/{tenantId}/products/2026/11/");
        path.Should().EndWith(".png");
    }

    [Fact]
    public void StorageService_GenerateTenantFilePath_ShouldSanitizeTraversalSequences()
    {
        var tenantContext = new TenantContext();
        var storageService = new TenantStorageService(tenantContext, new StaticDateTimeProvider());
        var tenantId = Guid.NewGuid();

        var path = storageService.GenerateTenantFilePath(tenantId, "../../malicious/module", "../secrets.txt");

        path.Should().NotContain("..");
        path.Should().StartWith($"storage/tenants/{tenantId}/maliciousmodule/2026/11/");
        path.Should().EndWith(".txt");
    }

    [Fact]
    public void StorageService_GetCurrentTenantFilePath_WhenUnresolved_ShouldThrowInvalidOperationException()
    {
        var tenantContext = new TenantContext(); // Unresolved
        var storageService = new TenantStorageService(tenantContext, new StaticDateTimeProvider());

        var act = () => storageService.GetCurrentTenantFilePath("receipts", "receipt.pdf");

        act.Should().Throw<InvalidOperationException>()
            .WithMessage("*tenant context is unresolved or missing*");
    }

    [Fact]
    public void StorageService_GetCurrentTenantFilePath_WhenResolved_ShouldSucceed()
    {
        var tenantContext = new TenantContext();
        var tenantId = Guid.NewGuid();
        tenantContext.SetTenant(tenantId);

        var storageService = new TenantStorageService(tenantContext, new StaticDateTimeProvider());
        var path = storageService.GetCurrentTenantFilePath("invoices", "invoice.pdf");

        path.Should().StartWith($"storage/tenants/{tenantId}/invoices/2026/11/");
        path.Should().EndWith(".pdf");
    }

    [Fact]
    public void CacheService_GenerateTenantKey_ShouldFollowApprovedPattern()
    {
        var tenantContext = new TenantContext();
        var cacheService = new TenantCacheService(tenantContext);

        var tenantId = Guid.NewGuid();
        var key = cacheService.GenerateTenantKey(tenantId, "catalog", "categories_all");

        key.Should().Be($"cache:tenant:{tenantId}:catalog:categories_all");
    }

    [Fact]
    public void CacheService_CrossTenantKeys_ShouldNeverCollide()
    {
        var tenantContext = new TenantContext();
        var cacheService = new TenantCacheService(tenantContext);

        var tenantA = Guid.NewGuid();
        var tenantB = Guid.NewGuid();

        var keyA = cacheService.GenerateTenantKey(tenantA, "pricing", "product_101");
        var keyB = cacheService.GenerateTenantKey(tenantB, "pricing", "product_101");

        keyA.Should().NotBe(keyB);
    }

    [Fact]
    public void CacheService_GetCurrentTenantKey_WhenUnresolved_ShouldThrowInvalidOperationException()
    {
        var tenantContext = new TenantContext(); // Unresolved
        var cacheService = new TenantCacheService(tenantContext);

        var act = () => cacheService.GetCurrentTenantKey("settings", "autolock");

        act.Should().Throw<InvalidOperationException>()
            .WithMessage("*tenant context is unresolved or missing*");
    }
}
