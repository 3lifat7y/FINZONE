using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using NSubstitute;
using PosSystem.Domain.Constants;
using PosSystem.Infrastructure;
using Xunit;

namespace PosSystem.UnitTests.Phase04;

public class GranularAuthorizationAndMatrixTests
{
    private readonly IAuthorizationService _authService;

    public GranularAuthorizationAndMatrixTests()
    {
        var services = new ServiceCollection();
        services.AddLogging();
        var config = Substitute.For<Microsoft.Extensions.Configuration.IConfiguration>();
        var env = Substitute.For<IHostEnvironment>();
        env.EnvironmentName.Returns(Environments.Development);

        // Add infrastructure services which registers the authorization policies
        services.AddInfrastructureServices(config, env);

        var provider = services.BuildServiceProvider();
        _authService = provider.GetRequiredService<IAuthorizationService>();
    }

    private ClaimsPrincipal CreatePrincipal(string role, params string[] sections)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, "1"),
            new(ClaimTypes.Role, role),
            new("role", role)
        };

        foreach (var s in sections)
        {
            claims.Add(new Claim("section", s));
        }

        return new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth"));
    }

    [Fact]
    public async Task Purchases_CancelReceived_TenantOwner_IsAuthorized()
    {
        var user = CreatePrincipal(StoreRoles.TenantOwner);
        var result = await _authService.AuthorizeAsync(user, "Purchases.CancelReceived");
        Assert.True(result.Succeeded);
    }

    [Fact]
    public async Task Purchases_CancelReceived_PlatformSuperAdmin_IsAuthorized()
    {
        var user = CreatePrincipal(PlatformRoles.SuperAdmin);
        var result = await _authService.AuthorizeAsync(user, "Purchases.CancelReceived");
        Assert.True(result.Succeeded);
    }

    [Theory]
    [InlineData(StoreRoles.StoreManager)]
    [InlineData(StoreRoles.Cashier)]
    [InlineData(StoreRoles.StockClerk)]
    public async Task Purchases_CancelReceived_NonStoreOwner_IsDenied(string role)
    {
        var user = CreatePrincipal(role);
        var result = await _authService.AuthorizeAsync(user, "Purchases.CancelReceived");
        Assert.False(result.Succeeded);
    }

    [Fact]
    public async Task Users_Manage_TenantOwner_IsAuthorized()
    {
        var user = CreatePrincipal(StoreRoles.TenantOwner);
        var result = await _authService.AuthorizeAsync(user, "Users.Manage");
        Assert.True(result.Succeeded);
    }

    [Theory]
    [InlineData(StoreRoles.StoreManager)]
    [InlineData(StoreRoles.Cashier)]
    [InlineData(StoreRoles.StockClerk)]
    public async Task Users_Manage_NonOwner_IsDenied(string role)
    {
        var user = CreatePrincipal(role);
        var result = await _authService.AuthorizeAsync(user, "Users.Manage");
        Assert.False(result.Succeeded);
    }

    [Fact]
    public async Task Platform_AdminOnly_SuperAdmin_IsAuthorized()
    {
        var user = CreatePrincipal(PlatformRoles.SuperAdmin);
        var result = await _authService.AuthorizeAsync(user, "Platform.AdminOnly");
        Assert.True(result.Succeeded);
    }

    [Fact]
    public async Task Platform_AdminOnly_TenantOwner_IsDenied()
    {
        var user = CreatePrincipal(StoreRoles.TenantOwner);
        var result = await _authService.AuthorizeAsync(user, "Platform.AdminOnly");
        Assert.False(result.Succeeded);
    }

    [Fact]
    public async Task SectionPolicies_TenantOwner_HasAccessToAllSections()
    {
        var user = CreatePrincipal(StoreRoles.TenantOwner);

        foreach (var section in Sections.All)
        {
            var result = await _authService.AuthorizeAsync(user, $"Section.{section}");
            Assert.True(result.Succeeded, $"TenantOwner should have access to section {section}");
        }
    }

    [Fact]
    public async Task SectionPolicies_CashierWithSalesSection_HasAccessToSalesOnly()
    {
        var user = CreatePrincipal(StoreRoles.Cashier, Sections.Sales);

        var salesResult = await _authService.AuthorizeAsync(user, $"Section.{Sections.Sales}");
        Assert.True(salesResult.Succeeded);

        var purchasesResult = await _authService.AuthorizeAsync(user, $"Section.{Sections.Purchases}");
        Assert.False(purchasesResult.Succeeded);
    }
}
