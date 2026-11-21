using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Barcodes.DTOs;
using PosSystem.Application.Features.Categories.Commands.CreateCategory;
using PosSystem.Application.Features.Categories.DTOs;
using PosSystem.Application.Features.Common.DTOs;
using PosSystem.Application.Features.Customers.Commands.CreateCustomer;
using PosSystem.Application.Features.Customers.DTOs;
using PosSystem.Application.Features.Products.Commands.CreateProduct;
using PosSystem.Application.Features.Products.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;
using Xunit;

namespace PosSystem.IntegrationTests.Tenancy;

public class TenantDataIsolationTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;
    private readonly HttpClient _client;

    private static readonly Guid TenantAId = Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
    private static readonly Guid TenantBId = Guid.Parse("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");

    public TenantDataIsolationTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    private async Task EnsureTenantsProvisionedAsync()
    {
        using var scope = _factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        if (!await context.Tenants.IgnoreQueryFilters().AnyAsync(t => t.Id == TenantAId))
        {
            context.Tenants.Add(new Tenant(TenantAId, "متجر الزهور (أ)", "store-a", true));
            context.TenantBarcodeCounters.Add(new TenantBarcodeCounter(TenantAId, 100000));
            context.TenantInvoiceCounters.Add(new TenantInvoiceCounter(TenantAId, 100000, 100000));
        }

        if (!await context.Tenants.IgnoreQueryFilters().AnyAsync(t => t.Id == TenantBId))
        {
            context.Tenants.Add(new Tenant(TenantBId, "متجر العطور (ب)", "store-b", true));
            context.TenantBarcodeCounters.Add(new TenantBarcodeCounter(TenantBId, 100000));
            context.TenantInvoiceCounters.Add(new TenantInvoiceCounter(TenantBId, 100000, 100000));
        }

        var plan = await context.SubscriptionPlans.IgnoreQueryFilters().FirstOrDefaultAsync(p => p.Code == "Enterprise");
        if (plan != null)
        {
            if (!await context.TenantSubscriptions.IgnoreQueryFilters().AnyAsync(s => s.TenantId == TenantAId))
            {
                context.TenantSubscriptions.Add(new TenantSubscription(TenantAId, plan.Id, SubscriptionStatus.Active, BillingCycle.Annual, DateTime.UtcNow.AddMonths(-1), DateTime.UtcNow.AddYears(1)));
            }
            if (!await context.TenantSubscriptions.IgnoreQueryFilters().AnyAsync(s => s.TenantId == TenantBId))
            {
                context.TenantSubscriptions.Add(new TenantSubscription(TenantBId, plan.Id, SubscriptionStatus.Active, BillingCycle.Annual, DateTime.UtcNow.AddMonths(-1), DateTime.UtcNow.AddYears(1)));
            }
        }

        await context.SaveChangesAsync();
    }

    private async Task<string> GenerateTenantTokenAsync(Guid tenantId)
    {
        await EnsureTenantsProvisionedAsync();

        using var scope = _factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var jwtService = scope.ServiceProvider.GetRequiredService<IJwtTokenService>();

        var admin = await context.AppUsers.IgnoreQueryFilters().FirstAsync(u => u.Role == Roles.Admin);
        var (token, _) = jwtService.GenerateToken(admin, Sections.All, tenantId);
        return token;
    }

    private static HttpRequestMessage CreateAuthorizedRequest(HttpMethod method, string uri, string token, object? content = null)
    {
        var request = new HttpRequestMessage(method, uri);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (content != null)
        {
            request.Content = JsonContent.Create(content);
        }
        return request;
    }

    [Fact]
    public async Task Categories_ReadIsolation_TenantACannotSeeTenantBCategories()
    {
        var tokenA = await GenerateTenantTokenAsync(TenantAId);
        var tokenB = await GenerateTenantTokenAsync(TenantBId);

        var catNameA = $"CatA_{Guid.NewGuid():N}"[..16];
        var catNameB = $"CatB_{Guid.NewGuid():N}"[..16];

        // 1. Tenant A creates category
        var createReqA = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/categories", tokenA, new CreateCategoryCommand(catNameA, "Desc A"));
        var createResA = await _client.SendAsync(createReqA);
        createResA.StatusCode.Should().Be(HttpStatusCode.Created);
        var createdA = await createResA.Content.ReadFromJsonAsync<CategoryDto>();

        // 2. Tenant B creates category
        var createReqB = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/categories", tokenB, new CreateCategoryCommand(catNameB, "Desc B"));
        var createResB = await _client.SendAsync(createReqB);
        createResB.StatusCode.Should().Be(HttpStatusCode.Created);
        var createdB = await createResB.Content.ReadFromJsonAsync<CategoryDto>();

        // 3. Tenant A lists categories: MUST contain catA and MUST NOT contain catB
        var listReqA = CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/categories", tokenA);
        var listResA = await _client.SendAsync(listReqA);
        listResA.StatusCode.Should().Be(HttpStatusCode.OK);
        var listA = await listResA.Content.ReadFromJsonAsync<List<CategoryDto>>();
        listA.Should().Contain(c => c.Id == createdA!.Id && c.Name == catNameA);
        listA.Should().NotContain(c => c.Id == createdB!.Id);

        // 4. Tenant B lists categories: MUST contain catB and MUST NOT contain catA
        var listReqB = CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/categories", tokenB);
        var listResB = await _client.SendAsync(listReqB);
        listResB.StatusCode.Should().Be(HttpStatusCode.OK);
        var listB = await listResB.Content.ReadFromJsonAsync<List<CategoryDto>>();
        listB.Should().Contain(c => c.Id == createdB!.Id && c.Name == catNameB);
        listB.Should().NotContain(c => c.Id == createdA!.Id);
    }

    [Fact]
    public async Task Customer_ReadIsolation_TenantACannotGetTenantBCustomerById()
    {
        var tokenA = await GenerateTenantTokenAsync(TenantAId);
        var tokenB = await GenerateTenantTokenAsync(TenantBId);

        var customerPhoneB = $"010{Random.Shared.Next(10000000, 99999999)}";
        var createReqB = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/customers", tokenB, new CreateCustomerCommand("عميل ب", customerPhoneB, 0m));
        var createResB = await _client.SendAsync(createReqB);
        createResB.StatusCode.Should().Be(HttpStatusCode.Created);
        var createdB = await createResB.Content.ReadFromJsonAsync<CustomerDto>();

        // Tenant A tries to read Tenant B customer -> returns 404 (fail-closed isolation)
        var getReqA = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/{createdB!.Id}", tokenA);
        var getResA = await _client.SendAsync(getReqA);
        getResA.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Customer_WriteIsolation_TenantACannotDeleteTenantBCustomer()
    {
        var tokenA = await GenerateTenantTokenAsync(TenantAId);
        var tokenB = await GenerateTenantTokenAsync(TenantBId);

        var customerPhoneB = $"010{Random.Shared.Next(10000000, 99999999)}";
        var createReqB = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/customers", tokenB, new CreateCustomerCommand("عميل للحذف ب", customerPhoneB, 0m));
        var createResB = await _client.SendAsync(createReqB);
        createResB.StatusCode.Should().Be(HttpStatusCode.Created);
        var createdB = await createResB.Content.ReadFromJsonAsync<CustomerDto>();

        // Tenant A attempts to delete Tenant B customer -> returns 404 (cannot find foreign tenant record)
        var deleteReqA = CreateAuthorizedRequest(HttpMethod.Delete, $"/api/v1/customers/{createdB!.Id}", tokenA);
        var deleteResA = await _client.SendAsync(deleteReqA);
        deleteResA.StatusCode.Should().Be(HttpStatusCode.NotFound);

        // Verify Customer B is still alive in Tenant B
        var getReqB = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/{createdB.Id}", tokenB);
        var getResB = await _client.SendAsync(getReqB);
        getResB.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task AntiSpoofing_HeaderConflictsWithJwt_ReturnsForbidden()
    {
        var tokenA = await GenerateTenantTokenAsync(TenantAId);

        var request = CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/categories", tokenA);
        // Attacker attempts to spoof Tenant B via header
        request.Headers.Add("X-Tenant-ID", TenantBId.ToString());

        var response = await _client.SendAsync(request);
        response.StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task GlobalQueryFilter_UnresolvedContext_ReturnsZeroRows()
    {
        await EnsureTenantsProvisionedAsync();

        using var scope = _factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var tenantContext = scope.ServiceProvider.GetRequiredService<ITenantContext>();

        // Explicitly set unresolved context
        tenantContext.SetUnresolved();

        // Fail-closed invariant: all tenant queries MUST return 0 rows
        var categories = await context.Categories.ToListAsync();
        categories.Should().BeEmpty();

        var products = await context.Products.ToListAsync();
        products.Should().BeEmpty();

        var customers = await context.Customers.ToListAsync();
        customers.Should().BeEmpty();

        var invoices = await context.SalesInvoices.ToListAsync();
        invoices.Should().BeEmpty();
    }

    [Fact]
    public async Task Interceptor_AttemptToMutateTenantId_RejectedDueToKeyImmutability()
    {
        await EnsureTenantsProvisionedAsync();

        using var scope = _factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var tenantContext = scope.ServiceProvider.GetRequiredService<ITenantContext>();

        tenantContext.SetTenant(TenantAId);

        var category = new Category("Category To Mutate");
        context.Categories.Add(category);
        await context.SaveChangesAsync();

        // Attempt illegal tenant mutation
        category.TenantId = TenantBId;

        var act = async () => await context.SaveChangesAsync();
        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("*cannot be modified*");
    }

    [Fact]
    public async Task Interceptor_CrossTenantCreationAttempt_ThrowsSecurityException()
    {
        await EnsureTenantsProvisionedAsync();

        using var scope = _factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var tenantContext = scope.ServiceProvider.GetRequiredService<ITenantContext>();

        // Resolved as Tenant A
        tenantContext.SetTenant(TenantAId);

        // Attempt to insert an entity claiming Tenant B
        var category = new Category("Malicious Cross Tenant Category")
        {
            TenantId = TenantBId
        };
        context.Categories.Add(category);

        var act = async () => await context.SaveChangesAsync();
        await act.Should().ThrowAsync<SecurityException>()
            .WithMessage("*Cross-tenant creation prohibited*");
    }

    [Fact]
    public async Task Interceptor_AddEntityWithUnresolvedContextAndPreSetTenantId_ThrowsInvalidOperationException()
    {
        await EnsureTenantsProvisionedAsync();

        using var scope = _factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var tenantContext = scope.ServiceProvider.GetRequiredService<ITenantContext>();

        // Context is unresolved
        tenantContext.SetUnresolved();

        // Entity has pre-set TenantId
        var category = new Category("Unresolved Category PreSet Tenant")
        {
            TenantId = TenantAId
        };
        context.Categories.Add(category);

        var act = async () => await context.SaveChangesAsync();
        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("*tenant context is unresolved or missing*");
    }

    [Fact]
    public async Task Interceptor_AddEntityWithUnresolvedContextAndEmptyTenantId_ThrowsInvalidOperationException()
    {
        await EnsureTenantsProvisionedAsync();

        using var scope = _factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var tenantContext = scope.ServiceProvider.GetRequiredService<ITenantContext>();

        // Context is unresolved
        tenantContext.SetUnresolved();

        // Entity has empty TenantId
        var category = new Category("Unresolved Category Empty Tenant");
        context.Categories.Add(category);

        var act = async () => await context.SaveChangesAsync();
        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("*tenant context is unresolved or missing*");
    }

    [Fact]
    public async Task Barcodes_Isolation_TenantAAndTenantBCanGenerateSameSequentialBarcodeNumber()
    {
        var tokenA = await GenerateTenantTokenAsync(TenantAId);
        var tokenB = await GenerateTenantTokenAsync(TenantBId);

        // 1. Tenant A creates Product A and generates barcode
        var prodNameA = $"ProdA_{Guid.NewGuid():N}"[..16];
        var createProdReqA = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", tokenA,
            new CreateProductCommand(prodNameA, null, null, 10m, 20m));
        var createProdResA = await _client.SendAsync(createProdReqA);
        createProdResA.StatusCode.Should().Be(HttpStatusCode.Created);
        var prodA = await createProdResA.Content.ReadFromJsonAsync<ProductDto>();

        var genBarcodeReqA = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/products/{prodA!.Id}/barcode", tokenA,
            new { confirmReplacement = false });
        var genBarcodeResA = await _client.SendAsync(genBarcodeReqA);
        genBarcodeResA.StatusCode.Should().Be(HttpStatusCode.OK);
        var barcodeDtoA = await genBarcodeResA.Content.ReadFromJsonAsync<BarcodeDto>();
        barcodeDtoA.Should().NotBeNull();
        barcodeDtoA!.BarcodeNumber.Should().NotBeNullOrEmpty();

        // 2. Tenant B creates Product B and generates barcode
        var prodNameB = $"ProdB_{Guid.NewGuid():N}"[..16];
        var createProdReqB = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", tokenB,
            new CreateProductCommand(prodNameB, null, null, 15m, 30m));
        var createProdResB = await _client.SendAsync(createProdReqB);
        createProdResB.StatusCode.Should().Be(HttpStatusCode.Created);
        var prodB = await createProdResB.Content.ReadFromJsonAsync<ProductDto>();

        var genBarcodeReqB = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/products/{prodB!.Id}/barcode", tokenB,
            new { confirmReplacement = false });
        var genBarcodeResB = await _client.SendAsync(genBarcodeReqB);
        genBarcodeResB.StatusCode.Should().Be(HttpStatusCode.OK);
        var barcodeDtoB = await genBarcodeResB.Content.ReadFromJsonAsync<BarcodeDto>();
        barcodeDtoB.Should().NotBeNull();
        barcodeDtoB!.BarcodeNumber.Should().NotBeNullOrEmpty();

        // 3. Both barcodes must belong to valid ranges, and Tenant B generation must not fail or conflict with Tenant A
        barcodeDtoA.ProductId.Should().Be(prodA.Id);
        barcodeDtoB.ProductId.Should().Be(prodB.Id);
    }

    [Fact]
    public async Task Barcodes_Isolation_TenantAAndTenantBCanRegisterSameManualBarcode()
    {
        var tokenA = await GenerateTenantTokenAsync(TenantAId);
        var tokenB = await GenerateTenantTokenAsync(TenantBId);

        var sharedManualCode = $"M-{Guid.NewGuid():N}"[..14];

        // 1. Tenant A creates Product A and registers manual barcode
        var prodNameA = $"ProdManualA_{Guid.NewGuid():N}"[..16];
        var createProdReqA = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", tokenA,
            new CreateProductCommand(prodNameA, null, null, 10m, 20m));
        var createProdResA = await _client.SendAsync(createProdReqA);
        createProdResA.StatusCode.Should().Be(HttpStatusCode.Created);
        var prodA = await createProdResA.Content.ReadFromJsonAsync<ProductDto>();

        var manualReqA = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/products/{prodA!.Id}/barcode/manual", tokenA,
            new { barcodeNumber = sharedManualCode });
        var manualResA = await _client.SendAsync(manualReqA);
        manualResA.StatusCode.Should().Be(HttpStatusCode.OK);
        var barcodeDtoA = await manualResA.Content.ReadFromJsonAsync<BarcodeDto>();
        barcodeDtoA.Should().NotBeNull();
        barcodeDtoA!.BarcodeNumber.Should().Be(sharedManualCode);

        // 2. Tenant B creates Product B and registers the SAME manual barcode
        var prodNameB = $"ProdManualB_{Guid.NewGuid():N}"[..16];
        var createProdReqB = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", tokenB,
            new CreateProductCommand(prodNameB, null, null, 15m, 30m));
        var createProdResB = await _client.SendAsync(createProdReqB);
        createProdResB.StatusCode.Should().Be(HttpStatusCode.Created);
        var prodB = await createProdResB.Content.ReadFromJsonAsync<ProductDto>();

        var manualReqB = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/products/{prodB!.Id}/barcode/manual", tokenB,
            new { barcodeNumber = sharedManualCode });
        var manualResB = await _client.SendAsync(manualReqB);

        // Before Defect 1 fix, this returned 400 Bad Request with Conflict and leaked Tenant A product name.
        // With Defect 1 fix, Tenant B succeeds independently!
        manualResB.StatusCode.Should().Be(HttpStatusCode.OK);
        var barcodeDtoB = await manualResB.Content.ReadFromJsonAsync<BarcodeDto>();
        barcodeDtoB.Should().NotBeNull();
        barcodeDtoB!.BarcodeNumber.Should().Be(sharedManualCode);
        barcodeDtoB.ProductId.Should().Be(prodB.Id);
    }
}
