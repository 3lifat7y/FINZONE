# MONO POS — Application Feature and Route Inventory

**Document:** `01-Application-Feature-Inventory.md`  
**Location:** `QA-Reports/Final-Pre-Phase-07/01-Application-Feature-Inventory.md`  
**Date:** 2026-11-23  
**Audit Scope:** End-to-End Discovery of MONO POS SaaS System  

---

## 1. Architectural Topology Overview

MONO POS is a multi-tenant, cloud-ready point-of-sale and business management software designed for retail businesses in Egypt and the MENA region.
The system is partitioned into two core components:
1. **Backend:** Clean Architecture on .NET 10.0 (ASP.NET Core Web API, MediatR CQRS, EF Core 10, Microsoft SQL Server).
2. **Frontend:** Single Page Application (SPA) on Angular 19.2 (Standalone Components, Signals, Reactive Forms, Tailwind CSS v4, Arabic RTL native, Cairo timezone `Africa/Cairo`).

---

## 2. Discovered Backend API Controllers & Protected Endpoints

All protected endpoints enforce JWT Bearer authentication and policy-based authorization. Base routing is defined as `api/v1/[controller]`.

| Controller | Base Route | Policies & Security Constraints | Key Operations & Responsibilities |
| :--- | :--- | :--- | :--- |
| `AuthController` | `/api/v1/auth` | Anonymous (`login`, `refresh-token`), `[Authorize]` for session operations | Mobile phone + password login, store switching, terminal lock/unlock, personal PIN enrollment, session revocation, token rotation |
| `OnboardingController` | `/api/v1/onboarding` | `[AllowAnonymous]` (with rate-limiting and anti-enumeration) | 7-step onboarding: industry catalogs, subscription plans, OTP phone verification, atomic merchant provisioning |
| `UsersController` | `/api/v1/users` | `[Authorize(Policy = "Users.Manage")]` (TenantOwner / Admin only) | List store users, view user details, create user, update sections, reset password, toggle active status, soft delete |
| `PosController` | `/api/v1/pos` | `[Authorize(Policy = "Section.Sales")]` | Cashier POS workspace: manage draft sales, complete sales with payment, add subsequent payments, retrieve simple receipt, today invoices |
| `SalesController` | `/api/v1/sales` | `[Authorize(Policy = "Section.Sales")]` | Historical completed sales review, sales details with frozen profit snapshots, printable sales and profit analytics reports |
| `ProductsController` | `/api/v1/products` | `[Authorize(Policy = "Section.Products")]` | Product catalog CRUD, price management, category and supplier linking, barcode generation |
| `InventoryController` | `/api/v1/inventory` | `[Authorize(Policy = "Section.Inventory")]` | Physical inventory stock levels monitoring, stock movements history, low stock alerts |
| `PurchasesController` | `/api/v1/purchases` | `[Authorize(Policy = "Section.Purchases")]`, Cancellation: `[Authorize(Policy = "Purchases.CancelReceived")]` | Vendor purchase invoices CRUD, confirm goods receiving, restricted invoice cancellation with automatic stock reversal |
| `CustomersController` | `/api/v1/customers` | `[Authorize(Policy = "Section.Customers")]` | Customer registry CRUD, customer balance adjustment with mandatory audit trail, balance history |
| `SuppliersController` | `/api/v1/suppliers` | `[Authorize(Policy = "Section.Suppliers")]` | Vendor/supplier directory CRUD, contact details, payment terms |
| `CategoriesController` | `/api/v1/categories` | `[Authorize(Policy = "Section.Categories")]` | Product category taxonomy CRUD, hierarchy, descriptions |
| `ReturnsController` | `/api/v1/returns` | `[Authorize(Policy = "Section.Sales")]` | Sales returns processing, return items, stock restoration |
| `DashboardController` | `/api/v1/dashboard` | `[Authorize(Policy = "Section.Dashboard")]` | Operational dashboard KPIs, daily Cairo feed, total revenue, profit metrics |
| `BarcodesController` | `/api/v1/barcodes` | `[Authorize(Policy = "Section.Products")]` | Barcode lookup, validation, Code 128 barcode generation |
| `SettingsController` | `/api/v1/settings` | `[Authorize(Policy = "Section.Settings")]` | Store configuration, branding settings, auto-lock timeout, receipt header/footer |
| `PlatformPlansController` | `/api/v1/platformplans` | `[Authorize(Policy = "Platform.AdminOnly")]` | Platform subscription plan management |
| `PlatformPaymentsController` | `/api/v1/platformpayments` | `[Authorize(Policy = "Platform.AdminOnly")]` | Subscription billing and payment gateway logs |
| `TenantSubscriptionController` | `/api/v1/tenantsubscription` | `[Authorize(Policy = "Tenant.Staff")]` | Active store subscription status, quota usage, 14-day trial management |
| `HealthController` | `/api/health`, `/api/v1/health` | `[AllowAnonymous]` | Health checks, runtime framework (.NET 10.0), timestamp, version |

---

## 3. Discovered Frontend Route Tree & Navigation

Source of truth: [app.routes.ts](file:///d:/Projects/Finzone/Frontend/src/app/app.routes.ts)

```
/login                  -> SystemPinLoginComponent (Mode A: PIN Unlock, Mode B: Phone+Password)
/register, /onboarding  -> OnboardingWizardComponent (7-step responsive merchant onboarding)
/ (AppShellComponent, canActivate: [authGuard])
  ├── /dashboard        -> DashboardOverviewComponent (canActivate: [sectionGuard('Dashboard')])
  ├── /pos              -> POS_ROUTES (canActivate: [sectionGuard('Sales')])
  ├── /sales            -> SALES_ROUTES (canActivate: [sectionGuard('Sales')])
  ├── /products         -> PRODUCTS_ROUTES (canActivate: [sectionGuard('Products')])
  ├── /inventory        -> INVENTORY_ROUTES (canActivate: [sectionGuard('Inventory')])
  ├── /purchases        -> PURCHASES_ROUTES (canActivate: [sectionGuard('Purchases')])
  ├── /customers        -> CUSTOMERS_ROUTES (canActivate: [sectionGuard('Customers')])
  ├── /categories       -> CategoriesListComponent (canActivate: [sectionGuard('Categories')])
  ├── /suppliers        -> SuppliersListComponent (canActivate: [sectionGuard('Suppliers', 'Purchases')])
  ├── /returns          -> ReturnsWorkflowComponent (canActivate: [sectionGuard('Sales')])
  └── /settings         -> SETTINGS_ROUTES (canActivate: [sectionGuard('Settings')])
        ├── /settings/profile       -> UserProfileEditComponent
        └── /settings/users         -> USERS_ROUTES (canActivate: [adminGuard])
```

---

## 4. Discovered Roles, Scopes, and Entitlement Policies

### A. System Roles
- `PlatformRoles.SuperAdmin`: Top-tier platform operations.
- `Roles.Admin`: System administrator (e.g., initial bootstrap user `01004799796`).
- `Roles.User`: Store operators, cashiers, and managers.

### B. Store Membership Roles (`StoreRoles`)
- `TenantOwner`: Store creator/owner. Inherits all section claims, user management, and purchase cancellation capabilities.
- `StoreManager`: Delegated store administrator with configurable section assignments.
- `Cashier`: Frontline POS operator with access to sales and cashier terminal.
- `StockClerk`: Inventory specialist with access to products, purchases, inventory, and suppliers.

### C. Coarse-Grained Navigation Sections (`Sections`)
- `Dashboard`, `Sales`, `Products`, `Inventory`, `Purchases`, `Suppliers`, `Categories`, `Customers`, `Settings`.

### D. Sales Visibility Scopes (`SalesVisibilityScope`)
- `AllSales`: User sees all completed invoices, reports, and totals for the active store.
- `OwnSalesOnly`: User sees only their own sales invoices, isolated dashboard totals, and personal sales reports.

---

## 5. Background Services & Asynchronous Infrastructure

1. **`SecurityOutboxProcessor`:**
   - Periodically polls `SecurityOutboxMessages` with distributed leasing (`LockedUntilUtc`).
   - Processes security notifications, session terminations, and audit broadcasts.
2. **`SqlMaintenanceCleanupService`:**
   - Background hosted service that prunes expired `TerminalSessions`, burned OTP codes, and unconsumed refresh tokens.
3. **`TenantSaveChangesInterceptor`:**
   - Enforces automatic tenant stamping on `Added` entities and prevents cross-tenant mutation or `TenantId` mutation on `Modified`/`Deleted` entities.
4. **`ApplicationDbContext` Global Query Filters:**
   - Multi-tenant global query filters on all 22 tenant-scoped entities enforcing `e.TenantId == CurrentTenantId` with fail-closed behavior if tenant context is unassigned.
