# Multi-Tenant POS SaaS Platform — Master Roadmap & Implementation Index

**Document:** `Master-Index.md`  
**Location:** `Implementation-Plans/Master-Index.md`  
**Status:** Approved Master Index & Roadmap Architecture  
**Scope:** Phase 00 through Phase 16  
**Project:** Finzone Multi-Tenant POS SaaS Platform  

---

## 1. Executive Architecture Summary

The **Multi-Tenant POS SaaS Platform (Finzone)** transforms an established, highly optimized single-store point of sale application into an enterprise-grade, multi-store commercial cloud SaaS platform. The system supports diverse retail and service industries through an innovative **Hybrid POS Architecture**, preserving 100% of the proven retail cashier workflows and operational business invariants while isolating tenant data, enforcing subscription quotas, and enabling secure AI-powered document processing.

Finzone supports two official client experiences sharing a single unified POS frontend:
1. **Web Application:** The existing Angular 19 application running in standard web browsers, connecting directly to the central Finzone Cloud API (.NET 10 + SQL Server) for stores with stable internet.
2. **Windows Desktop Application:** A downloadable Windows desktop application (WPF + Microsoft Edge WebView2 + embedded local .NET 10 runtime + SQLite) delivering full offline checkout resilience, local product image caching, local ESC/POS thermal printing, and background idempotent synchronization (`OperationId`) when connectivity returns.

```mermaid
graph TD
    subgraph Client_Experiences["Dual Client Delivery Layers (Shared Angular POS Core)"]
        WebBrowser["Web Client (Angular 19 in Browser - Online Only)"]
        
        subgraph Desktop_Terminal["Windows Desktop Terminal (WPF + WebView2)"]
            DesktopUI["Angular 19 POS UI (Embedded WebView2)"]
            LocalRuntime["Local .NET 10 Runtime (127.0.0.1 In-Process)"]
            LocalSqlite[("Local SQLite Database (WAL Durable Offline Storage)")]
            SyncWorker["Background Synchronization Worker"]
            
            DesktopUI --> LocalRuntime
            LocalRuntime --> LocalSqlite
            LocalRuntime --> SyncWorker
        end
    end

    subgraph SaaS_Host[".NET 10 ASP.NET Core Modular Monolith"]
        TenancyMod["Tenancy Module (5-Layer Isolation Defense)"]
        IdentityMod["Identity & Access (Phone/Pass + Mandatory PIN)"]
        SubMod["Subscription & Entitlements Engine"]
        PosCore["Shared POS Core (Sales, Inv, Purchases, Barcodes)"]
        IndExt["Hybrid Industry Extensions (Profiles & Workflows)"]
        AiMod[".NET AI Module Orchestrator"]
        SyncApi["Cloud Synchronization Engine (Idempotent Batch APIs)"]
    end
    
    Database[("Microsoft SQL Server (Shared DB + Shared Schema + TenantId)")]
    AiWorker["External AI Service (Third-Party Provider - Stateless OCR & Forecasting)"]

    WebBrowser --> SaaS_Host
    SyncWorker -- "Resilient HTTPS Sync (OperationId UUID)" --> SyncApi
    SaaS_Host --> Database
    AiMod -- "HTTPS + API Key / Secret (Zero DB Access)" --> AiWorker
```

### 1.1 Core Immutable Architectural Decisions
1. **Modular Monolith:** Single unified deployment pipeline in .NET 10; microservices complexity explicitly rejected.
2. **Multi-Tenancy:** Shared Database + Shared Schema partitioned strictly by non-nullable `TenantId` with 5-layer isolation defense.
3. **Mandatory Personal PIN:** Every `TenantMembership` must have an individual personal PIN (`PinHash NOT NULL`) used exclusively for fast terminal session unlock. Standalone PIN login is rejected; `AllowPinUnlock` configuration is permanently excised.
4. **Universal Subscriptions:** All initial plans (`Starter`, `Pro`, `Enterprise`) seeded as Draft/Inactive (`IsActive = false`) pending commercial owner sign-off.
5. **External AI Service Consumption Model:** Finzone consumes an external AI service for OCR and predictive forecasting, and does not develop, host, or execute AI models internally. .NET owns authentication, tenant isolation, entitlements, quotas, file sanitization, persistence, and user interfaces. The external service has zero direct SQL Server access and connects via versioned, provider-agnostic API contracts.
6. **100% POS Business Logic Preservation:** Mandatory invariants (negative stock sales, draft non-deduction, purchase cancellation stock guards, historical cost freezing, customer credit balance integration per revised ADR-011, 100001 barcode sequences) certified via complete regression suites.
7. **Hybrid Web + Windows Desktop Architecture (ADR-020):** Single POS codebase. Desktop hosts the existing Angular POS UI via WebView2, backed by an embedded local .NET 10 runtime and SQLite, providing full offline sales without duplicating POS business logic.
8. **Local SQLite Persistence & Durability (ADR-021):** SQLite with WAL mode on desktop terminals ensures zero sales or returns lost during unexpected power loss or crashes.
9. **Durable SyncQueue & At-Least-Once Cloud Sync with Server-Side Idempotent Processing (ADR-022):** Offline sales and returns queued with stable `OperationId` GUIDs; Cloud processes idempotently via `TenantProcessedOperations` table to eliminate duplicate records during network retries.
10. **Device Registration & DPAPI Protection (ADR-023):** Physical desktop terminals registered with unique `DeviceId` and secured via Windows DPAPI.

---

## 2. Complete Document Catalog (Phase 00 – Phase 16)

Every document in this directory is a complete, self-contained implementation plan adhering strictly to the standard required by the project specifications:

| # | Plan File | Focus Area | Database State | Phase Status |
|:---:|:---|:---|:---:|:---:|
| **00** | [00-Repository-Audit-Report.md](file:///d:/Projects/Finzone/Implementation-Plans/00-Repository-Audit-Report.md)<br>[00-Architecture-Baseline.md](file:///d:/Projects/Finzone/Implementation-Plans/00-Architecture-Baseline.md)<br>[00-Frontend-Backend-Compatibility.md](file:///d:/Projects/Finzone/Implementation-Plans/00-Frontend-Backend-Compatibility.md)<br>[00-POS-Business-Rules-Compliance.md](file:///d:/Projects/Finzone/Implementation-Plans/00-POS-Business-Rules-Compliance.md)<br>[00-Technical-Verification-Report.md](file:///d:/Projects/Finzone/Implementation-Plans/00-Technical-Verification-Report.md)<br>[00-Phase-Closure-Report.md](file:///d:/Projects/Finzone/Implementation-Plans/00-Phase-Closure-Report.md) | Comprehensive audit of backend (.NET 10), frontend (Angular 19), 693 passing unit tests (100%), zero QZ Tray, native printing certified; **Global UI/UX Design System baseline, Outer Sage Canvas (`#AAB8AF`), Floating 28px Off-White Container (`#F3F5F3`), and Tailwind v4 theme implemented** | Read-only | Completed & Verified (Frontend UI/UX Aligned) |
| **01** | [01-Modular-Architecture-Foundation.md](file:///d:/Projects/Finzone/Implementation-Plans/01-Modular-Architecture-Foundation.md)<br>[Phase-01-Module-Ownership-Matrix.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-01-Module-Ownership-Matrix.md)<br>[Phase-01-Dependency-Matrix.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-01-Dependency-Matrix.md)<br>[Phase-01-Modular-Architecture-Report.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-01-Modular-Architecture-Report.md)<br>[Phase-01-Frontend-Architecture-Mapping.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-01-Frontend-Architecture-Mapping.md)<br>[Phase-01-Architecture-Tests-Report.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-01-Architecture-Tests-Report.md)<br>[Phase-01-Closure-Report.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-01-Closure-Report.md) | 6 capability modules mapped, Clean Architecture verified; **Global UI/UX Shared Component Primitives modernized (Button, Badge, Card, Modal, Input, DataTable, Drawer, EmptyState, LoadingSpinner, ConfirmationDialog, InputDialog, ProductSearch)** | No DB Changes | Completed & Verified (Frontend UI/UX Aligned) |
| **02** | [02-Multi-Tenancy-Core-Foundation.md](file:///d:/Projects/Finzone/Implementation-Plans/02-Multi-Tenancy-Core-Foundation.md)<br>[Phase-02-Pre-Implementation-Audit.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-02-Pre-Implementation-Audit.md)<br>[Phase-02-Tenant-Architecture-Report.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-02-Tenant-Architecture-Report.md)<br>[Phase-02-Tenant-Resolution-Flow.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-02-Tenant-Resolution-Flow.md)<br>[Phase-02-Tenant-Isolation-Matrix.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-02-Tenant-Isolation-Matrix.md)<br>[Phase-02-Raw-SQL-Isolation-Audit.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-02-Raw-SQL-Isolation-Audit.md)<br>[Phase-02-Storage-Cache-Isolation.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-02-Storage-Cache-Isolation.md)<br>[Phase-02-Testing-Report.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-02-Testing-Report.md)<br>[Phase-02-Closure-Report.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-02-Closure-Report.md) | ITenantContext, Middleware, Anti-Spoofing, Interceptors, Storage/Cache; **StoreSwitcher component modernized with 44px pill geometry & floating surfaces** | Code Abstractions Only | Completed & Verified (Frontend UI/UX Aligned) |
| **03** | [03-Database-Migration-Tenant-Isolation.md](file:///d:/Projects/Finzone/Implementation-Plans/03-Database-Migration-Tenant-Isolation.md)<br>[Phase-03-Database-Tenant-Isolation-Implementation-Plan.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-03-Database-Tenant-Isolation-Implementation-Plan.md)<br>[Phase-03-Entity-Tenant-Classification.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-03-Entity-Tenant-Classification.md)<br>[Phase-03-Database-Schema-Changes.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-03-Database-Schema-Changes.md)<br>[Phase-03-EF-Core-Query-Filters.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-03-EF-Core-Query-Filters.md)<br>[Phase-03-Tenant-Relationship-Isolation.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-03-Tenant-Relationship-Isolation.md)<br>[Phase-03-Raw-SQL-Tenant-Safety.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-03-Raw-SQL-Tenant-Safety.md)<br>[Phase-03-Migration-and-Backfill-Strategy.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-03-Migration-and-Backfill-Strategy.md)<br>[Phase-03-Testing-and-Verification-Report.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-03-Testing-and-Verification-Report.md)<br>[Phase-03-Decision-Log.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-03-Decision-Log.md)<br>[Phase-03-Closure-Report.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-03-Closure-Report.md) | Physical TenantId migration, composite alternate keys & FKs, atomic counters, fail-closed EF Core query filters; **Backend/Database-Only Phase (zero frontend code required)** | Applied & Verified in Dev/Test | **CLOSED & ACCEPTED** |
| **04** | [04-Identity-Authorization.md](file:///d:/Projects/Finzone/Implementation-Plans/04-Identity-Authorization.md)<br>[Phase-04-Pre-Implementation-Audit.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-04-Pre-Implementation-Audit.md)<br>[Phase-04-Identity-Authorization-Implementation-Plan.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-04-Identity-Authorization-Implementation-Plan.md)<br>[Phase-04-Decision-Log.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-04-Decision-Log.md)<br>[Phase-04-Security-Architecture.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-04-Security-Architecture.md)<br>[Phase-04-Session-and-Token-Lifecycle.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-04-Session-and-Token-Lifecycle.md)<br>[Phase-04-Authorization-Matrix.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-04-Authorization-Matrix.md)<br>[Phase-04-Final-Implementation-Readiness-Report.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-04-Final-Implementation-Readiness-Report.md)<br>[Phase-04-Implementation-Completion-Report.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-04-Implementation-Completion-Report.md)<br>[Phase-04-Final-Audit-Report.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-04-Final-Audit-Report.md) | Centralized AppUser, TenantMembership, mandatory personal PIN, session locking/unlocking, 15m JWT + RTR; **SystemPinLogin, ChangeSystemPin, TerminalLockModal, Header (Cairo live clock with English digits), and Floating Charcoal Sidebar (collapsed 64px) modernized** | Schema & Auth Tables | **CLOSED & ACCEPTED** (Frontend UI/UX Aligned) |
| **05** | [05-Subscription-Entitlements.md](file:///d:/Projects/Finzone/Implementation-Plans/05-Subscription-Entitlements.md)<br>[Phase-05-Implementation-Plan.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-05-Implementation-Plan.md)<br>[Phase-05-Decision-Log.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-05-Decision-Log.md)<br>[Phase-05-Database-Design.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-05-Database-Design.md)<br>[Phase-05-API-Specification.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-05-API-Specification.md)<br>[Phase-05-Authorization-and-Entitlements-Matrix.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-05-Authorization-and-Entitlements-Matrix.md)<br>[Phase-05-Test-and-Acceptance-Plan.md](file:///d:/Projects/Finzone/Implementation-Plans/Phase-05-Test-and-Acceptance-Plan.md) | Draft commercial tiers, 5-step capability pipeline, atomic usage counters, manual payment workflows; **ManualPaymentModal (28px radius, pill tabs, Electric Lime CTA, WhatsApp integration), PricingCard, and UsageProgressBar modernized** | Billing, Quota & Manual Payment Schema (Planned) | Planned (Architecture Plan Ready — Frontend UI/UX Aligned) |
| **06** | [06-Registration-Onboarding.md](file:///d:/Projects/Finzone/Implementation-Plans/06-Registration-Onboarding.md) | **Full-Stack:** 7-step merchant registration wizard, transactional atomic provisioning, dynamic industry catalog, Phase 05 subscription trial, mandatory 6-digit personal PIN; adheres strictly to Global Frontend UI/UX Design System (`AppButton`, `AppInput`, `PricingCard`, pill tabs) | Store Provisioning | **Completed & Verified** (Full-Stack Delivered) |
| **07** | [07-Store-Branding-Settings.md](file:///d:/Projects/Finzone/Implementation-Plans/07-Store-Branding-Settings.md) | **Full-Stack:** Dynamic theming, custom thermal receipts, industry settings, logo upload, mandatory PIN enforcement; extends `ThemeService` while preserving Global UI/UX shell geometry | Branding Tables | Planned |
| **08** | [08-POS-Integration-Industry-Workflows.md](file:///d:/Projects/Finzone/Implementation-Plans/08-POS-Integration-Industry-Workflows.md) | **Full-Stack:** POS tenant integration, 10 POS rules certification, Beauty Retail variants, cashier keyboard ergonomics; reuses `AppShellComponent` with collapsed floating sidebar (64px) and variant modal | Industry Extension Tables | Planned |
| **09** | [09-AI-Infrastructure-Integration.md](file:///d:/Projects/Finzone/Implementation-Plans/09-AI-Infrastructure-Integration.md) | **Backend-Only:** AI Integration Infrastructure (.NET AI module, resilient external client, file security, quotas, handover contract); zero frontend code | AI Logging Tables | Planned |
| **10** | [10-AI-Features.md](file:///d:/Projects/Finzone/Implementation-Plans/10-AI-Features.md) | **Full-Stack:** AI Features Integration & Consumption (External OCR consumption, split-screen human review UI, external forecasting, stockout prediction badges); reuses `AppTable`, `AppBadge`, `HighlightCard` | AI Staging Tables | Planned |
| **11** | [11-Platform-Administration.md](file:///d:/Projects/Finzone/Implementation-Plans/11-Platform-Administration.md) | **Full-Stack:** SuperAdmin portal, tenant lifecycle, telemetry, plan manager; reuses universal `AppShellComponent` and `FloatingSidebarComponent` with Platform Navigation Dataset | Platform Audit Tables | Planned |
| **12** | [12-Production-Readiness-Certification.md](file:///d:/Projects/Finzone/Implementation-Plans/12-Production-Readiness-Certification.md) | **Full-Stack Certification:** Seven certification pillars, 100-cashier benchmark, backup drill, complete Playwright visual regression and WCAG AA/AAA accessibility certification | Production Hardening | Planned |
| **13** | [13-Desktop-Foundation.md](file:///d:/Projects/Finzone/Implementation-Plans/13-Desktop-Foundation.md) | **Full-Stack:** WPF Desktop Host, WebView2, 100% Angular POS UI reuse, local .NET runtime, DeviceId handshake, Windows DPAPI; online/offline header telemetry status banner | Local File Vault | Planned |
| **14** | [14-Offline-POS-Engine.md](file:///d:/Projects/Finzone/Implementation-Plans/14-Offline-POS-Engine.md) | **Full-Stack:** SQLite schema, full catalog sync, local image cache, offline sales & full offline returns (DEC-16), local inventory projections, ESC/POS printing; offline return modal & queue badge | Client SQLite Schema | Planned |
| **15** | [15-Cloud-Synchronization-Engine.md](file:///d:/Projects/Finzone/Implementation-Plans/15-Cloud-Synchronization-Engine.md) | **Full-Stack:** Durable SyncQueue, Cloud batch sync APIs, OperationId idempotency, at-least-once delivery, multi-device reconciliation; topbar sync status indicator and conflict review drawer | Cloud Idempotency Table | Planned |
| **16** | [16-Desktop-Distribution-Certification.md](file:///d:/Projects/Finzone/Implementation-Plans/16-Desktop-Distribution-Certification.md) | **Full-Stack Certification:** Production installer, background auto-update with persistent data preservation, Cloud Device Administration UI (`devices-management.component.ts`), 5-pillar desktop certification battery | Distribution Artifacts | Planned |

### Additional Master References & Cross-Phase Standards:
- [Consolidated-Frontend-Phase-Roadmap.md](file:///d:/Projects/Finzone/Implementation-Plans/Consolidated-Frontend-Phase-Roadmap.md) — **Master Consolidated Frontend Phase Roadmap & Design System Dependency Matrix:** Complete mapping of remaining phases (06–16), work packages, shared component reuse, and architectural harmonizations.
- [Global-Frontend-UI-UX-Design-System.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md) — **Permanent Cross-Phase Architectural Standard:** Centralized Global Frontend UI/UX Design System for the entire Finzone platform (SaaS Admin, Store Admin, POS Core, Desktop WebView2). Binding on all phases with frontend work.
  - Supporting Specifications:
    - [Global-Frontend-Design-Tokens.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Design-Tokens.md) — Centralized Design Tokens (Color, Typography, Spacing, Radius, Shadows).
    - [Global-Frontend-Layout-and-Navigation.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Layout-and-Navigation.md) — Application Shell & Floating Collapsible Sidebar Standard.
    - [Global-Frontend-Component-Catalog.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Component-Catalog.md) — Reusable Component Specifications & Standards.
    - [Global-Frontend-Responsive-and-Accessibility.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Responsive-and-Accessibility.md) — Multi-Device Ergonomics, Breakpoints & WCAG Standards.
    - [Global-Frontend-Future-Phase-Integration.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Future-Phase-Integration.md) — Mandatory Future Phase Governance & Agent Contract.
    - [Global-Frontend-Implementation-Roadmap.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Implementation-Roadmap.md) — 13-Stage Future Implementation Roadmap.
- [Decision-Log.md](file:///d:/Projects/Finzone/Implementation-Plans/Decision-Log.md) — Comprehensive Architecture Decision Log (ADR-001 through ADR-023) and Open Decisions Approval Register (DEC-01 through DEC-23).
- [README.md](file:///d:/Projects/Finzone/README.md) — Master Project Instructions & Implementation Roadmap.

---

## 3. Master Dependency & Implementation Flow

```mermaid
graph TD
    P00["Phase 00: Architecture Baseline & Repository Audit"] --> P01["Phase 01: Modular Architecture Foundation"]
    P01 --> P02["Phase 02: Multi-Tenancy Core Foundation"]
    P02 --> P03["Phase 03: Database Migration & Tenant Isolation"]
    P03 --> P04["Phase 04: Identity & Authorization"]
    P04 --> P05["Phase 05: Subscription & Entitlements"]
    P05 --> P06["Phase 06: Registration & Onboarding"]
    P06 --> P07["Phase 07: Store Branding & Settings"]
    P07 --> P08["Phase 08: POS Integration & Industry Workflows"]
    P08 --> P09["Phase 09: AI Integration Infrastructure"]
    P09 --> P10["Phase 10: AI Features Integration & Consumption"]
    P10 --> P11["Phase 11: SaaS Platform Administration"]
    P11 --> P12["Phase 12: Cloud Production Readiness & Certification"]
    
    P12 --> P13["Phase 13: Windows Desktop Foundation (WPF + WebView2)"]
    P13 --> P14["Phase 14: Offline POS Engine (SQLite + Local Sales & Returns)"]
    P14 --> P15["Phase 15: Cloud Synchronization Engine (At-Least-Once / Idempotent)"]
    P15 --> P16["Phase 16: Desktop Distribution & Final Certification Gate"]
```

### Strict Governance Rules:
- **Sequential Execution:** No phase may begin implementation before the preceding phase is completed, tested, evidenced, and explicitly approved.
- **Evidence-Based Completion:** No test may be reported as passing without actual execution logs and verifiable results.
- **Database Boundary:** Phases 00, 01, and 02 are strictly prohibited from generating EF Core migrations or executing database schema alterations. Phase 03 is the first authorized migration phase.
- **Client Separation of Concerns:** SQLite is strictly a client-side offline storage engine for Windows Desktop terminals (Phases 14–16); Microsoft SQL Server remains the sole authoritative central database for Finzone Cloud.

---

## 4. Hybrid POS Architecture & Industry Taxonomy

The platform supports diverse commercial activities using a single shared core engine augmented by specialized capability extensions:

```
Shared POS Core (Layer 1)
  ├── Sales Checkout, Drafts, Refunds, Payments
  ├── Inventory Management & Purchase Receiving
  ├── Atomic Barcode Generation (100001 sequence)
  └── ESC/POS 80mm Thermal Printing

Industry Catalog (Layer 2) & Implementation Priorities:
  ├── Priority Release 1:
  │     ├── Group 1: Generic Retail Foundation (Standard Retail, Gifts, General Merchandise)
  │     └── Group 2: Beauty Retail (Perfumes, Cosmetics, Fragrance Profiles, Variants)
  └── Staged Future Releases:
        ├── Group 3: Supermarket & Grocery (Weighted products, unit conversion, bundles)
        ├── Group 4: Fashion Retail (Clothing, Shoes, Size/Color matrix, SKU per variant)
        ├── Group 5: Fresh Food (Butcher, Poultry, Fish, scale integration, waste logs)
        ├── Group 6: Healthcare Retail (Pharmacy, Medical supplies, batches, expiry tracking)
        ├── Group 7: Technology Retail (Electronics, Mobile, serial numbers, IMEI, warranty)
        ├── Group 8: Food Service (Restaurant, Cafe, Dining tables, Kitchen tickets, modifiers)
        └── Group 9: Specialized Retail (Furniture, Building materials, Jewelry by weight/karat)
```

---

## 5. Coding Agent Governance Protocol

When implementing any approved phase, the coding agent must strictly adhere to the following 15-step protocol:
1. Read the approved Architecture Baseline and master roadmap.
2. Inspect the current state of the repository.
3. Review the specific Phase Implementation Plan in `Implementation-Plans/`.
4. **Mandatory Global Frontend Design Check:** If the phase includes ANY frontend work, read and comply with `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md`, `Implementation-Plans/Consolidated-Frontend-Phase-Roadmap.md`, and associated token/component specifications.
5. Verify all prerequisites are met.
6. Identify all expected file changes.
7. Verify strict phase boundaries (e.g., zero DB changes in Phase 01).
8. Implement changes incrementally with continuous compilation.
9. Execute unit and integration tests after each change.
10. Verify non-regression across existing POS behavior.
11. Execute build verification (`dotnet build Backend/PosSystem.sln` and `npm run build`).
12. Compile evidence (test runner output, build logs).
13. Produce the Phase Closure Report documenting all changes, evidence, and known deviations.
14. Submit completion report for user review.
15. **STOP and wait for explicit approval** before initiating the subsequent phase.
