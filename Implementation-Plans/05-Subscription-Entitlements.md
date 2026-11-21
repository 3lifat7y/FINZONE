# Phase 05 — Subscription and Entitlements

**Document:** `05-Subscription-Entitlements.md`  
**Location:** `Implementation-Plans/05-Subscription-Entitlements.md`  
**Status:** Approved Implementation Plan  
**Phase Sequence:** Phase 05 of 12  
**Prerequisites:** Phase 04 Identity & Authorization Approved  
**Commercial Decision State:** Initial Plans Seeded as Draft/Inactive (`IsActive = false`) Pending Owner Pricing Approval (ADL-16)  

---

## 1. Phase Overview

### 1.1 Objective
Design and implement the commercial subscription and entitlement engine that governs tenant access to platform features, industry capabilities, operational quotas, and usage limits. This phase establishes the 5-step Capability Resolution Pipeline, atomic usage counters, subscription lifecycle state machine, and provider-agnostic payment gateway abstractions.

### 1.2 Current Project Status
- The existing application has no concept of subscriptions, billing plans, or usage restrictions.
- All POS features (sales, reports, products, user creation) are unrestricted.
- No commercial tiers or feature flags exist in the database or API pipeline.

### 1.3 Expected Outcome
- Domain entities created: `SubscriptionPlan`, `TenantSubscription`, `PlanFeature`, `TenantUsageRecord`, `BillingInvoice`.
- Standard tiers (`Starter`, `Professional`, `Enterprise`) seeded in database with `IsActive = false` pending commercial approval.
- Central entitlement pipeline validates: `Industry Support AND Subscription Entitlement AND Tenant Setting AND User Permission AND Quota Limit`.
- Atomic usage tracking prevents race conditions under concurrent requests (e.g., product creation limit, user headcount limit).
- Unauthorized feature access returns `HTTP 403 Forbidden`; exceeded quotas return `HTTP 429 Too Many Requests`.
- Provider-agnostic `IPaymentGatewayProvider` abstraction ready for future payment gateways (Paymob, Fawry, Tap, Stripe).

---

## 2. Current State Audit

### 2.1 Backend Existing State
- **Controllers & MediatR Handlers:** Any authenticated user with the appropriate role can create unlimited products, users, and invoices.
- **Quota Checks:** Zero quota enforcement exists in `CreateProductCommand`, `CreateUserCommand`, etc.
- **Persistence:** No billing or subscription tables in `ApplicationDbContext`.

### 2.2 Frontend Existing State
- Frontend displays all navigation items and feature buttons unconditionally (based only on user role).

---

## 3. Scope

### 3.1 Included Work
1. Create Subscription Domain Entities and Enums in `PosSystem.Domain/Entities/`.
2. Implement Subscription Lifecycle State Machine (`Draft`, `Trial`, `Active`, `PastDue`, `Suspended`, `Cancelled`).
3. Seed Draft Subscription Tiers:
   - `Starter` ($19 / month proposed, `IsActive = false`)
   - `Professional` ($49 / month proposed, `IsActive = false`)
   - `Enterprise` ($99 / month proposed, `IsActive = false`)
4. Build Central 5-Step Capability Resolution Pipeline:
   - Industry Check -> Subscription Entitlement -> Tenant Setting -> User Permission -> Usage Quota.
5. Implement Atomic Usage Counters (`TenantUsageRecords`) with optimistic concurrency checks for bounded resources (Products, Users, AI Scans).
6. Implement `RequireFeatureAttribute` and MediatR `EntitlementBehavior` pipeline filter.
7. Create `IPaymentGatewayProvider` abstraction.
8. Implement Frontend Feature Directive (`*hasEntitlement="'feature.name'"`) and Subscription Guard.

### 3.2 Excluded Work
- Direct integration with specific third-party payment gateway SDKs (Paymob/Stripe) without owner gateway selection (ADL-18).
- Production activation of commercial pricing before owner sign-off.

### 3.3 Dependencies & Prerequisites
- Phase 04 Identity and Tenant context.

---

## 4. Architecture Design & Capability Resolution

### 4.1 Central Entitlement Pipeline

```mermaid
graph TD
    Req["User Request for Action / Feature"] --> Step1{"1. Does Selected Industry Support Feature?"}
    Step1 -- No --> DenyInd["HTTP 403: Feature Not Available for this Business Type"]
    Step1 -- Yes --> Step2{"2. Does Tenant Subscription Plan Include Feature?"}
    Step2 -- No --> DenySub["HTTP 403: Feature Requires Plan Upgrade"]
    Step2 -- Yes --> Step3{"3. Has Tenant Enabled Feature in Settings?"}
    Step3 -- No --> DenySet["HTTP 400: Feature Disabled in Store Settings"]
    Step3 -- Yes --> Step4{"4. Does Current User Have Permission?"}
    Step4 -- No --> DenyPerm["HTTP 403: Permission Denied"]
    Step4 -- Yes --> Step5{"5. Is Usage Quota Available (e.g. Max Products)?"}
    Step5 -- No --> DenyQuota["HTTP 429: Usage Quota Exceeded"]
    Step5 -- Yes --> Allow["Execute Request Successfully"]
```

### 4.2 Industry Capability vs. Subscription Entitlement Distinction
- **Industry Capability:** Defines whether a business type logically needs a feature (e.g., a Pharmacy needs `inventory.batches`; a Clothing Store needs `product.variants`).
- **Subscription Entitlement:** Defines whether the tenant has paid for that capability tier.
- A tenant cannot use an industry feature unless **both** conditions are satisfied.

---

## 5. Database Design

### 5.1 Subscription Entities Specification
```sql
CREATE TABLE SubscriptionPlans (
    Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    Name NVARCHAR(100) NOT NULL,
    Code NVARCHAR(50) NOT NULL UNIQUE,
    MonthlyPrice DECIMAL(18,2) NOT NULL,
    AnnualPrice DECIMAL(18,2) NOT NULL,
    MaxProducts INT NOT NULL,
    MaxUsers INT NOT NULL,
    MaxMonthlyAiScans INT NOT NULL,
    IsActive BIT NOT NULL DEFAULT 0, -- Seeded as Inactive (ADL-16)
    CreatedAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE()
);

CREATE TABLE PlanFeatures (
    Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    PlanId UNIQUEIDENTIFIER NOT NULL,
    FeatureCode NVARCHAR(100) NOT NULL,
    CONSTRAINT FK_PlanFeatures_SubscriptionPlans FOREIGN KEY (PlanId) REFERENCES SubscriptionPlans(Id) ON DELETE CASCADE,
    CONSTRAINT UQ_PlanFeatures_Plan_Feature UNIQUE (PlanId, FeatureCode)
);

CREATE TABLE TenantSubscriptions (
    Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    TenantId UNIQUEIDENTIFIER NOT NULL UNIQUE,
    PlanId UNIQUEIDENTIFIER NOT NULL,
    Status NVARCHAR(50) NOT NULL, -- Draft, Trial, Active, PastDue, Suspended, Cancelled
    StartDateUtc DATETIME2 NOT NULL,
    EndDateUtc DATETIME2 NOT NULL,
    TrialEndsUtc DATETIME2 NULL,
    AutoRenew BIT NOT NULL DEFAULT 1,
    CreatedAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    CONSTRAINT FK_TenantSubscriptions_Tenants FOREIGN KEY (TenantId) REFERENCES Tenants(Id) ON DELETE CASCADE,
    CONSTRAINT FK_TenantSubscriptions_SubscriptionPlans FOREIGN KEY (PlanId) REFERENCES SubscriptionPlans(Id)
);

CREATE TABLE TenantUsageRecords (
    Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    TenantId UNIQUEIDENTIFIER NOT NULL,
    MetricCode NVARCHAR(50) NOT NULL, -- "ActiveProducts", "ActiveUsers", "MonthlyAiScans"
    CurrentUsage INT NOT NULL DEFAULT 0,
    PeriodStartDateUtc DATETIME2 NOT NULL,
    PeriodEndDateUtc DATETIME2 NOT NULL,
    RowVersion ROWVERSION NOT NULL,
    CONSTRAINT FK_TenantUsageRecords_Tenants FOREIGN KEY (TenantId) REFERENCES Tenants(Id) ON DELETE CASCADE,
    CONSTRAINT UQ_TenantUsageRecords_Tenant_Metric_Period UNIQUE (TenantId, MetricCode, PeriodStartDateUtc)
);
```

---

## 6. Backend Implementation

### 6.1 Entitlement Pipeline Behavior
Create `EntitlementBehavior<TRequest, TResponse>` implementing MediatR `IPipelineBehavior`:
- Inspects request for `[RequireFeature("feature.code")]` attribute.
- Resolves `ITenantSubscriptionService.ValidateFeatureAccessAsync(featureCode)`.
- If invalid, throws `EntitlementException` mapping to `HTTP 403 Forbidden`.

### 6.2 Atomic Quota Increment Service
```csharp
public async Task<bool> TryIncrementUsageAsync(Guid tenantId, string metricCode, int maxAllowed, CancellationToken ct)
{
    // Executes atomic conditional SQL increment preventing race conditions:
    var rowsAffected = await _dbContext.Database.ExecuteSqlRawAsync(@"
        UPDATE TenantUsageRecords WITH (UPDLOCK, ROWLOCK)
        SET CurrentUsage = CurrentUsage + 1
        WHERE TenantId = @TenantId AND MetricCode = @MetricCode AND CurrentUsage < @MaxAllowed",
        tenantId, metricCode, maxAllowed);
        
    return rowsAffected > 0;
}
```

### 6.3 Payment Gateway Abstraction
Create `IPaymentGatewayProvider` in `PosSystem.Application/Contracts/Subscription/`:
```csharp
public interface IPaymentGatewayProvider
{
    string ProviderName { get; }
    Task<PaymentInitiationResultDto> InitiatePaymentAsync(PaymentRequestDto request, CancellationToken ct);
    Task<PaymentWebhookResultDto> ProcessWebhookAsync(string payload, string signatureHeader, CancellationToken ct);
}
```

---

## 7. Frontend Implementation

### 7.1 Angular Feature Entitlement Directives & Guards
- Create `HasEntitlementDirective` (`*hasEntitlement="'ai.invoice_ocr'"`):
  - Hides or disables DOM elements if current tenant subscription lacks the feature.
- Create `SubscriptionGuard`:
  - Protects routes (e.g., `/settings/subscription`, `/reports/profit-loss`).
  - Redirects past-due or suspended tenants to subscription renewal warning view.

---

## 8. Industry Impact

- **Capability-to-Plan Matrix:**
  - `Starter Plan`: Generic retail core, standard products, barcode scanning, basic reports.
  - `Pro Plan`: Adds `product.variants`, `inventory.batches`, `inventory.expiry`, `pos.credit_sales`.
  - `Enterprise Plan`: Adds `sales.table_management`, `sales.kitchen_orders`, `ai.invoice_ocr`, `ai.forecasting`.

---

## 9. File Change Matrix

| File Path | Action | Responsible Module | Reason | Expected Changes | Risk |
|:---|:---|:---|:---|:---|:---|
| `Backend/src/PosSystem.Domain/Entities/SubscriptionPlan.cs` | Create | Subscription | Domain Entity | Plan definitions and price tiers | Low |
| `Backend/src/PosSystem.Domain/Entities/PlanFeature.cs` | Create | Subscription | Domain Entity | Feature mapping per plan | Low |
| `Backend/src/PosSystem.Domain/Entities/TenantSubscription.cs` | Create | Subscription | Domain Entity | Tenant active subscription state | Medium |
| `Backend/src/PosSystem.Domain/Entities/TenantUsageRecord.cs` | Create | Subscription | Domain Entity | Atomic quota counters | Medium |
| `Backend/src/PosSystem.Application/Common/Behaviors/EntitlementBehavior.cs` | Create | Subscription | Pipeline Filter | Gating requests by subscription features | Medium |
| `Backend/src/PosSystem.Application/Contracts/Subscription/IPaymentGatewayProvider.cs` | Create | Subscription | Payment abstraction| Gateway interface for future integrations | Low |
| `Backend/src/PosSystem.Api/Controllers/SubscriptionController.cs` | Create | Subscription / Api | Management API | View plans, current usage, and billing history | Low |
| `Frontend/src/app/core/guards/subscription.guard.ts` | Create | Frontend Core | Route Protection | Enforces active subscription status | Low |
| `Frontend/src/app/shared/directives/has-entitlement.directive.ts` | Create | Frontend Shared | UI Gating | Conditionally renders UI based on features | Low |

---

## 10. Implementation Task Breakdown

- **Task 05.1:** Create Subscription domain entities (`SubscriptionPlan`, `PlanFeature`, `TenantSubscription`, `TenantUsageRecord`).
- **Task 05.2:** Seed initial draft plans (`Starter`, `Professional`, `Enterprise`) with `IsActive = false`.
- **Task 05.3:** Implement `EntitlementBehavior` and capability validation pipeline.
- **Task 05.4:** Implement atomic quota tracking service for products, users, and AI usage.
- **Task 05.5:** Create `SubscriptionController` exposing usage stats and available plans.
- **Task 05.6:** Implement frontend `HasEntitlementDirective` and `SubscriptionGuard`.
- **Task 05.7:** Write automated tests verifying entitlement enforcement, HTTP 403 on unentitled features, and HTTP 429 on quota exhaustion.

---

## 11. Testing Strategy

1. **Feature Gating Test:**
   - Configure Tenant on Starter plan (lacks `ai.invoice_ocr`).
   - Call OCR endpoint -> Assert response is `HTTP 403 Forbidden` with error code `FEATURE_NOT_ENTITLED`.
2. **Quota Exhaustion Test:**
   - Configure Tenant with Starter plan (limit: 500 products).
   - Simulate 500th product created.
   - Attempt creating 501st product -> Assert response is `HTTP 429 Too Many Requests` with message `PRODUCT_QUOTA_EXCEEDED`.
3. **Atomic Counter Concurrency Test:**
   - Run 20 concurrent product creation requests when only 5 slots remain under the quota.
   - Assert exactly 5 requests succeed and 15 requests fail with HTTP 429. Zero quota overflow.

---

## 12. Acceptance Criteria

1. All initial subscription tiers are seeded as Draft (`IsActive = false`).
2. Entitlement pipeline strictly rejects unauthorized features with HTTP 403.
3. Resource quotas are enforced atomically without race condition overflows.
4. Suspended or past-due subscriptions restrict operational POS mutations while preserving read-only historical viewing.
5. Frontend cleanly hides unentitled features without throwing console errors.

---

## 13. Risks and Mitigations

| Risk | Severity | Mitigation Strategy |
|:---|:---|:---|
| Cashier blocked mid-shift by quota bug | Critical | Quotas apply to master records (products, staff), never blocking active sales invoice checkout. |
| Inactive plans mistakenly activated in production | High | Hardcoded database seed constraint requiring explicit manual SQL/Admin activation flag. |
| Performance overhead on pipeline checks | Low | Cache active tenant entitlements in memory with a 5-minute invalidation TTL. |

---

## 14. Documentation Requirements

- Subscription Plan Tiers & Feature Matrix.
- Entitlement Pipeline Architecture Specification.
- Payment Gateway Integration Guide.

---

## 15. Phase Closure Report & Definition of Done

Phase 05 is complete when:
- Subscription and usage tracking tables are migrated and operational.
- 5-step entitlement resolution pipeline is verified via automated tests.
- Atomic concurrency quota tests pass with zero leaks.
- Frontend entitlement directive is implemented.
- Phase 05 Completion Report is reviewed and signed off.

---

## 16. Retrospective Frontend Implementation & UI/UX Alignment

### 16.1 Scope & Starting Point
Phase 05 establishes commercial plans, usage quotas, and manual payment confirmations. On the frontend, these interfaces include Pricing Cards, Usage Progress Bars, and the Manual Payment & Bank/Wallet Transfer Confirmation Modal.

### 16.2 Modernized Frontend Components & Files
1. **Manual Payment Modal (`Frontend/src/app/shared/components/manual-payment-modal/manual-payment-modal.component.ts`):**
   - Transformed modal container into a 28px border radius shell (`rounded-[28px] bg-[#FFFFFF] dark:bg-[#1C1F23] border border-[#E2E8E3] dark:border-[#2D3339] shadow-2xl`).
   - Modernized payment method selector to full-pill tabs (`rounded-full`) with Soft Mint backgrounds.
   - Upgraded account/wallet detail boxes to high-contrast monospace displays with selectable text.
   - Modernized form inputs to 44px standards with Electric Lime focus rings.
   - Set primary submit button to a full-pill Electric Lime CTA (`rounded-full bg-[#E9FF78] text-[#111315] hover:bg-[#D7EE58] font-bold h-11`).
   - Integrated emerald pill button for direct WhatsApp customer support handoff.
2. **Pricing Card Primitive (`Frontend/src/app/shared/components/pricing-card/pricing-card.component.ts`):**
   - Modernized card shell to 24px border radius (`rounded-[24px]`).
   - Current active plan highlighted with Electric Lime ring and badge (`ring-2 ring-[#E9FF78] border-[#E9FF78]`).
   - Upgraded plan action button to full-pill geometry (`rounded-full h-11`).
   - Displayed subscription pricing in monospace font with Arabic currency labels.
3. **Usage Progress Bar (`Frontend/src/app/shared/components/usage-progress-bar/usage-progress-bar.component.ts`):**
   - Modernized usage badges to full-pill shapes (`rounded-full`) with soft background tints.
   - Displayed quota metrics and limits in clean monospace font.
   - Color progression: Electric Lime/Emerald for normal usage, Amber for 75%+ threshold, Red for exhausted limits.

### 16.3 Verification & Status
- Angular Build: Verified with 0 errors.
- Unit Tests: All 693 tests passed with zero regressions.
- Unimplemented Requirements: None. Commercial subscription and manual payment UI fully conforms to Global UI/UX Design System.
