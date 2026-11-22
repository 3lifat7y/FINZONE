# MONO POS – Design System & Visual Consistency Audit
**Document ID:** MONO-AUDIT-02-DESIGN-SYSTEM  
**Audit Phase:** Pre-Phase 07 Complete Product Review  
**Date:** 2026-11-22  
**Status:** Audit Complete (Strictly Read-Only)  
**Target Environment:** Angular 19 Standalone, Tailwind CSS, TypeScript 5.6  

---

## 1. Executive Summary

This audit assesses the visual coherence, design token usage, color identity, typography, spacing, and micro-geometry across the MONO POS platform. 

The evaluation reveals a profound **Dual Palette Split** in the codebase:
1. **The Modern MONO Design Language**: Engineered around Warm Off-White (`#F3F5F3`), Sage (`#AAB8AF`), Deep Charcoal (`#111315`), and High-Energy Electric Lime (`#E9FF78`). This modern language powers the Login screen, Onboarding Wizard, POS Cashier screen, Topbar Header, and Sidebar.
2. **The Legacy Finzone Palette**: Characterized by Dark Purple/Plum surfaces (`#1C1426`, `#30213D`), Violet borders (`#453157`), and Warm Gold accents (`#F2BE45`, `#D99B32`). This legacy palette persists across the entire User Management module (`users/`), Completed Sales Invoice Details (`sales-invoice-details`), Customer details, and several modal dialogs.

Instead of refactoring legacy templates to utilize semantic tokens, previous development cycles introduced a massive, fragile monkey-patching override layer in `styles.scss` (over 1,320 lines) to forcibly restyle hardcoded Tailwind classes.

---

## 2. Palette Architecture & The Dual Split

### 2.1 The Two Competing Color Systems

```
┌───────────────────────────────────────────────┐     ┌───────────────────────────────────────────────┐
│           MODERN MONO PALETTE                 │     │          LEGACY FINZONE PALETTE               │
│ (Login, Onboarding, POS, Header, Sidebar)     │     │ (Users Management, Sales Details, Customers)  │
├───────────────────────────────────────────────┤     ├───────────────────────────────────────────────┤
│ • Background: #F3F5F3 (Warm Off-White)        │     │ • Background: #1C1426 (Deep Plum/Purple)      │
│ • Dark Background: #0F1113 / #1C1F23          │     │ • Sub-surface: #30213D (Muted Violet)         │
│ • Surface Neutral: #E9EFEB (Soft Mint)        │     │ • Borders: #453157 (Dull Violet Border)       │
│ • Brand Accent: #E9FF78 (Electric Lime)       │     │ • Brand Accent: #F2BE45 (Warm Gold)           │
│ • Primary CTA: #E9FF78 (Black Text #111315)   │     │ • Secondary Accent: #D99B32 (Dark Amber)      │
│ • Text Primary: #111315 (Deep Charcoal)       │     │ • Text Primary: #F4EFF8 (Off-White/Lavender)  │
│ • Text Muted: #5A6860 / #8B9690               │     │ • Text Muted: #B9AFC2 (Muted Lavender)        │
└───────────────────────────────────────────────┘     └───────────────────────────────────────────────┘
```

### 2.2 Token Definition in `tokens.scss`

In `Frontend/src/assets/styles/tokens.scss`, tokens are cleanly defined for both Light and Dark modes:
- `--app-outer-bg`: `#AAB8AF` (Light) / `#0F1113` (Dark)
- `--app-container-bg`: `#F3F5F3` (Light) / `#1C1F23` (Dark)
- `--surface-primary`: `#FFFFFF` (Light) / `#242A30` (Dark)
- `--surface-secondary`: `#E9EFEB` (Light) / `#2D353D` (Dark)
- `--accent-lime`: `#E9FF78`
- `--btn-primary-bg`: `#E9FF78`

However, lines 47–50 of `tokens.scss` reveal the legacy compromise:
```scss
--accent-gold: #E9FF78;           /* Backward alias mapped to Lime */
--accent-gold-hover: #D7EE58;
--accent-gold-soft: rgba(233, 255, 120, 0.20);
--accent-plum: #17191C;
```
Token aliases were created to point old variable names to new values, but dozens of components bypassed CSS variables entirely and hardcoded hex values in inline Tailwind arbitrary classes (e.g., `class="bg-[#1C1426] border-[#453157] text-[#F2BE45]"`).

---

## 3. Typography & Font Consistency Audit

### 3.1 Primary Font Family

The universal Arabic typography standard is defined in `Frontend/src/styles.scss` (lines 7–9):
```css
:root {
  --font-family-base: 'IBM Plex Sans Arabic', 'Tajawal', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}
```
In `Frontend/src/index.html`, Google Fonts loads weights `300, 400, 500, 600, 700` for `IBM Plex Sans Arabic`, and `400, 500, 700` for `Tajawal`.

### 3.2 Typography Deficits Identified

1. **Heading Weight Inconsistencies**:
   - `OnboardingWizardComponent`: Uses `text-2xl font-black` for headers.
   - `PosCashierRegisterComponent`: Uses `text-lg font-bold`.
   - `UserCreateComponent`: Uses `text-xl font-bold font-sans`.
   - `CategoriesListComponent`: Uses `text-base sm:text-lg font-bold`.
   No centralized typographic scale classes (`.page-title`, `.section-heading`) are consistently applied.
2. **Numbers & Currency Representation (`font-mono`)**:
   - In financial applications, numerical figures must use tabular figures (`font-mono` or `tnum`) to ensure aligned decimals.
   - In `sales-history-list.component.ts` and `dashboard-overview.component.ts`, amounts are wrapped in `font-mono font-bold text-[#111315] dark:text-[#E9FF78]`.
   - However, in `sales-invoice-details.component.ts`, unit prices use `font-bold text-[#F4EFF8]` without `font-mono`, resulting in uneven vertical decimal alignment in tables.
   - In `users-management.component.ts`, phone numbers are set to `font-mono text-sm text-[#F4EFF8]` with `dir="ltr"`, but in `user-create.component.ts`, phone inputs lack explicit LTR enforcement, causing cursor jumping when typing Egyptian mobile numbers starting with `01`.

---

## 4. Spacing, Geometry & Corner Radius Audit

### 4.1 Corner Radius Fragmentation

The design system specification establishes a unified geometry:
- Outer application container: `rounded-[28px]`
- Navigational sidebar: `rounded-[24px]`
- Enterprise data tables: `rounded-[24px]`
- Major cards & containers: `rounded-2xl` (`16px`)
- Form inputs & buttons: `rounded-xl` (`12px`–`14px`)
- Interactive pills & action tags: `rounded-full` (`9999px`)

**Actual Codebase Deviations:**
- `DataTableComponent`: Correctly enforces `rounded-[24px]`.
- `CategoriesListComponent` cards: Use `rounded-xl` (`12px`).
- `CustomerDetailsComponent` ledger: Uses `rounded-xl border-[#453157]` (`12px`).
- `UserCreateComponent` containers: Use `rounded-2xl` with `p-6`.
- `PosCashierRegisterComponent` keypad buttons: Use `rounded-xl` (`12px`) while `ButtonComponent` enforces `rounded-full` pills.
This creates a subtle visual clash between pill-shaped buttons (`rounded-full`) in modal dialogs and boxy buttons (`rounded-xl` or `rounded-lg`) in user management and POS.

---

## 5. Micro-Interactions & The Global CSS Kill-Switch

### 5.1 Critical Architectural Finding: Transitions Disabled Globally

In `Frontend/src/styles.scss` (lines 67–75):
```scss
/* Instantaneous Theme Switching & High-Performance Interactive Properties */
/* Completely eliminated all transitions, animations, and GPU blur filters for immediate responsiveness */
*,
*::before,
*::after {
  transition-property: none !important;
  transition-duration: 0s !important;
}
```

**Consequences:**
1. **Broken Micro-Interactions**: Any Tailwind transition class written in templates (e.g., `transition-colors`, `duration-200`, `hover:scale-105`) is completely nullified by the `!important` rule on the universal selector `*`.
2. **Abrupt Hover States**: Hovering over buttons, navigation links, and table rows produces harsh, instantaneous color flashes rather than polished 150ms–200ms transitions.
3. **Rigid Modals and Drawers**: Drawers and modal backdrops cannot fade or slide smoothly.

**Root Cause**:  
This nuclear rule was added to prevent visible flashing of mismatched colors during theme toggling between Light and Dark modes. The correct engineering solution is to suppress transitions *only during the brief theme-switching event* (e.g. by applying a temporary `.theme-transitioning` class to `<html>` for 100ms), rather than permanently disabling all CSS transitions application-wide.

---

## 6. Recommendations & Design System Alignment Plan

1. **Deprecate Legacy Hex Overrides**: Eliminate all `.bg-[#1C1426]` and `.text-[#F2BE45]` overrides from `styles.scss`.
2. **Migrate Legacy Screens to Native Tokens**: Refactor `users/` and `sales-invoice-details/` to use standard Tailwind classes backed by MONO tokens (`bg-white dark:bg-[#1C1F23]`, `border-[#D0DCD2] dark:border-[#2D3339]`, `text-[#111315] dark:text-[#F3F5F3]`).
3. **Restore Micro-Interactions**: Remove `transition-property: none !important` from `*` in `styles.scss` and introduce an isolated zero-transition guard that only triggers during theme changes.
4. **Standardize Corner Geometry**: Enforce `rounded-xl` for form controls and keypad buttons, `rounded-full` for status badges and primary header actions, and `rounded-[24px]` for major data containers.
