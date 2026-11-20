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
- **Context:** The existing POS backend and frontend contain mature, tested, high-speed cashier checkout and inventory logic backed by 415 passing automated tests.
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

### ADR-011: Decoupled Customer Outstanding Balance
- **Status:** **`[Approved]`**
- **Context:** Retail customers frequently settle credit lines through external agreements or batch payments.
- **Decision:** Customer `OutstandingBalance` is completely decoupled and manually managed. Sales invoices and payments do not automatically modify customer balance.
- **Consequences:** Preserves existing single-tenant financial ledger behavior.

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

## 2. Open Decisions & Approval Register (Section 16 of README.md)

The following 11 architectural, commercial, and integration decisions are cataloged with technical impacts, business impacts, and architect recommendations, and are currently **`[Pending Owner Approval]`**:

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

### Additional Commercial Sign-Offs Pending:
- **ADL-16 (Subscription Pricing):** Proposed tiers ($19 Starter, $49 Pro, $99 Enterprise) seeded as Draft/Inactive pending owner pricing sign-off.
- **ADL-17 (Cloud Hosting Provider):** Selection between Azure (App Service + Azure SQL), AWS (ECS + RDS), or dedicated VPS (Hetzner / MonsterASP).
- **ADL-18 (Payment Gateway):** Selection between regional gateways (Paymob, Fawry, Tap) and global gateways (Stripe).
