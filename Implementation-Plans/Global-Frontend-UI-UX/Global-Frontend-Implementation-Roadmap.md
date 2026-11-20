# FINZONE — GLOBAL FRONTEND IMPLEMENTATION ROADMAP
## STAGED ROLLOUT PLAN, DEPENDENCY GATES & PRODUCTION ACCEPTANCE CRITERIA

**Document:** `Global-Frontend-Implementation-Roadmap.md`  
**Location:** `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Implementation-Roadmap.md`  
**Status:** Approved Permanent Architectural Specification  
**Parent Document:** [Global-Frontend-UI-UX-Design-System.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md)  
**Execution State:** **Planning & Documentation Only — Do Not Execute Until Explicit Owner Approval**  
**Author:** Senior Frontend Architect & Technical Program Manager  
**Date:** November 21, 2026  

---

## 1. Executive Implementation Strategy

The transition of Finzone from its legacy single-store luxury plum theme to the unified, multi-tenant Global Frontend UI/UX Design System is structured into **13 sequential, test-verified stages**.

This phased roadmap ensures zero disruption to existing POS sales workflows, zero regression in automated unit/E2E test suites, and strict preservation of offline desktop capabilities.

```mermaid
gantt
    title Finzone Global Frontend Design System Rollout Roadmap
    dateFormat  X
    axisFormat  Stage %s
    
    section Foundation & Tokens
    Stage 01 - Design Tokens Architecture           :active, 1, 2
    Stage 02 - Global Application Shell             :2, 3
    Stage 03 - Floating Collapsible Sidebar         :3, 4
    Stage 04 - Global Navigation & Tooltips         :4, 5
    Stage 05 - Typography & Live Cairo Header       :5, 6
    
    section Component Modernization
    Stage 06 - Shared Action & Pill Components      :6, 7
    Stage 07 - Data Display, Tables & Badges        :7, 8
    Stage 08 - Form Controls & Barcode Inputs       :8, 9
    Stage 09 - Overlays, Modals & Toast System      :9, 10
    
    section Platform Hardening
    Stage 10 - Responsive Multi-Device Adaptations  :10, 11
    Stage 11 - WCAG AA/AAA Accessibility Audit      :11, 12
    Stage 12 - Existing Page Adoption Cycle         :12, 13
    Stage 13 - Visual Regression & Certification    :13, 14
```

---

## 2. Detailed Implementation Stages

### Stage 01: Centralized Design Tokens Architecture
- **Objective:** Deploy the complete Finzone design token system into `Frontend/src/assets/styles/tokens.scss` and wire it into Tailwind CSS v4 `@theme`.
- **Key Tasks:**
  1. Define `:root`, `[data-theme="light"]`, and `[data-theme="dark"]` CSS custom properties for Sage, Off-White Canvas, Charcoal, Mint, and Lime.
  2. Implement semantic status colors (Success, Warning, Danger, Info) with verified contrast ratios.
  3. Map tokens into Tailwind CSS v4 `@theme` configuration in `Frontend/src/styles.scss`.
- **Verification Gate:** Verify light/dark theme switching via `ThemeService` without layout flicker or unmapped CSS variables.

---

### Stage 02: Global Application Shell Architecture
- **Objective:** Refactor `AppShellComponent` (`Frontend/src/app/layout/shell/app-shell.component.ts`) to implement the nested floating container architecture.
- **Key Tasks:**
  1. Frame the outer browser viewport in Outer Sage (`bg-outer-sage`, padding `16px–24px`).
  2. Implement the floating main application container (`bg-main-canvas`, `rounded-container` 28px, `shadow-floating`).
  3. Provide full fluid responsive collapse on mobile devices (`< 768px`).
- **Verification Gate:** Shell renders smoothly across all viewport widths with zero horizontal overflow or clipping.

---

### Stage 03: Floating Collapsible Sidebar Standard
- **Objective:** Re-engineer `SidebarComponent` into the detached, rounded floating vertical rectangle (`#17191C`).
- **Key Tasks:**
  1. Set desktop default state to **collapsed** (`64px` width, floating with `16px` inset margins).
  2. Implement smooth CSS transition to expanded mode (`240px` width) with no content layout jump.
  3. Align top brand squircle glyph and bottom operator profile avatar.
  4. Persist collapsed/expanded preference in `localStorage`.
- **Verification Gate:** Unit tests verify toggle state emission, signal reactivity, and preference persistence.

---

### Stage 04: Global Navigation & Tooltip Engine
- **Objective:** Standardize sidebar navigation items, active pill indicators, and floating tooltip bubbles.
- **Key Tasks:**
  1. Integrate outline vector icons (`@lucide/angular`) with active Electric Lime accent dot (`#E9FF78`).
  2. Build accessible, lightweight floating tooltip for collapsed mode with zero screen clipping.
  3. Add keyboard shortcut navigation (`Ctrl + \` toggle, `ArrowUp`/`ArrowDown` focus traversal).
- **Verification Gate:** Keyboard-only test audit verifies complete focus traversal and screen-reader tooltip announcements.

---

### Stage 05: Typography, Header Clock & Bilingual Alignment
- **Objective:** Align the operational header bar with universal Arabic/Latin typography and standard numeric formatting.
- **Key Tasks:**
  1. Enforce `IBM Plex Sans Arabic` as primary Arabic typeface, with `Inter` for Latin text and `JetBrains Mono` for numbers.
  2. Restyle the centered live Cairo date/time pill (`CairoDateService`) with standard English digits (`0-9`).
  3. Re-skin the operator profile dropdown and theme toggle button into 44px rounded-full pill buttons.
- **Verification Gate:** Confirm standard English numerals display consistently across all header timestamps and active routes.

---

### Stage 06: Shared Core Action & Navigation Components
- **Objective:** Refactor and standardize buttons, tabs, and breadcrumbs to the pill geometry standard.
- **Key Tasks:**
  1. Update `AppButtonComponent` to support `rounded-full` pill geometry with Primary (Lime), Secondary (Charcoal), Neutral (Mint), and Danger variants.
  2. Implement reusable `PillTabsComponent` with smooth active slide transitions for sub-view filtering.
  3. Standardize `BreadcrumbsComponent` with Lucide chevron separators.
- **Verification Gate:** 100% of button unit tests pass with loading spinners, disabled states, and keyboard activation verified.

---

### Stage 07: Data Display, Tables & Status Badges
- **Objective:** Modernize data presentation cards, tabular grids, and status badges.
- **Key Tasks:**
  1. Build `MetricCardComponent` (rounded 24px white card, prominent monospace KPI value, trend pill).
  2. Enhance `AppTableComponent` with soft mint sticky headers (`#E9EFEB`), generous padding (`py-3.5`), and automatic mobile card view.
  3. Refactor `AppBadgeComponent` into full pill geometry (`rounded-full`) for all lifecycle states.
  4. Create `EmptyStateComponent` and lightweight CSS skeleton placeholders.
- **Verification Gate:** Table renders cleanly with 100+ simulated rows and smoothly adapts to card view on mobile screens (`< 768px`).

---

### Stage 08: Form Controls & Barcode Inputs
- **Objective:** Standardize form inputs, search bars, selects, switches, and barcode scanner listeners.
- **Key Tasks:**
  1. Refactor `AppInputComponent` with rounded 12px–14px geometry, 44px minimum height, and clear validation error states.
  2. Build `SearchFieldComponent` as a rounded-full pill with embedded search icon and debounced event emission.
  3. Implement `AppSwitchComponent` toggle switch with Electric Lime active track.
  4. Ensure hardware keyboard wedge barcode scanner listeners remain fully operational without focus loss.
- **Verification Gate:** Reactive form validation and barcode scanner input tests pass with zero regression.

---

### Stage 09: Overlay, Dialog & Notification System
- **Objective:** Align modals, slide-out drawers, and toast alerts with the Finzone design system.
- **Key Tasks:**
  1. Refactor `AppModalComponent` with large rounded corners (`rounded-3xl`), deep charcoal backdrop, focus trap, and Escape key dismissal.
  2. Restyle `DrawerComponent` (e.g. Active Drafts `F7`) with smooth slide-in transitions from the trailing edge.
  3. Re-skin `ToastComponent` into floating charcoal pill notifications positioned at the bottom-start corner.
- **Verification Gate:** Modals trap focus correctly, prevent background scroll, and close seamlessly on Escape or backdrop click.

---

### Stage 10: Multi-Device Responsive System
- **Objective:** Audit and harden responsive layout across Desktop, Tablet, and Mobile devices.
- **Key Tasks:**
  1. Verify floating shell containment on wide monitors (`>= 1280px`).
  2. Validate 2-column stacking and compact sidebar overlay on tablets (`768px–1023px`).
  3. Test full-bleed mobile container with slide-out drawer on smartphones (`< 768px`).
  4. Confirm all interactive touch targets meet or exceed `44px x 44px`.
- **Verification Gate:** Mobile device test matrix (iOS Safari, Android Chrome) confirms zero horizontal overflow and smooth touch scrolling.

---

### Stage 11: Web Accessibility (WCAG 2.1 AA/AAA) Hardening
- **Objective:** Perform rigorous accessibility verification and screen-reader certification.
- **Key Tasks:**
  1. Audit color contrast across all light and dark mode surfaces using automated tools (`axe-core`).
  2. Verify visible focus rings (`:focus-visible` with 2px Lime outline) on every interactive element.
  3. Audit ARIA landmarks, roles, live regions, and screen-reader announcements.
  4. Enforce `prefers-reduced-motion` compliance.
- **Verification Gate:** Automated accessibility test suite achieves 100% compliance with zero critical or serious violations.

---

### Stage 12: Existing Page Migration & Adoption Cycle
- **Objective:** Sequentially adopt the design system across all existing feature modules.
- **Execution Order:**
  1. `features/dashboard`: Metric cards, daily turnover KPIs, recent sales table.
  2. `features/pos`: Cashier checkout register, quick product grid, cart total display, payment modal.
  3. `features/sales`: Invoices data table, receipt modal, filter pill tabs.
  4. `features/products` & `features/inventory`: Product master list, barcode printing modal, stock badges.
  5. `features/purchases`, `features/customers`, `features/suppliers`, `features/categories`: Standard tables and forms.
  6. `features/settings`: Auto-lock settings, user management, and store branding preview.
- **Verification Gate:** Every page maintains 100% of its existing business functionality and passing test coverage.

---

### Stage 13: Visual Regression Testing & Production Certification
- **Objective:** Execute comprehensive final validation prior to production release.
- **Key Tasks:**
  1. Run automated Playwright visual regression snapshots comparing against reference baselines.
  2. Execute complete automated test battery (`npm test` and `dotnet test`).
  3. Verify production build output: `npm run build:prod` (verifying bundle size, zero compilation warnings).
  4. Certify thermal printing isolation with zero visual leakage during `@media print`.
- **Verification Gate:** Formal sign-off and closure report delivered to project owner.

---

## 3. Strict Execution Boundary Reminder

> **CRITICAL ARCHITECTURAL DIRECTIVE:**
> This roadmap is **DOCUMENTATION AND PLANNING ONLY**.
> Neither this agent nor any subsequent agent may begin executing Stage 01 through Stage 13 without explicit, written instruction from the project owner.
