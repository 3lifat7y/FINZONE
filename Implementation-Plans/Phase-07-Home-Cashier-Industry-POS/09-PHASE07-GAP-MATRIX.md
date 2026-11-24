# MONO – Phase 07 Pre-Implementation Audit
# Document 09: Phase 07 Comprehensive Gap Matrix – Updated Post Owner Decisions

**Document ID:** MONO-P07-AUDIT-09  
**Audit Date:** 2026-11-22  
**Last Updated:** 2026-11-23 (Post-Product Owner Decisions Review)  
**Scope:** Phase 07 Capabilities Across Dashboard, Cashier POS & Industry Architecture  
**Classification:** Authoritative Technical Gap Matrix  

---

## 1. Gap Matrix Legend & Decision Status

- **Approved (Phase 07):** Formally approved by Product Owner for implementation in Phase 07.
- **Approved with Deferred Scope:** Approved for Phase 07 with specific complex capabilities postponed to a future dedicated phase.
- **Mandatory Prerequisite:** Blocker or architectural mandate that must be resolved prior to functional implementation.
- **Complete:** Functionality is implemented, verified, meets architectural standards, and passes automated tests.
- **Deferred:** Postponed by Product Owner decision to a future specialized phase.

---

## 2. Updated Comprehensive Capability Gap Matrix

| # | Capability / Feature | Decision ID | Approval Status | Affected Entities | Affected Backend Services | Affected API Contracts | Affected Frontend Components | Database Impact | Dependencies | Migration Risks | Test Requirements | Acceptance Criteria |
| :-: | :--- | :---: | :---: | :--- | :--- | :--- | :--- | :---: | :--- | :---: | :--- | :--- |
| **01** | **Database Schema: Sales Visibility Scope** | DEC-07-07 | **MANDATORY BLOCKER** | `TenantMembership` | `TenantMembershipConfiguration`, `ApplicationDbContext` | None | None | Add column `SalesVisibilityScope nvarchar(50) NOT NULL DEFAULT 'OwnSalesOnly'` | Phase 04 / Commit `5440f9e` | **High (Crash on live DB if omitted)** | Query `TenantMemberships` against real SQL Server | Column exists in database and EF Core queries succeed without SQL exception. |
| **02** | **Frontend Theming & Transitions Remediation** | UI/UX Audit | **MANDATORY PREREQUISITE** | None | None | None | `features/users/`, `sales-invoice-details`, `styles.scss`, `sidebar.component.ts` | None | Design System | **Low** | Verify Light/Dark mode and smooth 150ms transitions | Zero legacy plum backgrounds; smooth transitions restored; collapsed sidebar displays logo. |
| **03** | **Dashboard Store & Cashier Header Context** | Phase 07.1 | **Approved** | `Tenant`, `TerminalSession`, `AppUser` | `DashboardController`, `GetDashboardContextQuery` | `GET /api/v1/dashboard/context` | `dashboard-overview.component.ts` | None | Store Resolution | **Low** | Assert header labels in DOM | Dashboard header displays active store name, branch, subtype, and cashier name. |
| **04** | **Dashboard Profit Analytics (Role-Scoped)** | DEC-07-03 | **Approved** | `SalesInvoice`, `SalesInvoiceItem` | `GetDailySummaryQuery`, `SalesVisibilityService` | `GET /api/v1/dashboard/daily-summary` (Add `TotalProfit`) | `dashboard-overview.component.ts` | None | `ISalesVisibilityService` | **Low** | Verify Cashier cannot see profit; Store Owner sees profit | Store Owner sees daily profit card; Cashier sees sales metrics only (profit is null). |
| **05** | **Dashboard High-Performance Low-Stock API** | DEC-07-04 | **Approved** | `InventoryItem`, `Product` | `DashboardController`, `GetLowStockItemsQuery` | `GET /api/v1/dashboard/low-stock?threshold=5` | `dashboard.service.ts`, `dashboard-overview.component.ts` | Add non-clustered index on `(TenantId, AvailableQuantity)` | None | **Low** | Performance test with 10k items (<50ms) | Low-stock items load in <50ms without downloading entire store inventory catalog. |
| **06** | **Core POS Cashier Hotkeys & Quick Tenders** | Phase 07.2 | **Approved** | None | None | None | `pos-cashier-register.component.ts` | None | Keyboard listener | **Low** | Verify hotkeys F1-F9 and exact cash button | Cashier completes sale with keyboard shortcuts; quick tender buttons populate exact cash. |
| **07** | **Protected 80mm Thermal Printing System** | DEC-07-05 | **MANDATORY PRESERVED** | `SalesInvoice`, `SalesInvoiceItem` | `GetSimpleReceiptQuery` | `GET /api/v1/pos/invoices/{id}/receipt` | `PrintManagerService.ts`, `simple-receipt-modal.component.ts` | None | Decision 07 (9 fields) | **Low (Protected)** | Print preview test on continuous roll | Receipts print with exact 9 fields, natural height, 5mm margin, zero blank paper waste. |
| **08** | **Decimal Quantity Storage & Processing** | DEC-07-02 | **Approved** | `SalesInvoiceItem`, `InventoryItem`, `PurchaseInvoiceItem`, `ReturnItem` | `InventoryService`, `CompleteSaleCommand`, `SaveSalesDraftCommand` | `DraftItemInput`, `SalesInvoiceDraftItemDto`, `ReceiptItemDto` | `pos-cashier-register.component.ts`, `pos.models.ts` | Alter columns to `decimal(18,3) NOT NULL` | Decimal Migration | **Medium (Arithmetic rounding)** | Test fractional quantities (`0.750`, `1.250`) and stock deduction | Exact decimal quantity stored; stock deducted by fraction; line total rounded AwayFromZero. |
| **09** | **Retail Scale Barcode Parsing** | DEC-07-02 | **Approved** | `Product`, `Barcode` | `BarcodesController.cs` | `GET /api/v1/barcodes/lookup/{barcode}` | `pos-cashier-register.component.ts`, `barcode-parser.service.ts` | None | Scale Barcode prefixes (20-29, 99) | **Low** | Scan scale barcode `201234500750C` | Automatically decomposes into product code and weight `0.750 kg`, adding to cart. |
| **10** | **Flexible Industry Attributes (`AttributesJson`)** | DEC-07-06 | **Approved** | `Product`, `SalesInvoiceItem` | `SaveSalesDraftCommandHandler`, `CompleteSaleCommandHandler` | `DraftItemInput.AttributesJson`, `SalesInvoiceDraftItemDto` | `pos-cashier-register.component.ts`, `<app-pos-capability-slot>` | Add nullable `AttributesJson nvarchar(max)` to `Products` & `SalesInvoiceItems` | Store Industry Profile | **Low (Payload validation)** | Verify immutable snapshot on completed sale | Attributes validated against whitelist; frozen on line item; printed under product name. |
| **11** | **Fashion Apparel Size & Color Matrix** | DEC-07-06 | **Approved** | `SalesInvoiceItem` | `CompleteSaleCommandHandler` | `DraftItemInput.AttributesJson` | `<app-pos-capability-slot>` | Covered by `AttributesJson` | DEC-07-06 | **Low** | Select Size 'XL' and Color 'Blue' | Cashier selects size/color pills before adding item to cart; printed on receipt. |
| **12** | **Pharmacy Prescription Notes** | DEC-07-06 | **Approved** | `SalesInvoice`, `SalesInvoiceItem` | `CompleteSaleCommandHandler` | `CompleteSaleRequest.Notes` | `pos-cashier-register.component.ts` | Add optional `Notes nvarchar(500)` to `SalesInvoices` | None | **Low** | Enter Doctor & Patient note | Doctor/Prescription notes saved on invoice and printed on thermal receipt. |
| **13** | **Restaurant Order Types (Dine-in / Takeaway / Delivery)** | DEC-07-08 | **Approved** | `SalesInvoice` | `CompleteSaleCommandHandler`, `GetSimpleReceiptQuery` | `CompleteSaleRequest.OrderType`, `SalesInvoiceSummaryDto` | `pos-cashier-register.component.ts` (Order Type Switcher) | Add `OrderType nvarchar(30) NULL DEFAULT 'Takeaway'` to `SalesInvoices` | Restaurant Profile | **Low** | Select 'Dine-in' and complete checkout | Order type selected in single click, saved to invoice, and printed as badge on receipt. |
| **14** | **Restaurant Table Floor Plans & Seat Layouts** | DEC-07-08 | **DEFERRED** | `RestaurantTable`, `FloorPlan` | `TableManagementService` | Restaurant Table APIs | Interactive Floor Plan Component | 4+ Relational Tables | Future Phase | **N/A (Deferred)** | N/A | **POSTPONED TO FUTURE RESTAURANT PHASE.** Not in Phase 07. |
| **15** | **Kitchen Display System (KDS) & Order Bumping** | DEC-07-08 | **DEFERRED** | `KitchenTicket`, `KitchenStation` | `KdsHub` (SignalR), `KitchenService` | WebSockets / SignalR Hub | KDS Terminal Screen | 3+ Relational Tables | Future Phase | **N/A (Deferred)** | N/A | **POSTPONED TO FUTURE RESTAURANT PHASE.** Not in Phase 07. |
