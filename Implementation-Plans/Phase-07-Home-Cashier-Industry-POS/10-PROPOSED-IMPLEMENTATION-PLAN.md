# MONO – Phase 07 Pre-Implementation Audit
# Document 10: Proposed Phase 07 Implementation Plan – Updated Post Owner Decisions

**Document ID:** MONO-P07-AUDIT-10  
**Phase Name:** Home, Cashier & Industry-Specific POS Experiences  
**Audit Date:** 2026-11-22  
**Last Updated:** 2026-11-23 (Post-Product Owner Decisions Review)  
**Target Architecture:** One Shared Core POS with Pluggable Industry Capability Slots  
**Status:** Updated Implementation Plan Awaiting Execution Authorization (DO NOT IMPLEMENT WITHOUT EXPLICIT APPROVAL)  

---

## 1. Executive Implementation Strategy

Following the Product Owner's approval of **DEC-07-02 (Decimal Quantities)**, **DEC-07-06 (AttributesJson)**, and **DEC-07-08 (Restaurant Order Types; Tables/KDS Deferred)**, Phase 07 delivers a comprehensive, multi-industry point of sale experience.

The implementation preserves 100% of the proven retail cashier workflows and the universal continuous-roll thermal printing subsystem while seamlessly supporting weighed retail merchandise, flexible product variants, restaurant order routing, and role-scoped dashboard analytics.

```mermaid
flowchart TD
    P07_0["Phase 07.0: Prerequisites & Blocker Remediation<br/>• DB Migration: SalesVisibilityScope<br/>• Re-skin features/users/<br/>• Restore transitions in styles.scss<br/>• Restore Collapsed Sidebar Logo"]
    
    P07_1["Phase 07.1: Operational Dashboard & Multi-Role Home<br/>• Store & Cashier Identity Header<br/>• Role-Scoped Profit Statistics<br/>• High-Perf Low-Stock API<br/>• Cairo Local Day Bounding"]
    
    P07_2["Phase 07.2: Core Cashier Experience Hardening<br/>• Preserve 100% Invariants & 80mm Print<br/>• Fast Cash Denomination Buttons<br/>• Keyboard Shortcuts (F1-F9)<br/>• Audible & Visual Scan Feedback"]
    
    P07_3["Phase 07.3: Industry Capability Architecture<br/>• Decimal Quantity Migration (decimal 18,3 across all layers)<br/>• AttributesJson Engine (Product Master vs Invoice Line Snapshot)<br/>• Scale Barcode Parser (Prefixes 20-29 & 99)<br/>• Dynamic Capability Slot Component"]
    
    P07_4["Phase 07.4: Industry-Specific Cashier Experiences<br/>• Supermarket/Roastery: Weighed Items & Tare<br/>• Fashion: Size & Color Variant Slot<br/>• Pharmacy: Prescription Notes Slot<br/>• Restaurant: Dine-in, Takeaway, Delivery (Tables/KDS Deferred)"]
    
    P07_5["Phase 07.5: Integration, Security & Regression Certification<br/>• Multi-Store & Multi-Industry End-to-End<br/>• Thermal Print Zero-Regression Test<br/>• Decimal Concurrency & Negative Stock Verification<br/>• Final Production Certification"]

    P07_0 --> P07_1
    P07_1 --> P07_2
    P07_2 --> P07_3
    P07_3 --> P07_4
    P07_4 --> P07_5
```

---

## 2. Detailed Sub-Phase Specifications

### Phase 07.0: Prerequisites & Blocker Remediation

- **Objective:** Eliminate critical architectural blockers, database schema drift, and frontend theming debt before writing functional code.
- **Scope & Sequence:**
  1. **Resolve `SalesVisibilityScope` Migration Blocker:**
     - Create and review EF Core migration: `AddSalesVisibilityScopeToTenantMembership`.
     - Verify actual SQL Server table `FINZONEDb.TenantMemberships` receives the column:
       `[SalesVisibilityScope] nvarchar(50) NOT NULL DEFAULT 'OwnSalesOnly'`.
     - Update `ApplicationDbContextModelSnapshot.cs`.
     - Verify pre-migration database backup exists and execute migration.
  2. **Frontend Theming & Visual Consistency Remediation:**
     - Re-skin [features/users/](file:///d:/Projects/Finzone/Frontend/src/app/features/users/) (5 components) to eliminate legacy plum/gold colors (`#1C1426`, `#453157`, `#F2BE45`) and adopt modern MONO tokens (`#F3F5F3`, `#111315`, `#E9FF78`).
     - Re-skin `sales-invoice-details.component.ts`.
     - Remove global transition freeze in [Frontend/src/styles.scss:72](file:///d:/Projects/Finzone/Frontend/src/styles.scss#L72) (`transition-property: none !important`).
     - Restore compact 28x28px MONO brand mark in the collapsed desktop sidebar header in [sidebar.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/layout/sidebar/sidebar.component.ts).
- **Testing Gate:**
  - SQL query `SELECT SalesVisibilityScope FROM TenantMemberships` executes without error on SQL Server.
  - User management and sidebar render cleanly in Light and Dark modes.
  - Micro-interactions (hover, active buttons) animate smoothly at 150ms.
- **Rollback Consideration:** Migration rollback via `dotnet ef database update 20261121223218_AddPhase06RegistrationAndOnboarding`.

---

### Phase 07.1: Operational Dashboard & Multi-Role Home Experience

- **Objective:** Deliver an operational dashboard providing role-aware financial analytics and high-performance store monitoring.
- **Scope:**
  1. **Store Identity & Session Header:** Add `GET /api/v1/dashboard/context` returning active store name, branch address, business activity subtype, active cashier name, and terminal session state.
  2. **Role-Scoped Profit Analytics (DEC-07-03):**
     - Update `GetDailySummaryQuery` and `DailySalesSummaryDto` to calculate `TotalProfit` and `ProfitMarginPercentage`.
     - Backend evaluates caller role via `ISalesVisibilityService`:
       - If caller has `StoreRoles.TenantOwner`, `Roles.Admin`, or `SalesVisibilityScope.AllSales`, profit metrics are populated.
       - If caller is a Cashier (`OwnSalesOnly`), profit metrics are returned as `null`.
     - Frontend conditionally renders the Profit Card only for authorized managers/owners.
  3. **High-Performance Low Stock API (DEC-07-04):**
     - Create indexed endpoint `GET /api/v1/dashboard/low-stock?threshold=5&limit=10`.
     - Execute database-level query: `WHERE AvailableQuantity <= @threshold ORDER BY AvailableQuantity ASC`.
     - Replace client-side inventory catalog downloading in `dashboard.service.ts`.
  4. **Preserve Cairo Day Bounding (DEC-12):** Ensure all statistics adhere strictly to the Cairo local calendar day.
- **Database Impact:** Add non-clustered index on `InventoryItems (TenantId, AvailableQuantity)`.
- **Testing Gate:**
  - Verify Cashier account cannot view store profit metrics via UI or direct API responses.
  - Low-stock API response time < 50ms on simulated 10,000 item catalog.

---

### Phase 07.2: Core Cashier Experience Hardening

- **Objective:** Maximize cashier checkout throughput and ergonomics while preserving 100% of existing POS invariants and 80mm continuous thermal receipt printing.
- **Scope:**
  1. **Strict Invariants Preservation:** Zero changes to `CompleteSaleCommand` duplicate line aggregation, raw SQL atomic stock deduction, negative inventory allowance, customer balance adjustment, or Decision 07 receipt fields.
  2. **Keyboard Ergonomics (F1–F9):**
     - Validate hotkeys against browser native defaults:
       - `F1`: Focus search input.
       - `F2`: Start new sale / reset register.
       - `F4`: Lock terminal session.
       - `F8`: Save current transaction as Draft.
       - `F9`: Trigger Checkout / Tender modal.
       - `Escape`: Dismiss open modal or drawer.
  3. **Fast Cash Denomination Buttons:** Add quick tender buttons to payment drawer: "مبلغ مضبوط" (Exact Cash), `50 ج.م`, `100 ج.م`, `200 ج.م`, `500 ج.م`.
  4. **Audio & Visual Scan Feedback:** Optional subtle audio chime and green input border flash upon successful barcode scan.
- **Testing Gate:**
  - Complete full keyboard-only transaction in < 5 seconds.
  - Thermal printing on 80mm rolls produces identical compact layout with 5mm breathing margin and zero trailing blank paper.

---

### Phase 07.3: Industry Capability Architecture & Decimal Quantities

- **Objective:** Establish decimal quantity processing across all system layers and build the flexible `AttributesJson` capability engine.
- **Scope:**
  1. **Decimal Quantity Migration (DEC-07-02) across ALL Layers:**
     - **Database:** Non-lossy migration altering columns:
       - `SalesInvoiceItems.QuantitySold`: `decimal(18,3) NOT NULL`.
       - `InventoryItems.AvailableQuantity`: `decimal(18,3) NOT NULL`.
       - `PurchaseInvoiceItems.Quantity`: `decimal(18,3) NOT NULL`.
       - `ReturnItems.QuantityReturned`: `decimal(18,3) NOT NULL`.
     - **Domain Entities:** Update `SalesInvoiceItem`, `InventoryItem`, `PurchaseInvoiceItem`, `ReturnItem`, and `StockDeductionItem` to use `decimal`.
     - **Calculations & Rounding Policy:** Line totals calculate `Math.Round(Quantity * UnitPrice, 2, MidpointRounding.AwayFromZero)`.
     - **Atomic Stock Deduction:** Update raw SQL parameterization in `InventoryService.cs` to pass `decimal(18,3)`.
     - **DTOs & Validators:** Update `DraftItemInput`, `SalesInvoiceDraftItemDto`, `ReceiptItemDto`, `InventoryDTOs`, and FluentValidation rules from `GreaterThan(0)` to `GreaterThan(0m)`.
     - **Frontend Models & Form Controls:** Update POS cart models, steppers, and inputs to accept decimal inputs (`0.750`, `1.250`).
  2. **AttributesJson Architecture & Storage (DEC-07-06):**
     - **Product Master:** Add optional `AttributesJson nvarchar(max) NULL` to `Products` for catalog definitions.
     - **Invoice Line Snapshot:** Add optional `AttributesJson nvarchar(max) NULL` to `SalesInvoiceItems` for frozen historical sales records.
     - **Validation Engine:** Max length 2,048 characters. Flat/shallow JSON object format. Validate submitted keys against allowed whitelist in `TenantIndustryProfile.CustomConfigurationsJson`.
  3. **Scale Barcode Decomposition Engine:**
     - Parser for retail scale barcodes (prefixes `20` through `29` and `99`).
     - Decomposes format `PPCCCCCWWWWWC` into Product Code (`CCCCC`) and Weight/Price (`WWWWW`), automatically inserting the weighed item into the cart with exact decimal quantity.
  4. **Dynamic Capability Slot Architecture:**
     - Implement `<app-pos-capability-slot>` in Angular, dynamically injecting attribute selectors into the POS left panel based on `storeProfile().capabilities`.
- **Testing Gate:**
  - Test integer products (e.g. piece items) alongside fractional products (e.g. `0.750 kg`). Both calculate exact line totals.
  - Scale barcode scanning automatically adds weighed product with 3-decimal precision.
  - Historical invoice line attributes remain immutable after catalog changes.

---

### Phase 07.4: Industry-Specific Cashier Experiences

- **Objective:** Deliver tailored cashier workflows for verified industry subtypes using the shared capability slot engine.
- **Scope:**
  1. **Supermarket & Roastery (`RETAIL_FOOD`):**
     - Weighed items drawer: Tare weight subtraction, manual kilogram entry, unit toggle (`Piece` vs `Kg`).
  2. **Fashion & Apparel (`RETAIL_FASHION`):**
     - Size & Color pill selector: Select size and color before adding item to cart. Saved into line item `AttributesJson` and printed on receipt.
  3. **Healthcare & Pharmacy (`HEALTHCARE_PHARMACY`):**
     - Prescription reference slot: Optional doctor name and patient/prescription number fields in checkout drawer. Saved to invoice `Notes` and printed on receipt.
  4. **Restaurants & Cafes (`RESTAURANT_CAFE` – DEC-07-08):**
     - **Approved Scope:** Order Type Selector at top of cart:
       - `DineIn` (صالة)
       - `Takeaway` (تيك أواي / استلام)
       - `Delivery` (دليفري / توصيل)
     - Add `OrderType nvarchar(30) NULL DEFAULT 'Takeaway'` and `Notes nvarchar(500) NULL` to `SalesInvoices`.
     - Order type badge printed prominently on the 80mm thermal receipt.
     - **Explicitly Deferred:** Interactive table floor plans, seat layouts, live KDS monitors, and kitchen line dispatch (deferred to dedicated Restaurant Operations Phase).
  5. **General Retail (`GENERAL_RETAIL`):**
     - Ultra-clean high-speed barcode cashier workflow with hidden attribute slots.
- **Testing Gate:**
  - Switching between stores of different industries seamlessly adjusts capability slots.
  - Restaurant order type is recorded on invoice and printed on thermal receipt.
  - Zero presence of deferred table/KDS code in Phase 07.

---

### Phase 07.5: Integration, Security & Regression Certification

- **Objective:** Rigorous end-to-end verification across all industries, stores, roles, and cashier workflows.
- **Scope:**
  1. **Multi-Store & Cross-Industry Switching:** Verify store switching cleanly reloads catalog, capability slots, and cart state without data leakage.
  2. **Decimal Concurrency & Negative Stock Verification:** Simulate concurrent checkouts of fractional items across multiple cashiers on SQL Server.
  3. **80mm Thermal Receipt Zero-Regression:** Print sample receipts across Supermarket, Fashion, Pharmacy, and Cafe; verify exact 9-field compliance and perfect roll height.
  4. **Automated Test Suite Expansion:** Ensure all 431 existing unit tests continue to pass and add dedicated unit tests for decimal quantities, scale barcodes, and JSON attributes.
- **Testing Gate:**
  - 100% test pass rate across `PosSystem.UnitTests` and `PosSystem.SqlServerTests`.
  - Zero layout regressions in Light and Dark modes.
  - Final Production Readiness Certification sign-off.
