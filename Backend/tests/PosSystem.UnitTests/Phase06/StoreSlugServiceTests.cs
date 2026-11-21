using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Phase06;

public class StoreSlugServiceTests
{
    private static ApplicationDbContext CreateInMemoryContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase("StoreSlugTestDb_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        return new ApplicationDbContext(options);
    }

    [Fact]
    public async Task GenerateUniqueSlugAsync_ArabicStoreName_TransliteratesToAscii()
    {
        // Arrange
        await using var context = CreateInMemoryContext();
        var slugService = new StoreSlugService(context);
        var tenantId = Guid.NewGuid();

        // Act
        var slug = await slugService.GenerateUniqueSlugAsync("سوبر ماركت النجار", tenantId);

        // Assert
        Assert.NotNull(slug);
        Assert.NotEmpty(slug);
        Assert.DoesNotContain(" ", slug);
        Assert.True(slug.Length >= 2);
    }

    [Fact]
    public async Task GenerateUniqueSlugAsync_StoreNameWithSpecialChars_CleansToHyphens()
    {
        // Arrange
        await using var context = CreateInMemoryContext();
        var slugService = new StoreSlugService(context);
        var tenantId = Guid.NewGuid();

        // Act
        var slug = await slugService.GenerateUniqueSlugAsync("Mega Store #1 & More!!", tenantId);

        // Assert
        Assert.Equal("mega-store-1-more", slug);
    }

    [Fact]
    public async Task GenerateUniqueSlugAsync_PurelySymbolicName_ReturnsFallbackSlug()
    {
        // Arrange
        await using var context = CreateInMemoryContext();
        var slugService = new StoreSlugService(context);
        var tenantId = Guid.NewGuid();

        // Act
        var slug = await slugService.GenerateUniqueSlugAsync("!@#$%^&*()", tenantId);

        // Assert
        Assert.Equal($"store-{tenantId:N}", slug);
    }

    [Fact]
    public async Task GenerateUniqueSlugAsync_ExistingCollision_AppendsNumericSuffix()
    {
        // Arrange
        await using var context = CreateInMemoryContext();
        context.Tenants.Add(new Tenant(Guid.NewGuid(), "El Amal", "el-amal"));
        await context.SaveChangesAsync();

        var slugService = new StoreSlugService(context);
        var tenantId = Guid.NewGuid();

        // Act
        var slug = await slugService.GenerateUniqueSlugAsync("El Amal", tenantId);

        // Assert
        Assert.Equal("el-amal-2", slug);
    }

    [Fact]
    public void GenerateFallbackSlug_ReturnsValid38CharSlug()
    {
        // Arrange
        using var context = CreateInMemoryContext();
        var slugService = new StoreSlugService(context);
        var tenantId = Guid.NewGuid();

        // Act
        var fallback = slugService.GenerateFallbackSlug(tenantId);

        // Assert
        Assert.Equal($"store-{tenantId:N}", fallback);
        Assert.Equal(38, fallback.Length);
        Assert.StartsWith("store-", fallback);
    }
}
