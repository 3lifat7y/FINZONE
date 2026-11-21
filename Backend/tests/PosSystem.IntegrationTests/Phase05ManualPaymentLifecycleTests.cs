using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using PosSystem.Api.Controllers;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Subscription.Models;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;
using Xunit;

namespace PosSystem.IntegrationTests;

public class Phase05ManualPaymentLifecycleTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;
    private readonly HttpClient _client;

    public Phase05ManualPaymentLifecycleTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    private async Task<string> GenerateTenantTokenAsync(Guid tenantId, string role = StoreRoles.TenantOwner)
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
    public async Task TEST_05_M01_GetPaymentMethods_ReturnsConfiguredManualMethods()
    {
        var tenantId = Guid.NewGuid();
        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            context.Tenants.Add(new Tenant(tenantId, "متجر طرق الدفع", "pm-store", true));
            await context.SaveChangesAsync();
        }

        var token = await GenerateTenantTokenAsync(tenantId);
        var request = CreateAuthorizedRequest(HttpMethod.Get, "/api/tenant/payments/methods", token);
        var response = await _client.SendAsync(request);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var methods = await response.Content.ReadFromJsonAsync<List<ManualPaymentConfigurationDto>>();
        methods.Should().NotBeNull();
        methods!.Select(m => m.MethodCode).Should().Contain(new[]
        {
            ManualPaymentMethodCodes.VodafoneCash,
            ManualPaymentMethodCodes.InstaPay,
            ManualPaymentMethodCodes.WhatsApp
        });
    }

    [Fact]
    public async Task TEST_05_M02_ManualPaymentLifecycle_InitiateSubmitApprove_ActivatesSubscription()
    {
        var tenantId = Guid.NewGuid();
        Guid invoiceId = Guid.NewGuid();
        Guid subscriptionId = Guid.NewGuid();

        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var tenant = new Tenant(tenantId, "متجر دورة الدفع", "cycle-store", true);
            context.Tenants.Add(tenant);

            var plan = await context.SubscriptionPlans.IgnoreQueryFilters().FirstAsync(p => p.Code == "Professional");
            // Initially Draft subscription
            var sub = new TenantSubscription(tenantId, plan.Id, SubscriptionStatus.Draft, BillingCycle.Annual);
            typeof(TenantSubscription).GetProperty("Id")!.SetValue(sub, subscriptionId);
            context.TenantSubscriptions.Add(sub);

            var invoice = new BillingInvoice(tenantId, subscriptionId, $"INV-SUB-{DateTime.UtcNow:yyyyMMdd}-001", 490m, 0m, "EGP");
            typeof(BillingInvoice).GetProperty("Id")!.SetValue(invoice, invoiceId);
            context.BillingInvoices.Add(invoice);

            await context.SaveChangesAsync();
        }

        var token = await GenerateTenantTokenAsync(tenantId);

        // 1. Initiate Manual Payment
        var initReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/tenant/invoices/{invoiceId}/initiate-payment", token,
            new InitiatePaymentRequestDto(ManualPaymentMethodCodes.VodafoneCash));
        var initRes = await _client.SendAsync(initReq);
        initRes.StatusCode.Should().Be(HttpStatusCode.OK);

        var txnDto = await initRes.Content.ReadFromJsonAsync<PaymentTransactionDto>();
        txnDto.Should().NotBeNull();
        txnDto!.Status.Should().Be(PaymentTransactionStatus.PendingSubmission);
        txnDto.ProviderCode.Should().Be(ManualPaymentMethodCodes.VodafoneCash);

        // 2. Submit Proof
        var proofReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/tenant/payments/{txnDto.TransactionReference}/submit-proof", token,
            new SubmitPaymentProofRequest("01012345678", "VF-PROOF-981240", "https://storage.finzone.io/proofs/receipt.jpg", "تم التحويل بنجاح"));
        var proofRes = await _client.SendAsync(proofReq);
        proofRes.StatusCode.Should().Be(HttpStatusCode.OK);

        var reviewedDto = await proofRes.Content.ReadFromJsonAsync<PaymentTransactionDto>();
        reviewedDto.Should().NotBeNull();
        reviewedDto!.Status.Should().Be(PaymentTransactionStatus.PendingReview);
        reviewedDto.SenderIdentifier.Should().Be("01012345678");

        // 3. SuperAdmin views pending review queue
        var adminToken = await GenerateTenantTokenAsync(tenantId, PlatformRoles.SuperAdmin);
        var pendingReq = CreateAuthorizedRequest(HttpMethod.Get, "/api/platform/payments/pending-review", adminToken);
        var pendingRes = await _client.SendAsync(pendingReq);
        pendingRes.StatusCode.Should().Be(HttpStatusCode.OK);

        var pendingList = await pendingRes.Content.ReadFromJsonAsync<PendingPaymentsResponseDto>();
        pendingList.Should().NotBeNull();
        pendingList!.Items.Should().Contain(i => i.TransactionReference == txnDto.TransactionReference);

        // 4. SuperAdmin Approves Payment
        var approveReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/platform/payments/{txnDto.Id}/approve", adminToken,
            new ApprovePaymentRequest("تمت المطابقة مع كشف الحساب بنجاح."));
        var approveRes = await _client.SendAsync(approveReq);
        approveRes.StatusCode.Should().Be(HttpStatusCode.OK);

        var approvedTxn = await approveRes.Content.ReadFromJsonAsync<PaymentTransactionDto>();
        approvedTxn.Should().NotBeNull();
        approvedTxn!.Status.Should().Be(PaymentTransactionStatus.Approved);

        // 5. Verify Database Invariant: Invoice marked Paid, Subscription Active
        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var updatedInvoice = await context.BillingInvoices.IgnoreQueryFilters().FirstAsync(i => i.Id == invoiceId);
            updatedInvoice.Status.Should().Be(BillingInvoiceStatus.Paid);
            updatedInvoice.PaidAtUtc.Should().NotBeNull();

            var updatedSub = await context.TenantSubscriptions.IgnoreQueryFilters().FirstAsync(s => s.Id == subscriptionId);
            updatedSub.Status.Should().Be(SubscriptionStatus.Active);
            updatedSub.EndDateUtc.Should().BeAfter(DateTime.UtcNow.AddMonths(11));
        }
    }

    [Fact]
    public async Task TEST_05_M03_SuperAdmin_RejectPayment_LeavesInvoiceUnpaidAndPreservesStatus()
    {
        var tenantId = Guid.NewGuid();
        Guid invoiceId = Guid.NewGuid();
        Guid subscriptionId = Guid.NewGuid();

        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var tenant = new Tenant(tenantId, "متجر رفض الدفع", "reject-store", true);
            context.Tenants.Add(tenant);

            var plan = await context.SubscriptionPlans.IgnoreQueryFilters().FirstAsync(p => p.Code == "Professional");
            var sub = new TenantSubscription(tenantId, plan.Id, SubscriptionStatus.Draft, BillingCycle.Monthly);
            typeof(TenantSubscription).GetProperty("Id")!.SetValue(sub, subscriptionId);
            context.TenantSubscriptions.Add(sub);

            var invoice = new BillingInvoice(tenantId, subscriptionId, $"INV-SUB-{DateTime.UtcNow:yyyyMMdd}-002", 49m, 0m, "EGP");
            typeof(BillingInvoice).GetProperty("Id")!.SetValue(invoice, invoiceId);
            context.BillingInvoices.Add(invoice);

            await context.SaveChangesAsync();
        }

        var token = await GenerateTenantTokenAsync(tenantId);
        var initReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/tenant/invoices/{invoiceId}/initiate-payment", token,
            new InitiatePaymentRequestDto(ManualPaymentMethodCodes.InstaPay));
        var initRes = await _client.SendAsync(initReq);
        var txnDto = await initRes.Content.ReadFromJsonAsync<PaymentTransactionDto>();

        var proofReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/tenant/payments/{txnDto!.TransactionReference}/submit-proof", token,
            new SubmitPaymentProofRequest("fake@instapay", "REF-000000", "https://storage.finzone.io/fake.jpg", "fake"));
        await _client.SendAsync(proofReq);

        // SuperAdmin Rejection
        var adminToken = await GenerateTenantTokenAsync(tenantId, PlatformRoles.SuperAdmin);
        var rejectReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/platform/payments/{txnDto.Id}/reject", adminToken,
            new RejectPaymentRequest("الرقم المرجعي غير مطابق للعمليات البنكية."));
        var rejectRes = await _client.SendAsync(rejectReq);
        rejectRes.StatusCode.Should().Be(HttpStatusCode.OK);

        var rejectedTxn = await rejectRes.Content.ReadFromJsonAsync<PaymentTransactionDto>();
        rejectedTxn!.Status.Should().Be(PaymentTransactionStatus.Rejected);
        rejectedTxn.ReviewNotes.Should().Be("الرقم المرجعي غير مطابق للعمليات البنكية.");

        // Verification: Invoice is NOT paid, subscription is still Draft
        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var dbInvoice = await context.BillingInvoices.IgnoreQueryFilters().FirstAsync(i => i.Id == invoiceId);
            dbInvoice.Status.Should().NotBe(BillingInvoiceStatus.Paid);

            var dbSub = await context.TenantSubscriptions.IgnoreQueryFilters().FirstAsync(s => s.Id == subscriptionId);
            dbSub.Status.Should().Be(SubscriptionStatus.Draft);
        }
    }

    [Fact]
    public async Task TEST_05_M04_WhatsAppInquiry_GeneratesCleanUrlWithoutSecrets()
    {
        var tenantId = Guid.NewGuid();
        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            context.Tenants.Add(new Tenant(tenantId, "متجر الياسمين", "jasmine-store", true));
            await context.SaveChangesAsync();
        }

        var token = await GenerateTenantTokenAsync(tenantId);
        var req = CreateAuthorizedRequest(HttpMethod.Get, "/api/tenant/payments/whatsapp-inquiry?planCode=Professional", token);
        var res = await _client.SendAsync(req);

        res.StatusCode.Should().Be(HttpStatusCode.OK);
        var inquiry = await res.Content.ReadFromJsonAsync<WhatsAppInquiryDto>();
        inquiry.Should().NotBeNull();
        inquiry!.PlanCode.Should().Be("Professional");
        inquiry.StoreName.Should().Be("متجر الياسمين");
        inquiry.DeepLinkUrl.Should().StartWith("https://wa.me/");
        inquiry.DeepLinkUrl.Should().NotContain("secret", "Security Invariant: WhatsApp URLs must not contain secrets or auth tokens.");
        inquiry.DeepLinkUrl.Should().NotContain("token");
    }

    [Fact]
    public async Task TEST_05_M05_AdminGrantSubscription_ActivatesWithoutFakePaidInvoice()
    {
        var tenantId = Guid.NewGuid();
        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            context.Tenants.Add(new Tenant(tenantId, "متجر الترقية الإدارية", "grant-store", true));
            await context.SaveChangesAsync();
        }

        var adminToken = await GenerateTenantTokenAsync(tenantId, PlatformRoles.SuperAdmin);
        var grantReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/platform/tenants/{tenantId}/grant-subscription", adminToken,
            new GrantSubscriptionRequestDto("Enterprise", 45, "اتفاق تجاري تجريبي"));
        var grantRes = await _client.SendAsync(grantReq);

        grantRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var grantDto = await grantRes.Content.ReadFromJsonAsync<GrantSubscriptionResponseDto>();
        grantDto.Should().NotBeNull();
        grantDto!.Status.Should().Be(SubscriptionStatus.Active);
        grantDto.PlanCode.Should().Be("Enterprise");

        // Verify: Subscription active, ZERO fake paid invoices created!
        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var sub = await context.TenantSubscriptions.IgnoreQueryFilters().FirstAsync(s => s.TenantId == tenantId);
            sub.Status.Should().Be(SubscriptionStatus.Active);

            var invoices = await context.BillingInvoices.IgnoreQueryFilters().Where(i => i.TenantId == tenantId).ToListAsync();
            invoices.Should().BeEmpty("Architectural Invariant: Administrative grant must not record fake financial payment records.");
        }
    }
}
