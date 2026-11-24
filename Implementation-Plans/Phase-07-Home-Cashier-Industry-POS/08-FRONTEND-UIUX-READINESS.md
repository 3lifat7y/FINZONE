# MONO – Phase 07 Pre-Implementation Audit
# Document 08: Frontend UI/UX Design System Readiness

**Document ID:** MONO-P07-AUDIT-08  
**Audit Date:** 2026-11-22  
**Target Solution:** `Frontend/src/` (Angular 19 Standalone, Tailwind CSS v4)  
**Classification:** Frontend UI/UX Architecture & Design System Readiness  

---

## 1. Design System & Theming Architecture

The MONO frontend is built on Angular 19.2 using Tailwind CSS v4 and custom CSS utility classes.

### 1.1 Dual Design System Fragmentation (Critical Debt)
The forensic audit confirms that the frontend currently contains **two conflicting visual languages**:

```
Visual Architecture Split:
├── Modern MONO Palette (Target Standard)
│   ├── Light Background: #F3F5F3 (Off-White / Soft Zinc)
│   ├── Dark Background:  #111315 (Deep Charcoal / Obsidian)
│   ├── Accent Fluorescent: #E9FF78 (Fluorescent Lime / Lemon)
│   ├── Neutral Borders:   #D0DCD2 (Light) / #2D3339 (Dark)
│   └── Found in: Onboarding Wizard, Topbar, Sidebar, Dashboard, POS Register
│
└── Legacy Finzone Palette (Deprecated Debt)
    ├── Dark Plum:        #1C1426 / #2D1A3B
    ├── Violet Surface:   #453157 / #362447
    ├── Amber / Gold:     #F2BE45 / #D99B32
    └── Found in: features/users/, sales-invoice-details.component.ts, parts of customers/
```

### 1.2 Stylesheet Monolith & Disabled Transitions
- **Monolith Size:** [Frontend/src/styles.scss](file:///d:/Projects/Finzone/Frontend/src/styles.scss) contains **1,320 lines** with over 350 `!important` declarations attempting to patch legacy components.
- **Frozen Micro-Interactions:** Lines 70-74 of `styles.scss` permanently freeze all transitions:
  ```scss
  *, *::before, *::after {
    transition-property: none !important;
    transition-duration: 0s !important;
  }
  ```
  This strips smooth hover feedback, drawer animations, and button presses across the entire app.
- **Required Remediation (Prerequisite 07.0):** Remove the global transition freeze and replace it with a scoped `.disable-transitions` class applied only during theme toggles.

---

## 2. Core Phase 07 View Readiness

### 2.1 Home / Operational Dashboard Readiness
- **Layout & Structure:** Ready. [dashboard-overview.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/dashboard/dashboard-overview.component.ts) implements an responsive layout with RTL support.
- **Loading Experience:** Skeleton shimmer grid handles initial load seamlessly.
- **Empty State:** `<app-empty-state>` is deployed for stores without sales today.
- **Actions & Shortcuts:** Global `F2` shortcut and "عملية بيع سريعة" button work reliably.
- **Readiness Verdict:** **HIGH READINESS** (Requires adding store identity to header, profit cards for Store Admins, and migrating low-stock to a backend endpoint).

---

### 2.2 Core POS Cashier Register Readiness
- **Layout & Structure:** Ready. [pos-cashier-register.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/pos/pos-cashier-register.component.ts) implements a split-screen cashier workspace.
- **RTL Alignment:** Correctly mirrors cart to right and catalog to left in accordance with Arabic RTL ergonomic standards.
- **Barcode & Hotkeys:** Hardware keyboard buffer and camera scanner operate without layout shift.
- **Receipt Modal:** `<app-simple-receipt-modal>` is cleanly integrated with `PrintManagerService` for instant 80mm printing.
- **Readiness Verdict:** **HIGH READINESS (PROTECTED)** (Preserve all core workflows; introduce capability-driven slots in left pane).

---

## 3. Sidebar, Branding & Navigation Audit

### 3.1 Collapsed Sidebar Brand Logo Omission
- **Audit Finding:** In [sidebar.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/layout/sidebar/sidebar.component.ts#L80-L86), when the desktop sidebar is collapsed (64px width), the `<app-brand-logo>` component is completely removed from the DOM:
  ```html
  @if (isMobileDrawer() || !collapsed()) {
    <!-- Expanded Header: Official MONO Brand Logo -->
    <app-brand-logo size="lg" forceTheme="dark" />
  } @else {
    <!-- Collapsed Header: Centered Restored Expand Toggle Button (No MONO logo) -->
    <div class="w-full h-full flex items-center justify-center">
      <button type="button" (click)="toggleCollapse.emit()">...</button>
    </div>
  }
  ```
- **Remediation:** In Phase 07.0, render a compact 28x28px MONO monogram icon in the collapsed header.

---

### 3.2 Topbar & Store Switcher
- **Component:** [store-switcher.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/layout/topbar/store-switcher.component.ts).
- Displays active store name, role badge, and a dropdown of available stores.
- Cleanly triggers `AuthService.switchStore()` upon selection.

---

## 4. Design Tokens & Reusable Component Catalog

| Component Primitive | Selector | Location | Standard Adoption Status |
| :--- | :--- | :--- | :---: |
| **Brand Logo** | `<app-brand-logo>` | `shared/components/brand-logo/` | Needs deployment in collapsed sidebar |
| **Button** | `<app-button>` | `shared/components/button/` | Ready; standardize 44px min touch target |
| **Input Field** | `<app-input>` | `shared/components/input/` | Ready; form controls in `users/` should adopt |
| **Badge** | `<app-badge>` | `shared/components/badge/` | Fully adopted across tables and headers |
| **Empty State** | `<app-empty-state>` | `shared/components/empty-state/` | Adopted in dashboard and POS cart |
| **Receipt Modal** | `<app-simple-receipt-modal>`| `features/pos/` | **PROTECTED:** Universal thermal printing |
| **Drafts Drawer** | `<app-active-drafts-drawer>`| `features/pos/` | Slide-out drawer ready |
| **Copy Invoice Button**| `<app-copy-invoice-button>`| `shared/components/` | Adopted in dashboard feed table |

---

## 5. UI/UX Remediation Tasks for Phase 07 Kickoff

Before Phase 07 feature development begins, the following styling remediation items should be addressed:

1. **Re-skin `features/users/`:** Replace legacy plum/gold colors with MONO Off-White/Charcoal/Lime tokens.
2. **Re-skin `sales-invoice-details.component.ts`:** Align invoice details container with modern design system.
3. **Restore Micro-Interactions:** Remove `transition-property: none !important` from `styles.scss:72`.
4. **Restore Collapsed Sidebar Logo:** Display compact MONO mark when sidebar is collapsed.
5. **Enlarge Table Action Pills:** Ensure all clickable table icons meet 38-44px touch guidelines.
