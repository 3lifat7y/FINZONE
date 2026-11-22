# MONO POS – Application UI/UX Inventory & Component Catalog
**Document ID:** MONO-AUDIT-01-INVENTORY  
**Audit Phase:** Pre-Phase 07 Complete Product Review  
**Date:** 2026-11-22  
**Status:** Audit Complete (Strictly Read-Only)  
**Target Environment:** Angular 19 Standalone, Tailwind CSS, TypeScript 5.6  

---

## 1. Executive Summary

This inventory documents all routes, views, layouts, feature modules, modals, drawers, and reusable shared components across the MONO POS frontend application. The purpose is to establish an exhaustive baseline catalog of every rendered screen and UI primitive prior to initiating Phase 07.

The inspection reveals a feature-rich, high-performance point-of-sale system comprising **15 major functional domains**, **69 distinct Angular standalone components**, **16 modal dialogs**, **2 persistent slide-out drawers**, and **22 shared micro-UI primitives**.

---

## 2. Global Route Architecture & Navigation Hierarchy

The application routing tree is configured in `Frontend/src/app/app.routes.ts` utilizing Angular 19 intelligent route-level code splitting (`loadComponent` and `loadChildren`).

### 2.1 Public & Unauthenticated Routes

| Route | Target Component | Guard / Access | Purpose |
| :--- | :--- | :--- | :--- |
| `/login` | `SystemPinLoginComponent` | Public | Phone number & password login + quick terminal unlock entry |
| `/register` | `OnboardingWizardComponent` | Public | 7-step enterprise store registration wizard & initial admin provisioning |
| `/onboarding` | Redirect to `/register` | Public | Permanent backwards-compatible alias |

### 2.2 Authenticated Shell Routes (`AppShellComponent`)

All protected operational routes are nested under `AppShellComponent` and guarded by `authGuard` in `Frontend/src/app/core/guards/auth.guard.ts`. Individual sub-routes enforce section-level permissions via `sectionGuard`.

```
/ (Root)
 ├── /dashboard                 [sectionGuard('Dashboard')]
 ├── /pos                       [sectionGuard('Sales')]
 │    ├── /                     (Cashier sales register default)
 │    └── /:draftId             (Restored multi-draft sales workspace)
 ├── /sales                     [sectionGuard('Sales')]
 │    ├── /                     (Completed sales invoices audit list)
 │    ├── /:id                  (Frozen immutable invoice details view)
 │    └── /credit
 │         ├── /                (Outstanding customer credit invoices list)
 │         └── /:id/pay         (Credit invoice payment collection screen)
 ├── /products                  [sectionGuard('Products')]
 │    ├── /                     (Product master catalog & inventory summary)
 │    ├── /create               (Single-screen product onboarding)
 │    ├── /:id                  (Detailed product profile & Code 128 barcode)
 │    └── /:id/edit             (Product metadata & pricing editor)
 ├── /inventory                 [sectionGuard('Inventory')]
 │    ├── /                     (Physical stock monitoring & shortage alerts)
 │    └── /:productId           (Stock movement history & ledger)
 ├── /purchases                 [sectionGuard('Purchases')]
 │    ├── /                     (Goods receipt invoices registry)
 │    ├── /create               (Purchase draft creation with canDeactivate guard)
 │    ├── /:id                  (Locked purchase invoice inspection)
 │    └── /:id/edit             (Purchase draft editing with canDeactivate guard)
 ├── /customers                 [sectionGuard('Customers')]
 │    ├── /                     (Customer accounts registry & credit balances)
 │    └── /:id                  (Customer ledger, invoices & balance adjustments)
 ├── /categories                [sectionGuard('Categories')]
 ├── /suppliers                 [sectionGuard('Suppliers', 'Purchases')]
 ├── /returns                   [sectionGuard('Sales')]
 └── /settings                  [sectionGuard('Settings')]
      ├── /                     (System preferences overview & operational modes)
      ├── /profile              (Active operator profile & personal PIN change)
      └── /users                [adminGuard]
           ├── /                (Users list & status management)
           ├── /create          (Admin user creation & section permissions)
           ├── /:id/edit        (User profile & credentials editor)
           └── /:id/permissions (Section permissions assignment matrix)
```

---

## 3. Comprehensive Component Inventory

### 3.1 Authentication & Registration (`src/app/features/auth` & `onboarding`)

| Component | File Path | Type | Key Interactions |
| :--- | :--- | :--- | :--- |
| `SystemPinLoginComponent` | `features/auth/system-pin-login.component.ts` | Page | Phone/Password login, BrandLogo, Theme switcher, PWA status |
| `OnboardingWizardComponent` | `features/onboarding/onboarding-wizard.component.ts` | Page | 7-step wizard: Store info, Industry profile, Currency, Subscription plan, Owner credentials, 4–6 digit PIN, Confirmation |

### 3.2 POS & Cashier Operations (`src/app/features/pos`)

| Component | File Path | Type | Key Interactions |
| :--- | :--- | :--- | :--- |
| `PosCashierRegisterComponent` | `features/pos/pos-cashier-register.component.ts` | Page | Barcode scanner, Cart management, Multi-draft tabs, Fast cash keypad, Payment methods, Split payments |
| `ActiveDraftsDrawerComponent` | `features/pos/active-drafts-drawer.component.ts` | Drawer | Open sales drafts switcher, Draft deletion, Switch active cashier basket |
| `SimpleReceiptModalComponent` | `features/pos/simple-receipt-modal.component.ts` | Modal | Thermal 80mm/57mm receipt preview, Auto-print trigger, Customer copy |
| `TerminalLockModalComponent` | `features/pos/terminal-lock-modal.component.ts` | Modal | On-screen PIN pad (4–6 digits), Session lockout timer, Inactivity auto-lock unlock |

### 3.3 Sales & Accounts Receivable (`src/app/features/sales`)

| Component | File Path | Type | Key Interactions |
| :--- | :--- | :--- | :--- |
| `SalesHistoryListComponent` | `features/sales/sales-history-list.component.ts` | Page | Date filtering, Cashier filter, Payment method filter, Invoice status, Thermal print reprint |
| `SalesInvoiceDetailsComponent` | `features/sales/sales-invoice-details.component.ts` | Page | Frozen snapshot view, Line items breakdown, Debt notice, Invoice cloning, Thermal reprint |
| `OutstandingInvoicesListComponent` | `features/sales/outstanding-invoices-list.component.ts` | Page | Credit invoices tracker, Due dates, Remaining balances, Fast collection jump |
| `OutstandingPaymentCollectionComponent` | `features/sales/outstanding-payment-collection.component.ts` | Page | Debt settlement, Partial payment, Safe cash drawer integration |
| `SalesReportPrintModalComponent` | `features/sales/sales-report-print-modal.component.ts` | Modal | Shift end summary, Daily sales totals, Tax/Discount breakdown, Print layout |

### 3.4 Products & Barcode Printing (`src/app/features/products`)

| Component | File Path | Type | Key Interactions |
| :--- | :--- | :--- | :--- |
| `ProductsListComponent` | `features/products/products-list.component.ts` | Page | Search, Category filter, Barcode print modal launcher, Stock status pills |
| `ProductCreateComponent` | `features/products/product-create.component.ts` | Page | Barcode generation (Code 128), Category picker, Cost & selling price validation |
| `ProductDetailsComponent` | `features/products/product-details.component.ts` | Page | Barcode SVG display, Stock level, Supplier info, Price history |
| `ProductEditComponent` | `features/products/product-edit.component.ts` | Page | Field updates, Barcode re-generation confirmation modal trigger |
| `BarcodeLabelPrintModalComponent` | `features/products/barcode-label-print-modal.component.ts` | Modal | Shelf label print, 38x25mm / 50x25mm paper size, Quantity selector |
| `BarcodeReplacementConfirmationModalComponent` | `features/products/barcode-replacement-confirmation-modal.component.ts` | Modal | Destructive barcode replacement warning & approval |
| `ManualBarcodeModalComponent` | `features/products/manual-barcode-modal.component.ts` | Modal | Manual barcode input when physical scanner fails |

### 3.5 Inventory & Warehouse (`src/app/features/inventory`)

| Component | File Path | Type | Key Interactions |
| :--- | :--- | :--- | :--- |
| `InventoryListComponent` | `features/inventory/inventory-list.component.ts` | Page | Stock quantity table, Shortage threshold indicators, Valuation calculations |
| `ProductStockDetailsComponent` | `features/inventory/product-stock-details.component.ts` | Page | Stock transaction ledger, In/Out stock movement breakdown |

### 3.6 Purchases & Vendor Receiving (`src/app/features/purchases`)

| Component | File Path | Type | Key Interactions |
| :--- | :--- | :--- | :--- |
| `PurchasesListComponent` | `features/purchases/purchases-list.component.ts` | Page | Supplier invoice registry, Payment status, Stock receiving status |
| `PurchaseCreateEditDraftComponent` | `features/purchases/purchase-create-edit-draft.component.ts` | Page | Multi-item purchase lines, Cost price updates, Draft persistence |
| `PurchaseDetailsComponent` | `features/purchases/purchase-details.component.ts` | Page | Supplier invoice items, Total amount, Goods receipt verification |
| `PurchaseDraftsDrawerComponent` | `features/purchases/purchase-drafts-drawer.component.ts` | Drawer | Open purchase drafts switcher, Draft deletion |
| `PurchaseCancelModalComponent` | `features/purchases/purchase-cancel-modal.component.ts` | Modal | Purchase invoice cancellation & stock rollback warning |

### 3.7 Customers & Debtors (`src/app/features/customers`)

| Component | File Path | Type | Key Interactions |
| :--- | :--- | :--- | :--- |
| `CustomersListComponent` | `features/customers/customers-list.component.ts` | Page | Customer search, Outstanding debt totals, Balance badges |
| `CustomerDetailsComponent` | `features/customers/customer-details.component.ts` | Page | Transaction history, Debt ledger, Balance adjustment modal launcher |
| `CustomerCreateEditModalComponent` | `features/customers/customer-create-edit-modal.component.ts` | Modal | Name, Phone, Address, Credit limit, Notes |
| `CustomerBalanceAdjustmentModalComponent` | `features/customers/customer-balance-adjustment-modal.component.ts` | Modal | Manual credit/debit balance adjustments with mandatory reason |

### 3.8 Categories & Suppliers Master Data (`src/app/features/categories` & `suppliers`)

| Component | File Path | Type | Key Interactions |
| :--- | :--- | :--- | :--- |
| `CategoriesListComponent` | `features/categories/categories-list.component.ts` | Page | Category grid, Product count badges, Create/Edit modal launcher |
| `CategoryCreateEditModalComponent` | `features/categories/category-create-edit-modal.component.ts` | Modal | Category name (Arabic), Color indicator, Display order |
| `SuppliersListComponent` | `features/suppliers/suppliers-list.component.ts` | Page | Vendor contact book, Total purchases volume, Create/Edit modal launcher |
| `SupplierCreateEditModalComponent` | `features/suppliers/supplier-create-edit-modal.component.ts` | Modal | Supplier name, Phone, Company, Tax registration, Notes |

### 3.9 Returns & Refunds (`src/app/features/returns`)

| Component | File Path | Type | Key Interactions |
| :--- | :--- | :--- | :--- |
| `ReturnsWorkflowComponent` | `features/returns/returns-workflow.component.ts` | Page | Invoice barcode lookup, Return quantity selector, Refund method, Stock restoration |

### 3.10 System Settings & Operator Profile (`src/app/features/settings`)

| Component | File Path | Type | Key Interactions |
| :--- | :--- | :--- | :--- |
| `SettingsOverviewComponent` | `features/settings/settings-overview.component.ts` | Page | Inactivity auto-lock duration, Printer configuration, Currency formatting |
| `UserProfileEditComponent` | `features/settings/user-profile-edit.component.ts` | Page | Display name update, Phone number, Change PIN modal launcher |
| `ChangeSystemPinComponent` | `features/settings/change-system-pin.component.ts` | Page | Change 4–6 digit terminal unlock PIN with current PIN verification |

### 3.11 User & Access Management (`src/app/features/users`)

| Component | File Path | Type | Key Interactions |
| :--- | :--- | :--- | :--- |
| `UsersManagementComponent` | `features/users/users-management.component.ts` | Page | User accounts table, Role badges, Status toggle, Password reset trigger |
| `UserCreateComponent` | `features/users/user-create.component.ts` | Page | New operator creation, Phone, Password with toggle, Section permissions checkboxes |
| `UserEditComponent` | `features/users/user-edit.component.ts` | Page | Update operator details, Role, Active status, Permissions |
| `UserPermissionsComponent` | `features/users/user-permissions.component.ts` | Page | Granular section permissions matrix editor |
| `UserPasswordResetModalComponent` | `features/users/user-password-reset-modal.component.ts` | Modal | Administrative password reset for cashier/operator accounts |

### 3.12 Layout & Shell (`src/app/layout`)

| Component | File Path | Type | Key Interactions |
| :--- | :--- | :--- | :--- |
| `AppShellComponent` | `layout/shell/app-shell.component.ts` | Shell | Global viewport frame, Desktop/Mobile sidebar container, Header integration, Offline banner |
| `SidebarComponent` | `layout/sidebar/sidebar.component.ts` | Nav | Collapsible desktop pill (64px / 256px), Mobile drawer, Active route indicators, PWA install button |
| `HeaderComponent` | `layout/topbar/header.component.ts` | Header | Mobile hamburger, Active store title, Centered live Cairo clock, Theme toggle, Operator menu |
| `StoreSwitcherComponent` | `layout/topbar/store-switcher.component.ts` | Dropdown | Multi-store tenant switching dropdown |

---

## 4. Shared Component Catalog (`src/app/shared/components`)

| Component | Selector | File Path | Adoption Across App |
| :--- | :--- | :--- | :--- |
| `BadgeComponent` | `app-badge` | `shared/components/badge/badge.component.ts` | High (Used in Inventory, Purchases, Topbar, Modals) |
| `BrandLogoComponent` | `app-brand-logo` | `shared/components/brand-logo/brand-logo.component.ts` | **Critical Deficit**: Used in only 3 places (`login`, `register`, `sidebar`) |
| `ButtonComponent` | `app-button` | `shared/components/button/button.component.ts` | Moderate (Used in Modals and Products; bypassed in POS & Users) |
| `CameraBarcodeScannerModalComponent` | `app-camera-barcode-scanner-modal` | `shared/components/camera-barcode-scanner/...` | Standalone modal for camera-based scanning |
| `CardComponent` | `app-card` | `shared/components/card/card.component.ts` | **Orphaned**: 0 uses across feature views |
| `ConfirmationDialogComponent` | `app-confirmation-dialog` | `shared/components/confirmation-dialog/...` | High (Global confirmation service host) |
| `CopyInvoiceButtonComponent` | `app-copy-invoice-button` | `shared/components/copy-invoice-button/...` | Used in Sales Invoice Details |
| `DataTableComponent` | `app-data-table` | `shared/components/data-table/data-table.component.ts` | Moderate (Used in Products, Inventory, Categories, Suppliers, Purchases) |
| `DrawerComponent` | `app-drawer` | `shared/components/drawer/drawer.component.ts` | Base primitive for slide-out drawers |
| `EmptyStateComponent` | `app-empty-state` | `shared/components/empty-state/empty-state.component.ts` | High (Tables & list empty states) |
| `InputComponent` | `app-input` | `shared/components/input/input.component.ts` | **Low**: Used in only 4 modals; bypassed in all main forms |
| `InputDialogComponent` | `app-input-dialog` | `shared/components/input-dialog/...` | Global prompt dialog host |
| `LoadingSpinnerComponent` | `app-loading-spinner` | `shared/components/loading-spinner/...` | High (Used across 14 components) |
| `ManualPaymentModalComponent` | `app-manual-payment-modal` | `shared/components/manual-payment-modal/...` | **Orphaned**: 0 route or template references |
| `ModalComponent` | `app-modal` | `shared/components/modal/modal.component.ts` | High (Base wrapper for 11 modal dialogs) |
| `NotificationComponent` | `app-notification` | `shared/components/notification/...` | In-app alert banners |
| `PricingCardComponent` | `app-pricing-card` | `shared/components/pricing-card/...` | **Orphaned**: 0 route or template references |
| `ProductSearchComponent` | `app-product-search` | `shared/components/product-search/...` | POS cashier search bar |
| `PullToRefreshIndicatorComponent` | `app-pull-to-refresh-indicator` | `shared/components/pull-to-refresh/...` | Mobile touch pull-to-refresh indicator |
| `IosInstallModalComponent` | `app-ios-install-modal` | `shared/components/pwa/ios-install-modal.component.ts` | iOS Safari PWA installation instructions |
| `ToastComponent` | `app-toast` | `shared/components/toast/toast.component.ts` | Global toast notification container |
| `UsageProgressBarComponent` | `app-usage-progress-bar` | `shared/components/usage-progress-bar/...` | Quota/Usage progress visualizer |

---

## 5. UI Inventory Findings & Deficit Summary

1. **Fragmentation of Shared Primitives**:  
   While excellent primitives like `app-button`, `app-input`, `app-card`, and `app-data-table` were engineered to standardize the UI, their adoption is uneven. Forms in `users/`, `pos/`, and `onboarding/` bypass `app-input` and `app-button` entirely, implementing ad-hoc Tailwind classes with differing paddings, heights, and border colors.
2. **Orphaned Components**:  
   `PricingCardComponent`, `ManualPaymentModalComponent`, and `CardComponent` are fully implemented with unit test suites, but are not wired to any route or parent template in the application.
3. **Platform Administration Void**:  
   There are zero views, routes, or navigation entries for SuperAdmin platform administration (approving manual payments, managing plans, reviewing tenants), despite full backend controller support.
