# FINZONE — CONSOLIDATED FRONTEND PHASE ROADMAP & DESIGN SYSTEM DEPENDENCY MATRIX
## PLATFORM-WIDE FRONTEND ARCHITECTURE, REMAINING PHASES AUDIT & SHARED SYSTEM INTEGRATION

**Document:** `Consolidated-Frontend-Phase-Roadmap.md`  
**Location:** `Implementation-Plans/Consolidated-Frontend-Phase-Roadmap.md`  
**Status:** Approved Master Frontend Roadmap & Architectural Specification  
**Parent Standard:** [Global-Frontend-UI-UX-Design-System.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md)  
**Master Index Reference:** [Master-Index.md](file:///d:/Projects/Finzone/Implementation-Plans/Master-Index.md)  
**Scope:** Phase 06 through Phase 16 (Complete Platform Lifecycle)  
**Target Framework:** Angular 19 (Standalone Components, Signals, OnPush, Tailwind CSS v4, Lucide Icons)  
**Author:** Principal Frontend Architect & Technical Governance Board  
**Date:** November 21, 2026  

---

## 1. Executive Summary & Governance Mandate

The **Consolidated Frontend Phase Roadmap** establishes the definitive, unified implementation schedule and architectural dependency contract for all remaining phases of the Finzone Multi-Tenant POS SaaS Platform (starting from Phase 06 through the final Phase 16).

This document binds every future frontend work package across both client delivery channels—the **Web Application** (modern desktop/mobile browsers) and the **Windows Desktop Application** (WPF + Microsoft Edge WebView2)—to the mandatory, shared **Global Frontend UI/UX Design System**.

```mermaid
graph TD
    subgraph Shared_Design_System["Permanent Global UI/UX Design System Foundation"]
        Tokens["Design Tokens (Sage, Off-White, Charcoal, Mint, Lime)"]
        Shell["Universal App Shell & Floating Collapsible Sidebar"]
        SharedUI["Shared Component Catalog (Pills, Radii, Modals, Tables, Cards)"]
        Ergonomics["RTL/LTR Mirroring, WCAG AA/AAA, Western 0-9 Digits"]
    end

    subgraph Phase_Execution_Pipeline["Sequential Implementation Phases (06 – 16)"]
        P06["Phase 06: Registration & Onboarding"]
        P07["Phase 07: Store Branding & Settings"]
        P08["Phase 08: POS Integration & Industry Workflows"]
        P09["Phase 09: AI Infrastructure (.NET Backend-Only)"]
        P10["Phase 10: AI Features (OCR Review & Forecasting)"]
        P11["Phase 11: SaaS Platform Administration (SuperAdmin)"]
        P12["Phase 12: Cloud Production Readiness & Certification"]
        P13["Phase 13: Windows Desktop Foundation (WPF+WebView2)"]
        P14["Phase 14: Offline POS Engine (SQLite Local POS)"]
        P15["Phase 15: Cloud Synchronization Engine (Idempotent Sync)"]
        P16["Phase 16: Desktop Distribution & Final Certification Gate"]
    end

    Tokens --> Shared_Design_System
    Shell --> Shared_Design_System
    SharedUI --> Shared_Design_System
    Ergonomics --> Shared_Design_System

    Shared_Design_System ==> P06
    Shared_Design_System ==> P07
    Shared_Design_System ==> P08
    Shared_Design_System -. "Provides Contracts for" .-> P09
    Shared_Design_System ==> P10
    Shared_Design_System ==> P11
    Shared_Design_System ==> P12
    Shared_Design_System ==> P13
    Shared_Design_System ==> P14
    Shared_Design_System ==> P15
    Shared_Design_System ==> P16
```

### 1.1 Non-Negotiable Core Frontend Principles
1. **Zero Fragmented UI Libraries:** Third-party styling libraries (Material, Bootstrap, Ant Design, PrimeNG) are permanently prohibited. All UI components are native Angular 19 standalone components styled strictly with Tailwind CSS v4 and central design tokens.
2. **Single Reusable Application Shell:** All authenticated pages mount inside `AppShellComponent` (`Frontend/src/app/layout/shell/app-shell.component.ts`). Creating independent layout shells or standalone page wraps is forbidden.
3. **Universal Floating Collapsible Sidebar:** All workspaces (Store Admin, Cashier POS, Platform SuperAdmin) reuse `FloatingSidebarComponent` (`Frontend/src/app/layout/sidebar/sidebar.component.ts`), configuring menu items via typed input datasets rather than creating private sidebars.
4. **Desktop Default Collapsed:** The navigation sidebar defaults to its compact icon-only state (`64px`) on desktop viewports (`>= 1024px`) to optimize usable invoice canvas space.
5. **Strict Pill & Radius Geometry:** All action buttons, filter tabs, search bars, and status badges adhere to full pill geometry (`rounded-full`). Data cards, modals, and container surfaces use large rounded geometry (`20px` to `28px`).
6. **Strict Western Arabic Digits (`0-9`):** All financial amounts, item prices, stock counts, barcode sequences, and invoice IDs must display standard Western digits (`0-9`) to ensure fiscal accuracy across Arabic RTL and English LTR layouts.

---

## 2. Complete Audit of Remaining Phases (Phase 06 – Phase 16)

The audit verifies the actual number, approved names, objectives, architectural classification, and database state of all eleven remaining phases:

| Phase # | Phase Name | Focus & Objective | Architectural Classification | Database / Runtime State | Phase Status |
|:---:|:---|:---|:---:|:---:|:---:|
| **06** | **Registration & Onboarding** | 20-step merchant registration wizard, transactional rollback, industry profile assignment, clean slate initialization | **Full-Stack** (Backend API + Frontend Onboarding Wizard) | Store Provisioning & Industry Tables | Planned |
| **07** | **Store Branding & Settings** | Dynamic theming, custom thermal receipts, industry settings, logo upload, mandatory PIN enforcement | **Full-Stack** (Backend Branding/Settings + Frontend ThemeService & UI) | TenantBranding & TenantSettings Tables | Planned |
| **08** | **POS Integration & Industry Workflows** | POS multi-tenancy, 10 POS rules certification, Beauty Retail variants, cashier keyboard ergonomics | **Full-Stack** (Backend POS Core + Frontend Cashier Register & Extensions) | ProductVariant & Industry Extension Tables | Planned |
| **09** | **AI Integration Infrastructure** | .NET AI module, Polly resilient external client, MIME/magic-byte sanitization, quotas, handover specification | **Backend-Only** (Zero Frontend Code; Prepares Contracts for Phase 10) | AiOperationLogs Table | Planned |
| **10** | **AI Features Integration & Consumption** | External OCR consumption, side-by-side human review UI, external sales forecasting, stockout velocity alerts | **Full-Stack** (Backend AI Commands + Frontend Split-Screen Review & Badges) | AiExtractedInvoices Staging Table | Planned |
| **11** | **SaaS Platform Administration** | PlatformSuperAdmin portal, multi-tenant directory, ARR/MRR telemetry, plan manager, audit logging | **Full-Stack** (Backend Platform API + Frontend SuperAdmin Portal) | PlatformAuditLogs Table | Planned |
| **12** | **Cloud Production Readiness & Certification** | 100-cashier benchmark, red-team security, disaster drill, visual regression certification, WCAG AA/AAA audit | **Full-Stack Certification** (Platform-Wide Verification Gate) | Production Hardening | Planned |
| **13** | **Windows Desktop Foundation** | WPF host, WebView2, single Angular POS reuse, local in-process .NET 10 runtime, DeviceId handshake, DPAPI vault | **Full-Stack** (Backend Desktop Host WPF + Frontend Bridge & Status Banner) | TenantDevices (Cloud) & DPAPI Vault (Client) | Planned |
| **14** | **Offline POS Engine** | SQLite WAL schema, full catalog sync, image cache, durable offline sales & returns (DEC-16), ESC/POS printing | **Full-Stack** (Local Desktop Host SQLite + Frontend Offline Cashier Workflows) | Client SQLite Relational Schema | Planned |
| **15** | **Cloud Synchronization Engine** | Durable SyncQueue, batch sync APIs, OperationId idempotency, at-least-once delivery, inventory reconciliation | **Full-Stack** (Backend Cloud Sync API + Desktop Worker + Frontend Telemetry) | TenantProcessedOperations (Cloud) | Planned |
| **16** | **Desktop Distribution & Certification** | Production Windows installer (Setup.exe), background auto-update, device admin UI, 5-pillar desktop certification | **Full-Stack Certification** (Packaging + Desktop Battery + Device Admin UI) | Distribution Artifacts | Planned |

### Audit Summary Metrics:
- **Total Remaining Phases:** 11 Phases (Phase 06 through Phase 16).
- **Backend-Only Phases:** 1 Phase (Phase 09: AI Integration Infrastructure).
- **Frontend-Only Phases:** 0 Phases (All frontend features are supported by matching cloud APIs or desktop host runtimes).
- **Full-Stack & Certification Phases:** 10 Phases (Phases 06, 07, 08, 10, 11, 12, 13, 14, 15, 16).

---

## 3. Detailed Frontend Work Packages & Design System Mapping

### Phase 06: Registration & Onboarding
- **Work Package:**
  - Multi-step interactive onboarding wizard (`Frontend/src/app/features/onboarding/onboarding-wizard.component.ts`).
  - Step 1: Merchant credentials collection (Name, Phone, Password).
  - Step 2: Visual Industry Activity selector (Supermarket, Perfumes, Fashion, Pharmacy, Butcher, General Retail).
  - Step 3: Business Subtype selector with displayed capabilities.
  - Step 4: Subscription Plan comparison cards (Starter, Pro, Enterprise).
  - Step 5: Store Profile & Branding (Store Name, Currency, Timezone, Logo upload).
  - Step 6: Mandatory Personal Cashier PIN configuration (4-6 digits) for owner membership.
  - Step 7: Launching screen with progress animation.
  - Routing integration (`Frontend/src/app/features/onboarding/onboarding.routes.ts`).
  - Auth page link in `Frontend/src/app/features/auth/login/login.component.html` ("إنشاء متجر جديد").
- **Design System Components Reused:**
  - `AppButtonComponent`: Full pill geometry (`rounded-full`), Electric Lime (`#E9FF78`) primary CTA for step advances and submission; Neutral/Mint for back navigation.
  - `AppInputComponent`: 12px-14px rounded corners (`rounded-xl`), 44px minimum touch target, clear inline Arabic validation errors.
  - `PricingCardComponent`: Visual tier selection cards with pill badges.
  - `PillTabsComponent`: Multi-step progress indicator.
  - `EmptyStateComponent`: Used during loading/transition states.
  - `@lucide/angular`: Vector outline icons for industry categories.
- **Backend APIs Required:**
  - `GET /api/onboarding/industries` (Catalog & capabilities)
  - `GET /api/onboarding/plans` (Commercial subscription tiers)
  - `POST /api/onboarding/check-phone` (Uniqueness verification)
  - `POST /api/onboarding/register` (Atomic transactional provisioning)
- **Preceding Dependencies:** Phase 04 (Identity & PIN) and Phase 05 (Subscription tiers).

---

### Phase 07: Store Branding & Settings
- **Work Package:**
  - Dynamic branding injector extending `Frontend/src/app/core/services/theme.service.ts`.
  - Store Settings UI refactor in `Frontend/src/app/features/settings/settings.component.ts`.
  - Visual Branding Editor: Color pickers with client-side luminance contrast verification.
  - Logo upload component with drag-and-drop, dimension validation, and instant preview.
  - Dynamic Receipt Designer: 80mm ESC/POS continuous receipt live preview.
  - Operational preferences: Timezone dropdown, Currency selector, Auto-lock duration slider.
  - Thermal printer driver update in `Frontend/src/app/core/services/thermal-printer.service.ts`.
- **Design System Components Reused:**
  - `AppShellComponent`: Primary host.
  - `PageContainerComponent` & `PageHeaderComponent`: Standard page containment and title action bar.
  - `AppInputComponent`: Store name, receipt header, receipt footer.
  - `AppSwitchComponent`: Auto-lock toggle, automatic receipt cutting toggle.
  - `AppSelectComponent`: Timezone and currency selection dropdowns.
  - `AppButtonComponent`: Lime pill for "حفظ الإعدادات", Neutral pill for reset.
  - `ToastComponent`: Instant feedback notification.
  - Monospace font (`JetBrains Mono`) for 80mm receipt preview.
- **Critical Guardrail:**
  - Dynamic branding injects `--primary-color` and `--accent-color` for custom store accents while strictly preserving the Global UI/UX Design System foundations (Outer Sage `#AAB8AF`, Container `#F3F5F3`, Sidebar `#17191C`, full pill buttons `rounded-full`).
- **Backend APIs Required:**
  - `GET /api/settings/branding` & `PUT /api/settings/branding`
  - `GET /api/settings/operational` & `PUT /api/settings/operational`
  - `POST /api/settings/branding/logo` (Secure image upload)
- **Preceding Dependencies:** Phase 06 (Store Provisioning).

---

### Phase 08: POS Integration & Industry Workflows
- **Work Package:**
  - Cashier register interface in `Frontend/src/app/features/pos/pos.component.ts`.
  - Preservation of 100% of cashier keyboard shortcuts (`F2` Fast Cash, `F3` Customer, `F4` Discount, `F7` Screen Lock, `F9` Suspended Drafts).
  - High-speed hardware wedge barcode scanner keystroke listener (< 50ms latency).
  - Specialized industry extension modal: `VariantSelectorModalComponent` (`Frontend/src/app/features/pos/components/variant-selector-modal.component.ts`) for Beauty/Perfumes fragrance and volume selection.
  - Category filtering pill tabs.
  - Suspended drafts slide-out drawer (`F7`/`F9`).
  - Multi-tender split payment modal (Cash, Electronic Wallet, Card).
  - Dynamic tenant currency formatting ($ / EGP / SAR).
- **Design System Components Reused:**
  - `AppShellComponent` with `FloatingSidebarComponent` **collapsed by default (64px)**.
  - `PillTabsComponent`: Smooth pill tabs for POS category browsing.
  - `ResponsiveGridComponent`: High-contrast product cards with monospace prices.
  - `AppModalComponent`: Payment split, customer selection, and variant selector dialogs.
  - `DrawerComponent`: Suspended draft invoices drawer.
  - `AppBadgeComponent`: Monospace inventory stock badges (In Stock, Low Stock, Negative Stock).
  - `AppButtonComponent`: Full pill buttons with Electric Lime (`#E9FF78`) for "إتمام البيع (F2)".
  - Zero GPU blur filters (`backdrop-blur-none`) for high touch responsiveness.
- **Backend APIs Required:**
  - `GET /api/pos/products`, `GET /api/barcodes/lookup`
  - `POST /api/pos/complete-sale`, `POST /api/pos/drafts`
  - `GET /api/pos/drafts`, `DELETE /api/pos/drafts/{id}`
- **Preceding Dependencies:** Phase 07 (Tenant Branding) and Phase 03 (Database Isolation).

---

### Phase 09: AI Integration Infrastructure
- **Classification:** **Backend-Only**.
- **Scope:** Zero frontend code or components implemented in Phase 09.
- **Output:** Establishes the resilient `.NET AI Integration Module`, file sanitization pipeline, and API contracts consumed by Phase 10 Frontend.

---

### Phase 10: AI Features Integration & Consumption
- **Work Package:**
  - Angular Split-Screen Human Review Component (`Frontend/src/app/features/purchases/ai-invoice-review/ai-invoice-review.component.ts`).
  - Left Viewport: Document viewer (PDF, PNG, JPEG) with zoom, pan, rotate, and page navigation controls.
  - Right Viewport: Editable invoice form (Supplier autocomplete, invoice number, invoice date, line items table with matched products, quantities, prices, line totals).
  - Visual confidence score chips: High (>90% Green), Medium (70-90% Yellow), Low (<70% Red).
  - Action triggers: "تأكيد وإنشاء مسودة فاتورة شراء" (Primary Lime) and "تجاهل المسودة" (Danger outline).
  - Stockout Risk Badges in `Frontend/src/app/features/inventory/inventory-list.component.ts`.
  - Predictive Demand Charts in `Frontend/src/app/features/reports/`.
  - Routing: `/purchases/ai-review/:id`.
- **Design System Components Reused:**
  - `AppShellComponent` within `PageContainerComponent` and `PageHeaderComponent`.
  - `PillTabsComponent`: Responsive toggle on screens `< 1024px` switching between document and form.
  - `AppTableComponent`: Line items review table with soft mint sticky headers (`#E9EFEB`).
  - `AppInputComponent`: Editable extracted field inputs.
  - `AppBadgeComponent`: Pill badges for AI extraction confidence scores and stockout velocity warnings.
  - `HighlightCardComponent`: AI scan summary and extraction notes.
  - `AppButtonComponent`: Lime pill for confirmation, Danger outline pill for discarding.
  - Monospace font and Western digits `0-9` for all numeric calculations.
- **Backend APIs Required:**
  - `POST /api/ai/invoices/scan` (Upload supplier invoice)
  - `GET /api/ai/invoices/{id}` (Retrieve staged OCR draft)
  - `POST /api/ai/invoices/{id}/confirm` (Create Draft purchase invoice)
  - `POST /api/ai/invoices/{id}/discard` (Discard unconfirmed OCR draft)
  - `GET /api/ai/forecast/sales` & `GET /api/ai/forecast/stockout`
- **Preceding Dependencies:** Phase 09 (AI Infrastructure) and Phase 08 (POS Integration).

---

### Phase 11: SaaS Platform Administration
- **Work Package:**
  - Platform Administration Portal (`Frontend/src/app/features/platform/`).
  - Executive KPI Dashboard (`platform-dashboard.component.ts`): Active stores, MRR/ARR revenue, active cashiers, total AI OCR scans, system telemetry.
  - Tenant Management View (`tenant-list.component.ts`): Filterable directory of all stores, subscription tier badges, suspend/activate action dialog.
  - Commercial Plan Editor (`plan-management.component.ts`): Tier pricing, quotas, capability toggles.
  - Security Guard (`platform-admin.guard.ts`) restricting access strictly to `PlatformSuperAdmin`.
  - Routing integration (`platform.routes.ts`).
- **Resolved Architectural Standard (Invariant 1 & 2):**
  - Reuses universal `AppShellComponent` and `FloatingSidebarComponent` configured with the **Platform Navigation Dataset** (`platformNavItems`), eliminating separate or conflicting layout shells.
- **Design System Components Reused:**
  - `AppShellComponent` + `FloatingSidebarComponent` (Platform Navigation).
  - `ResponsiveGridComponent` + `MetricCardComponent`: 4-column metric card grid.
  - `SearchFieldComponent`: Pill search bar with debounced query emission.
  - `PillTabsComponent`: Sub-view filters (All, Active, PastDue, Suspended).
  - `AppTableComponent`: Enterprise tenant listing and audit log tables.
  - `AppBadgeComponent`: Tenant status pills (Active [Success], PastDue [Warning], Suspended [Danger]).
  - `AppModalComponent`: Suspend / Re-Activate confirmation dialog.
  - `AppButtonComponent`: Full pill buttons (Danger for suspend, Success for activate).
  - `AppSwitchComponent`: Feature entitlement toggles in plan manager.
- **Backend APIs Required:**
  - `GET /api/platform/metrics`, `GET /api/platform/industry-analytics`
  - `GET /api/platform/tenants`, `POST /api/platform/tenants/{id}/suspend`, `POST /api/platform/tenants/{id}/activate`
  - `GET /api/platform/plans`, `PUT /api/platform/plans/{id}`
- **Preceding Dependencies:** Phase 04 (Identity & Roles) and Phase 05 (Subscription Entitlements).

---

### Phase 12: Cloud Production Readiness & Certification
- **Classification:** **Full-Stack / Platform-Wide Certification Gate**.
- **Frontend Verification Packages:**
  - *Playwright Visual Regression Testing (Stage 13):* Automated screenshot comparison suites verifying zero visual deviations against reference baselines across all views.
  - *Web Accessibility Certification (Stage 11):* 100% WCAG 2.1 Level AA/AAA compliance using `axe-core`, verifying focus rings, keyboard navigation, and screen reader live regions.
  - *Multi-Device Responsive Certification (Stage 10):* Audit across Desktop (1024px-1536px), Tablet (768px-1023px), and Mobile (<768px) viewports; confirm zero horizontal overflow and >= 44px touch targets.
  - *Production Bundle Optimization:* `npm run build:prod` size budget validation, tree-shaking, and zero compiler warnings.
  - *Thermal Printing Isolation:* Verification of `@media print` CSS rules ensuring receipts print without UI leakage.
- **Preceding Dependencies:** Phases 01 through 11 fully completed and verified.

---

### Phase 13: Windows Desktop Foundation
- **Work Package:**
  - Native Windows desktop host packaging the Angular 19 application via Microsoft Edge WebView2.
  - Desktop Bridge Service (`Frontend/src/app/core/services/desktop-bridge.service.ts`) listening to native OS IPC messages.
  - Dynamic Transport Switch in `Frontend/src/app/core/services/pos.service.ts` (routing calls between Cloud API and local in-process `http://127.0.0.1:<port>`).
  - Operational Header modification in `Frontend/src/app/layout/topbar/header.component.ts`:
    - Online/Offline status pill indicator.
    - Non-intrusive container warning banner at the top of the floating container when offline.
- **Design System Components Reused:**
  - 100% reuse of the existing Angular POS frontend inside WebView2 without code forks.
  - `AppBadgeComponent`: Online (Success dot) vs. Offline (Warning pill with Lucide `wifi-off` icon).
  - Floating application shell (`#F3F5F3`, radius 28px) and floating collapsed sidebar (`#17191C`) preserved.
  - Full keyboard shortcuts (`F2`, `F7`, `F9`, `Ctrl + \`) functional in desktop kiosk mode.
- **Backend / Host APIs Required:**
  - WPF Host IPC Bridge (`postMessage`)
  - Localhost status endpoint (`http://127.0.0.1:<port>/api/desktop/status`)
  - Cloud Device Registration endpoint (`POST /api/devices/register`)
- **Preceding Dependencies:** Phase 08 (POS Integration) and Phase 12 (Production Certification).

---

### Phase 14: Offline POS Engine
- **Work Package:**
  - Full cashier checkout operational against local embedded SQLite runtime.
  - Offline product lookup by barcode (< 20ms) and name search.
  - Full Offline Returns modal (`Frontend/src/app/features/pos/components/local-return-modal.component.ts`) per approved DEC-16, checking against cached original invoice snapshots.
  - Offline Return Disclaimer Banner (notifying cashier that disconnected returns are audited upon synchronization).
  - Sync queue counter pill indicator in operational header ("3 فواتير بانتظار المزامنة").
  - Local thermal receipt printing dispatched directly to Windows printer spooler.
- **Design System Components Reused:**
  - `AppShellComponent` with floating collapsed sidebar (`64px`).
  - `AppModalComponent`: Local returns dialog and split payment modal.
  - `AppTableComponent`: Return items table and cart line items.
  - `AppBadgeComponent`: Sync queue counter and local stock status badges.
  - `HighlightCardComponent`: Offline return audit disclaimer banner.
  - `AppButtonComponent`: Full pill action buttons.
  - Monospace font (`font-mono`) and Western digits `0-9` for offline invoice numbers (`OFF-{DeviceId}-{Sequence}`) and prices.
- **Localhost Backend APIs Required:**
  - `GET http://127.0.0.1:<port>/api/pos/barcodes/lookup`
  - `POST http://127.0.0.1:<port>/api/pos/complete-sale`
  - `POST http://127.0.0.1:<port>/api/pos/returns`
- **Preceding Dependencies:** Phase 13 (Desktop Foundation).

---

### Phase 15: Cloud Synchronization Engine
- **Work Package:**
  - Topbar Sync Telemetry Component (`Frontend/src/app/layout/topbar/sync-indicator.component.ts`).
  - Visual sync badge states:
    - Synced: Green Success pill badge (`#ECFDF5`, label "متزامن").
    - Syncing: Blue Info pill badge with animated pulse (`#EFF6FF`, label "جاري المزامنة...").
    - Conflict / Error: Red Danger/Warning pill badge (`#FEF2F2`, label "تنبيه مزامنة").
  - Manual "Sync Now" pill button (`F8`) in topbar.
  - Sync Conflict Review Drawer (`DrawerComponent`) allowing store owners to inspect non-blocking sync discrepancies.
  - Floating tooltip (`TooltipDirective`) displaying timestamp of last successful sync.
- **Design System Components Reused:**
  - `AppBadgeComponent`: Pill status badge for sync state transitions.
  - `AppButtonComponent`: Neutral/Mint pill button for manual sync trigger.
  - `DrawerComponent`: Slide-out sync conflict review panel.
  - `TooltipDirective`: Hover details for sync metadata.
  - Monospace font and Western digits `0-9` for batch sync counts and timestamps.
- **Backend APIs Required:**
  - `POST /api/sync/operations/batch` (Idempotent batch transaction processing)
  - `GET /api/sync/catalog/delta` (Incremental catalog pull)
- **Preceding Dependencies:** Phase 14 (Offline POS Engine).

---

### Phase 16: Desktop Distribution & Final Certification Gate
- **Work Package:**
  - Cloud Device Administration View in Store Settings (`Frontend/src/app/features/settings/devices-management.component.ts`).
  - Terminal summary KPI cards: Total Registered Terminals, Active Terminals, Offline / Pending Sync Count.
  - Terminal management data table: Device Name, `DeviceId` (GUID), Machine Name, OS Build, App Version, Last Seen with live status pulse dot, Sync Status.
  - Remote Device Revocation Modal: Confirmation prompt requiring store owner password.
  - Final Desktop 5-Pillar Certification Battery (Offline Functional, Reliability & Crash Recovery, Sync & Concurrency, Security & Penetration, High-Volume Performance).
- **Design System Components Reused:**
  - `AppShellComponent` under `features/settings/`.
  - `PageContainerComponent` & `PageHeaderComponent`.
  - `ResponsiveGridComponent` + `MetricCardComponent`: 3-column device KPI grid.
  - `AppTableComponent`: Device listing with mobile card view.
  - `AppBadgeComponent`: Device status pills (Active [Success], Offline [Warning], Revoked [Danger]).
  - `AppModalComponent`: Revoke Device dialog with password input (`AppInputComponent`) and Danger pill button (`AppButtonComponent`).
  - `ToastComponent`: Revocation success feedback.
- **Backend APIs Required:**
  - `GET /api/devices` (List store terminals)
  - `PUT /api/devices/{id}` (Rename terminal)
  - `POST /api/devices/{id}/revoke` (Instant remote revocation)
- **Preceding Dependencies:** Phase 13, Phase 14, and Phase 15.

---

## 4. Phase-to-Design-System Dependency Matrix

The matrix below maps each phase to its required Global UI/UX Design System assets and architectural standards:

| Design System Element | Phase 06 (Onboard) | Phase 07 (Branding) | Phase 08 (POS Core) | Phase 09 (AI Infra) | Phase 10 (AI Feature) | Phase 11 (Platform) | Phase 12 (Cloud Cert) | Phase 13 (Desktop) | Phase 14 (Offline POS)| Phase 15 (Sync Engine)| Phase 16 (Dist Cert) |
|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **AppShellComponent** | Canvas Only | **Mandatory** | **Mandatory** | N/A | **Mandatory** | **Mandatory** | **Verified** | **Mandatory** | **Mandatory** | **Mandatory** | **Mandatory** |
| **Floating Collapsible Sidebar** | N/A | **Mandatory** | **Collapsed (64px)**| N/A | **Collapsed (64px)**| **Platform Dataset**| **Verified** | **Collapsed (64px)**| **Collapsed (64px)**| **Collapsed (64px)**| **Standard** |
| **Central Design Tokens** | **Mandatory** | **Preserved** | **Mandatory** | N/A | **Mandatory** | **Mandatory** | **Certified** | **Mandatory** | **Mandatory** | **Mandatory** | **Mandatory** |
| **Pill Buttons (`AppButton`)** | **Mandatory** | **Mandatory** | **Mandatory** | N/A | **Mandatory** | **Mandatory** | **Verified** | Standard | **Mandatory** | **Mandatory** | **Mandatory** |
| **Pill Tabs (`PillTabs`)** | Progress | Sub-views | Categories | N/A | Sub-views | Sub-filters | **Verified** | N/A | Categories | N/A | Sub-views |
| **Form Inputs (`AppInput`)** | **Mandatory** | **Mandatory** | Standard | N/A | **Mandatory** | **Mandatory** | **Verified** | N/A | Standard | N/A | Modal Input |
| **Switches (`AppSwitch`)** | N/A | **Mandatory** | N/A | N/A | N/A | **Mandatory** | **Verified** | N/A | N/A | N/A | N/A |
| **Data Tables (`AppTable`)** | N/A | N/A | Cart Items | N/A | Line Items | **Mandatory** | **Verified** | N/A | Offline Cart | N/A | Device Table |
| **Status Badges (`AppBadge`)**| Plan Badges | Status Badges| Stock Badges| N/A | Confidence | Tenant Status | **Verified** | Network Pill | Queue Pill | Sync Status | Device Status |
| **Metric Cards (`MetricCard`)**| Industry Cards| N/A | N/A | N/A | Forecast Cards| **Mandatory** | **Verified** | N/A | N/A | N/A | Device KPIs |
| **Modals (`AppModal`)** | N/A | N/A | Variant Modal| N/A | N/A | Action Modal | **Verified** | N/A | Return Modal | Conflict Modal| Revoke Modal |
| **Drawers (`DrawerComponent`)**| N/A | N/A | Drafts (F7/F9)| N/A | N/A | N/A | **Verified** | N/A | Drafts Drawer | Conflict Drawer| N/A |
| **Toasts (`ToastComponent`)** | N/A | **Mandatory** | Standard | N/A | **Mandatory** | **Mandatory** | **Verified** | Standard | Standard | **Mandatory** | **Mandatory** |
| **Western Arabic Digits (0-9)**| **Mandatory** | **Mandatory** | **Mandatory** | N/A | **Mandatory** | **Mandatory** | **Certified** | **Mandatory** | **Mandatory** | **Mandatory** | **Mandatory** |
| **RTL / LTR Bilingual Support**| **Mandatory** | **Mandatory** | **Mandatory** | N/A | **Mandatory** | **Mandatory** | **Certified** | **Mandatory** | **Mandatory** | **Mandatory** | **Mandatory** |
| **WCAG AA/AAA Accessibility** | **Mandatory** | **Mandatory** | **Mandatory** | N/A | **Mandatory** | **Mandatory** | **Certified** | **Mandatory** | **Mandatory** | **Mandatory** | **Mandatory** |

---

## 5. Architectural Harmonizations & Recorded Decisions

During this audit, five critical architectural conflicts and gaps were identified and formally resolved:

### 5.1 Resolution of Phase 11 Layout Architecture
- **Previous State:** `11-Platform-Administration.md` originally proposed an "Independent Layout: Clean, executive administration dashboard with dark sidebar."
- **Conflict:** Directly violated Invariants 1 and 2 of `Global-Frontend-UI-UX-Design-System.md`, which prohibit independent layout shells and multiple sidebar components.
- **Harmonized Standard:** Phase 11 strictly reuses `AppShellComponent` and `FloatingSidebarComponent`, dynamically passing the **Platform Navigation Dataset** (`platformNavItems`). Zero duplicate shell code is permitted.

### 5.2 Resolution of Phase 07 Dynamic Theming Boundary
- **Previous State:** `07-Store-Branding-Settings.md` listed `theme.service.ts` as an item to create, risking an overwrite of the design tokens.
- **Clarification:** `ThemeService` already exists in `Frontend/src/app/core/services/theme.service.ts`. Phase 07 extends it via `applyBranding()`.
- **Harmonized Standard:** Tenant custom branding sets `--primary-color` and `--accent-color` for custom store identity, but is strictly prohibited from mutating core shell tokens (Outer Sage, Container geometry, Charcoal sidebar, pill radii, or contrast ratios).

### 5.3 Classification Clarity: Phase 09 vs. Phase 10
- **Clarification:** Phase 09 is strictly **Backend-Only** (.NET AI Module, Polly client, file security validators, handover contracts). All frontend AI user experiences (split-screen review, confidence badges, forecasting charts) belong strictly to Phase 10.

### 5.4 Dual-Tier Certification Framework (Phases 12 & 16)
- **Structure:**
  - **Phase 12:** Cloud Production Readiness & Certification (certifies Cloud APIs, multi-tenant isolation, 100-cashier benchmark, and complete web frontend visual regression & WCAG AA/AAA certification).
  - **Phase 16:** Desktop Distribution & Certification (certifies Windows installer, background auto-update, device management portal, and 5-pillar desktop offline/sync durability battery).

### 5.5 Full Offline Returns (DEC-16) Frontend Integration
- **Approved Decision:** DEC-16 was approved by the owner for Full Offline Returns against cached original invoice snapshots.
- **Frontend Impact:** Phase 14 incorporates `LocalReturnModalComponent` into the cashier register, allowing item returns with cached returnable-quantity projection, audit disclaimer banner, and atomic offline outbox persistence.

---

## 6. Mandatory Implementation Protocol & Agent Contract

Whenever an implementation phase involving frontend development is initiated, the implementing engineer or autonomous agent must strictly execute the following prompt contract:

```markdown
> ### MANDATORY GLOBAL FRONTEND DESIGN STANDARD
> Before implementing any frontend page, component, workflow, or UI modification, read and follow:
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Design-Tokens.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Component-Catalog.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Layout-and-Navigation.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Responsive-and-Accessibility.md`
> - `Implementation-Plans/Consolidated-Frontend-Phase-Roadmap.md`
>
> Also inspect the existing implemented shared design-system components in `Frontend/src/app/shared/components/` and tokens in `Frontend/src/assets/styles/tokens.scss`.
>
> All frontend work must reuse and comply with the global Finzone visual identity:
> - Outer Sage Green canvas (`#AAB8AF`).
> - Floating off-white application container (`#F3F5F3`, radius 28px).
> - Floating collapsible charcoal navigation sidebar (`#17191C`, collapsed by default on desktop).
> - Electric Lime accent (`#E9FF78`) for primary CTAs and active route indicators.
> - Soft Mint surfaces (`#E9EFEB`) and pure white cards (`#FFFFFF`).
> - Rounded pill action buttons and horizontal pill tabs (`rounded-full`).
> - Minimal outline icons (`@lucide/angular`) with 44px minimum touch targets.
> - Standard Western Arabic digits (`0-9`) for all financial amounts, stock balances, and barcodes.
>
> Do not introduce a separate visual design system, rogue UI libraries, or conflicting component styles.
> If a new UI pattern is required, extend the global design system centrally and document the extension.
```

---

## 7. Approval & Master Architecture Reference

This document has been reviewed and certified as the definitive Master Frontend Phase Roadmap and Dependency Matrix for the Finzone platform. All subsequent implementation plans and coding-agent tasks from Phase 06 onward are bound by its specifications.
