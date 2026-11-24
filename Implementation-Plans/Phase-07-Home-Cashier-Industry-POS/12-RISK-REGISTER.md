# MONO – Phase 07 Pre-Implementation Audit
# Document 12: Phase 07 Technical Risk Register

**Document ID:** MONO-P07-AUDIT-12  
**Audit Date:** 2026-11-22 (Updated post Product Owner Decisions on 2026-11-23)  
**Scope:** Technical, Architectural, Security, Operational, and Data Integrity Risks for Phase 07  
**Classification:** Comprehensive Risk Register  

---

## 1. Risk Evaluation Framework

Risks are evaluated using a 5×5 matrix based on **Probability (1-5)** and **Impact (1-5)**, yielding a **Severity Score (1-25)**:
- **Low (1–6):** Managed through routine development practices.
- **Medium (7–12):** Requires active architectural mitigation and dedicated unit tests.
- **High (13–19):** Significant technical risk; requires architectural gate review.
- **Critical (20–25):** Project blocker; must be resolved before proceeding.

---

## 2. Technical Risk Register

| Risk ID | Risk Description | Category | Prob. (1-5) | Impact (1-5) | Severity Score | Existing Controls | Phase 07 Mitigation Strategy | Risk Owner |
| :---: | :--- | :---: | :---: | :---: | :---: | :--- | :--- | :---: |
| **R-01** | **Database Schema Drift (`SalesVisibilityScope`)**<br/>The column is missing from `FINZONEDb.TenantMemberships`. Any live EF Core query will throw `SqlException: Invalid column name`. | Database | 5 | 5 | **25 (Critical)** | C# model and configuration exist. Unit tests pass in-memory. | **Prerequisite 07.0:** Generate and apply EF Core migration `AddSalesVisibilityScopeToTenantMembership` with pre/post SQL verification scripts before Phase 07 begins. | Database Architect |
| **R-02A** | **Decimal Migration: Multi-Layer Type Inconsistency**<br/>Updating database columns from `int` to `decimal(18,3)` while missing application DTOs, domain models, or validators causes runtime cast exceptions. | Domain / DB | 3 | 4 | **12 (Medium)** | Integer checks in validators. | Comprehensive multi-layer migration: Domain entities, FluentValidation rules, API DTOs, SQL raw update parameters, and Angular TypeScript interfaces updated in unison. | Backend Architect |
| **R-02B** | **Decimal Migration: Rounding Differences & Arithmetic Discrepancies**<br/>Multiplying fractional quantities (`1.375 kg`) by unit prices produces multi-decimal values. Inconsistent rounding leads to invoice total mismatches or financial discrepancies. | Financial / Math | 3 | 4 | **12 (Medium)** | Standard integer arithmetic currently in place. | Enforce strict financial rounding policy: `Math.Round(Quantity * UnitPrice, 2, MidpointRounding.AwayFromZero)` across backend services and frontend cart computations. | Financial Systems Lead |
| **R-02C** | **Decimal Migration: Scale Barcode Parsing & Checksum Mismatch**<br/>Weight-embedded barcodes (`28AAAAAWWWWWX` or `21AAAAACCCCCX`) incorrectly parsed or rejected by barcode scanners due to leading zero truncation or incorrect decimal scaling. | Integration / POS | 3 | 3 | **9 (Medium)** | Standard EAN-13 lookup. | Dedicated `ScaleBarcodeParserService` with regex validation, configurable store prefixes (`28`/`21`), explicit weight conversion (`WWWWW / 1000m`), and price-to-weight calculation. | POS Frontend Lead |
| **R-02D** | **Decimal Migration: Stock Movement & Inventory Mismatches**<br/>Partial or fractional deductions in `InventoryItems` leading to subtle inventory drift or negative quantity edge cases when combining integer and decimal products. | Inventory | 2 | 4 | **8 (Medium)** | Raw SQL atomic update with row locking. | Update `InventoryService` atomic SQL to accept `decimal(18,3)` parameters; verify stock deduction tests for fractional amounts (e.g. deducting 0.250 kg from 10.000 kg). | Backend Lead |
| **R-03** | **Thermal Printing Subsystem Regression**<br/>Altering receipt markup or CSS could reintroduce Chromium `@page` bugs, infinite page breaks, or blank roll trailing. | Printing / UX | 2 | 5 | **10 (Medium)** | Battle-tested `PrintManagerService` with off-screen measurement and 5mm margin. | **Strict Preservation Mandate:** Treat `PrintManagerService` and Decision 07 receipt as protected code. Zero modifications to roll measurement and CSS `@page` layout. | Frontend Architect |
| **R-04** | **Core POS Architecture Fragmentation**<br/>Attempting to duplicate separate POS applications per industry rather than using dynamic capability slots. | Architecture | 2 | 5 | **10 (Medium)** | Architectural guidelines strictly mandate a single shared core. | Enforce modular `<app-pos-capability-slot>` pattern; core cart and checkout remain 100% unified across all industries. | Principal Architect |
| **R-05** | **Dashboard Low-Stock Performance Bottleneck**<br/>Loading the entire inventory catalog to filter 5 items client-side causes massive latency on large catalogs (>10,000 items). | Performance | 4 | 3 | **12 (Medium)** | Handled in client service via `forkJoin`. | **Phase 07.1:** Implement indexed backend endpoint `GET /api/v1/dashboard/low-stock?threshold=5&limit=10` executing SQL `TOP 10` filter. | Backend Architect |
| **R-06** | **Cross-Store Data Leakage on Store Switch**<br/>Stale cart items or active store profile lingering in frontend memory when switching stores. | Security | 2 | 4 | **8 (Medium)** | `SwitchActiveStoreCommand` revokes session; `TenantResolutionMiddleware` blocks spoofing. | In `store-switcher.component.ts`, explicitly clear POS cart signals and trigger full route reload upon store switch event. | Frontend Lead |
| **R-07** | **Dual Theming Debt & Disabled CSS Transitions**<br/>1,320-line `styles.scss` override monolith and `transition-property: none !important` degrade user experience. | UI/UX | 4 | 3 | **12 (Medium)** | Modern views follow MONO tokens. | **Prerequisite 07.0:** Re-skin `features/users/` and remove transition freeze rule from `styles.scss`. | UI/UX Lead |
| **R-08** | **Cashier Viewing Wholesale Profit Margins**<br/>Accidental exposure of store gross profits to retail cashiers on the operational dashboard. | Business / Security | 3 | 4 | **12 (Medium)** | `SalesVisibilityService` filters sales queries. | Backend strictly omits `TotalProfit` from `DailySalesSummaryDto` unless caller possesses `TenantOwner`, `Admin`, or `AllSales` scope. | Security Architect |
| **R-09** | **Simultaneous Checkout Stock Deadlocks**<br/>Multiple cashiers selling identical fast-moving items simultaneously under high concurrency. | Concurrency | 2 | 4 | **8 (Medium)** | Duplicate line aggregation pipeline groups by `ProductId` before deduction. | Preserve raw SQL atomic update with row-level locks and retry policies verified in `PosSystem.SqlServerTests`. | Database Architect |
| **R-10** | **AttributesJson: Malformed JSON & Deserialization Crash**<br/>Unvalidated JSON strings written to `SalesInvoiceItems.AttributesJson` or `Products.AttributesJson` crashing the frontend or API during deserialization. | Data Integrity | 3 | 4 | **12 (Medium)** | Strong relational models elsewhere. | Enforce JSON Schema validation in API controllers; limit JSON payload size (max 2,048 chars); require flat key-value pairs; graceful fallback to raw text if parsing fails. | Backend Architect |
| **R-11** | **AttributesJson: Missing Historical Line Snapshot Data**<br/>If invoice items reference product master attributes by ID instead of capturing a snapshot, modifying a product (e.g. changing color from Red to Maroon) retroactively alters historical sales receipts. | Audit / Legal | 3 | 5 | **15 (High)** | Invoice snapshot pattern for prices/names. | **Strict Architectural Rule:** `Product.AttributesJson` stores master definitions; `SalesInvoiceItem.AttributesJson` stores a frozen snapshot captured at checkout time. Immutable once invoice is completed. | Principal Architect |
| **R-12** | **AttributesJson: Inconsistent Store Definitions & Query Degradation**<br/>Stores within the same tenant defining conflicting attribute keys (e.g. `size` vs `Size` vs `measure`), or slow reporting queries filtering inside unindexed JSON blobs. | Architecture | 3 | 3 | **9 (Medium)** | Tenant industry profile determines valid keys. | Pre-define valid attribute keys per business activity in `TenantIndustryProfile.CustomConfigurationsJson`; restrict reporting filters to top-level relational columns. | Solution Architect |
| **R-13** | **Restaurant Scope: Uncontrolled Scope Creep into Tables & KDS**<br/>Attempting to implement visual dining room layouts, table occupancy statuses, or real-time kitchen display screens during Phase 07, jeopardizing delivery timelines. | Project Scope | 4 | 4 | **16 (High)** | Product Owner Decision DEC-07-08 explicitly deferred tables and KDS. | Strictly limit Phase 07 Restaurant scope to Order Type selection (`DineIn`, `Takeaway`, `Delivery`) stored in `OrderType` string and printed on receipt. Enforce boundary in PR reviews. | Project Manager |
| **R-14** | **Restaurant Scope: Order Type Ambiguity & Missing Delivery Workflow**<br/>Cashiers selecting `Delivery` without capturing destination address, or expecting complex delivery driver dispatch not supported in Phase 07. | UX / Workflow | 3 | 3 | **9 (Medium)** | Free-form `Notes` field on invoice. | When `Delivery` is selected, display simple optional text input for Delivery Address/Phone stored in `SalesInvoices.Notes`; clearly indicate dedicated delivery management is future phase. | Frontend Lead |

---

## 3. High-Priority Risk Mitigation Action Plan

```mermaid
flowchart TD
    subgraph Blocker["Critical Blocker (Must Resolve Before Phase 07.1)"]
        R01["R-01: SalesVisibilityScope DB Drift\n(Severity: 25)"]
        M01["Execute EF Core Migration\nAddSalesVisibilityScopeToTenantMembership\nVerify with SQL Schema Check"]
        R01 --> M01
    end

    subgraph HighRisks["High Risks (Architectural Guardrails Required)"]
        R13["R-13: Scope Creep into Tables/KDS\n(Severity: 16)"]
        M13["Strict Scope Boundary Enforcement:\nOnly OrderType (DineIn/Takeaway/Delivery)\nDecline Table & KDS PRs"]
        R13 --> M13

        R11["R-11: AttributesJson Historical Snapshot\n(Severity: 15)"]
        M11["Decouple Product Master vs Invoice Snapshot:\nFreeze AttributesJson at Checkout\nImmutable Completed Invoices"]
        R11 --> M11
    end

    subgraph MediumRisks["Key Technical Risks (Sub-Phase Controls)"]
        R02["R-02A/B/C: Decimal Migration & Scale Barcodes\n(Severity: 12)"]
        M02["Multi-Layer decimal(18,3) Migration\nAwayFromZero Rounding\nDedicated ScaleBarcodeParser"]
        R02 --> M02

        R10["R-10: AttributesJson Malformed Data\n(Severity: 12)"]
        M10["API JSON Schema Validation\nFlat Key-Value Constraints\nMax 2048 Characters"]
        R10 --> M10
    end
```

---

## 4. Monitoring, Review, and Escalation Procedures

1. **Daily Sub-Phase Review:** Each sub-phase lead reviews active risks during morning standup.
2. **Migration Pre-Flight Checks:** All database migrations (R-01, R-02, R-11) must be verified against local SQL Server instances (`FINZONEDb`) using `sqlcmd` before committing code.
3. **Receipt Printing Zero-Regression Gate:** Automated visual diff and manual print testing on 80mm continuous paper required before merging any PR touching POS layout or checkout.
4. **Scope Control Gate:** Any pull request introducing database tables for `RestaurantTables`, `Seats`, or `KitchenOrders` will be automatically rejected as out of Phase 07 scope per Decision DEC-07-08.
