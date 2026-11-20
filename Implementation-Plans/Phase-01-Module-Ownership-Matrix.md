# Finzone — Phase 01 Module Ownership Matrix

**Document:** `Phase-01-Module-Ownership-Matrix.md`  
**Location:** `Implementation-Plans/Phase-01-Module-Ownership-Matrix.md`  
**Phase:** Phase 01 — Modular Architecture Foundation  
**Status:** Approved Architecture Baseline  
**Date:** November 20, 2026  
**Auditor / Architect:** Senior .NET Solution Architect & Modular Monolith Architect  

---

## 1. Executive Summary

This matrix establishes the definitive ownership mapping of all existing Finzone capabilities across six logical capability modules:
1. **Platform**
2. **Identity**
3. **Tenancy**
4. **Subscription**
5. **POS** (Sub-divided into Shared POS Core, Industry Catalog, Capabilities, Industry Workflows, and Industry Extensions)
6. **AI**

In strict accordance with Phase 01 architectural mandates, these are **logical capability boundaries**, preserved within the existing Clean Architecture project structure (`PosSystem.Domain`, `PosSystem.Application`, `PosSystem.Infrastructure`, `PosSystem.Api`, and Angular 19 Frontend). No premature physical project splitting or speculative facades have been introduced.

---

## 2. Global Module Ownership Summary

| Module | Core Purpose & Scope | Backend Components Owned | Frontend Components Owned | Active Status in Phase 01 |
|---|---|---|---|:---:|
| **Platform** | Global system configuration, telemetry, logging, error handling, date/time & timezone, health checks, cross-cutting pipeline behaviors. | `HealthController`, `LoggingBehavior`, `ValidationBehavior`, `DateTimeProvider`, `TimeZoneService`, `GlobalExceptionHandlerMiddleware`, `BaseEntity`, `AuditableEntity`. | `CairoDateService`, `NotificationService`, `PullToRefreshService`, `PwaService`, `ThemeService`, `ToastService`, `DialogService`, `ConfirmationService`, `AppModalComponent`, `AppButtonComponent`. | **Active & Operational** |
| **Identity** | User accounts, credentials, password management, JWT issuance, session security, cashier PIN authentication, role-based & section-based authorization. | `AuthController`, `UsersController`, `SettingsController` (auto-lock), `AppUser`, `UserSectionPermission`, `SystemAuthSetting`, `PasswordHasher`, `JwtTokenService`, `CurrentUserService`, `AdminConfiguration`. | `auth` feature, `users` feature, `settings` feature, `AuthService`, `TokenStorageService`, `InactivityLockService`, `LockService`, `SessionRestorationService`. | **Active & Operational** |
| **Tenancy** | Multi-tenant organization isolation, store branches, tenant context, data segregation boundaries. | Logical foundation for Phase 02. No `TenantId` columns or middleware in Phase 01. | Logical boundary for future store/organization switcher. | **Boundary Defined (Implementation Deferred to Phase 02)** |
| **Subscription** | SaaS plan tiers, licensing, feature entitlement gating, billing lifecycle boundaries. | Logical foundation for future phases. No subscription enforcement in Phase 01. | Logical boundary for future plan status UI. | **Boundary Defined (Implementation Deferred)** |
| **POS** | Complete operational retail POS engine: catalog, inventory, sales, drafts, returns, payments, purchases, barcodes, reporting, native thermal printing. | 11 POS Controllers (of 15 concrete controllers), 16 POS Domain Entities (of 19 total entities), 10 POS Feature Folders (of 14 application folders), 5 POS Infrastructure Services (of 11 total services), 1,116 Passing Automated Tests. | 10 Feature Folders, 14 Domain Services, POS Terminal, Barcode Modals, Native Browser/Windows Printing. | **Active & Fully Operational** |
| **AI** | External, provider-agnostic AI agent integration (OpenAI, Gemini, Claude, local ONNX). | Logical foundation for future AI assistant. Zero internal Python/FastAPI/model services. | Logical boundary for future assistant UI. | **Boundary Defined (Zero Implementation in Phase 01)** |

---

## 3. Backend Capability Ownership Mapping

### 3.1 Domain Entities (`PosSystem.Domain`)

| Domain Entity | File Path | Responsible Logical Module | Capability Classification |
|---|---|:---:|---|
| `BaseEntity<T>` | `Common/BaseEntity.cs` | **Platform** | Shared Entity Abstraction |
| `AuditableEntity` | `Common/AuditableEntity.cs` | **Platform** | Telemetry & Audit Timestamps |
| `IAggregateRoot` | `Common/IAggregateRoot.cs` | **Platform** | Aggregate Root Marker |
| `IDomainEvent` | `Common/IDomainEvent.cs` | **Platform** | Domain Event Marker |
| `AppUser` | `Entities/AppUser.cs` | **Identity** | User Account & Credentials |
| `UserSectionPermission` | `Entities/UserSectionPermission.cs` | **Identity** | Section-based RBAC Permission |
| `SystemAuthSetting` | `Entities/SystemAuthSetting.cs` | **Identity** | System PIN & Lock Configuration |
| `Product` | `Entities/Product.cs` | **POS** *(Industry Catalog)* | Master Retail Product Entity |
| `Category` | `Entities/Category.cs` | **POS** *(Industry Catalog)* | Product Classification Taxonomy |
| `Supplier` | `Entities/Supplier.cs` | **POS** *(Industry Catalog)* | Commercial Vendor Profile |
| `Customer` | `Entities/Customer.cs` | **POS** *(Industry Catalog)* | Retail Customer & Debt Ledger |
| `CustomerBalanceAdjustment` | `Entities/CustomerBalanceAdjustment.cs` | **POS** *(Industry Workflows)* | Manual Ledger Adjustment Record (ADR-011) |
| `InventoryItem` | `Entities/InventoryItem.cs` | **POS** *(Shared POS Core)* | Warehouse/Store On-Hand Stock |
| `SalesInvoice` | `Entities/SalesInvoice.cs` | **POS** *(Shared POS Core)* | Sales Invoice & Lifecycle State |
| `SalesInvoiceItem` | `Entities/SalesInvoiceItem.cs` | **POS** *(Shared POS Core)* | Invoice Line Item & Cost Freeze |
| `SalePayment` | `Entities/SalePayment.cs` | **POS** *(Shared POS Core)* | Payment Tender & Method Split |
| `PurchaseInvoice` | `Entities/PurchaseInvoice.cs` | **POS** *(Industry Workflows)* | Purchase & Receiving Lifecycle |
| `PurchaseInvoiceItem` | `Entities/PurchaseInvoiceItem.cs` | **POS** *(Industry Workflows)* | Purchase Line Item & Unit Cost |
| `Return` | `Entities/Return.cs` | **POS** *(Industry Workflows)* | Sales Return Header & Refund Policy |
| `ReturnItem` | `Entities/ReturnItem.cs` | **POS** *(Industry Workflows)* | Return Line Item & Restocking |
| `Barcode` | `Entities/Barcode.cs` | **POS** *(Industry Catalog)* | Master Barcode Registry |
| `BarcodeHistory` | `Entities/BarcodeHistory.cs` | **POS** *(Industry Catalog)* | Barcode Lifecycle Audit Log |
| `BarcodeReservation` | `Entities/BarcodeReservation.cs` | **POS** *(Industry Catalog)* | Sequential 100001 Barcode Reservation |

---

### 3.2 Application Features (`PosSystem.Application`)

| Application Feature Folder | Key Commands & Queries | Responsible Module | Sub-Classification |
|---|---|:---:|---|
| `Features/Auth` | `LoginCommand`, `PinLoginCommand`, `ChangePasswordCommand`, `ChangeSharedPinCommand`, `UpdatePersonalProfileCommand`, `GetCurrentUserQuery` | **Identity** | Authentication & Profile |
| `Features/Users` | `CreateUserCommand`, `UpdateUserCommand`, `DeleteUserCommand`, `ResetUserPasswordCommand`, `ToggleUserStatusCommand`, `UpdateUserSectionsCommand`, `GetUsersQuery`, `GetUserByIdQuery`, `GetAvailableSectionsQuery` | **Identity** | User Management & Permissions |
| `Features/Settings` | `UpdateAutoLockSettingCommand`, `GetAutoLockSettingQuery` | **Identity** | Screen Lock & Session Inactivity |
| `Features/Pos` | `CompleteSaleCommand`, `SaveSalesDraftCommand`, `DeleteDraftCommand`, `AddPaymentToInvoiceCommand`, `GetActiveDraftsQuery`, `GetDailySummaryQuery` | **POS** | Shared POS Core (Checkout Engine) |
| `Features/Sales` | `GetSalesInvoicesQuery`, `GetSalesInvoiceDetailsQuery`, `GetSalesReportQuery` | **POS** | Shared POS Core (Invoicing & Reporting) |
| `Features/Returns` | `ProcessSaleReturnCommand`, `GetReturnsListQuery`, `GetReturnDetailsQuery`, `GetReturnableInvoiceItemsQuery`, `GetReturnReceiptQuery` | **POS** | Industry Workflows (Returns & Refunds) |
| `Features/Purchases` | `CreatePurchaseInvoiceCommand`, `ConfirmPurchaseReceivingCommand`, `CancelReceivedPurchaseInvoiceCommand`, `UpdateReceivedPurchaseInvoiceCommand`, `DeleteDraftPurchaseInvoiceCommand`, `GetPurchaseInvoicesQuery`, `GetPurchaseInvoiceByIdQuery` | **POS** | Industry Workflows (Purchasing & Receiving) |
| `Features/Inventory` | `GetInventoryListQuery`, `GetStockByProductIdQuery` | **POS** | Shared POS Core (Inventory Tracking) |
| `Features/Products` | `CreateProductCommand`, `UpdateProductCommand`, `DeleteProductCommand`, `GetProductsQuery`, `GetProductByIdQuery` | **POS** | Industry Catalog (Product Master) |
| `Features/Categories` | `CreateCategoryCommand`, `UpdateCategoryCommand`, `DeleteCategoryCommand`, `GetCategoriesQuery`, `GetCategoryByIdQuery`, `GetCategoriesLookupQuery` | **POS** | Industry Catalog (Category Master) |
| `Features/Suppliers` | `CreateSupplierCommand`, `UpdateSupplierCommand`, `DeleteSupplierCommand`, `GetSuppliersQuery`, `GetSupplierByIdQuery`, `GetSuppliersLookupQuery` | **POS** | Industry Catalog (Supplier Master) |
| `Features/Customers` | `CreateCustomerCommand`, `UpdateCustomerCommand`, `DeleteCustomerCommand`, `AdjustCustomerBalanceCommand`, `GetCustomersQuery`, `GetCustomerByIdQuery`, `LookupCustomersQuery`, `GetCustomerBalanceHistoryQuery` | **POS** | Industry Catalog & Debt Workflows |
| `Features/Barcodes` | `GenerateProductBarcodeCommand`, `RegisterManualProductBarcodeCommand`, `LookupBarcodeQuery`, `GetProductBarcodeLabelQuery` | **POS** | Industry Catalog & Printing Integration |
| `Common/Behaviors` | `LoggingBehavior<TRequest, TResponse>`, `ValidationBehavior<TRequest, TResponse>` | **Platform** | MediatR Pipeline Behaviors |

---

### 3.3 Infrastructure Services & Persistence (`PosSystem.Infrastructure`)

| Infrastructure Component | File Location | Responsible Module | Concrete Implementation of |
|---|---|:---:|---|
| `ApplicationDbContext` | `Persistence/ApplicationDbContext.cs` | **Platform / POS** | `IApplicationDbContext` |
| `ApplicationDbContextInitializer` | `Persistence/ApplicationDbContextInitializer.cs` | **Platform / Identity** | Database Seed & Migration Runner |
| `PasswordHasher` | `Services/PasswordHasher.cs` | **Identity** | `IPasswordHasher` (BCrypt / PBKDF2) |
| `JwtTokenService` | `Services/JwtTokenService.cs` | **Identity** | `IJwtTokenService` |
| `CurrentUserService` | `Services/CurrentUserService.cs` | **Identity** | `ICurrentUserService` |
| `AdminConfiguration` | `Services/AdminConfiguration.cs` | **Identity** | `IAdminConfiguration` |
| `InventoryService` | `Services/InventoryService.cs` | **POS** | `IInventoryService` |
| `BarcodeService` | `Services/BarcodeService.cs` | **POS** | `IBarcodeService` (ZXing.Net Code 128) |
| `BarcodeSequenceGenerator` | `Services/BarcodeSequenceGenerator.cs` | **POS** | `IBarcodeSequenceGenerator` (100001+) |
| `SalesInvoiceNumberGenerator` | `Services/SalesInvoiceNumberGenerator.cs` | **POS** | `ISalesInvoiceNumberGenerator` |
| `ReturnInvoiceNumberGenerator` | `Services/ReturnInvoiceNumberGenerator.cs` | **POS** | `IReturnInvoiceNumberGenerator` |
| `DateTimeProvider` | `Services/DateTimeProvider.cs` | **Platform** | `IDateTimeProvider` |
| `TimeZoneService` | `Services/TimeZoneService.cs` | **Platform** | `ITimeZoneService` (Africa/Cairo) |

---

### 3.4 API Controllers (`PosSystem.Api`)

| API Controller | Route Prefix | Responsible Module | Primary Operations |
|---|---|:---:|---|
| `HealthController` | `/health` | **Platform** | Liveness, readiness, database connectivity |
| `AuthController` | `/api/v1/auth` | **Identity** | JWT Login, Cashier PIN login, password reset |
| `UsersController` | `/api/v1/users` | **Identity** | User CRUD, role management, section permissions |
| `SettingsController` | `/api/v1/settings` | **Identity** | Inactivity timeout, system-wide lock PIN |
| `PosController` | `/api/v1/pos` | **POS** *(Shared Core)* | Drafts, checkout completion, invoice payments |
| `SalesController` | `/api/v1/sales` | **POS** *(Shared Core)* | Sales history, receipt details, sales reporting |
| `DashboardController` | `/api/v1/dashboard` | **POS** *(Shared Core)* | Daily revenue, transactions, cashier summary |
| `ReturnsController` | `/api/v1/returns` | **POS** *(Industry Workflows)* | Return processing, refundable line queries |
| `PurchasesController` | `/api/v1/purchases` | **POS** *(Industry Workflows)* | Purchase creation, receiving, admin cancellation |
| `InventoryController` | `/api/v1/inventory` | **POS** *(Shared Core)* | Stock balances, product stock lookup |
| `ProductsController` | `/api/v1/products` | **POS** *(Industry Catalog)* | Product catalog CRUD, barcode generation |
| `CategoriesController` | `/api/v1/categories` | **POS** *(Industry Catalog)* | Category taxonomy CRUD and lookups |
| `SuppliersController` | `/api/v1/suppliers` | **POS** *(Industry Catalog)* | Vendor profiles, supplier lookups |
| `CustomersController` | `/api/v1/customers` | **POS** *(Industry Catalog)* | Customer records, debt balances, manual adjustment |
| `BarcodesController` | `/api/v1/barcodes` | **POS** *(Industry Catalog)* | Barcode lookup, Code 128 barcode generation |

---

## 4. Logical POS Sub-Module Separation

In compliance with project specifications, the operational POS domain is logically segmented into structured responsibility layers:

```
┌────────────────────────────────────────────────────────────────────────┐
│                              POS MODULE                                │
│                                                                        │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                        Shared POS Core                           │  │
│  │  - Sales Checkout & Draft State Engine (SaveDraft / CompleteSale)│  │
│  │  - Multi-Tender Payments (Cash, Card, Digital Wallet)            │  │
│  │  - Inventory Tracking & Negative Stock Deductions                │  │
│  │  - Native Windows & Thermal Receipt Printing Engine              │  │
│  │  - Sales & Revenue Reporting                                     │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                        │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                  Industry Catalog & Profiles                     │  │
│  │  - Master Product Catalog & Custom Pricing                       │  │
│  │  - Sequential Code 128 Barcodes (Reservation from 100001)        │  │
│  │  - Category Taxonomy & Supplier Registries                       │  │
│  │  - Customer Profiles & Credit Limits                             │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                        │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                        Industry Workflows                        │  │
│  │  - Customer Credit Balance Integration (Revised ADR-011)         │  │
│  │  - Sales Returns & Debt-Offset Settlement Priority (ADR-013)     │  │
│  │  - Purchase Receiving & Cancellation Stock Guards                │  │
│  │  - Historical Unit Purchase Cost Freezing                        │  │
│  │  - Full Offline Returns Reconciled on Sync (Approved DEC-16)     │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│                                                                        │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                       Industry Extensions                        │  │
│  │  - Extensibility points for future retail verticals              │  │
│  │    (Apparel sizes/colors, Pharmacy expiry, Grocery weights)      │  │
│  └──────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 5. Architectural Verification

1. **Clean Architecture Direction:**
   - `PosSystem.Domain` has **0** external project dependencies.
   - `PosSystem.Application` depends **only** on `PosSystem.Domain`.
   - `PosSystem.Infrastructure` depends on `PosSystem.Application` and `PosSystem.Domain`.
   - `PosSystem.Api` acts as composition root, depending on `PosSystem.Application` and `PosSystem.Infrastructure`.
2. **Automated Verification:**
   - Enforced continuously by `PosSystem.UnitTests/Architecture/ModularArchitectureTests.cs` (8 tests passing).
   - Zero architecture violations detected.
