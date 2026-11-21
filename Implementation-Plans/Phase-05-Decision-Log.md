# Finzone — Phase 05 Decision Log
## Subscription, Entitlements & Commercial Quota Architectural Decisions

**Document:** `Phase-05-Decision-Log.md`  
**Location:** `Implementation-Plans/Phase-05-Decision-Log.md`  
**Phase:** Phase 05 — Subscription & Entitlements  
**Status:** ARCHITECTURE PLAN READY — PAYMENT ARCHITECTURE UPDATED — PENDING OWNER APPROVAL  
**Date:** November 21, 2026  
**Architect:** Senior .NET 10 Solution Architect & SaaS Monetization Specialist  
**Approved Baseline Decisions:** ADR-001 (Modular Monolith), ADR-002 (Multi-Tenancy 5-Layer Isolation), ADR-006 (Universal Subscriptions with Inactive Tiers), ADR-014 (Hybrid POS Architecture), ADR-015 (Separation of Industry Capabilities and Entitlements), ADR-018 (Strict Sequential Phase Governance)

---

## 1. Summary of Architectural Decisions (DEC-P05-01 – DEC-P05-16)

| Decision ID | Subject | Decision Summary | Status |
|:---|:---|:---|:---:|
| **DEC-P05-01** | **Draft Inactive Commercial Tiers** | Seed three standard tiers (`Starter`, `Professional`, `Enterprise`) strictly as Draft/Inactive (`IsActive = 0`). Commercial pricing amounts are marked as proposed draft values; zero pricing is published or activated without explicit written business owner sign-off. | **RECOMMENDED FOR APPROVAL** |
| **DEC-P05-02** | **5-Step Capability Resolution Hierarchy & Error Mapping** | Strict hierarchical order: Industry Support $\rightarrow$ Subscription Entitlement $\rightarrow$ Tenant Setting $\rightarrow$ User Permission $\rightarrow$ Quota Availability. Map failures deterministically to HTTP `403`, `400`, and `429` with standardized machine-readable error codes. | **RECOMMENDED FOR APPROVAL** |
| **DEC-P05-03** | **Atomic Usage Concurrency Engine** | Enforce quota limits atomically in Microsoft SQL Server using pessimistic row-level locking (`WITH (UPDLOCK, ROWLOCK)`) with conditional predicates. Guarantees zero race-condition overages without requiring distributed lock complexity. | **RECOMMENDED FOR APPROVAL** |
| **DEC-P05-04** | **POS Sales Checkout Exemption from Quotas (Safety Invariant)** | Frontline POS cashier operations (scanning barcodes, completing sales invoices, issuing receipts, receiving cash/card payments) are strictly exempt from operational quotas. Quotas govern master catalog records (products, staff) and external AI scans. | **RECOMMENDED FOR APPROVAL** |
| **DEC-P05-05** | **Subscription Lifecycle & 5-Day PastDue Grace Period** | Subscription moves through `Draft`, `Trial`, `Active`, `PastDue`, `Suspended`, `Cancelled`, `Expired`. A 5-day grace period is granted upon payment failure during which POS checkouts remain fully operational with a non-blocking warning banner. | **RECOMMENDED FOR APPROVAL** |
| **DEC-P05-06** | **Metric Types: Cumulative Gauges vs. Metered Periodic Consumption** | Formal separation between cumulative gauge counters (`ActiveProducts`, `ActiveUsers` that increment on create and decrement on delete) and metered consumption counters (`MonthlyAiScans` that reset at the start of each calendar month/billing cycle). | **RECOMMENDED FOR APPROVAL** |
| **DEC-P05-07** | **Extensible Payment Infrastructure & Interface Segregation** | Decouple manual payment handling from automated webhook processing via segregated contracts: `IPaymentProvider` (base), `IManualPaymentProvider` (active manual methods), and future `IAutomatedPaymentGateway`. | **OWNER CLARIFIED — APPROVED** |
| **DEC-P05-08** | **Phase 05 Active Payment Methods: Manual Payments Only** | In Phase 05, activate exclusively three manual payment methods: **WhatsApp Activation**, **Vodafone Cash**, and **InstaPay**. Automated gateways, live credentials, and live webhooks are deferred from Phase 05. | **OWNER DIRECTIVE — APPROVED** |
| **DEC-P05-09** | **Manual Payment Proof Review & Subscription Activation Invariant** | For Vodafone Cash and InstaPay: Admin configures recipient details $\rightarrow$ Tenant submits transfer proof (sender handle, reference, receipt screenshot) $\rightarrow$ Admin receives email notification $\rightarrow$ Admin approves or rejects. **Only an approved payment can activate or renew a subscription**. | **OWNER DIRECTIVE — APPROVED** |
| **DEC-P05-10** | **WhatsApp Contact Protocol & Commercial Activation Separation** | WhatsApp URLs generate prefilled, non-sensitive inquiry links only (store name, slug, plan code) with zero secrets or payment data. WhatsApp commercial activation is strictly separated from financial payment approval: never record a payment or mark invoice paid without verified money. Commercial overrides execute via administrative subscription grants. | **OWNER DIRECTIVE — APPROVED** |
| **DEC-P05-11** | **Future Automated Gateway Extensibility & Deferral of PaymentWebhookEvents** | Prepare architectural contracts for future providers (Paymob, Fawry, Stripe, Tap). `PaymentWebhookEvents` table is deferred from the Phase 05 database migration to prevent dormant schema bloat and will be introduced when the first automated gateway is implemented. | **OWNER CLARIFIED — APPROVED** |
| **DEC-P05-12** | **Multi-Tier Entitlement Caching Architecture** | High-performance two-tier caching: L1 in-memory cache (`IMemoryCache`, 5-minute TTL) + L2 distributed cache (Redis). Instantaneous event-driven invalidation via Transactional Outbox upon subscription tier modification or payment event. | **RECOMMENDED FOR APPROVAL** |
| **DEC-P05-13** | **MediatR Pipeline Entitlement Interception** | Entitlements and quotas are enforced via MediatR `EntitlementBehavior<TRequest, TResponse>` inspecting `[RequireFeature]` and `[EnforceQuota]` attributes, providing centralized, declarative defense across all application commands. | **RECOMMENDED FOR APPROVAL** |
| **DEC-P05-14** | **Separation of Platform Billing Invoices from POS Retail Invoices** | Subscription SaaS charges are recorded in a dedicated `BillingInvoices` entity in the subscription module, completely separate from customer POS retail invoices (`SalesInvoices`) to preserve accounting and domain integrity. | **RECOMMENDED FOR APPROVAL** |
| **DEC-P05-15** | **Frontend UI Directives & Global Design System Conformance** | Frontend feature gating implemented via Angular `*hasEntitlement` directive and `SubscriptionGuard`. Pricing cards, usage progress bars, and manual payment modals strictly follow Sage Canvas, Mint surfaces, and Electric Lime pill CTA standards. | **RECOMMENDED FOR APPROVAL** |
| **DEC-P05-16** | **Plan Downgrade Grandfathering & Read-Only Quota Policy** | When a merchant downgrades to a plan with lower quota limits, existing excess records (e.g., 800 products on a 500-product plan) are grandfathered as read-only. Further creation of that resource is blocked until usage drops below the new ceiling. | **RECOMMENDED FOR APPROVAL** |

---

## 2. Detailed Architectural Decision Records

### DEC-P05-01: Draft Inactive Commercial Tiers & Pricing Governance
- **Context:** In accordance with ADR-006, commercial monetization, official tier packaging, and final customer pricing require formal sign-off from the platform owner.
- **Decision:**
  1. Three initial plans will be created in the database seed: `Starter`, `Professional`, and `Enterprise`.
  2. All three plans will be seeded strictly with `IsActive = 0` (False).
  3. Monthly and annual prices inserted during migrations are explicitly marked as **Draft Proposed Values** ($19/mo Starter, $49/mo Professional, $99/mo Enterprise).
  4. The platform API will reject any attempt to activate or charge a tenant against a plan where `IsActive == false`, returning `HTTP 400 Bad Request` with error code `PLAN_NOT_COMMERCIALLY_ACTIVE`.
- **Consequences:** Compliance with commercial governance rules. Development proceeds safely without accidental production monetization.

---

### DEC-P05-02: 5-Step Capability Resolution Hierarchy & Error Mapping
- **Context:** Access to a feature in Finzone depends on industry, subscription, tenant settings, staff permissions, and resource capacity.
- **Decision:**
  Implement a deterministic 5-step capability pipeline executed in strict hierarchical order:
  $$\text{Gate 1 (Industry)} \rightarrow \text{Gate 2 (Subscription)} \rightarrow \text{Gate 3 (Settings)} \rightarrow \text{Gate 4 (Permissions)} \rightarrow \text{Gate 5 (Quotas)}$$
  1. **Gate 1 — Industry Support:** Failure $\rightarrow$ `HTTP 403 Forbidden` (`FEATURE_NOT_SUPPORTED_BY_INDUSTRY`).
  2. **Gate 2 — Subscription Entitlement:** Failure $\rightarrow$ `HTTP 403 Forbidden` (`FEATURE_REQUIRES_PLAN_UPGRADE`).
  3. **Gate 3 — Tenant Configuration:** Failure $\rightarrow$ `HTTP 400 Bad Request` (`FEATURE_DISABLED_IN_STORE_SETTINGS`).
  4. **Gate 4 — User Permission:** Failure $\rightarrow$ `HTTP 403 Forbidden` (`PERMISSION_DENIED`).
  5. **Gate 5 — Operational Quota:** Failure $\rightarrow$ `HTTP 429 Too Many Requests` (`USAGE_QUOTA_EXCEEDED`).
- **Consequences:** Clear, distinct HTTP status codes and actionable error payloads for client applications.

---

### DEC-P05-03: Atomic Usage Concurrency Engine & Race-Condition Defense
- **Context:** Concurrent requests near plan quota ceilings can cause race conditions and resource leaks.
- **Decision:** Adopt **SQL Server Pessimistic Conditional Update with `(UPDLOCK, ROWLOCK)`**:
  ```sql
  UPDATE dbo.TenantUsageRecords WITH (UPDLOCK, ROWLOCK)
  SET CurrentUsage = CurrentUsage + @IncrementQty,
      UpdatedAtUtc = GETUTCDATE()
  WHERE TenantId = @TenantId
    AND MetricCode = @MetricCode
    AND PeriodStartDateUtc = @PeriodStartDateUtc
    AND (CurrentUsage + @IncrementQty) <= @MaxAllowed;
  ```
  If `@@ROWCOUNT == 1`, reservation succeeded. If `@@ROWCOUNT == 0`, quota is exhausted or record missing $\rightarrow$ throw `QuotaExceededException` (HTTP 429).
- **Consequences:** Zero quota leaks under high-concurrency requests with zero external distributed locking dependencies.

---

### DEC-P05-04: Frontline POS Cashier Checkout Exemption (POS Safety Invariant)
- **Context:** Physical checkout lines cannot be blocked due to backend billing or quota constraints.
- **Decision:**
  1. Operational quotas apply strictly to **Master Catalog Records** (active products, cashier headcount) and **External Consumed Services** (monthly AI invoice scans).
  2. POS sales checkout (`CreateSalesInvoiceCommand`, scanning barcodes, taking payments, printing receipts, processing returns) is **permanently exempt from transactional quota limits**.
  3. No sales checkout request will ever return `HTTP 429 USAGE_QUOTA_EXCEEDED`.
- **Consequences:** Uncompromised cashier throughput and retail business continuity.

---

### DEC-P05-05: Subscription Lifecycle & 5-Day PastDue Grace Period
- **Context:** Temporary banking delays or payment verification backlogs should not shut down active stores abruptly.
- **Decision:**
  1. When a subscription renewal is due or past payment date, the tenant transitions to `PastDue`.
  2. A **5-day grace period** (`GracePeriodEndsUtc = Now + 5 days`) is automatically initiated.
  3. During the grace period:
     - All POS sales checkout operations remain 100% functional.
     - Product and inventory management remain accessible.
     - A non-blocking yellow warning banner is displayed across store administrative interfaces.
  4. If payment is not approved upon expiration of the 5-day grace period, the tenant transitions to `Suspended`.
- **Consequences:** Humanely balances revenue collection with merchant operational trust.

---

### DEC-P05-06: Metric Types: Cumulative Gauges vs. Metered Periodic Consumption
- **Context:** Product counts increase and decrease, while AI scans represent consumed monthly units.
- **Decision:**
  1. **Cumulative Gauges (`MetricType.Gauge`):** Persistent across billing cycles (`ActiveProducts`, `ActiveUsers`). Increments on creation, decrements on soft-deletion.
  2. **Metered Periodic Consumption (`MetricType.Metered`):** Bound to the tenant's current billing cycle (`MonthlyAiScans`). Monotonically increasing; resets at the start of each month/billing cycle.
- **Consequences:** Clean accounting model supporting both capacity limits and metered consumption.

---

### DEC-P05-07: Extensible Payment Infrastructure & Contract Decoupling
- **Context:** The billing engine must handle payments cleanly without being tightly coupled to payment mechanics, while avoiding forcing unrelated responsibilities (such as gateway webhook parsing) onto manual methods.
- **Decision:**
  1. Build an extensible payment infrastructure with clean interface segregation:
     - `IPaymentService`: High-level application orchestrator for payment transactions, invoices, and subscription lifecycle hooks.
     - `IPaymentProvider`: Base provider interface exposing common attributes (`ProviderCode`, `DisplayName`, `ProviderType`).
     - `IManualPaymentProvider : IPaymentProvider`: Specialized for active manual methods, providing instruction retrieval and transfer proof submission handling.
     - `IAutomatedPaymentGateway : IPaymentProvider`: Segregated contract for future automated gateways exposing webhook processing (`ProcessWebhookAsync`) and gateway redirects.
     - `IPaymentProviderRegistry`: Factory resolving providers dynamically by code.
  2. Domain entities (`TenantSubscription`, `BillingInvoice`) record generic references (`PaymentTransactionId`, `TransactionReference`) and remain 100% insulated from payment provider implementation details.
- **Consequences:** Clean Architecture and Interface Segregation Principle (ISP) compliance; manual payment code remains lightweight and completely unpolluted by webhook or gateway logic.

---

### DEC-P05-08: Phase 05 Active Payment Methods: Manual Payments Only
- **Context:** Per the owner's strategic clarification, automated payment gateways (Paymob, Fawry, Stripe, Tap) will not be activated in Phase 05. The platform will launch using localized manual payment methods.
- **Decision:**
  1. In Phase 05, the platform will implement and activate **exclusively three manual payment methods**:
     - **WhatsApp Activation (`WhatsApp`)**
     - **Vodafone Cash (`VodafoneCash`)**
     - **InstaPay (`InstaPay`)**
  2. Automated gateway implementations, live API credentials, and live webhook receivers are excluded from Phase 05 implementation.
- **Consequences:** Zero reliance on unapproved third-party commercial contracts; rapid launch readiness for regional merchants.

---

### DEC-P05-09: Manual Payment Proof Review & Subscription Activation Invariant
- **Context:** Manual payments involve off-platform fund transfers that must be validated to prevent fraudulent activations.
- **Decision:**
  1. **Administrative Configuration:** Platform SuperAdmin configures account details per method:
     - Vodafone Cash: Wallet phone number, account name, deposit instructions.
     - InstaPay: InstaPay Address (IPA), bank name, account holder name, transfer instructions.
  2. **Tenant Submission Workflow:**
     - Tenant initiates payment $\rightarrow$ creates a `PaymentTransaction` with status `PendingSubmission`.
     - Tenant executes the transfer in their mobile wallet or bank app.
     - Tenant submits transfer details: Sender Identifier (phone number / InstaPay address), External Reference (SMS / app reference), Receipt Screenshot/PDF URL, and optional notes.
     - Transaction transitions to `PendingReview`.
  3. **Admin Notification:**
     - System dispatches an email notification to the Platform SuperAdmin alerting them of the new submission with direct links to the receipt proof and tenant details.
  4. **SuperAdmin Review & Approval/Rejection:**
     - SuperAdmin inspects proof in the Admin Portal.
     - **If Approved:** `PaymentTransaction` $\rightarrow$ `Approved`, `BillingInvoice` $\rightarrow$ `Paid`, `TenantSubscription` $\rightarrow$ `Active` (or extended), entitlement cache invalidated.
     - **If Rejected:** `PaymentTransaction` $\rightarrow$ `Rejected`, rejection reason recorded, tenant notified, invoice remains unpaid.
  5. **Core Invariant:** A subscription **CANNOT** be activated by a manual payment until the SuperAdmin explicitly executes the approval action.
- **Consequences:** Complete security against false or fraudulent payment claims while providing an auditable paper trail.

---

### DEC-P05-10: WhatsApp Contact Protocol & Commercial Activation Separation
- **Context:** WhatsApp allows small merchants to initiate direct contact for onboarding assistance, trial extensions, or offline cash arrangements.
- **Decision:**
  1. **Non-Sensitive Contact Links Only:**
     - WhatsApp deep links are generated strictly as informational contact links: `https://wa.me/{AdminWhatsAppNumber}?text={EncodedMessage}`.
     - The prefilled message includes **strictly non-sensitive identifiers**: Store Name, Tenant Slug, Plan Name, and Billing Cycle (e.g., *"مرحباً، أود الاستفسار عن تفعيل اشتراك متجر الياسمين في خطة المحترفين"*).
     - **Hard Security Constraint:** Under zero circumstances shall WhatsApp URLs include secrets, auth tokens, internal password hashes, or sensitive financial data.
  2. **Strict Separation of Commercial Activation from Financial Payment:**
     - A WhatsApp inquiry or concierge onboarding is **NOT** a financial payment event.
     - The system will **never** record a `PaymentTransaction` in status `Approved` or mark a `BillingInvoice` as `Paid` unless money has actually been verified through a formal manual payment receipt or bank deposit.
     - If an owner grants free trial days or promotional access via WhatsApp agreement, this is executed through an administrative subscription grant (`AdminGrantSubscriptionCommand`), **NOT** by fabricating a fake payment receipt.
- **Consequences:** Rock-solid accounting integrity, zero false revenue records, and complete protection of sensitive data in WhatsApp deep links.

---

### DEC-P05-11: Future Automated Gateway Extensibility & Deferral of PaymentWebhookEvents
- **Context:** Future phases will integrate automated gateways such as Paymob, Fawry, Stripe, and Tap. The architecture must accommodate them without requiring any schema redesign or subscription engine rework, while avoiding dormant schema bloat in Phase 05.
- **Decision:**
  1. **Schema Deferral:** The `PaymentWebhookEvents` table is explicitly deferred from the Phase 05 database migration. It will be introduced via an additive migration in the future phase that implements the first live automated payment gateway.
  2. The `IAutomatedPaymentGateway` contract specifies the methods required for automated gateways (`InitiateGatewayPaymentAsync`, `VerifyGatewayPaymentAsync`, `ProcessWebhookAsync`).
  3. When integrating an automated provider in the future:
     - An engineer creates a new class implementing `IAutomatedPaymentGateway` (e.g. `PaymobPaymentProvider`).
     - Injects gateway API keys via `appsettings.json` / Key Vault.
     - Registers the provider in `IPaymentProviderRegistry`.
     - Core entities (`TenantSubscription`, `BillingInvoice`, `TenantUsageRecord`, `PaymentTransaction`) remain 100% untouched.
- **Consequences:** Guarantees future-proof extensibility with zero speculative schema bloat or dormant tables in Phase 05.
     - Core entities (`TenantSubscription`, `BillingInvoice`, `TenantUsageRecord`) remain 100% untouched.
- **Consequences:** Guarantees future-proof extensibility with zero speculative bloat in Phase 05.

---

### DEC-P05-12: Multi-Tier Entitlement Caching Architecture
- **Decision:**
  1. L1 Local In-Memory Cache (`IMemoryCache`, 5-minute sliding TTL) for ultra-fast, zero-network capability resolution.
  2. L2 Distributed Cache (Redis) shared across API cluster instances.
  3. Event-driven invalidation via Transactional Outbox: when an admin approves a manual payment or updates a plan, a `TenantEntitlementsChangedEvent` purges the tenant's cache key immediately.
- **Consequences:** Sub-millisecond capability resolution with near-zero database load during normal operation.

---

### DEC-P05-13: MediatR Pipeline Entitlement Interception
- **Decision:**
  1. Create declarative attributes: `[RequireFeature("feature.code")]` and `[EnforceQuota("metric.code", Quantity = 1)]`.
  2. MediatR pipeline behavior `EntitlementBehavior<TRequest, TResponse>` intercepts requests prior to handler execution, evaluating the 5-step pipeline and atomic quota reservations.
  3. Throws `EntitlementException` or `QuotaExceededException` mapping to standard RFC 7807 problem details.
- **Consequences:** Guarantees 100% consistent security and quota enforcement that cannot be bypassed.

---

### DEC-P05-14: Separation of Platform Billing Invoices from POS Retail Invoices
- **Decision:**
  1. Create dedicated `BillingInvoice` entity in `PosSystem.Domain/Entities/Subscription/`.
  2. Billed with distinct invoice numbering (`INV-SUB-YYYY-XXXXX`), separate from POS sequence numbers (`INV-000001`).
- **Consequences:** Pristine separation of merchant retail sales accounting from SaaS platform subscription accounting.

---

### DEC-P05-15: Frontend UI Directives & Design System Compliance
- **Decision:**
  1. Implement Angular standalone directive `*hasEntitlement="'feature.code'"` and `SubscriptionGuard`.
  2. All subscription and billing UI views (pricing cards, quota progress gauges, manual payment modals, SuperAdmin review tables) must strictly adhere to the Global Frontend UI/UX Design System:
     - Sage Canvas background (`#AAB8AF` Light / `#0F1113` Dark).
     - Floating application container (`#F3F5F3` / `#1C1F23`, 28px radius).
     - Soft Mint surfaces (`#E9EFEB`) and pure white cards (`#FFFFFF`).
     - Electric Lime accent (`#E9FF78`) rounded pill CTA buttons (`rounded-full`).
     - Lucide outline icons and Western Arabic numerals (`0-9`).
- **Consequences:** Unified, professional user experience across all store views.

---

### DEC-P05-16: Plan Downgrade Grandfathering & Read-Only Quota Policy
- **Decision:**
  1. Existing records are **never deleted or corrupted** upon plan downgrade.
  2. The catalog enters a **Read-Only Quota State**: existing products remain active and sellable at POS; creating *new* products is blocked until usage drops below the new plan ceiling.
- **Consequences:** Preserves merchant business continuity while maintaining commercial limits.
