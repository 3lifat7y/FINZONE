# Finzone — Phase 05 Test & Acceptance Plan
## Automated Test Battery, High-Concurrency Race Condition Verification, and Manual Payment Lifecycle Gates

**Document:** `Phase-05-Test-and-Acceptance-Plan.md`  
**Location:** `Implementation-Plans/Phase-05-Test-and-Acceptance-Plan.md`  
**Phase:** Phase 05 — Subscription & Entitlements  
**Status:** ARCHITECTURE PLAN READY — PAYMENT ARCHITECTURE UPDATED — PENDING OWNER APPROVAL  
**Date:** November 21, 2026  
**Architect:** Senior .NET 10 Solution Architect & Quality Assurance Lead  
**Evidence Standard:** Strict Evidence-Based Protocol (Zero unevidenced passes; real SQL Server verification)

---

## 1. Executive Summary & Quality Strategy

Phase 05 introduces commercial entitlement restrictions, atomic concurrency controls, and a manual-first payment infrastructure with administrative review. A defect in this module could either allow unpaid resource exploitation (commercial leak) or mistakenly halt cashier sales during peak retail business hours (operational catastrophe).

### Core Quality Pillars:
1. **Zero Regression Invariant:** Preserves 100% of existing baseline tests (513 backend tests, 671 frontend tests).
2. **Pessimistic Concurrency Certification:** Verifies that under extreme concurrent load (20 concurrent threads racing for 5 remaining product slots), zero quota overages occur.
3. **POS Cashier Safety Verification:** Verifies that active cashier checkout (`SalesInvoice` creation) is completely immune to product quotas and billing grace periods.
4. **Deterministic Gate Failure Testing:** Verifies that each of the 5 gates in the capability pipeline fails with the exact specified HTTP status code.
5. **Manual Payment Lifecycle & Activation Invariant:** Verifies that unapproved manual payment submissions **never** activate subscriptions, and that administrative approval executes an atomic transition.
6. **Future Extensibility Certification:** Verifies that `IPaymentProvider` allows adding new automated providers (Paymob, Fawry, Stripe, Tap) cleanly without modifying billing entities.

---

## 2. Test Battery Architecture & Test Matrix

```mermaid
graph TD
    subgraph Test_Battery["Phase 05 Automated Test Battery"]
        Unit["Unit Tests (Domain Models & Invariants)"]
        Pipeline["Entitlement Pipeline Integration Tests (5-Gate Battery)"]
        Concurrency["High-Concurrency Race Condition Tests (SQL Server)"]
        ManualPay["Manual Payment Lifecycle & Review Tests"]
        Extensibility["Payment Provider Extensibility Verification"]
        Frontend["Frontend Angular Directive & Guard Tests"]
    end

    Unit --> Report["Phase 05 Verification Report"]
    Pipeline --> Report
    Concurrency --> Report
    ManualPay --> Report
    Extensibility --> Report
    Frontend --> Report
```

### Complete Test Catalog:

| Test Identifier | Category | Test Target | Description & Evaluated Condition | Expected Result |
|:---|:---:|:---|:---|:---:|
| `TEST-05-U01` | Unit | `SubscriptionPlan` | Seeded plans (`Starter`, `Pro`, `Enterprise`) are initialized with `IsActive == false`. | Pass (`IsActive == false`) |
| `TEST-05-U02` | Unit | `SubscriptionPlan` | Price cannot be negative; MaxProducts cannot be less than -1. | Throws `BusinessRuleValidationException` |
| `TEST-05-U03` | Unit | `TenantSubscription` | Valid state transitions (`Draft` $\rightarrow$ `Trial` $\rightarrow$ `Active` $\rightleftharpoons$ `PastDue`). | Pass |
| `TEST-05-U04` | Unit | `TenantSubscription` | Invalid state transition (`Expired` $\rightarrow$ `Trial`) is rejected. | Throws `InvalidStateTransitionException` |
| `TEST-05-U05` | Unit | `TenantSubscription` | Grace period calculation sets `GracePeriodEndsUtc = Now + 5 days`. | Verified timestamp calculation |
| `TEST-05-U06` | Unit | `TenantUsageRecord` | Gauge decrement cannot reduce `CurrentUsage` below zero. | Usage clamped to 0 |
| `TEST-05-U07` | Unit | `BillingInvoice` | TotalAmount strictly equals Amount + TaxAmount. | Pass |
| `TEST-05-I01` | Integration | Gate 1 (Industry) | Requesting restaurant table management for a retail perfume tenant. | `403 Forbidden` (`FEATURE_NOT_SUPPORTED_BY_INDUSTRY`) |
| `TEST-05-I02` | Integration | Gate 2 (Subscription)| Requesting variant creation for a tenant on Starter plan. | `403 Forbidden` (`FEATURE_REQUIRES_PLAN_UPGRADE`) |
| `TEST-05-I03` | Integration | Gate 3 (Settings) | Requesting credit sales when tenant has `EnableCreditSales = false`. | `400 Bad Request` (`FEATURE_DISABLED_IN_STORE_SETTINGS`) |
| `TEST-05-I04` | Integration | Gate 4 (Permission)| Cashier attempting to create a product (`products.manage`). | `403 Forbidden` (`PERMISSION_DENIED`) |
| `TEST-05-I05` | Integration | Gate 5 (Quota) | Creating product #501 when plan ceiling is 500. | `429 Too Many Requests` (`USAGE_QUOTA_EXCEEDED`) |
| `TEST-05-I06` | Integration | All Gates Pass | Tenant on Pro plan, feature enabled, user authorized, within quota. | `200 OK` (Command executed successfully) |
| `TEST-05-I07` | Integration | Caching & Invalidation| Entitlement lookup resolves from L1 cache; admin approval immediately purges cache. | Sub-millisecond hit; immediate refresh on update |
| `TEST-05-C01` | Concurrency | `TenantUsageRecords`| 20 concurrent threads attempt product creation with 5 slots remaining. | Exactly 5 succeed; 15 return 429; Final usage = 500 |
| `TEST-05-S01` | Safety | Frontline Cashier | Tenant in `PastDue` status processes sales checkout during grace period. | `200 OK` (Invoice created normally) |
| `TEST-05-S02` | Safety | Frontline Cashier | Store catalog quota exhausted (500/500 products); cashier scans and sells product. | `200 OK` (Sales invoice created normally) |
| `TEST-05-M01` | Manual Pay | Admin Config | SuperAdmin updates Vodafone Cash and InstaPay details. | Changes persisted and visible to tenants |
| `TEST-05-M02` | Manual Pay | Initiation | Tenant initiates Vodafone Cash payment. | Returns recipient wallet & instructions |
| `TEST-05-M03` | Manual Pay | WhatsApp | Tenant chooses WhatsApp contact. | Generates URL prefilled with non-sensitive store/plan info; zero secrets or tokens |
| `TEST-05-M04` | Manual Pay | Proof Submission | Tenant submits transfer reference, phone, and screenshot URL. | Status transitions to `PendingReview` |
| `TEST-05-M05` | Manual Pay | Email Notification | Proof submitted by tenant dispatches email alert to SuperAdmin. | `INotificationService` invoked with proof link |
| `TEST-05-M06` | Manual Pay | Admin Approval | SuperAdmin approves payment transaction. | Invoice $\rightarrow$ Paid, Sub $\rightarrow$ Active, Cache evicted |
| `TEST-05-M07` | Manual Pay | Admin Rejection | SuperAdmin rejects payment transaction with reason. | Status $\rightarrow$ Rejected, Sub remains inactive, reason saved |
| `TEST-05-M08` | Manual Pay | Activation Invariant| Verify that `PendingReview` transaction CANNOT activate subscription. | Subscription status remains Draft/PastDue |
| `TEST-05-M09` | Manual Pay | Admin Grant | SuperAdmin grants promotional/commercial subscription. | Sub $\rightarrow$ Active, 0 fake payment records, 0 fake Paid invoices |
| `TEST-05-E01` | Extensibility | Provider Interface | Register a `MockAutomatedPaymentProvider` in `IPaymentProviderRegistry`. | Executes cleanly without modifying subscription entities |
| `TEST-05-F01` | Frontend | `*hasEntitlement` | Directive renders content if feature is entitled; renders fallback if unentitled. | DOM element rendered / replaced accurately |
| `TEST-05-F02` | Frontend | `SubscriptionGuard` | User navigates to unentitled route `/reports/profit-loss`. | Redirects or opens Upgrade Drawer |

---

## 3. Manual Payment Approval & Activation Test Specification (`TEST-05-M06` & `TEST-05-M08`)

```csharp
[Fact]
public async Task ManualPayment_ApprovalActivatesSubscription_WhilePendingDoesNot()
{
    // Arrange: Create tenant with Draft subscription and outstanding invoice
    var tenantId = await CreateTestTenantAsync();
    var invoiceId = await CreateTestBillingInvoiceAsync(tenantId, 490.00m);
    
    // 1. Initiate Vodafone Cash payment
    var initResponse = await _tenantClient.PostAsJsonAsync($"/api/tenant/invoices/{invoiceId}/initiate-payment", 
        new InitiatePaymentRequestDto("VodafoneCash"));
    var initResult = await initResponse.Content.ReadFromJsonAsync<PaymentInitiationResultDto>();
    Assert.NotNull(initResult);
    var txnRef = initResult.TransactionReference;

    // 2. Submit payment proof
    var proofResponse = await _tenantClient.PostAsJsonAsync($"/api/tenant/payments/{txnRef}/submit-proof", 
        new SubmitPaymentProofDto(
            SenderIdentifier: "01098765432",
            ExternalReference: "VF-12345678",
            ProofAttachmentUrl: "https://storage.finzone.io/test-receipt.jpg",
            SubmissionNotes: "Paid via Vodafone Cash"
        ));
    Assert.Equal(HttpStatusCode.OK, proofResponse.StatusCode);

    // Verify Invariant: Subscription MUST NOT be active while pending review
    var subBeforeApproval = await GetTenantSubscriptionAsync(tenantId);
    Assert.Equal(SubscriptionStatus.Draft, subBeforeApproval.Status);

    // 3. SuperAdmin approves payment
    var txn = await _dbContext.PaymentTransactions.FirstAsync(t => t.TransactionReference == txnRef);
    var approveResponse = await _superAdminClient.PostAsJsonAsync($"/api/platform/payments/{txn.Id}/approve", 
        new ApprovePaymentDto("Receipt matched in wallet statement."));
    Assert.Equal(HttpStatusCode.OK, approveResponse.StatusCode);

    // 4. Assert: Subscription is now Active, Invoice is Paid, Cache is evicted
    var subAfterApproval = await GetTenantSubscriptionAsync(tenantId);
    Assert.Equal(SubscriptionStatus.Active, subAfterApproval.Status);
    Assert.True(subAfterApproval.EndDateUtc > DateTime.UtcNow);

    var invoice = await _dbContext.BillingInvoices.FindAsync(invoiceId);
    Assert.Equal(BillingInvoiceStatus.Paid, invoice!.Status);
    Assert.NotNull(invoice.PaidAtUtc);
}
```

---

## 4. Payment Provider Extensibility Verification (`TEST-05-E01`)

```csharp
[Fact]
public void PaymentProviderRegistry_AllowsAddingFutureProviders_WithoutCoreEntityChanges()
{
    // Arrange: Mock future automated gateway (e.g. Paymob)
    var services = new ServiceCollection();
    services.AddScoped<IPaymentProvider, WhatsAppActivationPaymentProvider>();
    services.AddScoped<IPaymentProvider, VodafoneCashPaymentProvider>();
    services.AddScoped<IPaymentProvider, InstaPayPaymentProvider>();
    services.AddScoped<IPaymentProvider, MockPaymobGatewayProvider>(); // Future provider added cleanly
    services.AddScoped<IPaymentProviderRegistry, PaymentProviderRegistry>();

    var provider = services.BuildServiceProvider();
    var registry = provider.GetRequiredService<IPaymentProviderRegistry>();

    // Act
    var paymob = registry.GetProvider("Paymob");

    // Assert: Resolved cleanly without modifying SubscriptionPlan or TenantSubscription
    Assert.NotNull(paymob);
    Assert.Equal("Paymob", paymob.ProviderCode);
    Assert.Equal(PaymentProviderType.AutomatedGateway, paymob.ProviderType);
}
```

---

## 5. High-Concurrency Stress Test Specification (`TEST-05-C01`)

```csharp
[Fact]
public async Task ConcurrentProductCreation_WhenNearQuotaLimit_EnforcesHardCeilingWithoutLeaks()
{
    var tenantId = await CreateTestTenantAsync();
    var plan = await SeedPlanAsync("Starter", maxProducts: 500);
    await AssignSubscriptionAsync(tenantId, plan.Id, SubscriptionStatus.Active);
    await SeedInitialUsageAsync(tenantId, "ActiveProducts", currentUsage: 495);

    const int concurrentCallers = 20;
    var barrier = new Barrier(concurrentCallers);
    var tasks = new List<Task<HttpResponseMessage>>();

    for (int i = 0; i < concurrentCallers; i++)
    {
        var productIndex = i;
        tasks.Add(Task.Run(async () =>
        {
            barrier.SignalAndWait();
            return await _client.PostAsJsonAsync("/api/products", new CreateProductCommand(
                Name: $"Concurrent Product {productIndex}",
                Barcode: $"20000{productIndex}",
                SellingPrice: 15.00m,
                PurchaseCost: 10.00m
            ));
        }));
    }

    var responses = await Task.WhenAll(tasks);

    var successCount = responses.Count(r => r.StatusCode == HttpStatusCode.Created);
    var quotaExceededCount = responses.Count(r => r.StatusCode == HttpStatusCode.TooManyRequests);

    Assert.Equal(5, successCount);
    Assert.Equal(15, quotaExceededCount);

    var finalUsage = await GetTenantUsageAsync(tenantId, "ActiveProducts");
    Assert.Equal(500, finalUsage.CurrentUsage);
}
```

---

## 6. Verification Execution Commands

Upon implementation authorization, the following commands will be executed:

```bash
# 1. Backend Build Verification (Zero warnings, Zero errors)
dotnet build Backend/PosSystem.sln --configuration Release

# 2. Automated Test Battery (Unit, Integration, Concurrency, Manual Payments)
dotnet test Backend/PosSystem.sln --configuration Release --logger "console;verbosity=normal"

# 3. High-Concurrency Stress Test Target
dotnet test Backend/tests/PosSystem.IntegrationTests/ --filter "FullyQualifiedName~ConcurrentProductCreation"

# 4. Manual Payment Lifecycle Test Target
dotnet test Backend/tests/PosSystem.IntegrationTests/ --filter "FullyQualifiedName~ManualPayment"

# 5. Frontend Clean Build Verification
cd Frontend
npm run build:prod

# 6. Frontend Automated Test Battery
npm test -- --watch=false --browsers=ChromeHeadless
```
