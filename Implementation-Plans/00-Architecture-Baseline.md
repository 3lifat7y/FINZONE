# 00 — Architecture Baseline & Target SaaS/Desktop Gap Analysis

**Document:** `00-Architecture-Baseline.md`  
**Location:** `Implementation-Plans/00-Architecture-Baseline.md`  
**Status:** Official Architectural Baseline & Gap Analysis  
**Project:** Finzone Multi-Tenant POS SaaS Platform  
**Date:** November 20, 2026  
**Auditor:** Senior Solution & Enterprise Architect  

---

## 1. Current Architecture Baseline

The existing Finzone codebase is architected as an enterprise-grade **Single-Store POS & Inventory System** structured under the **Clean Architecture (Onion Architecture)** pattern.

### 1.1 Current Architecture Diagram
```mermaid
graph TD
    subgraph Client["Frontend Client (Angular 19 SPA)"]
        UI["Standalone Components (Signals + Cairo Font)"]
        Store["Client State & Token Storage"]
        PrintService["Native PrintManagerService (window.print)"]
        Http["HttpClient + Auth/Error Interceptors"]
    end

    subgraph API["Presentation Layer (PosSystem.Api)"]
        Controllers["15 REST Controllers (api/v1/*)"]
        Middleware["Serilog + GlobalExceptionHandler + RateLimiting"]
    end

    subgraph AppLayer["Application Layer (PosSystem.Application)"]
        MediatR["MediatR 14 CQRS Handlers"]
        FluentVal["FluentValidation 12 Pipeline"]
        DTOs["Request / Response DTOs"]
    end

    subgraph DomLayer["Domain Layer (PosSystem.Domain)"]
        Entities["Domain Entities & Aggregates"]
        Rules["Domain Business Invariants"]
    end

    subgraph InfraLayer["Infrastructure Layer (PosSystem.Infrastructure)"]
        EF["ApplicationDbContext (EF Core 10)"]
        Services["InventoryService, BarcodeService, JwtTokenService"]
    end

    subgraph DB["Database"]
        SqlServer[("Microsoft SQL Server (Single-Tenant Schema)")]
    end

    UI --> Http
    Http --> Controllers
    Controllers --> MediatR
    MediatR --> DomLayer
    MediatR --> InfraLayer
    InfraLayer --> DomLayer
    InfraLayer --> SqlServer
```

### 1.2 Architectural Strengths of the Baseline
1. **Strict Layer Decoupling:** Domain contains zero third-party dependencies; Application communicates exclusively via interfaces; Infrastructure encapsulates persistence details.
2. **CQRS with MediatR:** Clean separation of commands and queries with automated validation pipelines.
3. **Optimized POS Transactions:** Concurrency-safe atomic inventory deductions (`UPDATE ... WHERE ProductId = ...`) and continuous 100001 barcode sequences.
4. **Native Browser Printing:** Clean elimination of QZ Tray in favor of a centralized Angular `PrintManagerService` utilizing standard browser/Windows print dialogs and print-isolated CSS.
5. **Robust Test Harness:** 1,108 automated tests providing a 100% passing verification net for all POS operations.

---

## 2. Target SaaS & Windows Desktop Architecture

The approved commercial target architecture transforms Finzone from a single-store application into a multi-tenant commercial cloud SaaS platform with an offline-capable Windows Desktop application.

```mermaid
graph TD
    subgraph Client_Layer["Dual Client Experiences (Shared Angular POS Core)"]
        BrowserClient["Web Browser Client (Angular 19 - Cloud Online Only)"]
        
        subgraph Desktop_App["Windows Desktop Host (WPF + WebView2)"]
            DesktopUI["Angular 19 POS UI (Shared Codebase)"]
            LocalRuntime["Local .NET 10 Runtime (127.0.0.1 In-Process)"]
            LocalSqlite[("Local SQLite Database (WAL Durable Offline Storage)")]
            SyncWorker["Background Synchronization Worker"]
            
            DesktopUI --> LocalRuntime
            LocalRuntime --> LocalSqlite
            LocalRuntime --> SyncWorker
        end
    end

    subgraph SaaS_Host[".NET 10 ASP.NET Core Modular Monolith (Finzone Cloud)"]
        TenancyMod["Tenancy Module (5-Layer Isolation Defense)"]
        IdentityMod["Identity & Access (Phone/Pass + Mandatory PIN)"]
        SubMod["Subscription & Entitlements Engine"]
        PosCore["Shared POS Core (Sales, Inventory, Purchases, Barcodes)"]
        IndExt["Hybrid Industry Extensions (Profiles & Workflows)"]
        AiMod[".NET AI Module Orchestrator (Provider-Agnostic)"]
        SyncApi["Cloud Synchronization Engine (Idempotent Batch APIs)"]
    end
    
    CloudDb[("Microsoft SQL Server (Shared DB + Shared Schema + TenantId)")]
    ExternalAi["External AI Service (Stateless OCR & Predictive Forecasting)"]

    BrowserClient --> SaaS_Host
    SyncWorker -- "Resilient HTTPS (OperationId UUID)" --> SyncApi
    SaaS_Host --> CloudDb
    AiMod -- "Versioned HTTPS + API Key / Secret" --> ExternalAi
```

---

## 3. Comprehensive Architectural Gap Analysis

The following matrix compares the existing codebase baseline against the target architecture, detailing what exists today, what will be preserved, and the required implementation phases:

| Architecture Domain | Current Baseline Implementation | Approved Target Architecture | Gap & Roadmap Phase |
|---|---|---|---|
| **Multi-Tenancy** | Single-tenant database schema; zero `TenantId` columns; single store assumption. | Shared Database + Shared Schema partitioned by non-nullable `TenantId` with 5-layer isolation defense (ADR-002). | **Major Gap:** Add `TenantId` across all entities, implement `ITenantContext`, Global Query Filters, and `TenantSaveChangesInterceptor`. *(Phases 02 & 03)* |
| **Monolith vs Modules** | Clean Architecture solution with single `Application` and `Infrastructure` layers. | Modular Monolith with explicit module boundaries and inter-module contracts (ADR-001). | **Refactoring Gap:** Define public module contracts and boundaries without disrupting existing POS core. *(Phase 01)* |
| **Identity & Authentication** | Single `AppUser` table; shared singleton PIN in `SystemAuthSetting`. | Multi-store memberships (`TenantMembership`); Phone + Password primary login; Mandatory Individual Personal PIN (`PinHash NOT NULL` per ADR-005). | **Major Gap:** Implement `TenantMembership`, individual PIN hashing, and session unlock token. *(Phase 04)* |
| **Subscriptions & Entitlements** | No subscription concepts; all system features unconditionally accessible. | Tiered plans (`Starter`, `Pro`, `Enterprise`) seeded as Draft/Inactive (ADR-006); 5-step capability validation pipeline; usage quotas. | **Major Gap:** Implement subscription engine, entitlement middleware, and atomic usage tracking. *(Phase 05)* |
| **Store Provisioning** | Manual database seeding via `ApplicationDbContextInitializer`. | 20-step transactional merchant self-registration wizard with rollback safety. | **Major Gap:** Build registration engine and store onboarding workflows. *(Phase 06)* |
| **Dynamic Theming** | Pinned Younes store branding; static CSS colors. | Runtime dynamic CSS theming (`--primary-color`), store logos, and currency symbols (ADR-016). | **Enhancement Gap:** Inject tenant branding tokens from backend settings. *(Phase 07)* |
| **Industry Extensions** | Catalog tuned for Perfumes / Beauty retail. | 5-layer Hybrid POS Architecture (Shared Core + Industry Extensions) supporting 9 industry profiles (ADR-014). | **Major Gap:** Implement product profile attributes, variants, and industry workflows. *(Phase 08)* |
| **AI Capabilities** | Local Python scripts in `.venv` folder; no .NET integration. | External AI Service consumption model (.NET owns auth, quotas, file sanitization, persistence; external provider executes OCR/forecasting per ADR-007 & ADR-019). | **Major Gap:** Build provider-agnostic .NET AI orchestrator, Polly client, human verification review UI. *(Phases 09 & 10)* |
| **SuperAdmin Portal** | Admin role inside store; no platform-wide management. | SuperAdmin back-office for tenant lifecycle, subscription management, and system telemetry. | **Major Gap:** Build platform administration portal and cross-tenant auditing. *(Phase 11)* |
| **Windows Desktop Host** | Web-only Angular SPA. | WPF desktop host embedding Microsoft Edge WebView2, running local .NET 10 in-process runtime (ADR-020). | **Major Gap:** Create WPF shell and local hosting bootstrap. *(Phase 13)* |
| **Offline Persistence** | Online HTTP requests; in-browser localStorage. | Embedded local SQLite database with Write-Ahead Logging (WAL) and transaction durability (ADR-021). | **Major Gap:** Implement local SQLite schema and projected catalog store. *(Phase 14)* |
| **Offline Returns** | Cloud online return processing only. | Full Offline Returns against past invoices with cached returnable projections (DEC-16). | **Major Gap:** Build offline return engine and reconciliation locks. *(Phase 14)* |
| **Cloud Synchronization** | Direct synchronous REST API calls. | Durable local `SyncQueue`, background sync worker, and server-side idempotent sync via `(TenantId, OperationId)` (ADR-022). | **Major Gap:** Implement `SyncQueue` and cloud batch synchronization endpoints. *(Phase 15)* |
| **Device Security** | No device registration or hardware binding. | Formal Device Registration (`DeviceId`), device token issuance, and Windows DPAPI local encryption (ADR-023). | **Major Gap:** Implement device registration and DPAPI key management. *(Phase 13 & 16)* |

---

## 4. Preservation Invariants (What Must NOT Change)

During the multi-tenant SaaS and Desktop evolutions, the following core implementations must be 100% preserved without regression:

1. **POS Checkout Core:** Existing checkout speed, cart calculations, line discounts, and payment split logic in `PosController` and `pos.service.ts`.
2. **Negative Inventory Allowance:** Completed sales must continue to deduct inventory and permit negative stock balances (ADR-009).
3. **Draft Non-Deduction:** Draft sales must never deduct inventory or record payments.
4. **Purchase Cancellation Guard:** Reversing purchase quantities must continue to reject cancellations that would drive stock negative (ADR-010).
5. **Frozen Historical Cost:** `SalesInvoiceItem.UnitPurchaseCost` must remain frozen at the time of sale (ADR-012).
6. **Code 128 Sequential Barcodes:** Internal barcode generation must continue starting at 100001 with atomic sequence increments and permanent reservation (ADR-008).
7. **Native Browser Printing:** The newly migrated `PrintManagerService` and print CSS must remain the universal printing engine; zero local daemon (QZ Tray) re-introduction.

---

## 5. Architectural Conclusion

The current codebase is in an ideal architectural condition for beginning the SaaS transformation. The layer separation in .NET 10 is clean, and the Angular 19 frontend is modular and responsive.

**Phase 00 strictly establishes this baseline. Zero Phase 01 refactoring or schema modifications have been performed.**

---

## 6. Retrospective Frontend Implementation & UI/UX Alignment

### 6.1 Baseline Scope & Requirements
Phase 00 established the architectural baseline, design tokens, and core styling foundations. Under the retrospective audit, all legacy color assumptions (dark plum, muted purple, metallic gold) were completely excised and modernized in full compliance with `Global-Frontend-UI-UX-Design-System.md`.

### 6.2 Actual Components & Files Modernized
1. **Design Tokens & System Theme (`Frontend/src/assets/styles/tokens.scss`):**
   - Implemented 3-layer canvas tokens: Outer Sage Green Canvas (`#AAB8AF` / `#0F1113`), Floating Off-White Canvas (`#F3F5F3` / `#1C1F23`), and Floating Charcoal Sidebar (`#17191C` / `#111315`).
   - Integrated Electric Lime (`#E9FF78`) as primary high-contrast accent, and Soft Mint (`#E9EFEB` / `#24272C`) as secondary surface.
   - Defined 28px container/modal radius (`rounded-[28px]`), 24px card radius (`rounded-[24px]`), and full-pill geometry (`rounded-full`) across interactive elements.
   - Preserved backward-compatible CSS custom variable aliases to safeguard existing unit tests and legacy classes.
2. **Tailwind v4 Theme Engine (`Frontend/src/tailwind.css`):**
   - Configured `@theme` directives mapping design tokens to CSS custom variables.
3. **Application Shell (`Frontend/src/app/layout/shell/app-shell.component.ts`):**
   - Structured 3-layer architecture: Viewport outer sage canvas, floating off-white application container with 28px border radius, and inset floating charcoal sidebar.
   - Configured desktop sidebar to default to collapsed state (`w-16` / 64px width).
   - Modernized offline and PWA update banners with Electric Lime / Charcoal high-contrast styling.

### 6.3 Test & Verification Evidence
- Angular Production Build: Completed cleanly (`ng build` in 9.52s, zero errors).
- Karma Test Suite: Executed 693 of 693 unit tests with 100% success rate (`TOTAL: 693 SUCCESS` in ChromeHeadless).
- Unimplemented Requirements: None. All Phase 00 baseline and UI tokens fully realized.
