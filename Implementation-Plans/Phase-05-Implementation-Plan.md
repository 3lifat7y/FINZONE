# Phase 05 — Subscription & Entitlements Implementation Plan
## Commercial SaaS Plan Hierarchy, 5-Step Capability Resolution Pipeline, Atomic Quotas, and Manual-First Payment Infrastructure

**Document:** `Phase-05-Implementation-Plan.md`  
**Location:** `Implementation-Plans/Phase-05-Implementation-Plan.md`  
**Phase Sequence:** Phase 05 of 16  
**Status:** ARCHITECTURE PLAN READY — PAYMENT ARCHITECTURE UPDATED — PENDING OWNER APPROVAL  
**Prerequisites:** Phase 04 Identity & Authorization Accepted & Closed (`7491d11`)  
**Commercial Decision State:** Initial Plans Seeded as Draft/Inactive (`IsActive = false`) Pending Owner Pricing Approval (ADR-006 / ADL-16)  
**Payment Launch Policy:** Provider-Agnostic Extensible Infrastructure launched exclusively with **Manual Payment Methods** (WhatsApp Activation, Vodafone Cash, InstaPay) with Admin Proof Review & Approval. Automated Gateways (Paymob, Fawry, Stripe, Tap) deferred to future releases.  
**Strict Phase Boundaries:** Architecture & Planning Phase Only. Zero modification of application source code or running database schema. Implementation deferred until explicit owner sign-off.

---

> ### MANDATORY GLOBAL FRONTEND DESIGN STANDARD (Enforced for all Frontend Work)
> Before implementing any frontend page, component, workflow, or UI modification, read and follow:
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Design-Tokens.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Component-Catalog.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Layout-and-Navigation.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Responsive-and-Accessibility.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Future-Phase-Integration.md`
>
> Also inspect the existing implemented shared design-system components in `Frontend/src/app/shared/components/` and tokens in `Frontend/src/assets/styles/tokens.scss`.
>
> All frontend work must reuse and comply with the global Finzone visual identity:
> - Outer Sage Green canvas (`#AAB8AF` Light / `#0F1113` Dark).
> - Floating off-white application container (`#F3F5F3` Light / `#1C1F23` Dark, radius 28px).
> - Floating collapsible charcoal navigation sidebar (`#17191C`, collapsed by default on desktop, 60–64px width, tooltips on hover).
> - Electric Lime accent (`#E9FF78`) for primary CTAs and active route indicators.
> - Soft Mint surfaces (`#E9EFEB`) and pure white cards (`#FFFFFF`).
> - Rounded pill action buttons and horizontal pill tabs (`rounded-full`).
> - Minimal outline icons (`@lucide/angular`) with 44px minimum touch targets.
> - Standard Western Arabic digits (`0-9`) for all financial amounts, stock balances, and barcodes.
>
> Do not introduce a separate visual design system, rogue UI libraries, or conflicting component styles.
> If a new UI pattern is required, extend the global design system centrally and document the extension.

---

## 1. Executive Summary & Phase Overview

### 1.1 Objective
Phase 05 establishes the commercial engine and entitlement governance infrastructure for Finzone. It transitions the platform from unrestricted multi-tenant operations into a tier-governed commercial SaaS model where every tenant operates under an explicit subscription plan (`SubscriptionPlan`), with fine-grained feature entitlements (`PlanFeature`), robust resource quotas with atomic counter enforcement (`TenantUsageRecord`), a formal subscription lifecycle state machine (`TenantSubscription`), and an **extensible, provider-agnostic Payment Infrastructure** launching with **Manual Payment Methods** (WhatsApp Activation, Vodafone Cash, InstaPay) with administrative verification.

### 1.2 Baseline Repository State (Post-Phase 04)
- **Identity & Authorization Foundation:** Centralized `AppUser` (`int Id`), store-scoped `TenantMembership`, mandatory individual 6-digit personal PIN (PBKDF2-HMAC-SHA512 with 220,000 iterations & external pepper), authoritative SQL Server session validation, transactional security outbox, and multi-store session switching with two-phase locking are fully operational and verified on `main` (`7491d11`).
- **Tenancy Isolation:** Multi-tenancy isolation (Shared Database + Shared Schema partitioned by non-nullable `TenantId`) is enforced via 5-layer defense and automated tests across all Category A operational entities.
- **Current Operational Void:** The application currently contains zero subscription boundaries or feature flags. Any tenant with authenticated credentials can create unlimited products, unlimited cashier accounts, and execute unmetered external calls.

### 1.3 Expected Deliverables & Outcomes
1. **Subscription Domain Model:** Core domain entities defined, configured, and partitioned: `SubscriptionPlan`, `PlanFeature`, `TenantSubscription`, `TenantUsageRecord`, `BillingInvoice`, `PaymentTransaction`, `ManualPaymentConfiguration`, and `PaymentAuditLog`.
2. **Draft Commercial Tiers (ADR-006):** Seed three standard tiers (`Starter`, `Professional`, `Enterprise`) marked strictly with `IsActive = false`. Zero pricing is published or activated without explicit business owner sign-off.
3. **5-Step Capability Resolution Pipeline:** Centralized validation pipeline enforcing:
   $$\text{Access Granted} \iff \text{Industry Support} \land \text{Subscription Entitlement} \land \text{Tenant Setting} \land \text{User Permission} \land \text{Quota Available}$$
4. **Atomic Concurrency Quota Tracking:** Race-condition-free usage counters utilizing SQL Server pessimistic locking (`WITH (UPDLOCK, ROWLOCK)`) to guarantee zero quota leakage under high-concurrency requests (e.g., product creation or user headcount).
5. **Subscription Lifecycle State Machine:** Strict transitions (`Draft` $\rightarrow$ `Trial` $\rightarrow$ `Active` $\rightleftharpoons$ `PastDue` $\rightarrow$ `Suspended` $\rightarrow$ `Cancelled` / `Expired`) with grace period management and clear POS operational guarantees (sales checkouts are never blocked mid-shift).
6. **Extensible Payment Infrastructure & Active Manual Methods:**
   - Provider-neutral contract (`IPaymentProvider`) and registry (`IPaymentProviderRegistry`) supporting seamless future onboarding of automated gateways (Paymob, Fawry, Stripe, Tap) with zero architectural rework.
   - **Active Phase 05 Methods:** WhatsApp Direct Activation, Vodafone Cash Wallet Transfer, and InstaPay Instant Bank Transfer.
   - **Manual Verification Workflow:** Admin configures recipient details $\rightarrow$ Tenant submits transfer proof (sender ID, reference, screenshot) $\rightarrow$ Admin receives email notification $\rightarrow$ Admin approves/rejects $\rightarrow$ **Only approved payments activate subscriptions**.
7. **Cross-Layer Entitlement Enforcement:** Backend MediatR pipeline filter (`EntitlementBehavior`), controller action attributes (`[RequireFeature]`, `[EnforceQuota]`), and Frontend Angular directives (`*hasEntitlement`) and guards (`SubscriptionGuard`).

---

## 2. Dependencies & Architectural Prerequisites

```mermaid
graph TD
    P01["Phase 01: Modular Architecture Baseline"] --> P02["Phase 02: Tenancy Core Abstractions"]
    P02 --> P03["Phase 03: Database Migration & Tenant Isolation"]
    P03 --> P04["Phase 04: Identity & Authorization (Session Fencing, RBAC)"]
    P04 --> P05["Phase 05: Subscription & Entitlements Engine"]

    subgraph Phase_05_Integration["Phase 05 Integration Points"]
        AuthCtx["Phase 04 ITenantContext & Scoped Claims"]
        DbTenant["Phase 03 ApplicationDbContext (Global Query Filters)"]
        MediatR["Application MediatR Pipeline (EntitlementBehavior)"]
        FrontendShell["Global Frontend AppShell & Navigation"]
        AdminPortal["Platform SuperAdmin Manual Review Queue"]
    end

    P05 --> AuthCtx
    P05 --> DbTenant
    P05 --> MediatR
    P05 --> FrontendShell
    P05 --> AdminPortal

    P05 --> P06["Phase 06: Registration & Onboarding (Store Provisioning)"]
    P05 --> P08["Phase 08: POS Integration & Industry Workflows"]
    P05 --> P09["Phase 09: External AI Service Infrastructure"]
```

---

## 3. Scope of Work

### 3.1 Included Work Packages
1. **Work Package 05.1 — Domain Entities & Database Design:**
   - Define domain entities in `PosSystem.Domain/Entities/Subscription/`: `SubscriptionPlan`, `PlanFeature`, `TenantSubscription`, `TenantUsageRecord`, `BillingInvoice`, `PaymentTransaction`, `ManualPaymentConfiguration`, and `PaymentAuditLog`. (Note: `PaymentWebhookEvents` is explicitly deferred to the first automated gateway phase).
   - Implement EF Core entity type configurations with explicit check constraints, cascading rules, and global query filters.
   - Author additive EF Core migration script and idempotent SQL seeds for Draft tiers and manual payment configurations.
2. **Work Package 05.2 — Subscription Lifecycle Engine & Business Invariants:**
   - Implement `SubscriptionLifecycleService` managing status transitions (`Draft`, `Trial`, `Active`, `PastDue`, `Suspended`, `Cancelled`, `Expired`).
   - Implement configurable grace periods (5 days for PastDue before suspension).
   - Enforce the POS Safety Invariant: Active cashier sales checkout and cash collection are **never** blocked by quota exhaustion or billing grace periods.
3. **Work Package 05.3 — Central 5-Step Capability Resolution Pipeline:**
   - Implement `IEntitlementService` and `CapabilityResolutionPipeline`.
   - Build MediatR pipeline filter `EntitlementBehavior<TRequest, TResponse>` inspecting `[RequireFeature]` and `[EnforceQuota]` attributes.
   - Implement high-performance multi-tier caching (In-Memory + Redis) with a 5-minute TTL and instantaneous event-driven invalidation.
4. **Work Package 05.4 — Atomic Usage Counter & Concurrency Engine:**
   - Implement `IUsageTrackingService` with atomic SQL Server conditional updates (`WITH (UPDLOCK, ROWLOCK)`).
   - Distinguish cumulative inventory/headcount gauges (`ActiveProducts`, `ActiveUsers`) from metered periodic consumption (`MonthlyAiScans`).
   - Implement automated monthly reset jobs for metered metrics.
5. **Work Package 05.5 — Extensible Payment Infrastructure & Active Manual Methods:**
   - Define segregated interfaces: `IPaymentService`, `IPaymentProvider`, `IManualPaymentProvider`, and future `IAutomatedPaymentGateway`, resolved via `IPaymentProviderRegistry`.
   - Implement active Phase 05 providers:
     - `WhatsAppActivationPaymentProvider`: Generates prefilled non-sensitive contact inquiry link (store name, slug, plan code) with zero secrets or payment data.
     - `VodafoneCashPaymentProvider`: Displays admin wallet details, captures transfer proof, dispatches admin notification.
     - `InstaPayPaymentProvider`: Displays admin IPA/bank details, captures transfer proof, dispatches admin notification.
   - Build SuperAdmin manual approval/rejection pipeline with transactional activation safeguards.
   - Separate financial payment approval from commercial administrative subscription grants (`AdminGrantSubscriptionCommand`).
   - Build email notification dispatcher alerting administrators upon new proof submission.
6. **Work Package 05.6 — REST APIs & Platform Administration Contracts:**
   - Implement `TenantSubscriptionController`: view plan, usage summary, billing invoices, payment methods.
   - Implement `TenantPaymentController`: initiate payment, submit transfer proof, track review status.
   - Implement `PlatformManualPaymentsController`: configure recipient details and instructions.
   - Implement `PlatformPaymentReviewController`: view pending submissions, approve payment, reject payment with reason.
   - Implement `PlatformPlansController`: manage plan definitions, feature toggles, and commercial status.
7. **Work Package 05.7 — Frontend Directives, Guards & UI Integration:**
   - Implement Angular `HasEntitlementDirective` (`*hasEntitlement="'ai.invoice_ocr'"`) with alternative template fallback.
   - Implement `SubscriptionGuard` protecting commercial feature routes and presenting upgrade drawers.
   - Build reusable `UsageProgressBarComponent`, `PricingCardComponent`, and `ManualPaymentModalComponent` (Vodafone Cash / InstaPay proof upload and WhatsApp link) conforming strictly to the Global Frontend UI/UX Design System.
   - Build SuperAdmin payment review interface with proof image inspection.
8. **Work Package 05.8 — Verification, Concurrency & Acceptance Battery:**
   - Unit tests for domain models, state transitions, and calculation pipelines.
   - Integration tests verifying HTTP 403 on unentitled features and HTTP 429 on quota exhaustion.
   - High-concurrency multithreaded test verifying zero quota overflow under racing requests.
   - Comprehensive test battery for manual payment lifecycle: initiation $\rightarrow$ proof submission $\rightarrow$ admin email dispatch $\rightarrow$ approval/rejection $\rightarrow$ subscription activation invariant.

### 3.2 Excluded Work (Strict Phase Boundaries)
- **Live Integration with Automated Payment Gateways:** Direct integration with Paymob, Fawry, Stripe, or Tap APIs/SDKs is excluded from Phase 05.
- **Automated Webhook Receivers & Live Credentials:** Production webhook listeners for automated third-party providers are deferred. The infrastructure defines the contract interface, but no live credentials or external HTTP webhook calls are active in Phase 05.
- **Production Activation of Commercial Pricing:** Activating plans (`IsActive = true`) or charging merchants without written owner authorization is strictly prohibited (ADR-006).
- **Merchant Onboarding Flow:** The multi-step registration UI belongs to Phase 06.
- **External AI Integration Execution:** Calling external OCR models belongs to Phase 09 and 10.
- **Client Offline SQLite Quota Synchronization:** Offline desktop terminal quota caching belongs to Phase 14 and 15.

---

## 4. Architectural Design & Capability Resolution Pipeline

### 4.1 The 5-Step Capability Resolution Pipeline
Every operational request in Finzone is verified against five sequential gates:

```mermaid
flowchart TD
    Start(["Incoming HTTP / MediatR Request"]) --> Step1{"Step 1: Industry Support<br/>Does tenant's industry profile support feature?"}
    
    Step1 -- No --> Fail1["HTTP 403 Forbidden<br/>Code: FEATURE_NOT_SUPPORTED_BY_INDUSTRY"]
    Step1 -- Yes --> Step2{"Step 2: Subscription Entitlement<br/>Does active plan include feature code?"}
    
    Step2 -- No --> Fail2["HTTP 403 Forbidden<br/>Code: FEATURE_REQUIRES_PLAN_UPGRADE"]
    Step2 -- Yes --> Step3{"Step 3: Tenant Configuration<br/>Is feature enabled in store settings?"}
    
    Step3 -- No --> Fail3["HTTP 400 Bad Request<br/>Code: FEATURE_DISABLED_IN_STORE_SETTINGS"]
    Step3 -- Yes --> Step4{"Step 4: User Permission & Role<br/>Does user's TenantMembership permit action?"}
    
    Step4 -- No --> Fail4["HTTP 403 Forbidden<br/>Code: PERMISSION_DENIED"]
    Step4 -- Yes --> Step5{"Step 5: Operational Quota Available<br/>Is resource usage within plan ceiling?"}
    
    Step5 -- No --> Fail5["HTTP 429 Too Many Requests<br/>Code: USAGE_QUOTA_EXCEEDED"]
    Step5 -- Yes --> Allow(["Execute Command / Query Successfully"])

    style Start fill:#17191C,stroke:#E9FF78,stroke-width:2px,color:#FFFFFF
    style Step1 fill:#E9EFEB,stroke:#17191C,stroke-width:1px,color:#111315
    style Step2 fill:#E9EFEB,stroke:#17191C,stroke-width:1px,color:#111315
    style Step3 fill:#E9EFEB,stroke:#17191C,stroke-width:1px,color:#111315
    style Step4 fill:#E9EFEB,stroke:#17191C,stroke-width:1px,color:#111315
    style Step5 fill:#E9EFEB,stroke:#17191C,stroke-width:1px,color:#111315
    style Allow fill:#E9FF78,stroke:#17191C,stroke-width:2px,color:#111315
    style Fail1 fill:#FEE2E2,stroke:#DC2626,stroke-width:1px,color:#991B1B
    style Fail2 fill:#FEE2E2,stroke:#DC2626,stroke-width:1px,color:#991B1B
    style Fail3 fill:#FEF3C7,stroke:#D97706,stroke-width:1px,color:#92400E
    style Fail4 fill:#FEE2E2,stroke:#DC2626,stroke-width:1px,color:#991B1B
    style Fail5 fill:#FED7AA,stroke:#EA580C,stroke-width:1px,color:#9A3412
```

---

## 5. Extensible Payment Infrastructure & Active Manual Workflows

### 5.1 Architecture Model & Separation of Concerns

```mermaid
graph TD
    subgraph Core_Billing["Core Subscription & Billing Engine (Agnostic)"]
        Sub["TenantSubscription"]
        Inv["BillingInvoice"]
        Txn["PaymentTransaction<br/>(Reference, Amount, Status)"]
        PaySvc["IPaymentService"]
    end

    subgraph Infrastructure_Layer["Extensible Payment Infrastructure Layer"]
        Registry["IPaymentProviderRegistry"]
        IProvider["IPaymentProvider (Interface Contract)"]
    end

    subgraph Phase_05_Active["Phase 05 Active Implementations (Manual Only)"]
        WA["WhatsAppActivationPaymentProvider<br/>(Deep Link Conversation)"]
        VC["VodafoneCashPaymentProvider<br/>(Wallet Info + Proof Upload)"]
        IP["InstaPayPaymentProvider<br/>(IPA Info + Proof Upload)"]
    end

    subgraph Future_Gateways["Future Automated Gateways (Deferred - Zero Core Changes)"]
        Paymob["PaymobPaymentProvider (Future)"]
        Fawry["FawryPaymentProvider (Future)"]
        Stripe["StripePaymentProvider (Future)"]
        Tap["TapPaymentProvider (Future)"]
    end

    Sub --> Inv
    Inv --> Txn
    Txn --> PaySvc
    PaySvc --> Registry
    Registry --> IProvider
    
    IProvider <|.. WA
    IProvider <|.. VC
    IProvider <|.. IP
    
    IProvider -. Future Extensibility .-> Paymob
    IProvider -. Future Extensibility .-> Fawry
    IProvider -. Future Extensibility .-> Stripe
    IProvider -. Future Extensibility .-> Tap
```

### 5.2 Active Payment Lifecycle & Manual Approval Workflow

```mermaid
sequenceDiagram
    autonumber
    actor Tenant as Store Owner (Tenant)
    participant UI as Angular Store Portal
    participant API as Finzone API (PaymentService)
    participant DB as SQL Server
    participant Email as Admin Email Service
    actor Admin as Platform SuperAdmin

    Note over Tenant, Admin: Stage 1: Payment Initiation
    Tenant->>UI: Selects Plan & Chooses Payment Method (Vodafone Cash / InstaPay)
    UI->>API: POST /api/tenant/invoices/{id}/initiate-payment { methodCode }
    API->>DB: Create PaymentTransaction (Status: PendingSubmission, Reference: TXN-...)
    API-->>UI: Return Recipient Details (Wallet / IPA Number, Name, Instructions)

    Note over Tenant, Admin: Stage 2: External Transfer & Proof Submission
    Tenant->>Tenant: Executes transfer in Vodafone Cash / InstaPay mobile app
    Tenant->>UI: Enters Sender Phone/IPA, Transaction Ref & Uploads Receipt Screenshot
    UI->>API: POST /api/tenant/payments/{txnRef}/submit-proof
    API->>DB: Update PaymentTransaction (Status: PendingReview, ProofAttachmentUrl, SenderId)
    API->>Email: Dispatch Alert to SuperAdmin ("New Payment Proof Submitted: TXN-...")
    API-->>UI: Return HTTP 200 (Under Review)

    Note over Tenant, Admin: Stage 3: SuperAdmin Audit & Approval
    Admin->>API: GET /api/platform/payments/pending-review
    API-->>Admin: Returns List of Submissions with Receipt Proof Images
    Admin->>Admin: Verifies funds received in official wallet / bank account
    
    alt Payment Verified & Approved
        Admin->>API: POST /api/platform/payments/{id}/approve
        API->>DB: Begin Atomic ACID Transaction
        API->>DB: Update PaymentTransaction (Status: Approved, ReviewedBy, ReviewedAt)
        API->>DB: Update BillingInvoice (Status: Paid, PaidAtUtc: Now)
        API->>DB: Transition TenantSubscription (Status: Active, EndDateUtc extended)
        API->>DB: Emit SecurityOutboxMessage (Evict Entitlement Cache)
        API->>DB: Commit Transaction
        API-->>Admin: HTTP 200 (Subscription Activated)
    else Payment Fraudulent or Invalid
        Admin->>API: POST /api/platform/payments/{id}/reject { reason: "Transfer reference not found" }
        API->>DB: Update PaymentTransaction (Status: Rejected, ReviewNotes: reason)
        API->>DB: Retain BillingInvoice (Status: PendingPayment)
        API-->>Admin: HTTP 200 (Payment Rejected)
    end
```

### 5.3 Core Payment Invariant
> [!IMPORTANT]
> **Activation Invariant:** Under manual payment operations, a `PaymentTransaction` in `PendingSubmission` or `PendingReview` status **CANNOT** activate or extend a `TenantSubscription`. A subscription transitions to `Active` **only upon explicit, authenticated administrative approval (`POST /api/platform/payments/{id}/approve`)**.

---

## 6. Atomic Usage Counter & Concurrency Architecture

### 6.1 Atomic Concurrency Mitigation via SQL Server
Finzone resolves quota race conditions through atomic SQL statements combining pessimistic exclusive row locking (`UPDLOCK, ROWLOCK`) with inline conditional limits:

```sql
UPDATE dbo.TenantUsageRecords WITH (UPDLOCK, ROWLOCK)
SET CurrentUsage = CurrentUsage + @IncrementQty,
    UpdatedAtUtc = GETUTCDATE()
WHERE TenantId = @TenantId
  AND MetricCode = @MetricCode
  AND PeriodStartDateUtc = @PeriodStartDateUtc
  AND (CurrentUsage + @IncrementQty) <= @MaxAllowed;
```

---

## 7. Frontend Integration & Global UI/UX Design System Compliance

### 7.1 Visual Specification Compliance
All Phase 05 frontend components (pricing tier cards, usage progress bars, manual payment modals, receipt upload dropzones, SuperAdmin review tables) strictly comply with the **Finzone Global Frontend UI/UX Design System**:
- **Outer Canvas:** Sage Canvas (`#AAB8AF` Light / `#0F1113` Dark).
- **Application Shell:** Mounted within `AppShellComponent` floating container (`#F3F5F3` / `#1C1F23`, 28px radius).
- **Navigation Sidebar:** Floating collapsible charcoal bar (`#17191C`, collapsed to 60px by default on desktop).
- **Action CTAs:** Electric Lime (`#E9FF78`) rounded pill buttons (`rounded-full`) with charcoal text (`#111315`).
- **Cards & Modals:** Soft Mint (`#E9EFEB`) and pure white cards (`#FFFFFF`) with 20px–24px rounded corners.
- **Numerals:** Standard Western Arabic digits (`0-9`) for all pricing numbers, usage counts, and dates.

---

## 8. Implementation Work Packages Breakdown

```mermaid
gantt
    title Phase 05 Implementation Work Packages
    dateFormat  YYYY-MM-DD
    section Backend Domain & Schema
    WP 05.1 Domain Entities & EF Core DDL        :wp1, 2026-11-22, 2d
    WP 05.2 Lifecycle State Machine Engine       :wp2, after wp1, 2d
    section Entitlements & Concurrency
    WP 05.3 5-Step Resolution Pipeline           :wp3, after wp2, 2d
    WP 05.4 Atomic Quota Counter Engine          :wp4, after wp3, 2d
    section Payment Infrastructure & Manual Flow
    WP 05.5 Payment Infrastructure & Active Manual:wp5, after wp4, 2d
    WP 05.6 REST APIs & Validation               :wp6, after wp5, 2d
    section Frontend & Verification
    WP 05.7 Angular Directives, Guards & Views   :wp7, after wp6, 2d
    WP 05.8 Automated Test Battery & Concurrency :wp8, after wp7, 2d
```

---

## 9. Phase Acceptance Criteria & Definition of Done

Phase 05 will be considered complete and ready for acceptance only when:
1. **Schema & Migration:** Additive migration applies cleanly with tables for plans, subscriptions, quotas, manual configurations, and payment transactions.
2. **Draft Commercial State:** Initial tiers (`Starter`, `Professional`, `Enterprise`) are seeded as `IsActive = false`. Zero unapproved pricing is activated.
3. **Pipeline Enforcement:** The 5-step capability pipeline rejects unauthorized requests with exact specified HTTP codes (`403` for industry/plan/permission, `400` for settings, `429` for quota).
4. **Atomic Concurrency Safety:** Verified by automated multithreaded test (20 parallel requests competing for 5 slots) with exactly 5 successes and zero quota leaks.
5. **POS Checkout Continuity:** Frontline POS sales checkouts are verified to run without interruption during billing grace periods or catalog quota exhaustion.
6. **Active Manual Payment Flow Verified:**
   - WhatsApp link generated with pre-filled store and reference data.
   - Vodafone Cash and InstaPay configurations editable by SuperAdmin.
   - Tenant proof submission dispatches email alert to SuperAdmin.
   - SuperAdmin approval atomically activates subscription and invalidates cache.
   - Rejection leaves subscription inactive and records audit notes.
7. **Future Provider Extensibility:** Verified that `IPaymentProvider` contract allows adding new automated providers (Paymob, Fawry, Stripe, Tap) by registering a single class without touching core subscription or billing entities.
8. **Frontend Design Compliance:** Frontend directives and UI views strictly follow the Global Frontend UI/UX Design System with zero style deviations.
9. **Regression Zero:** 100% of existing 1,158+ automated tests pass cleanly with zero compiler warnings.
10. **Formal Review:** `Phase-05-Closure-Report.md` is authored, evidenced, and submitted for business owner approval.
