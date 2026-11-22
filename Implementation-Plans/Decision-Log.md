# Architecture Decision Log & Open Decisions Register

**Document:** `Decision-Log.md`  
**Location:** `Implementation-Plans/Decision-Log.md`  
**Status:** Official Architectural Record & Register  
**Project:** Multi-Tenant POS SaaS Platform (Finzone)  

---

## 1. Architectural Decision Records (ADR-001 – ADR-019)

### ADR-001: Modular Monolith vs. Microservices Architecture
- **Status:** **`[Approved]`**
- **Context:** The system is transitioning from a single-store application to a SaaS platform. Microservices introduce substantial operational overhead, distributed transaction complexity, network latency, and deployment friction.
- **Decision:** Build the SaaS platform as a **Modular Monolith** in .NET 10.
- **Consequences:** Modules communicate via public in-process contracts and MediatR notifications. Shared database with logical module boundaries. Zero network latency between modules.

---

### ADR-002: Multi-Tenancy Partitioning Model
- **Status:** **`[Approved]`**
- **Context:** High tenant density, low operational maintenance, and pooled resource efficiency are required. Database-per-tenant introduces severe maintenance overhead across hundreds of stores.
- **Decision:** Adopt **Shared Database + Shared Schema** partitioned by non-nullable `TenantId`.
- **Consequences:** Strict 5-layer isolation defense: HTTP middleware, scoped `ITenantContext`, EF Core Global Query Filters, `TenantSaveChangesInterceptor`, and parameterized raw SQL queries.

---

### ADR-003: Commercial Independence & Clean Slate Policy
- **Status:** **`[Approved]`**
- **Context:** The platform must be a neutral commercial SaaS product, independent of the original customer (Younes store).
- **Decision:** Zero grandfathered accounts, zero default legacy tenants, and zero automatic migration of legacy customer data into production.
- **Consequences:** All new stores begin with clean slate data and independent numerical sequences.

---

### ADR-004: Preservation of Existing POS Application Engine
- **Status:** **`[Approved]`**
- **Context:** The existing POS backend and frontend contain mature, high-speed cashier checkout and inventory logic backed by an automated baseline of 415 verified passing tests (234 unit, 181 integration). Execution evidence is tracked in the repository audit.
- **Decision:** 100% preserve existing POS business rules, Angular pages, and workflows. Zero rewrite from scratch.
- **Consequences:** All multi-tenant transformations wrap and integrate existing services rather than replacing them.

---

### ADR-005: Mandatory Individual Personal PIN Policy
- **Status:** **`[Approved]`**
- **Context:** Cashiers operate physical POS registers that require fast terminal unlocking without re-entering long passwords, while maintaining individual audit accountability.
- **Decision:**
  1. Every `TenantMembership` must have an individual personal PIN (`PinHash NOT NULL`).
  2. Standalone PIN login is permanently rejected; primary login is strictly **Phone Number + Password**.
  3. PIN serves exclusively to unlock/resume an already authenticated terminal session.
  4. Setting `TenantSetting.AllowPinUnlock` is permanently excised; PIN cannot be disabled or made optional.
  5. 5 failed attempts trigger a 15-minute lockout. Stored via PBKDF2 + salt.

---

### ADR-006: Universal Subscriptions with Inactive Initial Tiers
- **Status:** **`[Approved]`**
- **Context:** Commercial pricing requires formal business owner approval before activation.
- **Decision:** Subscription tiers (`Starter`, `Professional`, `Enterprise`) are seeded as Draft / Inactive (`IsActive = false`).
- **Consequences:** Limits and feature flags exist in schema, but commercial monetization remains in draft state until formally approved.

---

### ADR-007: AI Architecture Boundary & External Service Consumption Model
- **Status:** **`[Approved]`**
- **Context:** The platform requires AI capabilities (Arabic/English supplier invoice OCR, sales demand forecasting, stockout prediction). Rather than building, hosting, and maintaining specialized machine learning models within Finzone, the platform owner decided to outsource the AI service development and hosting to an independent external team.
- **Decision:** Finzone consumes an **External AI Service** developed and hosted independently. Finzone will NOT develop, train, fine-tune, or execute machine learning models or OCR algorithms internally.
- **Division of Responsibilities:**
  - **Finzone (.NET 10 Monolith):** Owns authentication, tenant isolation, user permissions, subscription entitlement checks (`ai.invoice_ocr`, `ai.forecasting`), atomic monthly quota management (`TenantUsageRecords`), multi-layer file sanitization (MIME and Magic Bytes), tenant-scoped file staging, audit logging (`AiOperationLogs`), persistence of results, and user interfaces (including mandatory human verification screens).
  - **External AI Service:** Owns document layout parsing, bilingual OCR execution (Arabic & English), text extraction, confidence calculations, time-series analysis, sales forecasting algorithms, and stockout velocity computations.
- **Database Isolation Invariant:** The external AI service has **zero direct access to SQL Server**, zero database credentials, and zero direct tenant context resolution. All communication is strictly mediated by .NET through versioned, secure HTTP API contracts.

---

### ADR-008: Internal Barcode Numerical Sequence Policy
- **Status:** **`[Approved]`**
- **Context:** Internal Code 128 barcodes must be generated sequentially without collision across concurrent cashier terminals.
- **Decision:** Internal barcodes start at `100001` per tenant, increment atomically via `TenantBarcodeCounters`, and are permanently reserved (never recycled or reassigned).
- **Consequences:** Manufacturer barcodes remain separate and catalog-scoped. Selling price is printed on labels; purchase cost is strictly omitted.

---

### ADR-009: Negative Inventory Allowance for Completed Sales
- **Status:** **`[Approved]`**
- **Context:** Physical checkout lines cannot be blocked due to database stock count discrepancies during peak hours.
- **Decision:** Completed sales deduct the full sold quantity immediately and **allow negative inventory balances**.
- **Consequences:** Sales invoices are never rejected due to low inventory. Reconciliations occur via purchase receiving or inventory adjustments.

---

### ADR-010: Purchase Invoice Cancellation Negative Stock Guard
- **Status:** **`[Approved]`**
- **Context:** Cancelling a received purchase invoice reverses inventory additions.
- **Decision:**
  1. Only users with the `Admin` / `TenantOwner` role can cancel received purchase invoices.
  2. Cancellation is strictly **rejected** if reversing the quantities would drive any affected product's stock balance negative.
- **Consequences:** Prevents phantom negative inventory and financial discrepancy.

---

### ADR-011: Customer Credit Sale Outstanding Balance Integration & Ledger Management
- **Status:** **`[Approved by Owner — 2026-11-20]`** *(Supersedes previous Decoupled Balance policy)*
- **Context:** Retail customers frequently purchase goods on credit (invoices with remaining unpaid balances) or settle store debt lines over time. The previous policy enforced complete decoupling, requiring store staff to manually execute secondary ledger adjustments for every credit invoice and payment. In active retail checkouts, this manual requirement led to ledger discrepancies, cashier omissions during rush periods, and desynchronization between invoice payment states and customer account balances.
- **Decision:**
  1. **Automated Credit Sale Balance Accrual & Draft Invariance:** Draft sales invoices do NOT modify `Customer.OutstandingBalance`. Only when a sales invoice transitions to `Completed` with an unpaid or partially paid balance (`RemainingAmount > 0`), the system automatically debits (increases) the associated `Customer.OutstandingBalance` by the exact `RemainingAmount`.
  2. **Automated Invoice Payment Reduction:** When a payment is subsequently recorded against an unpaid or partially paid sales invoice (`AddPaymentToInvoiceCommand`), the system automatically credits (reduces) the customer's `OutstandingBalance` by the tendered payment amount.
  3. **Independent Manual Adjustments Preserved:** In addition to automated invoice-driven balance tracking, authorized store administrators retain the capability to execute independent manual balance adjustments (`CustomerBalanceAdjustment`) for opening balances, external settlements, bad debt write-offs, or commercial reconciliations.
  4. **Superseded Policy Record:** The previous policy (which enforced complete decoupling and manual-only balance management, disallowing automatic updates from sales invoices and payments) is formally recorded as **Superseded** on **2026-11-20** following owner approval.
  5. **Offline Scope Bound (per Approved DEC-16; DEC-18 Remains Pending):** Customer balance adjustments (both invoice-driven and manual ledger adjustments) are strictly online-only operations per approved DEC-16. Offline desktop terminals (Phases 13–16) are prohibited from modifying customer balances or extending offline credit lines while disconnected. The exact customer profile attributes stored locally offline remain strictly governed by **DEC-18**, which remains **`[Pending Owner Approval]`** and is neither approved nor redefined by this ADR.
- **Consequences:**
  - Eliminates cashier double-entry errors while preserving independent manual ledger adjustments.
  - Ensures customer account balances accurately reflect outstanding invoice debt in real time.
  - Fully harmonizes with `ADR-013` (Return Refund Settlement Priority: return refunds automatically pay down customer debt before issuing cash).
  - Aligns with database migration `20261117215939_AutomaticCustomerOutstandingBalance` and verified automated integration tests in `PosEndpointTests`.

---

### ADR-012: Historical Purchase Cost Freezing on Invoices
- **Status:** **`[Approved]`**
- **Context:** Supplier purchase prices fluctuate over time. Historical accounting and profit margins must remain immutable.
- **Decision:** Freeze the product's active purchase cost into `SalesInvoiceItem.UnitPurchaseCost` at the moment of sale.
- **Consequences:** Future product cost updates never alter historical profit reports.

---

### ADR-013: Return Refund Settlement Priority
- **Status:** **`[Approved]`**
- **Context:** When a customer returns goods, they may carry an existing unpaid debt balance.
- **Decision:** Refund calculations automatically settle the customer's outstanding debt balance before issuing cash or electronic refunds.
- **Consequences:** Eliminates store financial loss from customer debt.

---

### ADR-014: Hybrid POS Architecture
- **Status:** **`[Approved]`**
- **Context:** Multiple business sectors (Grocery, Perfumes, Clothing, Pharmacy, Restaurants) require specialized workflows without creating separate POS codebases.
- **Decision:** 5-layer Hybrid Architecture: Shared POS Core + Industry Catalog + Industry Capabilities + Specialized Extensions + Industry UX.
- **Consequences:** One unified platform supporting multiple business types.

---

### ADR-015: Separation of Industry Capabilities and Subscription Entitlements
- **Status:** **`[Approved]`**
- **Context:** An industry may support a feature (e.g., Pharmacy supports batch tracking), but the tenant must also subscribe to a plan that authorizes it.
- **Decision:** Enforce a 5-step validation pipeline: Industry Support AND Subscription Entitlement AND Tenant Setting AND User Permission AND Quota Limit.
- **Consequences:** Backend is the ultimate security authority; frontend visibility is strictly cosmetic.

---

### ADR-016: Frontend Architecture Preservation & Dynamic Theming
- **Status:** **`[Approved]`**
- **Context:** Angular 19 standalone component architecture is fast, responsive, and contains custom hardware scanner listeners.
- **Decision:** Preserve existing Angular frontend; inject dynamic tenant CSS variables (`--primary-color`, `--accent-color`), logos, and currency symbols at runtime.
- **Consequences:** Zero rewrite of frontend pages.

---

### ADR-017: Mandatory Human Verification of AI OCR Invoices
- **Status:** **`[Approved]`**
- **Context:** OCR and computer vision algorithms carry inherent error margins when reading crumpled or low-contrast paper invoices.
- **Decision:** OCR extractions are saved strictly as Draft Proposals. An authorized user must review, edit, and confirm data before a `PurchaseInvoice` is created in `Draft` status.
- **Consequences:** Direct creation of confirmed purchase invoices or automated inventory receiving via AI is strictly forbidden.

---

### ADR-018: Strict Sequential Phase Governance Protocol
- **Status:** **`[Approved]`**
- **Context:** Premature implementation across unapproved foundations creates architectural chaos and regression risk.
- **Decision:** Strict 14-step governance protocol. No phase implementation may begin without explicit approval of the preceding phase's evidence-based completion report.
- **Consequences:** Controlled, deterministic project progression.

---

### ADR-019: Provider-Agnostic External AI Service Integration & Handover Architecture
- **Status:** **`[Approved]`**
- **Context:** The external AI service will be delivered by a third-party team and may evolve or be replaced by alternative commercial cloud AI providers in the future. Tight coupling to specific frameworks or internal endpoint conventions would create technical debt and lock-in.
- **Decision:** Build the integration layer in .NET as completely **provider-agnostic**:
  1. All external calls are abstracted behind `IAiModule` and `IAiOrchestrationService` with independent internal DTOs.
  2. The base URL, API authentication key/secret, and timeouts are configurable via `appsettings.json` and environment variables.
  3. Resilient HTTP communication is enforced using Polly (retries with exponential backoff and circuit breaking).
  4. Author a comprehensive **External Service Handover Specification** documenting required endpoints (`/health`, `/api/v1/ocr/process`, `/api/v1/forecast/sales`, `/api/v1/forecast/stockout`), request/response JSON schemas, and error conventions.
  5. Any details not yet agreed with the provider are explicitly designated as `[Pending External Provider Agreement]`.
- **Consequences:** The external AI provider can be upgraded, rehosted, or swapped for another vendor in the future with zero code modifications to Finzone core modules.

---

### ADR-020: Hybrid Web + Windows Desktop Architecture (WPF + WebView2 + Shared Angular POS)
- **Status:** **`[Approved]`**
- **Context:** Cashiers in physical retail stores frequently encounter unstable or severed internet connectivity during business hours. A web-only browser application cannot process sales when offline. Forking an independent desktop application or creating two separate POS business implementations would introduce severe divergence, double maintenance costs, and synchronization discrepancies.
- **Decision:** Officially adopt a **Hybrid Web + Windows Desktop Architecture**:
  1. **Web Experience:** The existing Angular 19 application runs in standard modern web browsers, connected to the central Finzone Cloud API (.NET 10 + SQL Server) for stores with stable internet.
  2. **Windows Desktop Experience:** A downloadable/installable Windows application (WPF host + Microsoft Edge WebView2) packaging the exact same Angular POS frontend code and visual experience.
  3. **Local Runtime:** A local in-process .NET 10 service hosting a local controller layer and SQLite database on the cashier terminal.
  4. **Strict Single POS Codebase Invariant:** Zero duplication of POS business rules or UI pages. The Angular POS interface operates identically in both environments, communicating either with the remote Cloud API (Web mode) or the local .NET runtime (Desktop mode) via an environment/proxy switch.
- **Consequences:** Physical stores can continue high-speed sales operations completely offline while retaining a single unified frontend and business logic codebase.

---

### ADR-021: Local Offline SQLite Database Architecture & Transaction Durability
- **Status:** **`[Approved]`**
- **Context:** Offline operations require an embedded, reliable, zero-configuration relational database on Windows cashier terminals. Microsoft SQL Server is too heavy for client terminal deployment, while key-value stores lack relational transactional integrity for multi-item invoices, payment splits, and inventory snapshots.
- **Decision:** Adopt **SQLite** as the dedicated local client database engine for Finzone Desktop:
  1. SQLite is strictly a client-side offline storage engine and does **not** replace SQL Server as the central cloud database.
  2. Enable Write-Ahead Logging (`PRAGMA journal_mode=WAL;`), foreign keys (`PRAGMA foreign_keys=ON;`), and full synchronous durability (`PRAGMA synchronous=FULL;` or `NORMAL;` with WAL) to guarantee that locally completed sales survive unexpected power outages, Windows restarts, or application crashes.
  3. Store only the data strictly necessary for authorized tenant POS operations (`LocalProducts`, `LocalProductVariants`, `LocalCategories`, `LocalProductImages`, `LocalInventorySnapshots`, `LocalCustomers`, `LocalSales`, `LocalSaleItems`, `LocalPayments`, `SyncQueue`, `SyncConflicts`, `DeviceInfo`, `LocalSettings`, `SyncMetadata`). Cloud administrative, subscription, and supplier ledger tables are excluded from local storage.
  4. Local sales invoices are generated with durable, collision-resistant identifiers (`LocalInvoiceId` and `OperationId` GUID) and immediately written inside atomic SQLite transactions.
- **Consequences:** Rock-solid durability on the local cash register; zero risk of losing completed transactions during hardware or power interruptions.

---

### ADR-022: Durable SyncQueue, Background Worker & Idempotent Cloud Synchronization
- **Status:** **`[Approved]`**
- **Context:** When an offline cashier terminal reconnects to the internet, locally completed sales must be transmitted to Finzone Cloud without blocking the cashier UI, without duplicating records on network timeouts, and without failing under concurrent multi-device operations.
- **Decision:** Implement a **Durable SyncQueue and Idempotent Cloud Synchronization Protocol**:
  1. Every offline business operation is assigned a globally unique `OperationId` (UUID v4) at creation time and enqueued into a durable local `SyncQueue` table before being acknowledged to the cashier.
  2. A dedicated Background Synchronization Worker runs asynchronously in the local .NET runtime, listening for network connectivity changes and dispatching queued operations in strict chronological order.
  3. The Finzone Cloud API provides dedicated synchronization endpoints (`/api/sync/operations/batch`, `/api/sync/catalog/full`, `/api/sync/catalog/delta`) and enforces **strict idempotency** via a `TenantProcessedOperations` table backed by a unique constraint on `(TenantId, OperationId)`.
  4. If a network interruption occurs after the Cloud commits a transaction but before the Desktop receives the HTTP response, subsequent retries with the same `OperationId` return the previously committed result without creating duplicate sales invoices or duplicating inventory deductions.
  5. The cashier interface remains completely unblocked, smooth, and responsive during background synchronization.
- **Consequences:** Eliminates duplicate processing and UI freezing during sync through **at-least-once delivery with server-side idempotent processing**. It does not claim exactly-once network delivery.

---

### ADR-023: Device Registration, DeviceId Identity & Windows DPAPI Security
- **Status:** **`[Approved]`**
- **Context:** Multiple physical desktop cash registers may operate within a single store. Cloud services must uniquely identify, authorize, and audit every terminal, while local cached credentials and offline session tokens must be protected against local machine tampering or unauthorized extraction.
- **Decision:** Enforce **Formal Device Registration and Windows DPAPI Protection**:
  1. Desktop terminals must complete an initial online registration handshake via Phone + Password authentication, receiving a persistent `DeviceId` (GUID) and a cryptographically signed Device Access Token.
  2. Cloud maintains a `TenantDevices` registry tracking authorized terminals, machine hostnames, MAC/hardware fingerprints, and revocation status.
  3. All local sensitive tokens, offline credential verification hashes, and encryption keys on Windows are protected using the **Windows Data Protection API (DPAPI)** scoped to the `CurrentUser` or `LocalMachine` with user credential binding.
  4. Cashier quick-unlock via the mandatory individual PIN (ADR-005) operates offline against salted, DPAPI-protected local credential verification artifacts without weakening security or bypassing lockout rules (5 attempts trigger 15-minute lockout).
- **Consequences:** Clear audit trail per physical checkout terminal, support for instant remote device revocation, and enterprise-grade cryptographic protection of local offline data.

---

## 2. Open Decisions & Approval Register

The following decisions are cataloged with technical impacts, business impacts, and architect recommendations. **DEC-16 has been approved by the owner (Full Offline Returns)**; the remaining 22 decisions (DEC-01 through DEC-15 and DEC-17 through DEC-23) are currently **`[Pending Owner Approval]`**:

### General SaaS & AI Platform Decisions (DEC-01 – DEC-11)

| Decision ID | Area & Question | Available Options | Architect Recommendation | Status |
|:---:|:---|:---|:---|:---:|
| **DEC-01** | **First Release Industry Groups:** Which industry groups are included in Release 1? | A) Generic Retail only<br>B) Generic Retail + Beauty Retail (Perfumes)<br>C) All 9 Industry Groups | **Option B:** Release Generic Retail + Beauty Retail / Perfumes initially to validate extension architecture. | `[Pending Owner Approval]` |
| **DEC-02** | **Food Service / Restaurant Timing:** Should Restaurants & Cafes be in Release 1? | A) Include in Release 1<br>B) Defer to dedicated Release 2 | **Option B (Defer):** Restaurant workflows (tables, kitchen tickets, modifiers) require extensive specialized UI. | `[Pending Owner Approval]` |
| **DEC-03** | **First Specialized Retail Implementation:** Which industry follows Generic Retail? | A) Perfumes & Cosmetics<br>B) Clothing & Fashion<br>C) Supermarket | **Option A (Perfumes & Cosmetics):** High market demand; tests variant, fragrance, and volume profiles cleanly. | `[Pending Owner Approval]` |
| **DEC-04** | **Plan Capability Allocations:** Which capabilities belong to each plan? | A) Proposed Matrix (Starter: Core, Pro: Variants/Batches, Ent: AI/Tables)<br>B) Custom Owner Matrix | **Option A (Proposed Matrix):** Validated against standard SaaS market tiers. | `[Pending Owner Approval]` |
| **DEC-05** | **Initial Hardware Integrations:** Which hardware devices are supported in Release 1? | A) ESC/POS 80mm Printers + Keyboard Barcode Scanners<br>B) Add Digital Weight Scales + Customer Displays | **Option A:** Existing drivers are mature; digital scales can follow in Fresh Food phase. | `[Pending Owner Approval]` |
| **DEC-06** | **Initial Product Profiles:** Which product profiles are required for Release 1? | A) Standard Product + Variant Product<br>B) Add Weighted + Serialized + Batch | **Option A:** Sufficient for Generic Retail and Perfumes/Cosmetics. | `[Pending Owner Approval]` |
| **DEC-07** | **Tenant-Configurable Industry Settings:** Which settings are merchant-editable? | A) Timezone, Currency, Auto-Lock, Receipt Headers<br>B) Expose deep calculation formulas | **Option A:** Restrict configuration to visual identity, receipts, and operational timers. | `[Pending Owner Approval]` |
| **DEC-08** | **Mandatory Industry Reports:** Which reports must be available at launch? | A) Sales Summary, Daily Cashier Register, Inventory Valuation, P&L<br>B) Advanced Tax & Predictive Analytics | **Option A:** Core operational reports are essential for daily accounting. | `[Pending Owner Approval]` |
| **DEC-09** | **Specialized Workflow UI Layout:** Should variants use modal popups or dedicated pages? | A) Lightweight Modal Drawer on POS<br>B) Separate Checkout Page per industry | **Option A (Modal Drawer):** Preserves high-speed checkout without page navigation. | `[Pending Owner Approval]` |
| **DEC-10** | **Regulatory & Tax Compliance:** Country-specific e-invoicing requirements? | A) Egyptian ETA / Saudi ZATCA Phase 2<br>B) Standard commercial invoice format initially | **Option B initially**, with modular compliance provider hooks ready for ETA/ZATCA certification. | `[Pending Owner Approval]` |
| **DEC-11** | **External AI Service Handover & SLA Agreement:** Contract terms with the third-party AI provider? | A) Proposed Handover Spec (Header API Key, /api/v1/*, OCR < 4s, Forecast < 5s)<br>B) Custom Provider Protocol | **Option A (Proposed Handover Spec):** Use standard REST contracts; reconcile endpoint paths and auth header with provider during handover. | `[Pending External Provider Agreement]` |

---

### Dedicated Desktop & Offline POS Open Decisions (DEC-12 – DEC-23)

The following 12 decisions govern the operational boundaries, security limits, and synchronization policies of the Finzone Desktop Offline POS application:

#### DEC-12: Maximum Permitted Offline Duration
- **Question:** How long may a registered Desktop terminal operate and process sales completely disconnected from Finzone Cloud before requiring mandatory online re-authentication?
- **Available Options:**
  - **Option A (Strict — 24 Hours / 1 Day):** Suitable for high-security environments; requires daily internet check-in.
  - **Option B (Moderate — 72 Hours / 3 Days):** Covers long holiday weekends or standard ISP network outages without halting sales.
  - **Option C (Extended — 7 Days):** Maximizes merchant operational continuity; suitable for rural or emerging market retail.
  - **Option D (Unlimited Offline):** Terminal operates indefinitely without checking in.
- **Tradeoff Analysis:**
  - *Advantages of shorter duration (A):* Faster reconciliation of price updates, reduced inventory divergence, quicker enforcement of subscription expirations and device revocations.
  - *Risks of shorter duration (A):* Cashier register locks down if internet is down for more than 24 hours, causing merchant frustration.
  - *Advantages of longer duration (B/C):* Resilient against extended telecommunication cable breaks; store never stops selling.
  - *Risks of longer duration (B/C):* Higher potential inventory discrepancies across multiple terminals; delayed detection of revoked cashiers.
  - *Risks of unlimited (D):* Severe commercial risk; merchants could cancel subscription and continue using POS indefinitely.
- **Architect Recommendation:** **Option B (72 Hours / 3 Days)** with a visible warning banner after 24 hours. Strikes the optimal balance between high security and robust operational resilience over weekends.
- **Approval Status:** **`[Pending Owner Approval]`**

---

#### DEC-13: Offline Session Expiration Policy
- **Question:** How are cashier terminal sessions authenticated and refreshed when the device is operating offline?
- **Available Options:**
  - **Option A (Local Inactivity Lock + PIN Unlock Only):** Once logged in online, the cashier session never fully logs out offline; it only locks after inactivity timeout, requiring the cashier's mandatory PIN to unlock.
  - **Option B (Rolling Offline Session Token with 12-Hour Ceiling):** Cashier session token valid for 12 hours from shift start; requires full Phone + Password authentication against local DPAPI-cached credential hash if expired while offline.
  - **Option C (Shift-Based Login):** Cashier must explicitly open and close daily shifts. Login offline is permitted via Phone + Password against local salt/hash as long as the device is within its DEC-12 offline window.
- **Tradeoff Analysis:**
  - *Advantages of Option B/C:* Ensures cashiers cannot share unlocked terminals indefinitely; enforces individual accountability per shift.
  - *Risks of Option A:* If a cashier leaves the store, an attacker with the terminal's PIN could operate under their identity until reconnecting.
- **Architect Recommendation:** **Option C (Shift-Based Login)** combined with local inactivity PIN lock. Provides standard retail shift auditing and strong local authentication.
- **Approval Status:** **`[Pending Owner Approval]`**

---

#### DEC-14: Offline Availability After Subscription Expiration
- **Question:** If a merchant's subscription expires while their Desktop terminal is offline, how should the application behave?
- **Available Options:**
  - **Option A (Immediate Local Lockout based on cached SubscriptionEndUtc):** Terminal checks local clock against cached expiration timestamp. If `Now > SubscriptionEndUtc`, POS blocks new sales immediately.
  - **Option B (Grace Period — 3 to 5 Days Offline Grace):** Terminal displays prominent warning banner ("Subscription expired, please connect to internet to renew") but allows sales for 3 grace days.
  - **Option C (Sales Allowed until Next Online Sync):** Terminal allows offline sales unconditionally until connectivity returns and Cloud API responds with `402 Payment Required` / `SUBSCRIPTION_EXPIRED`.
- **Tradeoff Analysis:**
  - *Advantages of Option A:* Absolute protection of SaaS revenue; zero unpaid usage.
  - *Risks of Option A:* False lockouts if local Windows system clock drifts or changes timezone; severe embarrassment for merchant during active customer checkout.
  - *Advantages of Option B:* Respects merchant customer relationships during billing transitions while enforcing hard revenue boundaries.
- **Architect Recommendation:** **Option B (3 Days Grace Period with Tamper-Resistant Clock Check)**. Ensures store checkouts are not abruptly halted during retail rushes.
- **Approval Status:** **`[Pending Owner Approval]`**

---

#### DEC-15: Offline Behavior After Tenant Suspension
- **Question:** If a tenant is suspended by Platform SuperAdmin (e.g., fraud, breach of terms, legal dispute), how is the suspension enforced on disconnected offline devices?
- **Available Options:**
  - **Option A (Immediate Enforcement upon First Network Handshake):** As soon as the device reconnects or sends a sync packet, Cloud API rejects sync with `403 TENANT_SUSPENDED`, and Desktop client instantly wipes local active session and locks database.
  - **Option B (Server Rejection of Sync + Read-Only Local POS):** Cloud rejects sync and local POS is switched to read-only mode, but previously completed local sales remain preserved in SQLite for audit.
  - **Option C (Cryptographic Kill-Switch via Emergency Push Notification):** WebSockets / Push notification triggers instant local lock if device has intermittent ping connectivity.
- **Tradeoff Analysis:**
  - *Advantages of Option B:* Critical invariant: locally completed sales and cash audit trails are **never silently deleted or corrupted**, preserving legal compliance while stopping future sales.
- **Architect Recommendation:** **Option B (Rejection of New Operations + Preserve Local Queue in Read-Only State for Audit)**. Prevents further unauthorized sales without destroying historical financial evidence.
- **Approval Status:** **`[Pending Owner Approval]`**

---

#### DEC-16: Allowed Non-Sales Operations While Offline
- **Question:** Exactly which operational features are permitted offline versus strictly restricted to online cloud connectivity?
- **Available Options:**
  - **Option A (Sales-Only Offline):** Only Sales Invoices, Item Add/Remove, Split Payments (Cash/Wallet), Local Receipt Printing, and Cashier Inactivity Unlock are allowed offline. Purchases, Product CRUD, Price changes, Customer balance adjustments, and AI features are strictly blocked offline.
  - **Option B (Sales + Drafts + Full Offline Returns):** Includes Option A plus local Sales Drafts and Full Offline Returns against past invoices with multi-device concurrency, idempotency, auditability, and safe cloud reconciliation.
  - **Option C (Permissive Offline):** Allows offline product creation, offline purchase receiving, and inventory stock adjustments.
- **Tradeoff Analysis:**
  - *Advantages of Option B:* Complete retail continuity for in-store customers; customer can return items even during internet outages.
  - *Mitigations for Option B:* Enforce unique `ReturnOperationId` GUIDs, restock local projected inventory, queue in `SyncQueue`, and use cloud idempotent reconciliation with row-level locks on `SalesInvoiceItems` to detect and audit any multi-device over-returns without corrupting cash drawer records.
  - *Risks of Option C:* Creating products offline leads to barcode collisions (violating 100001 sequence rules); offline purchase receiving causes purchase invoice number collisions. Master CRUD, purchases, debt balance adjustments, and AI remain online-only.
- **Architect Recommendation:** **Option B (Sales, Sales Drafts, and Full Offline Returns Supported; Master Catalog CRUD, Purchases, Pricing, Customer Debt Adjustments, and AI Features Online-Only)**.
- **Owner Decision:** **Option B — Sales, sales drafts, and Full Offline Returns.** Master catalog CRUD, pricing, purchasing/receiving, customer-debt adjustment, and AI operations remain online-only.
- **Approval Status:** **`[Approved by Owner — Full Offline Returns]`**
- **Required operating rules:**
  1. A completed local return is committed locally with a unique `ReturnOperationId`; its return header, immutable line snapshots, refund allocation, and outbox entry are one transaction. It is never deleted or silently discarded.
  2. Each terminal tracks its own local returnable-quantity projection from a cached original invoice plus cached accepted-return history. This is a usability projection, not a cross-device lock.
  3. Two disconnected devices can return the same original line concurrently. Cross-device exclusivity **cannot be guaranteed while disconnected**.
  4. On reconnect, the server processes every committed return idempotently and records the financial event even where the cumulative requested quantity exceeds the authoritative remaining returnable quantity. It separately decides the inventory-restock posting and quantity-validation outcome.
  5. Conflicts create an immutable audit record and an administrative-review work item. They do not erase or rewrite the terminal's committed return, cash/refund evidence, or synchronization outbox.

---

#### DEC-17: Multi-Device Inventory Reconciliation Policy
- **Question:** When multiple offline Desktop terminals sell the same product concurrently without real-time communication, how does the Cloud reconcile inventory balances upon synchronization?
- **Available Options:**
  - **Option A (Sequential Cumulative Deduction — ADR-009 Invariant):** Server processes each synchronized sale in arrival order, deducting the full sold quantity from cloud `InventoryItems`. Because Finzone explicitly permits negative inventory (ADR-009), every sale is accepted and inventory reflects total sales accurately.
  - **Option B (First-Come First-Served with Rejection of Over-Sold Items):** Server accepts sales until inventory reaches zero, then marks subsequent offline sales as "Inventory Conflict / Rejected".
  - **Option C (Pro-Rata Rebalancing):** Server adjusts inventory and sends alert flags without completing invoices.
- **Tradeoff Analysis:**
  - *Advantages of Option A:* 100% compliant with ADR-009 ("Negative Inventory Allowance for Completed Sales"). In physical retail, a customer who took an item off the shelf and paid cash has already walked out with the product; the sale **must not be rejected** by the server retroactively.
  - *Risks of Option B:* Severe accounting and legal violation: the store took the customer's cash, printed a receipt, but the cloud rejects the invoice.
- **Architect Recommendation:** **Option A (Sequential Cumulative Deduction preserving ADR-009)**. If cloud stock drops below zero, a standard `LowStockWarning` event is logged for store management to purchase or adjust inventory.
- **Approval Status:** **`[Pending Owner Approval]`**

---

#### DEC-18: Local Customer Data Scope
- **Question:** How much customer information should be downloaded to and stored in the local SQLite database of a Desktop terminal?
- **Available Options:**
  - **Option A (Zero Customer Data Offline):** Offline sales are recorded strictly as Walk-In (Guest) sales (`CustomerId = null`).
  - **Option B (Minimal Customer Snapshot — Name, Phone, ID Only):** Download names, phone numbers, and IDs of active tenant customers to allow customer search and receipt tagging, but omit credit balances, debt history, and national IDs.
  - **Option C (Full Customer Ledger Offline):** Download complete customer profiles including `OutstandingBalance` and historical purchases.
- **Tradeoff Analysis:**
  - *Risks of Option C:* Violates ADR-011 and DEC-16. If multiple offline terminals sell to the same customer on credit or adjust balances offline, debt limits will be breached concurrently with no real-time locking. Customer credit and debt ledger adjustments remain strictly online-only per ADR-011.
  - *Advantages of Option B:* Cashier can tag regular customers on receipts without creating credit exposure.
- **Architect Recommendation:** **Option B (Minimal Customer Directory for Tagging; Credit/Debt Adjustments Blocked Offline)**.
- **Approval Status:** **`[Pending Owner Approval]`**

---

#### DEC-19: Local Data Encryption & Key Recovery Strategy
- **Question:** How should the local SQLite database and cached files be encrypted at rest on Windows cashier terminals?
- **Available Options:**
  - **Option A (OS-Level BitLocker + Windows DPAPI File Protection):** Rely on Windows BitLocker drive encryption plus DPAPI encryption of credential tokens and configuration secrets. SQLite file stored in protected `%LocalAppData%\Finzone\` directory.
  - **Option B (SQLCipher Database Encryption):** Encrypt the entire SQLite database file with 256-bit AES via SQLCipher, deriving the encryption key dynamically from a DPAPI-protected device master key.
  - **Option C (Plain SQLite without Encryption):** Database stored unencrypted on local disk.
- **Tradeoff Analysis:**
  - *Advantages of Option B:* Maximum defense-in-depth against hard drive extraction or unauthorized local file copying.
  - *Risks of Option B:* Potential native DLL build complexities with SQLite P/Invoke across different Windows architectures; key recovery if Windows user profile is corrupted.
  - *Advantages of Option A:* Native .NET and Windows support without third-party C library licensing or build friction.
- **Architect Recommendation:** **Option A for initial Desktop Release, with architectural abstraction to upgrade to Option B (SQLCipher) in Phase 16**.
- **Approval Status:** **`[Pending Owner Approval]`**

---

#### DEC-20: Desktop Update Policy While Offline
- **Question:** How are Desktop application updates (new versions, hotfixes) delivered and enforced when devices are operating in poor connectivity environments?
- **Available Options:**
  - **Option A (Mandatory Hard Block on Version Mismatch):** When connected, if Cloud API version > Desktop version, sync is rejected until Desktop is updated.
  - **Option B (Silent Background Auto-Download with Graceful Apply on Next Restart):** Desktop downloads update packages in background during connectivity windows; prompts user to restart or applies automatically at midnight.
  - **Option C (Manual Installer Update Only):** Store owner manually downloads and runs installer executable.
- **Tradeoff Analysis:**
  - *Advantages of Option B:* Seamless for non-technical cashiers; does not interrupt store operations during business hours.
- **Architect Recommendation:** **Option B (Velopack / Squirrel-based Background Auto-Update with Non-Disruptive Apply on Restart)**.
- **Approval Status:** **`[Pending Owner Approval]`**

---

#### DEC-21: Supported Windows OS Versions
- **Question:** Which Windows operating system versions and architectures will be officially certified and supported for Finzone Desktop?
- **Available Options:**
  - **Option A (Windows 10 1809+ and Windows 11, x64 Only):** Covers 95%+ of modern retail PC hardware; simplifies native WebView2 and .NET 10 packaging.
  - **Option B (Windows 10/11 x64 + ARM64):** Supports Surface Pro and modern ARM POS terminals.
  - **Option C (Include Legacy Windows 7 / 8.1 / 32-bit x86):** Covers obsolete hardware in legacy retail shops.
- **Tradeoff Analysis:**
  - *Risks of Option C:* .NET 10 and Microsoft WebView2 have formally dropped support for Windows 7 and 8.1. Attempting to support them would introduce critical security vulnerabilities and broken web runtimes.
- **Architect Recommendation:** **Option A (Windows 10 64-bit Build 19041+ and Windows 11 64-bit)** with Evergreen WebView2 Runtime prerequisite.
- **Approval Status:** **`[Pending Owner Approval]`**

---

#### DEC-22: Device Limit Per Subscription Plan
- **Question:** How many Desktop terminal installations may be simultaneously registered to a single store/tenant?
- **Available Options:**
  - **Option A (Tied to Subscription Tier Limits):** Starter = 1 Desktop Terminal; Professional = 3 Desktop Terminals; Enterprise = Unlimited / Custom.
  - **Option B (Flat Per-Device Add-on Fee):** Base subscription includes 1 terminal; additional devices cost $10/month each.
  - **Option C (Unlimited Devices Across All Plans):** Any plan can install unlimited Desktop terminals.
- **Tradeoff Analysis:**
  - *Advantages of Option A:* Natural monetization alignment for multi-register stores (e.g. supermarket checkouts vs single-counter perfume boutique).
- **Architect Recommendation:** **Option A (Enforced via Cloud Device Registration Policy tied to Subscription Entitlements Engine)**.
- **Approval Status:** **`[Pending Owner Approval]`**

---

#### DEC-23: Multi-Store Support on a Single Desktop Device
- **Question:** Should a single installed Desktop application allow switching between multiple stores/tenants on the same physical PC, or is each installation strictly pinned to one tenant?
- **Available Options:**
  - **Option A (Single-Store Pinned Device):** During initial registration, the device is permanently bound to one `TenantId`. To change stores, the device must be formally de-registered and wiped.
  - **Option B (Multi-Store Profile Switcher):** Cashier can switch between authorized tenant memberships, with isolated SQLite database files per tenant (`finzone_tenant_{id}.db`).
  - **Option C (Shared Database with Tenant Partitioning):** Single local SQLite DB storing records for multiple tenants.
- **Tradeoff Analysis:**
  - *Risks of Option C:* Severe risk of cross-tenant data leakage on local disk.
  - *Advantages of Option A:* Simplest, cleanest, and most secure for 99% of retail registers (a physical cash drawer and receipt printer belong to one physical store).
- **Architect Recommendation:** **Option A (Single-Store Pinned Device with Clean De-Registration Workflow)** for Release 1.
- **Approval Status:** **`[Pending Owner Approval]`**

---

#### DEC-24: Public Merchant Registration OTP Removal & Phone Uniqueness
- **Context:** The owner updated the public merchant registration requirements to remove OTP verification while maintaining account security.
- **Decision:**
  - OTP verification is eliminated from the public registration wizard.
  - Egyptian phone format validation is enforced on client and server.
  - Server verifies uniqueness against `AppUsers` (`IX_AppUsers_PhoneNumber`).
  - Existing registered numbers are rejected with `"رقم الهاتف مسجل بالفعل. يرجى تسجيل الدخول إلى حسابك."` and routed to `/login`.
  - Multi-store additions remain supported exclusively via authenticated in-app store creation.
  - Race conditions are blocked at DB level via filtered unique index and `DbUpdateException` conflict handling.
- **Approval Status:** **`[APPROVED & IMPLEMENTED]`**

---

#### DEC-25: Persistent Theme Toggle in Registration Wizard
- **Context:** Registration wizard required immediate theme switching across all 7 steps.
- **Decision:** Add persistent Dark/Light mode toggle in the top branding bar across all wizard steps, syncing with `ThemeService` and localStorage persistence without page reload.
- **Approval Status:** **`[APPROVED & IMPLEMENTED]`**

---

#### DEC-26: Login Page Redesign (Minimal Viewport-Centered)
- **Context:** Login page was overly decorated with animated concentric rings, lock badge illustrations, oversized logo graphic, and button text containing literal `(Enter)`.
- **Decision:** Redesign login to a clean, minimal, viewport-centered card with elegant lowercase `finzone` typography, no logo image, no decorative animations, and Arabic action label `"تسجيل الدخول"` without `(Enter)`.
- **Approval Status:** **`[APPROVED & IMPLEMENTED]`**

---

#### DEC-27: Global Dark & Light Theme Refinement (FINZONE Brand Tokens)
- **Context:** Dark Mode contained unintended burgundy/maroon colors (`#1C1426`, `#30213D`, `#453157`), and Light Mode contained royal plum/lavender/gold overrides.
- **Decision:** Remove all burgundy/maroon and royal plum overrides. Map all surfaces, cards, tables, inputs, buttons, and POS cashier pages to the approved FINZONE tokens: Sage (`#AAB8AF` / `#0F1113`), Charcoal (`#17191C` / `#111315`), Lime (`#E9FF78`), and Mint (`#E9EFEB` / `#2D353D`) in both Light and Dark modes.
- **Approval Status:** **`[APPROVED & IMPLEMENTED]`**

---

### Additional Commercial Sign-Offs Pending:
- **ADL-16 (Subscription Pricing):** Proposed tiers ($19 Starter, $49 Pro, $99 Enterprise) seeded as Draft/Inactive pending owner pricing sign-off.
- **ADL-17 (Cloud Hosting Provider):** Selection between Azure (App Service + Azure SQL), AWS (ECS + RDS), or dedicated VPS (Hetzner / MonsterASP).
- **ADL-18 (Payment Gateway):** Selection between regional gateways (Paymob, Fawry, Tap) and global gateways (Stripe).
