# 00 — Repository Baseline & Architecture Audit

**Document:** `00-Repository-Audit.md`  
**Location:** `Implementation-Plans/00-Repository-Audit.md`  
**Status:** Approved Technical Baseline  
**Project:** Multi-Tenant POS SaaS Platform (Finzone)  
**Execution Context:** Planning & Documentation Only  

---

## 1. Executive Summary

This document establishes the official technical audit and architectural baseline of the existing POS system within `D:\Projects\Finzone`. The purpose of this audit is to provide an empirical, code-verified foundation for transforming the application from a single-store, single-tenant point of sale system into a commercial, multi-tenant SaaS platform supporting multiple industries through a Hybrid POS Architecture.

### 1.1 Empirical Audit Summary
- **Backend Runtime:** .NET 10 LTS (`net10.0`), SDK version `11.0.100` / `10.0.402` toolchain.
- **Backend Architecture:** Clean Architecture / Onion Architecture (`PosSystem.Api`, `PosSystem.Application`, `PosSystem.Domain`, `PosSystem.Infrastructure`).
- **Frontend Framework:** Angular 19 (`@angular/core` 19.2.0), TypeScript 5.7.2, Standalone Components, Tailwind CSS 4.3.4, Lucide Icons, Service Worker (PWA).
- **Database Engine:** Microsoft SQL Server with Entity Framework Core 10 (`Microsoft.EntityFrameworkCore.SqlServer` 10.0.0-preview).
- **AI Infrastructure:** Python 3.12 virtual environment (`.venv`) pre-configured with FastAPI 0.162.7, Docling 2.150.0, PaddleOCR, and PyTorch dependencies in `requirements.txt`.
- **Test Baseline & Verification (Categorized & Verified 20 November 2026):**
  - **Unit Tests Actually Executed:** `PosSystem.UnitTests` — **234 Passed**, 0 Failed, 0 Skipped (Duration: 1s).
  - **Integration Tests Actually Executed:** `PosSystem.IntegrationTests` — **181 Passed**, 0 Failed, 0 Skipped (Duration: 8s, using WebApplicationFactory & InMemory DB).
  - **Total Automated Baseline Executed:** **415 Tests Passed (100%)**.
  - **SQL Server Tests (Live Database Dependent):** 8 relational test methods present in `PosSystem.SqlServerTests`. Executed successfully against local SQL Server instance (`Server=localhost`) with 8 Passed, 0 Failed (Duration: 1s); in environments lacking a running SQL Server instance, these tests require dedicated live infrastructure and are not executable via standard in-memory test runners.
  - **Frontend Build Verification:** `npm.cmd run build --prefix Frontend` — Executed successfully, compiled production bundle in `Frontend/dist/frontend` with 0 errors (1 non-fatal component style budget warning on `barcode-label-print-modal.component.ts`).
  - **Tests Planned but Not Implemented / Unexecuted:** 30 Playwright E2E specification files in `Frontend/e2e` (unexecuted in this audit); all future Desktop / Offline / Sync / Update certification test suites (Phases 13–16).

---

## 2. Backend Codebase Inventory & Deep Audit

### 2.1 Solution Structure & Project Dependencies
The backend solution is located at `Backend/PosSystem.sln` and contains four primary projects and three test projects:

```mermaid
graph TD
    Api["PosSystem.Api (.NET 10 Web API)"]
    App["PosSystem.Application (.NET 10 Class Library)"]
    Dom["PosSystem.Domain (.NET 10 Class Library)"]
    Infra["PosSystem.Infrastructure (.NET 10 Class Library)"]

    Api --> App
    Api --> Infra
    Infra --> App
    App --> Dom
    Infra --> Dom
```

1. **`PosSystem.Domain` (`src/PosSystem.Domain`):**
   - Pure domain model without external database or framework dependencies.
   - Contains core entities, common base entities (`BaseEntity`, `AuditableEntity`), domain exceptions, and constants (`RoleConstants`, `PermissionConstants`).
2. **`PosSystem.Application` (`src/PosSystem.Application`):**
   - Implements CQRS pattern via MediatR (`MediatR` 12.4.1) and validation via FluentValidation (`FluentValidation.DependencyInjectionExtensions` 11.10.0).
   - Contains features organized by business capability (`Auth`, `Barcodes`, `Categories`, `Customers`, `Inventory`, `Pos`, `Products`, `Purchases`, `Returns`, `Sales`, `Settings`, `Suppliers`, `Users`).
3. **`PosSystem.Infrastructure` (`src/PosSystem.Infrastructure`):**
   - Implements persistence using EF Core (`ApplicationDbContext`), entity configurations, interceptors (`AuditableEntitySaveChangesInterceptor`), and EF Core migrations.
   - Houses services implementing interfaces defined in `Application` (e.g., token generation, barcode generation, inventory operations).
4. **`PosSystem.Api` (`src/PosSystem.Api`):**
   - ASP.NET Core Web API controllers derived from `ApiControllerBase`.
   - Middleware pipeline for exception handling, JWT authentication, and Swagger/OpenAPI documentation.

### 2.2 Entities Inventory (`PosSystem.Domain/Entities`)
The repository contains 19 core entity classes:

| Entity Name | File Path | Current Business Responsibility |
|:---|:---|:---|
| `AppUser` | `Domain/Entities/AppUser.cs` | User identity, phone number, password hash, role, single-tenant cashier PIN, failed attempts, lockout. |
| `Barcode` | `Domain/Entities/Barcode.cs` | Barcode records, numeric sequence value, product reference, source enum (Internal/Manufacturer). |
| `BarcodeHistory` | `Domain/Entities/BarcodeHistory.cs` | Historical audit log of barcode lifecycle events (created, reassigned, printed). |
| `BarcodeReservation` | `Domain/Entities/BarcodeReservation.cs` | Concurrency lock table for atomic internal barcode allocations starting at 100001. |
| `Category` | `Domain/Entities/Category.cs` | Product categorization hierarchy. |
| `Customer` | `Domain/Entities/Customer.cs` | Customer profiles, phone, address, and manual `OutstandingBalance`. |
| `CustomerBalanceAdjustment` | `Domain/Entities/CustomerBalanceAdjustment.cs` | Audit log of manual adjustments to customer debt/credit balance. |
| `InventoryItem` | `Domain/Entities/InventoryItem.cs` | Stock quantity per product. Created upon first purchase receiving; allows negative quantity. |
| `Product` | `Domain/Entities/Product.cs` | Master product catalog, SKU, selling price, purchase cost, barcode references. |
| `PurchaseInvoice` | `Domain/Entities/PurchaseInvoice.cs` | Supplier purchase invoices, status (Draft, Received, Cancelled), total amount, invoice number. |
| `PurchaseInvoiceItem` | `Domain/Entities/PurchaseInvoiceItem.cs` | Line items of purchase invoices (Product, Quantity, UnitCost, TotalCost). |
| `Return` | `Domain/Entities/Return.cs` | Sales return records, refund amounts (Cash, CustomerBalance credit), status. |
| `ReturnItem` | `Domain/Entities/ReturnItem.cs` | Line items returned with return reason and unit refund price. |
| `SalePayment` | `Domain/Entities/SalePayment.cs` | Split-payment records for sales (Cash, Card, CustomerDebt). |
| `SalesInvoice` | `Domain/Entities/SalesInvoice.cs` | POS sale invoices, customer reference, cashier user ID, completed status, totals. |
| `SalesInvoiceItem` | `Domain/Entities/SalesInvoiceItem.cs` | Sale line items with frozen `UnitPurchaseCost` at the time of sale. |
| `Supplier` | `Domain/Entities/Supplier.cs` | Product suppliers and purchasing contacts. |
| `SystemAuthSetting` | `Domain/Entities/SystemAuthSetting.cs` | Singleton system authentication and auto-lock timeout configuration. |
| `UserSectionPermission` | `Domain/Entities/UserSectionPermission.cs` | Granular section-level permissions for user roles. |

### 2.3 Controllers & API Endpoints Inventory (`PosSystem.Api/Controllers`)
The API exposes 16 controller routes:
1. `AuthController` (`/api/auth`): Phone + password login, cashier PIN login, terminal session lock/unlock, refresh tokens.
2. `BarcodesController` (`/api/barcodes`): Internal barcode reservation, printing barcode labels.
3. `CategoriesController` (`/api/categories`): Category CRUD operations.
4. `CustomersController` (`/api/customers`): Customer management and manual balance adjustments.
5. `DashboardController` (`/api/dashboard`): High-level operational metrics and daily revenue.
6. `HealthController` (`/api/health`): Service health checks.
7. `InventoryController` (`/api/inventory`): Inventory adjustments, low-stock queries, stock movements.
8. `PosController` (`/api/pos`): Cashier register operations, barcode scanning fast-lookup, draft sales management.
9. `ProductsController` (`/api/products`): Product catalog CRUD, price updates, category assignments.
10. `PurchasesController` (`/api/purchases`): Purchase orders, receiving, inventory stock addition, cancellation reversal.
11. `ReturnsController` (`/api/returns`): Sales returns processing and refund settlement.
12. `SalesController` (`/api/sales`): Completed sales queries, invoice retrieval, reprint data.
13. `SettingsController` (`/api/settings`): System branding, store settings, thermal printer configuration.
14. `SuppliersController` (`/api/suppliers`): Supplier catalog management.
15. `UsersController` (`/api/users`): Employee creation, role assignment, PIN management.

---

## 3. Frontend Codebase Inventory & Deep Audit

### 3.1 Architecture & Build Baseline
- **Application Path:** `Frontend/`
- **Configuration:** `angular.json`, `tsconfig.app.json`, `package.json`, `tailwind.config.js`.
- **Component Model:** 100% Standalone Angular Components (Zero `NgModule` legacy architecture).
- **State Management:** Reactive services utilizing RxJS `BehaviorSubject` and Angular Signals.
- **Build Verification:** Verified via `npm run build` (`ng build`) resulting in successful production bundle compilation inside `Frontend/dist/frontend`.

### 3.2 Routing & Feature Navigation Audit
The frontend routing in `Frontend/src/app/app.routes.ts` defines the following application layout:

```
/auth
  ├── /login               -> Phone + Password Login
  └── /pin-unlock          -> Cashier Quick PIN Unlock Modal
/ (Main App Shell - Authenticated)
  ├── /dashboard           -> Executive KPI Dashboard
  ├── /pos                 -> High-Speed POS Cashier Checkout & Drafts
  ├── /sales               -> Sales Invoices History & Thermal Reprint
  ├── /returns             -> Customer Returns & Credit Settlement
  ├── /purchases           -> Supplier Purchasing & Inventory Receiving
  ├── /products            -> Product Catalog & Barcode Label Printing
  ├── /inventory           -> Stock Balances & Minimum Level Tracking
  ├── /categories          -> Product Categories
  ├── /customers           -> Customer Directory & Debt Ledger
  ├── /suppliers           -> Supplier Directory
  ├── /users               -> User Management & Role Permissions
  └── /settings            -> Store Settings & Thermal Printer Preferences
```

### 3.3 Core Shared Components & Peripherals
- **Hardware Integrations:**
  - `CameraBarcodeScannerComponent`: ZXing-based camera scanner for tablets/mobiles (`@zxing/browser`, `@zxing/library`).
  - Physical Barcode Scanner Listener: Global keyboard-event listener intercepting high-speed 25ms keystroke bursts ending in Carriage Return (`Enter`).
  - Thermal Printer Service: ESC/POS formatting service generating raw 80mm ESC/POS commands and dynamic browser print frames.
- **UI Components:** Data table with server-side pagination, modal drawers, dynamic toast notifications, responsive pull-to-refresh, PWA offline indicators.

---

## 4. Database Schema & Migration History Audit

The database schema is managed via EF Core Migrations in `Backend/src/PosSystem.Infrastructure/Persistence/Migrations/`:

1. `20261105011556_InitialIdentityAndSettings`: `AppUsers`, `SystemAuthSettings`.
2. `20261105012723_AddSuppliersAndCategories`: `Suppliers`, `Categories`.
3. `20261105013822_AddProductsAndBarcodes`: `Products`, `Barcodes`, `BarcodeHistories`, `BarcodeReservations`.
4. `20261105014700_AddPurchasesModule`: `PurchaseInvoices`, `PurchaseInvoiceItems`.
5. `20261105015938_AddCustomersModule`: `Customers`, `CustomerBalanceAdjustments`.
6. `20261105021008_AddSalesAndPaymentsModule`: `SalesInvoices`, `SalesInvoiceItems`, `SalePayments`.
7. `20261105110546_AddCashierPinAuthentication`: Cashier PIN hashing in `AppUser`.
8. `20261105113610_AddCashierPinLookupIndex`: Unique index on Cashier PIN (single-tenant limitation).
9. `20261105134518_AddSharedSystemPinAuthentication`: System-wide shared fallback PIN.
10. `20261106150805_AddSalesReturnsModule`: `Returns`, `ReturnItems`.
11. `20261106153205_AddAutoLockTimeoutSetting`: Inactivity auto-lock timer.
12. `20261106174308_AllowNegativeInventory`: Check constraint dropped to permit negative inventory from sales.
13. `20261106213544_AddUnitPurchaseCostToSalesInvoiceItem`: Historical purchase cost freeze on sales invoice lines.
14. `20261107165635_AllowOptionalProductCategoryAndSupplier`: Nullable CategoryId and SupplierId on Products.
15. `20261111164153_AddBarcodeSource`: Enum distinguishing Internal vs. Manufacturer barcodes.
16. `20261112180349_AddUserAuthenticationAndSectionPermissions`: Granular permissions table.
17. `20261112184704_AddPurchaseInvoiceCreatedByUserForeignKey`: Audit relation for purchases.
18. `20261112201407_AddSalesInvoiceCreatedByUserForeignKey`: Audit relation for sales creation.
19. `20261112203224_AddSalesInvoiceCompletedByUserId`: Audit relation for cashier completion.

---

## 5. Existing POS Business Rules (Approved Invariants)

The audit verifies that the existing single-tenant POS codebase implements 10 immutable business rules:
1. **Sales & Drafts:** Completed sales immediately deduct inventory and record payments. Draft sales never deduct inventory and never record payments.
2. **Negative Inventory Allowance:** Completed sales are never rejected due to low or zero inventory; stock is allowed to go negative to prevent blocking physical checkout lines.
3. **Inventory Creation:** Creating a product does *not* create an `InventoryItem`. The inventory record is created upon the first confirmed purchase invoice receiving.
4. **Purchase Invoice Safeguards:**
   - Purchase invoice numbers must be globally unique.
   - Cancelling a received purchase invoice reverses inventory additions.
   - **Cancellation Guard:** Reversing purchase quantities is strictly rejected if doing so would cause any affected product's stock to become negative.
   - Only administrative users can edit or cancel received purchase invoices.
5. **Decoupled Customer Balance:** Customer `OutstandingBalance` is completely independent. Sales invoices and payments do *not* automatically alter customer balances; balances are adjusted exclusively through dedicated balance adjustment workflows.
6. **Historical Cost Freezing:** When a sale is completed, the product's current `PurchaseCost` is permanently frozen in `SalesInvoiceItem.UnitPurchaseCost`. Subsequent changes to supplier costs do not modify past profit margins.
7. **Return Refund Priority:** Returns support partial or full item returns. Refund settlement priority pays down customer debt balance before issuing cash refunds.
8. **Internal Barcode Allocation:** Code 128 barcodes start at `100001`, increment atomically, and are permanently reserved (never reassigned).
9. **Manufacturer Barcodes:** Maintained separately from internal barcodes; unique across the catalog.
10. **Receipt Branding:** Thermal receipt printing formats store name, address, phone, tax ID, receipt header, and footer directly onto 80mm paper.

---

## 6. Architectural Deficiencies vs. SaaS Requirements

The repository in its current state exhibits the following limitations that necessitate the SaaS transformation:

| Aspect | Current Single-Tenant State | Target Multi-Tenant SaaS Requirement |
|:---|:---|:---|
| **Data Partitioning** | Single tenant schema; no `TenantId` column exists on any table. | Shared Database + Shared Schema partitioned by mandatory `TenantId`. |
| **Identity Model** | User belongs globally to single store; PIN is stored directly on `AppUser`. | Centralized `AppUser` associated with multiple stores via `TenantMembership`. |
| **PIN Security** | PIN is optional per user; global single-store unique index. | Mandatory individual personal PIN per `TenantMembership` for terminal session unlock. |
| **Tenant Isolation** | None; all queries access global tables directly. | 5-layer isolation defense (Middleware, Context, Global Query Filters, SaveChanges Interceptor, Raw SQL filtering). |
| **Subscription Entitlements** | All features are globally accessible to all users. | Centralized subscription engine (`Starter`, `Pro`, `Enterprise`) restricting features and usage quotas. |
| **Industry Support** | Fixed generic retail workflow hardcoded in controllers and components. | Hybrid POS Architecture: Shared Core + Industry Profiles + Industry Capabilities + Specialized Workflows. |
| **AI Processing** | No AI services integrated; manual invoice entry only. | External AI Service integration for supplier invoice OCR with mandatory human verification in Finzone. |
| **Tenant Branding** | System-wide static settings in `SystemAuthSetting`. | Dynamic per-tenant branding (name, logo, theme colors, receipt templates, currency, timezone). |

---

## 7. Phase 01 Readiness Sign-Off

**Conditional GO for owner review only.** The codebase architecture, layer dependencies, and existing POS business logic have been audited and verified. The baseline .NET test suite (415 automated unit and integration tests) and frontend production build pass completely. Phase 01 has been strictly scoped to modular architecture mapping and reflection tests without database changes, migrations, or POS logic modifications. DEC-16 is owner-approved as Full Offline Returns, while unrelated decisions DEC-01 to DEC-15 and DEC-17 to DEC-23 remain pending and do not block Phase 01. Implementation remains strictly prohibited until explicit owner approval is received. See `Pre-Implementation-Audit-Corrections.md`.
