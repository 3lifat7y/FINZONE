# MONO – Phase 07 Pre-Implementation Audit
# Document 01: Existing System Baseline Architecture

**Document ID:** MONO-P07-AUDIT-01  
**Audit Date:** 2026-11-22  
**Target Solution:** `d:\Projects\Finzone\Backend\MONO.sln` & `d:\Projects\Finzone\Frontend`  
**Classification:** Complete Solution Baseline  

---

## 1. Backend Architecture (.NET 10 LTS)

The backend is built as a Clean Architecture Modular Monolith targeting `.NET 10 LTS` (`net10.0`), utilizing ASP.NET Core Web API, Entity Framework Core 10, MediatR CQRS pattern, and FluentValidation.

```
Backend/
├── src/
│   ├── PosSystem.Domain/         # Enterprise Entities, Enums, Exceptions, Invariants
│   ├── PosSystem.Application/    # CQRS Commands, Queries, Validators, DTOs, Interfaces
│   ├── PosSystem.Infrastructure/ # EF Core, Persistence, Identity, Crypto, External Services
│   └── PosSystem.Api/            # REST Controllers, Middlewares, Filters, Startup
└── tests/
    ├── PosSystem.UnitTests/        # 431 Unit Tests (Passing 100%)
    ├── PosSystem.IntegrationTests/ # WebApplicationFactory in-memory API tests
    └── PosSystem.SqlServerTests/   # Dedicated SQL Server isolation & concurrency tests
```

### Key Technical Attributes
- **Target Framework:** `net10.0` defined in [Directory.Build.props](file:///d:/Projects/Finzone/Backend/Directory.Build.props#L1-L15).
- **Mediator Pipeline:** Centralized validation behavior executing FluentValidation validators before handler invocation.
- **Data Access:** Entity Framework Core 10.0.14 against Microsoft SQL Server with global query filters.
- **Audit Logging:** Auditable entities automatically track `CreatedAtUtc`, `CreatedByUserId`, `LastModifiedAtUtc`, `LastModifiedByUserId`.
- **Soft Deletion:** Supported across master entities (`IsDeleted`, `DeletedAtUtc`, `DeletedByUserId`).

---

## 2. Frontend Architecture (Angular 19.2)

The client application is an Angular 19.2 Single Page Application (SPA) utilizing modern features:
- **Standalone Components:** 100% standalone components across all routes without `NgModule` declarations.
- **Reactive Signals:** Extensive adoption of `signal()`, `computed()`, and `effect()` for local UI state alongside RxJS for HTTP streams.
- **Change Detection:** 87% of components (60 of 69) explicitly configure `ChangeDetectionStrategy.OnPush`.
- **Styling Architecture:** Tailwind CSS v4 (`@tailwindcss/postcss`) coupled with component-scoped styles and global `styles.scss`.
- **Icons:** Standardized on `@lucide/angular` (version 1.69.0).
- **Barcode & Scanning:** Integrates `@zxing/browser` (v0.2.1) for web-camera scanning alongside raw hardware barcode keyboard wedge listeners.

---

## 3. Database Architecture & EF Core Models

The solution utilizes a **Shared Database / Shared Schema** multi-tenancy model with tenant discriminator columns (`TenantId`) and Entity Framework Core Global Query Filters.

### Summary Metrics
- **Physical Tables:** 41 relational tables in `FINZONEDb` (verified via `INFORMATION_SCHEMA.TABLES`).
- **Applied Migrations:** 24 migrations recorded in `__EFMigrationsHistory` (from `20261105011556_InitialIdentityAndSettings` through `20261121223218_AddPhase06RegistrationAndOnboarding`).
- **Core Entities Matrix:**

| Entity | Primary Key | Tenant Scoped | Global Query Filter | File Reference |
| :--- | :---: | :---: | :---: | :--- |
| `Tenant` | `Guid` | Self (Root) | No | [Tenant.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/Tenant.cs) |
| `TenantMembership` | `Guid` | Yes (`TenantId`) | Yes | [TenantMembership.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/TenantMembership.cs) |
| `AppUser` | `int` | Platform User | No | [AppUser.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/AppUser.cs) |
| `UserSectionPermission`| `int` | No (User Scoped)| No | [UserSectionPermission.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/UserSectionPermission.cs) |
| `TerminalSession` | `Guid` | Yes (`TenantId`) | Yes | [TerminalSession.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/TerminalSession.cs) |
| `Industry` | `string` | Platform Master | No | [Industry.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/Industry.cs) |
| `BusinessSubtype` | `string` | Platform Master | No | [BusinessSubtype.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/BusinessSubtype.cs) |
| `TenantIndustryProfile`| `Guid` | Yes (`TenantId`) | Yes | [TenantIndustryProfile.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/TenantIndustryProfile.cs) |
| `Product` | `int` | Yes (`TenantId`) | Yes | [Product.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/Product.cs) |
| `InventoryItem` | `int` | Yes (`TenantId`) | Yes | [InventoryItem.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/InventoryItem.cs) |
| `SalesInvoice` | `int` | Yes (`TenantId`) | Yes | [SalesInvoice.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/SalesInvoice.cs) |
| `SalesInvoiceItem` | `int` | Yes (via Invoice) | Relational | [SalesInvoiceItem.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/SalesInvoiceItem.cs) |
| `SalePayment` | `int` | Yes (via Invoice) | Relational | [SalePayment.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/SalePayment.cs) |
| `Customer` | `int` | Yes (`TenantId`) | Yes | [Customer.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/Customer.cs) |

---

## 4. Existing API Endpoint Inventory

The API layer is exposed through 20 controllers inheriting from [ApiControllerBase.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Api/Controllers/ApiControllerBase.cs#L1-L16) under the uniform route prefix `/api/v1/[controller]`:

| Controller | Route | Method | Endpoint Purpose | Authorization Policy / Guard |
| :--- | :--- | :---: | :--- | :--- |
| `DashboardController` | `/api/v1/dashboard/daily-summary` | `GET` | Cairo daily sales & tender metrics | `[Authorize(Policy = "Section.Dashboard")]` |
| `PosController` | `/api/v1/pos/industry-profile` | `GET` | Store industry & capabilities profile | `[Authorize(Policy = "Section.Sales")]` |
| `PosController` | `/api/v1/pos/drafts` | `GET` | List active open drafts for cashier | `[Authorize(Policy = "Section.Sales")]` |
| `PosController` | `/api/v1/pos/drafts` | `POST` | Create a new sales draft | `[Authorize(Policy = "Section.Sales")]` |
| `PosController` | `/api/v1/pos/drafts/{id}` | `GET` | Retrieve draft by ID | `[Authorize(Policy = "Section.Sales")]` |
| `PosController` | `/api/v1/pos/drafts/{id}` | `PUT` | Update draft items/customer | `[Authorize(Policy = "Section.Sales")]` |
| `PosController` | `/api/v1/pos/drafts/{id}` | `DELETE` | Discard/delete draft | `[Authorize(Policy = "Section.Sales")]` |
| `PosController` | `/api/v1/pos/drafts/{id}/complete` | `POST` | Finalize checkout & deduct inventory | `[Authorize(Policy = "Section.Sales")]` |
| `PosController` | `/api/v1/pos/invoices/{id}/payments` | `POST` | Add subsequent payment tender | `[Authorize(Policy = "Section.Sales")]` |
| `PosController` | `/api/v1/pos/invoices/{id}/receipt` | `GET` | Decision 07 simple sales receipt (9 fields)| `[Authorize(Policy = "Section.Sales")]` |
| `PosController` | `/api/v1/pos/invoices/today` | `GET` | List today's completed invoices (Cairo)| `[Authorize(Policy = "Section.Sales")]` |
| `SalesController` | `/api/v1/sales` | `GET` | Filtered sales list with profits | `[Authorize(Policy = "Section.Sales")]` |
| `SalesController` | `/api/v1/sales/{id}` | `GET` | Sales invoice details with line items | `[Authorize(Policy = "Section.Sales")]` |
| `SalesController` | `/api/v1/sales/report` | `GET` | Printable sales & profit report | `[Authorize(Policy = "Section.Sales")]` |
| `ProductsController` | `/api/v1/products` | `GET` | Master catalog search & list | `[Authorize(Policy = "Lookup.Products")]` |
| `ProductsController` | `/api/v1/products/{id}` | `GET` | Single product details | `[Authorize(Policy = "Lookup.Products")]` |
| `ProductsController` | `/api/v1/products` | `POST` | Create product | `[Authorize(Policy = "Section.Products")]` |
| `ProductsController` | `/api/v1/products/{id}` | `PUT` | Update product details | `[Authorize(Policy = "Section.Products")]` |
| `ProductsController` | `/api/v1/products/{id}` | `DELETE` | Soft-delete product | `[Authorize(Policy = "Section.Products")]` |
| `InventoryController`| `/api/v1/inventory` | `GET` | Physical stock levels list | `[Authorize(Policy = "Section.Inventory")]` |
| `AuthController` | `/api/v1/auth/login` | `POST` | Phone + password login | `[AllowAnonymous]` (Rate Limited) |
| `AuthController` | `/api/v1/auth/switch-store` | `POST` | Switch active tenant membership | `[Authorize]` |
| `AuthController` | `/api/v1/auth/unlock-terminal` | `POST` | Unlock terminal via personal PIN | `[Authorize]` |
| `AuthController` | `/api/v1/auth/lock-terminal` | `POST` | Lock terminal session | `[Authorize]` |
| `AuthController` | `/api/v1/auth/enroll-pin` | `POST` | Enroll personal PIN | `[Authorize]` |
| `AuthController` | `/api/v1/auth/change-pin` | `POST` | Change personal PIN with verification | `[Authorize]` |
| `OnboardingController`| `/api/v1/onboarding/industries` | `GET` | Dynamic industry & activity catalog | `[AllowAnonymous]` |
| `OnboardingController`| `/api/v1/onboarding/register` | `POST` | Atomic 7-step merchant provisioning | `[AllowAnonymous]` / Authenticated |

---

## 5. Authentication, Tenant Resolution & Session Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Cashier
    participant SPA as Angular Frontend
    participant TRM as TenantResolutionMiddleware
    participant Auth as AuthController / MediatR
    participant DB as SQL Server (FINZONEDb)

    Cashier->>SPA: Enters Egyptian Phone & Password
    SPA->>Auth: POST /api/v1/auth/login
    Auth->>DB: Verify AppUser & Active TenantMembership
    Auth->>DB: Create TerminalSession (Status: Active)
    Auth-->>SPA: JWT (tenant_id, membership_id, session_id, section claims)
    SPA->>SPA: Store token in TokenStorageService & navigate to /dashboard

    Note over SPA,DB: Terminal Inactivity Lock (AutoLockTimeout)
    SPA->>Auth: POST /api/v1/auth/lock-terminal (SessionId)
    Auth->>DB: TerminalSession.Lock()

    Note over SPA,DB: Cashier PIN Unlock
    Cashier->>SPA: Enters 4-6 Digit Personal PIN
    SPA->>Auth: POST /api/v1/auth/unlock-terminal (SessionId, PIN)
    Auth->>Auth: PersonalPinService.VerifyPin (PBKDF2-SHA512 + Pepper)
    Auth->>DB: TerminalSession.Unlock()
    Auth-->>SPA: 204 NoContent
    SPA->>SPA: Restore /dashboard (or accessible section)
```

### Key Security Invariants:
1. **Tenant Header Fencing:** `TenantResolutionMiddleware` checks incoming `X-Tenant-ID` against the JWT `tenant_id` claim. Any discrepancy triggers `403 Forbidden` (`TENANT_SPOOFING_REJECTED`).
2. **PIN Cryptography:** Enforced by [PersonalPinService.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Services/PersonalPinService.cs#L10-L100) via `PBKDF2-HMAC-SHA512` with 220,000 iterations, cryptographic salt (32 bytes), and environment-managed pepper. Rejects sequences, repeating digits, and patterns.
3. **Session Fencing:** If a terminal session is locked, non-auth API requests are rejected by `TerminalSessionMiddleware`.

---

## 6. Comprehensive Feature Status Inventory

| System Domain | Feature / Capability | Existing Status | Supporting Evidence & File References |
| :--- | :--- | :---: | :--- |
| **Authentication** | Phone & Password Login | **Complete** | [AuthController.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Api/Controllers/AuthController.cs#L28-L50), [system-pin-login.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/auth/system-pin-login.component.ts) |
| **Authentication** | Personal PIN Unlock (4-6 digits)| **Complete** | [PersonalPinService.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Services/PersonalPinService.cs), [terminal-lock-modal.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/pos/terminal-lock-modal.component.ts) |
| **Authentication** | Multi-Store Switching | **Complete** | [SwitchActiveStoreCommand.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Auth/Commands/SwitchActiveStore/SwitchActiveStoreCommand.cs), [store-switcher.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/layout/topbar/store-switcher.component.ts) |
| **Authentication** | Post-Onboarding PIN Change | **Complete** | [ChangePersonalPinCommand.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Auth/Commands/ChangePersonalPin/ChangePersonalPinCommand.cs), [user-profile-edit.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/settings/user-profile-edit.component.ts) |
| **Authorization** | Coarse Section Permissions | **Complete** | [section.guard.ts](file:///d:/Projects/Finzone/Frontend/src/app/core/guards/section.guard.ts), [DependencyInjection.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/DependencyInjection.cs#L241-L251) |
| **Authorization** | Sales Visibility Scope (All/Own) | **BLOCKED (DB)**| C# code complete in [SalesVisibilityService.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Services/SalesVisibilityService.cs); **Blocked by missing SQL column `SalesVisibilityScope` on `TenantMemberships` table**. |
| **Onboarding** | 7-Step Registration Wizard | **Complete** | [OnboardingWizardComponent.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/onboarding/onboarding-wizard.component.ts), [TenantProvisioningService.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Services/TenantProvisioningService.cs) |
| **Onboarding** | Dynamic Industry Catalog API | **Complete** | [OnboardingController.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Api/Controllers/OnboardingController.cs#L24-L33), [ApplicationDbContextInitializer.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Persistence/ApplicationDbContextInitializer.cs#L483-L715) |
| **Dashboard** | Daily Cairo Summary Cards | **Complete** | [DashboardController.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Api/Controllers/DashboardController.cs), [dashboard-overview.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/dashboard/dashboard-overview.component.ts#L161-L260) |
| **Dashboard** | Cairo Bounded Sales Feed | **Complete** | [GetTodayInvoicesQuery.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Pos/Queries/GetTodayInvoices/GetTodayInvoicesQuery.cs), [dashboard-overview.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/dashboard/dashboard-overview.component.ts#L264-L400) |
| **Dashboard** | Profit Statistics & Margins | **Missing** | Not returned by `GetDailySummaryQuery.cs`; no profit cards in `dashboard-overview.component.ts`. |
| **Dashboard** | Store & Cashier Header Context | **Missing** | Header displays only generic title; lacks active store details and cashier name. |
| **Dashboard** | Low Stock Aggregation API | **Defective** | Frontend loads full inventory via `GET /api/v1/inventory` and filters client-side (`item.availableQuantity <= 5`). [dashboard.service.ts](file:///d:/Projects/Finzone/Frontend/src/app/core/services/dashboard.service.ts#L114-L126). |
| **POS Core** | Draft Invoices Lifecycle | **Complete** | [PosController.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Api/Controllers/PosController.cs#L39-L98), [SaveSalesDraftCommand.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Pos/Commands/SaveSalesDraft/SaveSalesDraftCommand.cs) |
| **POS Core** | Checkout & Stock Deduction | **Complete** | [CompleteSaleCommand.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Pos/Commands/CompleteSale/CompleteSaleCommand.cs), [InventoryService.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Services/InventoryService.cs#L59-L96) |
| **POS Core** | Negative Stock Acceptance | **Complete** | Verified in [InventoryService.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Services/InventoryService.cs#L81-L93) and [SalesInvoice.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/SalesInvoice.cs). |
| **POS Core** | Customer Credit Adjustment | **Complete** | [CompleteSaleCommand.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Pos/Commands/CompleteSale/CompleteSaleCommand.cs#L124-L130). |
| **POS Core** | 80mm Thermal Receipt Printing | **Complete (Protected)** | [PrintManagerService.ts](file:///d:/Projects/Finzone/Frontend/src/app/core/services/print-manager.service.ts), [simple-receipt-modal.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/pos/simple-receipt-modal.component.ts) |
| **Industry POS**| Store Profile Loading | **Complete** | [GetStoreIndustryProfileQuery.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Pos/Queries/GetStoreIndustryProfile/GetStoreIndustryProfileQuery.cs), [pos-cashier-register.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/pos/pos-cashier-register.component.ts#L81-L87) |
| **Industry POS**| Industry Badge & Capability Pills | **Complete** | [pos-cashier-register.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/pos/pos-cashier-register.component.ts#L276-L286). |
| **Industry POS**| Decimal Weight Quantity (`0.75kg`)| **Blocked (Domain/DB)**| Blocked: `SalesInvoiceItem.QuantitySold` is `int` in [SalesInvoiceItem.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/SalesInvoiceItem.cs#L16). |
| **Industry POS**| Weight Barcode Scale Integration | **Missing** | No barcode parser for weight barcodes (prefixes 99/20). |
| **Industry POS**| Apparel Size/Color Matrix | **Missing** | No product variants in database or POS line item entry. |
| **Industry POS**| Pharmacy Expiry/Batch Tracking | **Missing** | No expiry/batch fields in `SalesInvoiceItem` or checkout payload. |
| **Industry POS**| Restaurant Kitchen / Table Mode | **Missing** | No kitchen ticket dispatch or table selection in POS. |
