# MONO – Phase 07 Pre-Implementation Audit
# Document 13: Architectural Decision Log (ADR) – Updated Post Owner Decisions

**Document ID:** MONO-P07-AUDIT-13  
**Audit Date:** 2026-11-22  
**Last Updated:** 2026-11-23 (Post-Product Owner Decisions Review)  
**Scope:** Authoritative Architectural Decision Records (ADRs) for Phase 07  
**Classification:** Architectural Governance  

---

## 1. Decision Status Index

| Decision ID | Title | Status | Approval Date | Impact Area |
| :---: | :--- | :---: | :---: | :--- |
| **DEC-07-01** | Shared Core POS Architecture with Dynamic Capability Slots | **APPROVED** | 2026-11-22 | Frontend POS Architecture |
| **DEC-07-02** | Decimal Quantity (`decimal 18,3`) Storage & Processing | **APPROVED** | 2026-11-23 | Domain, Database, DTOs & POS Engine |
| **DEC-07-03** | Role-Scoped Profit Segregation on Operational Dashboard | **APPROVED** | 2026-11-22 | Backend API & Dashboard UX |
| **DEC-07-04** | Dedicated Backend Low-Stock Aggregation Endpoint | **APPROVED** | 2026-11-22 | Performance & API Layer |
| **DEC-07-05** | Strict Preservation of Decision 07 Simple Receipt & Print Subsystem | **MANDATORY** | 2026-11-22 | POS Printing Subsystem (Protected) |
| **DEC-07-06** | Flexible Industry Attributes via Structured `AttributesJson` | **APPROVED** | 2026-11-23 | Product Catalog & Invoice Line Snapshots |
| **DEC-07-07** | Prerequisite Resolution of `SalesVisibilityScope` Database Migration | **MANDATORY** | 2026-11-22 | Database Schema & Multi-Tenancy (Blocker) |
| **DEC-07-08** | Restaurant Scope: Order Types Included, Tables & KDS Deferred | **APPROVED (PARTIAL)** | 2026-11-23 | Restaurant Order Types; Floor/KDS Deferred |

---

## 2. Detailed Decision Records

### DEC-07-01: Shared Core POS Architecture with Dynamic Capability Slots
- **Status:** **APPROVED**.
- **Context:** MONO supports 6 industries and 13 business activity subtypes. Previous legacy systems attempted to build separate POS applications per industry, resulting in code duplication, maintenance overhead, and drifting business logic.
- **Decision:** Build **One Shared Core POS Application**. Industry differences are delivered via dynamic, pluggable capability slots (`<app-pos-capability-slot>`) evaluated from `storeProfile().capabilities`. Core cart management, duplicate line aggregation, atomic stock deductions, and 80mm thermal receipt printing remain 100% unified.
- **Consequences:** Maximizes code reuse, preserves core retail invariants, and prevents architectural fragmentation.

---

### DEC-07-02: Decimal Quantity (`decimal(18,3)`) Storage & Processing
- **Status:** **APPROVED BY PRODUCT OWNER (2026-11-23)**.
- **Business Objective:** Support fractional quantities for products sold by weight or volume (e.g., `0.750 kg`, `1.250 kg`, `2.500 liters`, `0.350 kg`).
- **Comprehensive Multi-Layer Architectural Specification:**
  1. **Database Schema:**
     - `SalesInvoiceItems.QuantitySold`: Change from `int` to `decimal(18,3) NOT NULL`.
     - `InventoryItems.AvailableQuantity`: Change from `int` to `decimal(18,3) NOT NULL`.
     - `PurchaseInvoiceItems.Quantity`: Change from `int` to `decimal(18,3) NOT NULL`.
     - `ReturnItems.QuantityReturned`: Change from `int` to `decimal(18,3) NOT NULL`.
  2. **Domain Layer:**
     - `SalesInvoiceItem`: Property `QuantitySold` is `decimal`. `LineTotal = Math.Round(quantitySold * sellingPricePerUnit, 2, MidpointRounding.AwayFromZero)`.
     - `InventoryItem`: Property `AvailableQuantity` is `decimal`. Methods `Increment(decimal quantity)`, `DeductStockForSale(decimal quantity)`, and `Decrement(decimal quantity)` accept `decimal`.
     - `PurchaseInvoiceItem`: Property `Quantity` is `decimal`. `LineTotal = Math.Round(quantity * actualPurchasePricePerUnit, 2, MidpointRounding.AwayFromZero)`.
     - `ReturnItem`: Property `QuantityReturned` is `decimal`. `LineTotalRefund = Math.Round(quantityReturned * unitRefundPrice, 2, MidpointRounding.AwayFromZero)`.
     - `StockDeductionItem`: Record updated to `(int ProductId, decimal Quantity)`.
  3. **Application & API Contracts:**
     - `DraftItemInput(int ProductId, decimal QuantitySold)`.
     - `SalesInvoiceDraftItemDto(..., decimal QuantitySold, ...)`.
     - `ReceiptItemDto(string ProductName, decimal Quantity, decimal UnitSellingPrice)`.
     - `InventoryItemDto(..., decimal AvailableQuantity, ...)`.
     - `PurchaseItemInput(int ProductId, decimal Quantity, ...)`.
     - `ReturnItemInput(int SalesInvoiceItemId, decimal QuantityReturned)`.
     - Validators: Update FluentValidation rules from `GreaterThan(0)` integer checks to `GreaterThan(0m)` decimal checks.
  4. **Arithmetic & Precision Policies:**
     - **Quantity Storage Precision:** `decimal(18,3)` (exact millimeter/gram precision to 3 decimal places).
     - **Monetary Calculation Policy:** Line totals are rounded to 2 decimal places using `MidpointRounding.AwayFromZero` (`LineTotal = Math.Round(Quantity * UnitPrice, 2)`).
     - **Atomic Stock Deduction:** Parameterized SQL executes `UPDATE InventoryItems SET AvailableQuantity = AvailableQuantity - @Quantity WHERE ProductId = @ProductId AND TenantId = @TenantId` with parameter type `SqlDbType.Decimal` (precision 18, scale 3).
  5. **Migration Safety & Backward Compatibility:**
     - SQL Server converts existing integers (e.g. `5`, `12`) to `5.000` and `12.000` with 100% mathematical fidelity and zero data loss.
     - Frontend formats integer quantities as standard numbers (`1`, `2`) and fractional quantities with up to 3 decimal places (`0.750`, `1.25`).

---

### DEC-07-06: Flexible Industry Attributes (`AttributesJson`)
- **Status:** **APPROVED BY PRODUCT OWNER (2026-11-23)**.
- **Business Objective:** Support industry-specific attributes (e.g. Clothing: size, color; Pharmacy: prescription note, batch; Electronics: serial/IMEI) without creating separate relational tables for each industry.
- **Architectural Distinction: Product Master Attributes vs. Invoice-Line Historical Snapshots:**
  - **Product Master Attributes (`Product.AttributesJson`):**
    - Represents default or catalog-level attributes (e.g., `{"brand": "Zara", "availableSizes": ["S","M","L","XL"], "availableColors": ["Blue","Black"]}`).
    - Mutable over time as catalog information is updated by store managers.
  - **Invoice-Line Historical Snapshot (`SalesInvoiceItem.AttributesJson`):**
    - Represents the **exact frozen instance** sold to the customer (e.g., `{"size": "XL", "color": "Navy"}`).
    - **Immutable Invariant:** Once the invoice transitions to `Completed`, this JSON snapshot is permanently sealed. Subsequent changes, renames, or deletions of the product master never alter historical sales records.
- **JSON Schema & Validation Governance:**
  1. **Storage Type:** Nullable `nvarchar(max)` on `Products` and `SalesInvoiceItems`.
  2. **Max Length & DOS Protection:** Maximum payload size capped at 2,048 characters.
  3. **Schema Format:** Must be a flat or shallow JSON object containing string or numeric key-value pairs:
     ```json
     {
       "size": "XL",
       "color": "Navy",
       "serialNumber": "SN-948201948",
       "batchNumber": "B-2026-11",
       "expiryDate": "2028-06"
     }
     ```
  4. **Validation Strategy:**
     - The backend reads allowed attribute definitions from the store's `TenantIndustryProfile.CustomConfigurationsJson`.
     - Validates that submitted keys in `DraftItemInput` belong to the allowed whitelist for that store's industry subtype.
     - Sanitizes string inputs to prevent script injection.
  5. **Thermal Receipt Integration:**
     - If `SalesInvoiceItem.AttributesJson` is populated, key attributes (e.g. `مقاس: XL | لون: أزرق`) are rendered on the 80mm thermal receipt as a secondary detail line under the product name, strictly complying with Decision 07.

---

### DEC-07-08: Restaurant Scope (Order Types Included, Tables & KDS Deferred)
- **Status:** **APPROVED WITH DEFERRED FEATURES BY PRODUCT OWNER (2026-11-23)**.
- **Approved Phase 07 Scope:**
  - Fast-service food, cafe, and casual dining cashier operations.
  - Order Type Selection during cashier checkout:
    1. **Dine-in (`DineIn` / صالة)**
    2. **Takeaway (`Takeaway` / تيك أواي - استلام)**
    3. **Delivery (`Delivery` / دليفري - توصيل)**
  - Storage: Add optional column `OrderType nvarchar(30) NULL DEFAULT 'Takeaway'` and `Notes nvarchar(500) NULL` to `SalesInvoices`.
  - UI: Segmented control in the POS cashier workspace allowing one-click selection of the order type.
  - Receipt: Order type is clearly printed as a header badge on the 80mm thermal receipt.
- **Deferred Capabilities (Postponed to Dedicated Restaurant Operations Phase):**
  - **Interactive Table Management:** Graphical floor plans, table merging, seat assignments, and table status tracking.
  - **Kitchen Display System (KDS):** Live digital kitchen monitors, preparation timers, station routing (grill/cold/drink), and order bumping.
  - **Live Kitchen Workflow:** Bidirectional WebSockets between cashier and kitchen line cooks.
- **Rationale:** Prevents scope bloat in Phase 07 while delivering 100% of the cashier and point-of-sale functionality needed for fast-food counters, cafes, bakeries, and takeout restaurants.

---

### DEC-07-03: Role-Scoped Profit Segregation on Operational Dashboard
- **Status:** **APPROVED**.
- **Decision:** Add `TotalProfit` and `ProfitMarginPercentage` to `DailySalesSummaryDto`. In `GetDailySummaryQueryHandler`, evaluate caller role via `ISalesVisibilityService`. If `TenantOwner`, `Admin`, or `SalesVisibilityScope.AllSales`, populate profit metrics. For Cashiers (`OwnSalesOnly`), return `null`. The frontend conditionally renders the Profit Card only for authorized roles.

---

### DEC-07-04: Dedicated Backend Low-Stock Aggregation Endpoint
- **Status:** **APPROVED**.
- **Decision:** Replace the client-side catalog filtering (`GET /api/v1/inventory`) with a dedicated indexed endpoint `GET /api/v1/dashboard/low-stock?threshold=5&limit=10` executing directly against the database with `WHERE AvailableQuantity <= @threshold ORDER BY AvailableQuantity ASC`.

---

### DEC-07-05: Strict Preservation of Decision 07 Simple Receipt & Print Subsystem
- **Status:** **MANDATORY / APPROVED**.
- **Decision:** Treat `PrintManagerService.ts`, `ThermalPrinterService.ts`, and the 9-field simple receipt specification as protected functionality. Zero alterations to the off-screen height measurement algorithm or print style cleanup.

---

### DEC-07-07: Prerequisite Resolution of `SalesVisibilityScope` Migration
- **Status:** **MANDATORY / APPROVED**.
- **Decision:** Generate and apply EF Core migration `AddSalesVisibilityScopeToTenantMembership` as Prerequisite Phase 07.0 to eliminate the database schema drift on `FINZONEDb.TenantMemberships` before writing Phase 07 code.

---

## 3. Remaining Technical Analysis & Recommended Defaults

The following technical implementation details are resolved through architectural analysis and recommended standards:

| Technical Question | Architectural Recommendation | Justification & Evidence |
| :--- | :--- | :--- |
| **Rounding Policy for Decimal Quantities** | `MidpointRounding.AwayFromZero` on monetary line totals; quantities stored raw to 3 decimal places. | Standard commercial retail practice in Egypt; matches existing .NET decimal arithmetic. |
| **Stock-Related Tables Scope for Decimal** | Migrate `SalesInvoiceItems`, `InventoryItems`, `PurchaseInvoiceItems`, and `ReturnItems` simultaneously. | Partial migration creates impedance mismatch when returning goods or receiving supplier shipments in kilograms. |
| **Scale Barcode Parsing Prefix** | Support standard GS1/Retail prefixes `20` through `29` and `99`. Format: `PPCCCCCWWWWWC` (2-digit prefix, 5-digit product code, 5-digit weight/price, check digit). | Standard format programmed into Bizerba, Dibal, and CAS retail weighing scales in Egypt. |
| **Order Type Persistence** | Dedicated `OrderType` column (`nvarchar(30)`) on `SalesInvoices` table. | Required for fast indexed reporting and receipt printing; cleaner than hiding inside JSON. |
| **JSON Schema Versioning** | Include optional `"_v": 1` in `AttributesJson` payload. | Supports seamless backward compatibility if attribute schemas evolve in future phases. |
