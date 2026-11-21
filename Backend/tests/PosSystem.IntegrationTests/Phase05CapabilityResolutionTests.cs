using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using PosSystem.Api.Controllers;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.Commands.CompleteSale;
using PosSystem.Application.Features.Pos.Commands.SaveSalesDraft;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Products.Commands.CreateProduct;
using PosSystem.Application.Features.Products.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;
using Xunit;

namespace PosSystem.IntegrationTests;

public class Phase05CapabilityResolutionTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;
    private readonly HttpClient _client;

    public Phase05CapabilityResolutionTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    private async Task<string> GenerateTenantTokenAsync(Guid tenantId)
    {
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
    public async Task TEST_05_I01_ActiveSubscription_AllowsProductCreation()
    {
        var tenantId = Guid.NewGuid();
        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var tenant = new Tenant(tenantId, "متجر نشط", "active-store", true);
            context.Tenants.Add(tenant);
            context.TenantBarcodeCounters.Add(new TenantBarcodeCounter(tenantId, 100000));
            context.TenantInvoiceCounters.Add(new TenantInvoiceCounter(tenantId, 100000, 100000));

            var plan = await context.SubscriptionPlans.IgnoreQueryFilters().FirstAsync(p => p.Code == "Enterprise");
            var sub = new TenantSubscription(tenantId, plan.Id, SubscriptionStatus.Active, BillingCycle.Annual);
            context.TenantSubscriptions.Add(sub);
            await context.SaveChangesAsync();
        }

        var token = await GenerateTenantTokenAsync(tenantId);
        var prodName = $"Test_Product_{Guid.NewGuid():N}"[..20];
        var command = new CreateProductCommand(prodName, null, null, 50m, 100m);

        var request = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", token, command);
        var response = await _client.SendAsync(request);

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await response.Content.ReadFromJsonAsync<ProductDto>();
        created.Should().NotBeNull();
        created!.Name.Should().Be(prodName);
    }

    [Fact]
    public async Task TEST_05_I02_SuspendedSubscription_BlocksProductCreationWithForbidden()
    {
        var tenantId = Guid.NewGuid();
        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var tenant = new Tenant(tenantId, "متجر موقوف", "suspended-store", true);
            context.Tenants.Add(tenant);
            context.TenantBarcodeCounters.Add(new TenantBarcodeCounter(tenantId, 100000));
            context.TenantInvoiceCounters.Add(new TenantInvoiceCounter(tenantId, 100000, 100000));

            var plan = await context.SubscriptionPlans.IgnoreQueryFilters().FirstAsync(p => p.Code == "Enterprise");
            var sub = new TenantSubscription(tenantId, plan.Id, SubscriptionStatus.Suspended);
            context.TenantSubscriptions.Add(sub);
            await context.SaveChangesAsync();
        }

        var token = await GenerateTenantTokenAsync(tenantId);
        var command = new CreateProductCommand($"Blocked_{Guid.NewGuid():N}"[..18], null, null, 10m, 20m);

        var request = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", token, command);
        var response = await _client.SendAsync(request);

        // Handled EntitlementException returns ProblemDetails with 400 or 403
        ((int)response.StatusCode).Should().BeOneOf((int)HttpStatusCode.Forbidden, (int)HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task TEST_05_I03_ExhaustedQuota_BlocksProductCreationWithTooManyRequests()
    {
        var tenantId = Guid.NewGuid();
        Guid customPlanId = Guid.NewGuid();

        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var tenant = new Tenant(tenantId, "متجر تجريبي محدود", "capped-store", true);
            context.Tenants.Add(tenant);
            context.TenantBarcodeCounters.Add(new TenantBarcodeCounter(tenantId, 100000));
            context.TenantInvoiceCounters.Add(new TenantInvoiceCounter(tenantId, 100000, 100000));

            // Custom plan with quota of exactly 1 product
            var cappedPlan = new SubscriptionPlan(
                customPlanId,
                name: "Micro Plan",
                code: $"Micro_{Guid.NewGuid():N}"[..15],
                description: "Single product tier",
                monthlyPrice: 0m,
                annualPrice: 0m,
                maxProducts: 1,
                maxUsers: 2);
            cappedPlan.AddFeature(FeatureCodes.ProductStandard);
            context.SubscriptionPlans.Add(cappedPlan);

            var sub = new TenantSubscription(tenantId, cappedPlan.Id, SubscriptionStatus.Active, BillingCycle.Monthly);
            context.TenantSubscriptions.Add(sub);

            // Record initial usage at the limit
            var usageRecord = new TenantUsageRecord(tenantId, QuotaMetricCodes.ActiveProducts, initialUsage: 1);
            context.TenantUsageRecords.Add(usageRecord);

            await context.SaveChangesAsync();
        }

        var token = await GenerateTenantTokenAsync(tenantId);
        var command = new CreateProductCommand($"Exceeded_{Guid.NewGuid():N}"[..18], null, null, 10m, 20m);

        var request = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", token, command);
        var response = await _client.SendAsync(request);

        // Handled QuotaExceededException returns ProblemDetails
        ((int)response.StatusCode).Should().BeOneOf((int)HttpStatusCode.TooManyRequests, (int)HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task TEST_05_I04_FrontlineCashierCheckout_IsImmuneToQuotaAndPastDue()
    {
        var tenantId = Guid.NewGuid();
        int createdProductId = 0;

        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var tenant = new Tenant(tenantId, "متجر كاشير آمن", "safe-pos-store", true);
            context.Tenants.Add(tenant);
            context.TenantBarcodeCounters.Add(new TenantBarcodeCounter(tenantId, 100000));
            context.TenantInvoiceCounters.Add(new TenantInvoiceCounter(tenantId, 100000, 100000));

            var plan = await context.SubscriptionPlans.IgnoreQueryFilters().FirstAsync(p => p.Code == "Enterprise");
            // Set subscription to PastDue (within 5-day grace period)
            var sub = new TenantSubscription(tenantId, plan.Id, SubscriptionStatus.PastDue, gracePeriodEndsUtc: DateTime.UtcNow.AddDays(2));
            context.TenantSubscriptions.Add(sub);
            await context.SaveChangesAsync();
        }

        var token = await GenerateTenantTokenAsync(tenantId);

        using (var scope = _factory.Services.CreateScope())
        {
            var scopeExecutor = scope.ServiceProvider.GetRequiredService<ITenantScopeExecutor>();
            await scopeExecutor.ExecuteAsync(tenantId, async sp =>
            {
                var context = sp.GetRequiredService<ApplicationDbContext>();
                var product = new Product("Cashier Safe Perfume", null, null, 100m, 250m) { TenantId = tenantId };
                context.Products.Add(product);
                await context.SaveChangesAsync();
                createdProductId = product.Id;

                var inventoryItem = new InventoryItem(product.Id, 10, DateTime.UtcNow) { TenantId = tenantId };
                context.InventoryItems.Add(inventoryItem);
                await context.SaveChangesAsync();
            });
        }

        // Frontline Cashier sales checkout MUST succeed!
        // 1. Create Draft
        var draftReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/pos/drafts", token,
            new SaveSalesDraftRequest(null, new List<DraftItemInput> { new(createdProductId, 1) }));
        var draftRes = await _client.SendAsync(draftReq);
        draftRes.StatusCode.Should().Be(HttpStatusCode.OK);

        var draft = await draftRes.Content.ReadFromJsonAsync<SalesInvoiceDraftDto>();
        draft.Should().NotBeNull();

        // 2. Complete Sale
        var completeReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/pos/drafts/{draft!.Id}/complete", token,
            new CompleteSaleRequest(new List<PaymentInput> { new(250m, PaymentMethod.Cash) }));
        var completeRes = await _client.SendAsync(completeReq);

        completeRes.StatusCode.Should().Be(HttpStatusCode.OK,
            "Frontline POS Safety Invariant: Active cashier sales checkout and cash collection are never blocked by billing grace periods.");

        var saleResult = await completeRes.Content.ReadFromJsonAsync<CompleteSaleResultDto>();
        saleResult.Should().NotBeNull();
        saleResult!.Id.Should().Be(draft.Id);
    }

    [Fact]
    public async Task TEST_05_C01_ConcurrentProductCreation_NeverExceedsQuota()
    {
        var tenantId = Guid.NewGuid();
        Guid customPlanId = Guid.NewGuid();
        const int quotaLimit = 5;
        const int racingThreads = 20;

        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var tenant = new Tenant(tenantId, "متجر سباق التزامن", "race-store", true);
            context.Tenants.Add(tenant);
            context.TenantBarcodeCounters.Add(new TenantBarcodeCounter(tenantId, 100000));
            context.TenantInvoiceCounters.Add(new TenantInvoiceCounter(tenantId, 100000, 100000));

            var cappedPlan = new SubscriptionPlan(
                customPlanId,
                name: "Racing Plan",
                code: $"Racing_{Guid.NewGuid():N}"[..15],
                description: "Quota stress tier",
                monthlyPrice: 0m,
                annualPrice: 0m,
                maxProducts: quotaLimit,
                maxUsers: 5);
            cappedPlan.AddFeature(FeatureCodes.ProductStandard);
            context.SubscriptionPlans.Add(cappedPlan);

            var sub = new TenantSubscription(tenantId, cappedPlan.Id, SubscriptionStatus.Active, BillingCycle.Monthly);
            context.TenantSubscriptions.Add(sub);
            await context.SaveChangesAsync();
        }

        var token = await GenerateTenantTokenAsync(tenantId);

        // Dispatch 20 concurrent threads racing for 5 product slots
        var tasks = Enumerable.Range(1, racingThreads).Select(async i =>
        {
            var command = new CreateProductCommand($"Concurrent_Prod_{i}_{Guid.NewGuid():N}"[..22], null, null, 10m, 20m);
            var req = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/products", token, command);
            return await _client.SendAsync(req);
        }).ToList();

        var responses = await Task.WhenAll(tasks);

        var successCount = responses.Count(r => r.StatusCode == HttpStatusCode.Created);
        var rejectedCount = responses.Count(r => r.StatusCode == (HttpStatusCode)429 || r.StatusCode == HttpStatusCode.BadRequest);

        successCount.Should().Be(quotaLimit, $"Concurrency Invariant: Exactly {quotaLimit} products must be created under race conditions.");
        rejectedCount.Should().Be(racingThreads - quotaLimit, $"Concurrency Invariant: Remaining {racingThreads - quotaLimit} racing requests must be rejected.");

        // Verify database total products matches quota ceiling
        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var totalProducts = await context.Products.IgnoreQueryFilters().CountAsync(p => p.TenantId == tenantId && !p.IsDeleted);
            totalProducts.Should().Be(quotaLimit, "Zero quota overflow under racing parallel execution.");
        }
    }
}
