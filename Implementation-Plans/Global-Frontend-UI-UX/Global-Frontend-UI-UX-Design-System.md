# FINZONE — GLOBAL FRONTEND UI/UX DESIGN SYSTEM
## MASTER ARCHITECTURAL SPECIFICATION & PERMANENT PROJECT DESIGN STANDARD

**Document:** `Global-Frontend-UI-UX-Design-System.md`  
**Location:** `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md`  
**Status:** Approved Permanent Architectural Standard  
**Scope:** Platform-Wide Frontend Standard (SaaS Administration, Store Operations, POS Core, Desktop WebView2)  
**Target Framework:** Angular 19 (Standalone Components, Signals, OnPush, Tailwind CSS v4, Lucide Icons)  
**Author:** Senior Frontend Architect, UI/UX Architect & Technical Documentation Engineer  
**Date:** November 21, 2026  

---

## 1. Executive Architecture Summary

The **Finzone Global Frontend UI/UX Design System** is the permanent single source of truth for all visual identity, layout architecture, navigation hierarchies, interactive components, responsive behaviors, and frontend implementation standards across the entire Finzone ecosystem.

Finzone is evolving from a single-store retail application into an enterprise-grade Multi-Tenant POS SaaS Platform supporting two primary client experiences:
1. **Web Application:** Angular 19 running in modern desktop and mobile browsers, connecting to the cloud .NET 10 API.
2. **Windows Desktop Application:** Angular 19 running inside WPF + Microsoft Edge WebView2, connecting locally to an embedded .NET 10 runtime with SQLite offline storage and background cloud synchronization.

```mermaid
graph TD
    subgraph Design_System_Core["Finzone Global Frontend UI/UX Design System"]
        Tokens["Design Tokens<br>(Color, Typography, Spacing, Radius, Shadows)"]
        Shell["Global Application Shell<br>(Sage Background, Floating Container, Floating Sidebar)"]
        Components["Shared Component Catalog<br>(Buttons, Inputs, Modals, Tables, Cards, Badges)"]
        Governance["Future Phase Governance<br>(Mandatory Integration Gate & Coding Agent Rules)"]
    end

    subgraph Client_Surfaces["Ecosystem Consumer Surfaces"]
        PlatformPortal["SaaS Platform Admin Portal<br>(Phase 11 - SuperAdmin)"]
        StoreAdmin["Store Back-Office Administration<br>(Phases 04, 06, 07 - Store Owners)"]
        CashierPOS["Cashier POS Register Workspace<br>(Phases 08, 14 - Cashiers)"]
        DesktopPOS["Windows Desktop Offline POS<br>(Phases 13, 14, 15 - WebView2)"]
    end

    Tokens --> Shell
    Shell --> Components
    Components --> Governance

    Governance ==> PlatformPortal
    Governance ==> StoreAdmin
    Governance ==> CashierPOS
    Governance ==> DesktopPOS
```

### 1.1 Core Immutable Governance Principle
**This document is a mandatory, binding cross-phase architectural dependency.**

Every future implementation phase that involves frontend engineering—whether introducing a new dashboard, listing table, modal workflow, settings panel, platform administration feature, or desktop offline experience—**MUST** read, reuse, and strictly adhere to this design system. No developer or AI agent is permitted to introduce arbitrary colors, mismatched border radii, unaligned typography scales, or independent sidebar/shell implementations.

---

## 2. Visual Identity & Design Language

The Finzone visual language is derived directly from the official project visual references. It blends modern Nordic minimalism with high-efficiency retail ergonomics, balancing clean aesthetics with rapid touch/keyboard data entry.

```
+---------------------------------------------------------------------------------------------------+
|  OUTER SAGE CANVAS (Deep Warm Sage #AAB8AF)                                                      |
|                                                                                                   |
|    +-----------------------------------------------------------------------------------------+    |
|    |  FLOATING APPLICATION CONTAINER (Warm Off-White Canvas #F3F5F3, Radius 28px)           |    |
|    |                                                                                         |    |
|    |  +--------+  +-----------------------------------------------------------------------+  |    |
|    |  | FLOATING|  | HEADER BAR (Store Identity, Live Cairo Clock, Search, Theme, Profile) |  |    |
|    |  | SIDEBAR |  +-----------------------------------------------------------------------+  |    |
|    |  |         |                                                                         |  |    |
|    |  | Char-   |  PAGE HEADER (Title, Description, Primary Action Pill Buttons)           |  |    |
|    |  | coal    |                                                                         |  |    |
|    |  | #17191C |  HORIZONTAL PILL TABS (All Products, In Stock, Low Stock, Out of Stock)  |  |    |
|    |  |         |                                                                         |  |    |
|    |  | Radius  |  FILTER & SEARCH BAR (Debounced Search, Dropdowns, Date Range)           |  |    |
|    |  | 24-28px |                                                                         |  |    |
|    |  |         |  +---------------------+ +---------------------+ +--------------------+  |  |    |
|    |  | Collapsed| | METRIC CARD 1       | | METRIC CARD 2       | | METRIC CARD 3      |  |  |    |
|    |  | 60-64px |  | White Card / Mint   | | White Card / Mint   | | White Card / Mint  |  |  |    |
|    |  |         |  +---------------------+ +---------------------+ +--------------------+  |  |    |
|    |  | Minimal |                                                                         |  |    |
|    |  | Outline |  DATA TABLE / CONTENT REGION                                             |  |    |
|    |  | Icons   |  (Rounded 24px, Subtle Borders #E2E8E3, Clean Minimal Shadows)          |  |    |
|    |  |         |                                                                         |  |    |
|    |  | Lime    |                                                                         |  |    |
|    |  | Accent  |                                                                         |  |    |
|    |  | #E9FF78 |                                                                         |  |    |
|    |  +--------+  +-----------------------------------------------------------------------+  |    |
|    +-----------------------------------------------------------------------------------------+    |
+---------------------------------------------------------------------------------------------------+
```

### 2.1 Key Visual Attributes
1. **Outer Sage Green Canvas:** Deep, natural sage tone (`#AAB8AF`) framing the entire browser viewport, providing a distinct physical boundary that elevates the operational workspace.
2. **Floating Off-White Container:** The primary application canvas (`#F3F5F3`) floats with generous outer margins (16px–24px) and large rounded corners (28px–32px), creating a focused, app-like desktop environment.
3. **Deep Charcoal Floating Navigation Sidebar:** A detached, rounded vertical pill (`#17191C`) resting inside the floating container with distinct insets, housing minimal outline iconography with crisp hover tooltips.
4. **Bright Lime Accent:** High-energy neon lime (`#E9FF78`) used intentionally for primary calls-to-action, active indicators, and high-priority highlights.
5. **Soft Mint Surfaces:** Calm, tinted secondary surfaces (`#E9EFEB`) for table headers, inactive filter tabs, and sub-panels.
6. **Pure White Cards:** Crisp white cards (`#FFFFFF`) providing maximum contrast and readability for tabular data, metrics, and modal dialogs.
7. **Monochrome Typography:** High-contrast charcoal and slate text (`#111315` primary, `#5A6860` secondary) optimized for legibility under harsh cashier lighting.
8. **Rounded Pill Geometry:** Strict border-radius hierarchy utilizing full pill radii (9999px) for buttons, tabs, and status badges, paired with 20px–28px radii for cards, sidebars, and containers.
9. **Subtle Elevation & Minimal Shadows:** Restrained, diffused shadows (`rgba(0, 0, 0, 0.04)`) avoiding dark muddiness while preserving physical depth.
10. **Generous Whitespace:** Intentional 16px to 32px spacing scales that prevent operational fatigue and accidental touch/click mis-hits.

---

## 3. Architecture & Documentation Map

The design system specification is organized into modular documents within `Implementation-Plans/Global-Frontend-UI-UX/`:

| Document | File Path | Scope & Focus |
|---|---|---|
| **Master Specification** | [Global-Frontend-UI-UX-Design-System.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md) | High-level architectural mandate, visual identity, governance principles, and cross-phase standard. |
| **Design Tokens** | [Global-Frontend-Design-Tokens.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Design-Tokens.md) | Exhaustive CSS variables, colors (light/dark), typography scales, spacing, border radii, and elevation shadows. |
| **Layout & Navigation** | [Global-Frontend-Layout-and-Navigation.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Layout-and-Navigation.md) | Application shell specifications, floating collapsible sidebar (collapsed & expanded), header, and workspace framing. |
| **Component Catalog** | [Global-Frontend-Component-Catalog.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Component-Catalog.md) | Comprehensive engineering specifications for layout, navigation, data display, input, action, and overlay components. |
| **Responsive & A11y** | [Global-Frontend-Responsive-and-Accessibility.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Responsive-and-Accessibility.md) | Responsive breakpoints, mobile drawer transformation, WCAG AA/AAA compliance, RTL/LTR ergonomics, and keyboard navigation. |
| **Future Phase Integration** | [Global-Frontend-Future-Phase-Integration.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Future-Phase-Integration.md) | Mandatory phase governance workflow, agent prompt contract, checklist, and audit integration rules. |
| **Implementation Roadmap** | [Global-Frontend-Implementation-Roadmap.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Implementation-Roadmap.md) | 13-stage future implementation sequence with strict dependency gating, risk mitigation, and validation criteria. |
| **Consolidated Phase Roadmap** | [Consolidated-Frontend-Phase-Roadmap.md](file:///d:/Projects/Finzone/Implementation-Plans/Consolidated-Frontend-Phase-Roadmap.md) | Master consolidated frontend phase roadmap & design system dependency matrix for all remaining phases (06–16). |

---

## 4. Current Repository Audit & Baseline

All design system specifications are strictly grounded in the actual Finzone codebase:

### 4.1 Framework & Build System
- **Framework:** Angular 19.2.0 (`@angular/core`, `@angular/router`, `@angular/forms`, `@angular/service-worker`).
- **Styling Architecture:** Tailwind CSS v4.3.4 (`tailwindcss`, `@tailwindcss/postcss`, `postcss`) integrated with Sass (`Frontend/src/styles.scss`).
- **Iconography Standard:** `@lucide/angular` (v1.69.0) providing clean, modern, minimal vector outline icons.
- **Component Model:** 100% Standalone Components with Angular Signals (`signal`, `computed`, `effect`) and `ChangeDetectionStrategy.OnPush`.
- **Typography Engine:** Universal Arabic & Latin typography (`IBM Plex Sans Arabic`, `Tajawal`, `Cairo`, and `system-ui`) with Cairo timezone datetime services (`CairoDateService`).
- **Hardware Integration:** Browser/Windows native thermal printing via `PrintManagerService` and `@media print` CSS rules, with 100% elimination of legacy QZ Tray.

### 4.2 Existing Layout vs. Proposed Design System
| Aspect | Current Implemented State | Proposed Global Design System Standard | Architectural Refinement Required |
|---|---|---|---|
| **Outer Viewport** | Edge-to-edge dark purple (`#100B18`) or light lavender (`#F7F5FA`). | Deep Sage Green canvas (`#AAB8AF`) with floating container. | Encapsulate viewport in outer background shell with inset margins. |
| **App Container** | Direct viewport container without floating borders or corner radii. | Floating off-white container (`#F3F5F3`) with 28px border radius & subtle shadow. | Refactor `AppShellComponent` to host floating main canvas. |
| **Sidebar Layout** | Edge-attached full-height sidebar (`h-screen`, `w-20` / `w-64`) with plum theme. | Detached floating vertical charcoal rectangle (`#17191C`), 24px radius, 92–96% height. | Replace edge-docked sidebar with floating rounded sidebar component. |
| **Sidebar Default** | Expanded on desktop (`sidebarCollapsed = signal(false)`). | **Collapsed by default on desktop** (60–64px width, tooltips on hover). | Update initial signal state to `collapsed = signal(true)` with local storage memory. |
| **Branding Colors** | Younes Perfumes theme (Dark Plum `#1C1426`, Gold Accent `#F2BE45`). | Multi-tenant SaaS palette (Sage `#AAB8AF`, Mint `#E9EFEB`, Lime `#E9FF78`, Charcoal `#17191C`). | Centralize token variables into theme-aware CSS custom properties. |
| **Tabs & Buttons** | Rectangular or rounded-lg buttons and flat table headers. | Rounded pill buttons (`rounded-full`) and pill navigation tabs. | Standardize `AppButtonComponent` and introduce `PillTabsComponent`. |
| **Dark Mode** | Custom `ThemeService` managing `[data-theme="dark"/"light"]`. | Fully preserved `ThemeService` supporting Finzone dark and light identity. | Retain `ThemeService` while migrating tokens to the new Finzone color system. |

---

## 5. Scope & Application Across Workspaces

The Global Frontend UI/UX Design System is universal across all Finzone operational workspaces:

```mermaid
graph LR
    DS["Global UI/UX Design System"] --> WS1["SaaS Platform Admin<br>(SuperAdmin Control Plane)"]
    DS --> WS2["Store Management<br>(Inventory, Products, Reports)"]
    DS --> WS3["Cashier POS Register<br>(High-Speed Sales & Returns)"]
    DS --> WS4["Windows Desktop App<br>(Offline WPF + WebView2)"]

    style DS fill:#E9FF78,stroke:#17191C,stroke-width:2px,color:#17191C
    style WS1 fill:#F3F5F3,stroke:#17191C,stroke-width:1px,color:#111315
    style WS2 fill:#F3F5F3,stroke:#17191C,stroke-width:1px,color:#111315
    style WS3 fill:#F3F5F3,stroke:#17191C,stroke-width:1px,color:#111315
    style WS4 fill:#F3F5F3,stroke:#17191C,stroke-width:1px,color:#111315
```

1. **SaaS Platform Administration (Phase 11):**
   - SuperAdmin tenant lifecycle monitoring, subscription tiers, platform telemetry, and audit logs.
   - Reuses the floating application shell and floating sidebar with platform-level navigation datasets.
2. **Store Back-Office Administration (Phases 04, 06, 07):**
   - Store settings, team access management, category/supplier directories, and custom thermal receipt configuration.
3. **Cashier POS Register Workspace (Phases 08, 14):**
   - High-speed product search, barcode scanning, draft suspension, and multi-tender settlement.
   - Retains full keyboard ergonomics (F-keys, Esc, Enter) within the floating shell layout.
4. **Windows Desktop Terminal (Phases 13, 14, 15, 16):**
   - Single-codebase reuse running inside Microsoft Edge WebView2.
   - Retains 100% visual parity with the web experience, adding offline sync status indicators and device registration banners.

---

## 6. Architectural Invariants & Non-Negotiable Rules

The following ten architectural invariants are permanently binding on all frontend development:

1. **Single Reusable Shell:** Every authenticated page must be rendered inside the shared `AppShellComponent`. Creating alternate, custom application layouts is strictly prohibited.
2. **Single Reusable Sidebar:** The floating collapsible sidebar component must be used across all workspaces. Workspaces configure items via input signals; they do not write separate sidebar components.
3. **No Hardcoded Hex Colors:** All component styles and templates must reference semantic design tokens (`var(--surface-canvas)`, `var(--accent-lime)`, `bg-[var(--surface-primary)]`) or standard Tailwind utility mappings. Hardcoded arbitrary hex values (e.g. `#100B18`, `#F2BE45`) in feature components are forbidden.
4. **Desktop Default Collapsed:** The navigation sidebar must default to its collapsed icon-only state on desktop viewports (>= 1024px) to maximize operational screen real estate.
5. **No Layout Shift on Expansion:** Expanding the sidebar must transition smoothly via GPU-accelerated CSS properties (`width`, `transform`) without causing content jank, clipping, or text reflow.
6. **Strict Pill Geometry:** Action buttons, search triggers, filter chips, and navigation tabs must use full pill radius (`rounded-full`). Data cards and container surfaces must use large rounded corners (20px–32px).
7. **RTL First with LTR Parity:** Arabic right-to-left (`dir="rtl"`) is the primary layout direction for store operations, with complete automated mirroring for English left-to-right (`dir="ltr"`).
8. **English Digits for Financial Data:** All prices, stock quantities, barcode sequences, and invoice numbers must render using standard Western Arabic numerals (`0-9`) to prevent ambiguity in fiscal records.
9. **Zero Regression on Cashier Ergonomics:** No design system styling change may diminish keyboard shortcut accessibility, barcode hardware wedge interception, or thermal print styling.
10. **Evidence-Based Acceptance:** Every frontend implementation phase must verify compliance with this design system using automated unit tests, visual inspection, and responsive layout audits.

---

## 7. Approval & Permanent Standard Reference

This document has been reviewed and approved as the Master Design System Specification for the Finzone platform. All subsequent implementation plans and coding-agent prompts are bound by its rules.
