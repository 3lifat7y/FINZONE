# Finzone — Phase 01 Frontend Architecture Mapping

**Document:** `Phase-01-Frontend-Architecture-Mapping.md`  
**Location:** `Implementation-Plans/Phase-01-Frontend-Architecture-Mapping.md`  
**Phase:** Phase 01 — Modular Architecture Foundation  
**Status:** Approved Frontend Architecture Baseline  
**Date:** November 20, 2026  
**Auditor / Architect:** Senior Angular & Frontend Architect  

---

## 1. Executive Summary

This document provides a comprehensive mapping of the **Angular 19 Frontend** application (`Frontend/src/app`) to the six logical capability modules established in Phase 01:
1. **Platform**
2. **Identity**
3. **Tenancy**
4. **Subscription**
5. **POS**
6. **AI**

In strict adherence to Phase 01 architectural constraints:
- **Zero (0) pages, routes, or components were redesigned, moved, or deleted.**
- **Zero (0) UI/UX changes were introduced.**
- **Existing cashier workflows, keyboard navigation, and Arabic RTL layouts are 100% preserved.**
- **Native browser/Windows printing via `PrintManagerService` and `@media print` is verified and operational with zero QZ Tray residue.**

---

## 2. Frontend Feature Mapping to Logical Modules

The Angular application utilizes a feature-based folder structure under `src/app/features`. The table below maps each feature directory and its routes to the responsible logical module:

| Frontend Feature Directory | Route Paths | Responsible Logical Module | Key Components & Modals | Functional Scope |
|---|---|:---:|---|---|
| `features/auth` | `/login`, `/system-pin-login` | **Identity** | `LoginComponent`, `SystemPinLoginComponent`, `ChangePasswordModalComponent` | Credential login, shared cashier PIN login, user profile password management. |
| `features/users` | `/users` | **Identity** | `UsersListComponent`, `UserFormModalComponent`, `ResetPasswordModalComponent`, `UserSectionsModalComponent` | User administration, role assignment (Admin, Cashier, Manager), section-based RBAC permissions. |
| `features/settings` | `/settings` | **Identity / Platform** | `SettingsOverviewComponent`, `AutoLockSettingComponent`, `ChangeSystemPinModalComponent` | Inactivity screen lock timeout, shared system lock PIN, platform preferences. |
| `features/pos` | `/pos` | **POS** *(Shared Core)* | `PosTerminalComponent`, `DraftInvoicesModalComponent`, `PaymentModalComponent`, `CustomerSelectModalComponent`, `QuickProductSelectModalComponent` | High-speed retail checkout register, draft suspension/restoration, multi-tender payments, barcode scanning. |
| `features/sales` | `/sales`, `/sales/:id` | **POS** *(Shared Core)* | `SalesInvoicesListComponent`, `SalesInvoiceDetailsComponent`, `SalesReceiptModalComponent`, `AddPaymentModalComponent` | Historical sales invoice lookup, detailed receipt views, thermal printing, subsequent invoice payments. |
| `features/dashboard` | `/dashboard` | **POS** *(Shared Core)* | `DashboardOverviewComponent`, `DailySummaryCardComponent`, `RecentSalesTableComponent` | Real-time daily turnover, cash drawer status, sales velocity, cashier shift summaries. |
| `features/inventory` | `/inventory` | **POS** *(Shared Core)* | `InventoryListComponent`, `StockStatusBadgeComponent` | Real-time warehouse & store on-hand stock balances, low-stock warnings. |
| `features/products` | `/products` | **POS** *(Industry Catalog)* | `ProductsListComponent`, `ProductFormModalComponent`, `BarcodeLabelPrintModalComponent` | Product master CRUD, pricing, category/supplier linkages, Code 128 thermal barcode label generation & printing. |
| `features/categories` | `/categories` | **POS** *(Industry Catalog)* | `CategoriesListComponent`, `CategoryFormModalComponent` | Product taxonomy organization, category lookup lists. |
| `features/suppliers` | `/suppliers` | **POS** *(Industry Catalog)* | `SuppliersListComponent`, `SupplierFormModalComponent` | Commercial vendor contact directory, supplier lookup lists. |
| `features/customers` | `/customers`, `/customers/:id` | **POS** *(Industry Catalog & Workflows)* | `CustomersListComponent`, `CustomerFormModalComponent`, `CustomerDetailsComponent`, `AdjustCustomerBalanceModalComponent` | Customer records, credit limit tracking, outstanding balance accrual (ADR-011), manual ledger adjustments. |
| `features/purchases` | `/purchases`, `/purchases/:id` | **POS** *(Industry Workflows)* | `PurchaseInvoicesListComponent`, `PurchaseInvoiceFormComponent`, `PurchaseInvoiceDetailsComponent` | Purchase order creation, inventory receiving, unit purchase cost capture, admin cancellation guards. |
| `features/returns` | `/returns`, `/returns/process` | **POS** *(Industry Workflows)* | `ReturnsListComponent`, `ReturnsWorkflowComponent`, `ReturnReceiptModalComponent` | Sales return processing, invoice line item selection, stock restoration, customer debt offset settlement (ADR-013). |

---

## 3. Core & Shared Subsystem Mapping

### 3.1 Platform Shared Services (`src/app/core/services`)

| Service Name | File Path | Logical Module | Purpose & Architectural Boundary |
|---|---|:---:|---|
| `CairoDateService` | `cairo-date.service.ts` | **Platform** | Ensures consistent Cairo timezone (`Africa/Cairo`) rendering across all tables and receipts. |
| `NotificationService` | `notification.service.ts` | **Platform** | In-app visual alerts and notification center integration. |
| `ToastService` | `toast.service.ts` | **Platform** | Toast notification dispatcher for asynchronous operations. |
| `DialogService` | `dialog.service.ts` | **Platform** | Generic modal dialog orchestration. |
| `ConfirmationService` | `confirmation.service.ts` | **Platform** | Confirmation dialogs for destructive actions (deletions, cancellations). |
| `PullToRefreshService` | `pull-to-refresh.service.ts` | **Platform** | Touch gesture refresh handler for mobile and tablet browsers. |
| `PwaService` | `pwa.service.ts` | **Platform** | Progressive Web App service worker lifecycle and offline cache updates. |
| `ThemeService` | `theme.service.ts` | **Platform** | UI theme manager (light/dark mode). |

---

### 3.2 Identity Core Services (`src/app/core/services`)

| Service Name | File Path | Logical Module | Purpose & Architectural Boundary |
|---|---|:---:|---|
| `AuthService` | `auth.service.ts` | **Identity** | Authentication API communication, JWT decoding, user session state. |
| `TokenStorageService` | `token-storage.service.ts` | **Identity** | Secure local storage and cookie handling for access/refresh tokens. |
| `InactivityLockService` | `inactivity-lock.service.ts` | **Identity** | User idle timer; triggers full-screen cashier PIN lock upon inactivity timeout. |
| `LockService` | `lock.service.ts` | **Identity** | In-memory lock state management across active tabs. |
| `SessionRestorationService` | `session-restoration.service.ts` | **Identity** | Restores authenticated session on page refresh without interrupting cashier state. |
| `UsersService` | `users.service.ts` | **Identity** | User CRUD API client, password reset, and section permission updates. |

---

### 3.3 POS Core Services (`src/app/core/services`)

| Service Name | File Path | Logical Module | Purpose & Architectural Boundary |
|---|---|:---:|---|
| `PosService` | `pos.service.ts` | **POS** *(Shared Core)* | POS terminal state, active draft management, cart calculations, checkout API. |
| `SalesService` | `sales.service.ts` | **POS** *(Shared Core)* | Sales invoice queries, receipt retrieval, invoice payment processing. |
| `SalesCreditService` | `sales-credit.service.ts` | **POS** *(Industry Workflows)* | Manages customer credit sales and outstanding debt balances per revised ADR-011. |
| `InventoryService` | `inventory.service.ts` | **POS** *(Shared Core)* | Real-time stock queries and warehouse item tracking. |
| `ProductsService` | `products.service.ts` | **POS** *(Industry Catalog)* | Product catalog queries, barcode label queries, product mutations. |
| `CategoriesService` | `categories.service.ts` | **POS** *(Industry Catalog)* | Category taxonomy queries and lookups. |
| `SuppliersService` | `suppliers.service.ts` | **POS** *(Industry Catalog)* | Vendor directory queries and lookups. |
| `CustomersService` | `customers.service.ts` | **POS** *(Industry Catalog & Workflows)* | Customer queries, balance ledger updates, customer lookup. |
| `PurchasesService` | `purchases.service.ts` | **POS** *(Industry Workflows)* | Purchase invoices, inventory receiving, purchase cancellation. |
| `PurchaseDraftService` | `purchase-draft.service.ts` | **POS** *(Industry Workflows)* | Local draft persistence for multi-line purchase invoices. |
| `ReturnsService` | `returns.service.ts` | **POS** *(Industry Workflows)* | Return workflow API, refundable items lookup, return receipt generation. |
| `DashboardService` | `dashboard.service.ts` | **POS** *(Shared Core)* | Daily KPIs, revenue summary, cashier sales stats. |
| `BarcodeScannerService` | `barcode-scanner.service.ts` | **POS** *(Shared Core)* | Hardware keyboard wedge barcode scanner input interceptor. |
| `CameraBarcodeScannerService`| `camera-barcode-scanner.service.ts`| **POS** *(Shared Core)* | Mobile camera video stream barcode decoder using ZXing/BarcodeDetector. |
| `PrintManagerService` | `print-manager.service.ts` | **POS** *(Shared Core)* | Centralized browser/Windows native print initiator (`window.print`). |
| `ThermalPrinterService` | `thermal-printer.service.ts` | **POS** *(Shared Core)* | Thermal 80mm and 57mm receipt format builder with `@media print` styles. |

---

## 4. Shared UI Components (`src/app/shared/components`)

All shared components belong to the **Platform Module** and serve reusable UI purposes across features:
- `AppButtonComponent`: Accessible button with loading state, size variants, and print trigger variants.
- `AppModalComponent`: Accessible dialog with backdrop, escape key handler, focus trap, and Arabic RTL layout.
- `AppInputComponent`: Reactive form text input with validation error display.
- `AppTableComponent`: Responsive data table with pagination and sorting.
- `AppBadgeComponent`: Visual status indicator (Completed, Draft, Partially Paid, Paid, Cancelled).

---

## 5. Printing Architecture Verification

The frontend printing subsystem was audited to verify compliance with the mandatory QZ Tray elimination:
- **Zero QZ Tray references:** No imports, no WebSocket calls, no certificates, no digital signatures.
- **Native Browser Printing:** Initiated exclusively through `PrintManagerService.ts` via standard `window.print()`.
- **CSS Isolation:** Receipts and thermal barcode labels render inside isolated containers with `@media print` rules, ensuring on-screen UI is cleanly hidden during printing.
- **RTL & Typography:** Full Arabic text rendering using Cairo/IBM Plex Sans Arabic fonts.

---

## 6. Frontend Build & Test Verification

- **Production Build:** `npm run build:prod` -> Succeeded in 7.81s (0 errors, initial bundle 641.31 kB).
- **Unit Tests:** `npm test -- --watch=false --browsers=ChromeHeadless` -> **663 Passed, 0 Failed (100% Success Rate)** in 6.91s.
- **Visual & Route Integrity:** All existing pages, routes, navigation guards (`AuthGuard`, `SectionGuard`), and interceptors (`AuthInterceptor`, `ErrorInterceptor`) remain 100% intact.
