# MONO POS – UI/UX Improvement Roadmap & Prioritization Plan
**Document ID:** MONO-AUDIT-10-ROADMAP  
**Audit Phase:** Pre-Phase 07 Complete Product Review  
**Date:** 2026-11-22  
**Status:** Audit Complete (Strictly Read-Only)  
**Target Environment:** Angular 19 Standalone, Tailwind CSS, TypeScript 5.6  

---

## 1. Executive Summary

This document outlines a structured, prioritized engineering roadmap designed to resolve all visual inconsistencies, theming deficits, and architectural debt identified in the pre-Phase 07 audit. 

To maintain delivery velocity without compromising structural integrity, work is categorized into four clear priority tiers:
- **Tier 1: Pre-Phase 07 Mandatory Fixes (Critical Blockers)** – Work that must be completed before starting Phase 07 features.
- **Tier 2: High-Priority Foundations (Phase 07 Core Enhancements)** – Component standardization and Platform Admin screens built in tandem with Phase 07.
- **Tier 3: Medium-Priority Cleanup (Rebranding & Storage Migration)** – Non-blocking debt cleanup.
- **Tier 4: Low-Priority Micro-Interactions & Visual Polish** – Subtle animations and delight factors.

---

## 2. Priority Tiers & Implementation Sequence

```
┌────────────────────────────────────────────────────────────────────────┐
│ TIER 1: CRITICAL BLOCKERS (Pre-Phase 07 Remediation Gate)              │
│ 1. Unified Theming for User Management (users/) & Sales Details        │
│ 2. Sidebar Collapsed Monogram Logo Restoration                         │
│ 3. Elimination of styles.scss Override Layer & Transition Kill-Switch  │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│ TIER 2: HIGH-PRIORITY (Phase 07 Core Scope)                            │
│ 4. Platform Administration UI & Routing (/platform/payments & /plans)  │
│ 5. Sales & Profit Visibility Scope Selector in User Management         │
│ 6. Wire Orphaned PricingCard & ManualPaymentModal Components           │
│ 7. Table Standardization (Convert Sales & Customers to app-data-table) │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│ TIER 3: MEDIUM-PRIORITY (Rebranding & Technical Debt)                  │
│ 8. Migrate Storage Keys from finzone_* to mono_*                       │
│ 9. Delete Orphaned finzone-logo.png Asset                              │
│ 10. Standardize Form Inputs with app-input Across All Modals           │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│ TIER 4: LOW-PRIORITY (Micro-Interactions & Polish)                     │
│ 11. Smooth 150ms Hover Transitions & Tactile Button Feedback           │
│ 12. POS Keypad Keyboard Shortcuts & Accessibility aria-labels          │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Detailed Work Breakdown Structure (WBS)

### 3.1 Tier 1: Critical Blockers (Pre-Phase 07 Mandatory)

#### Task 1.1: Re-Skin User Management Module
- **Target Files**:
  - `Frontend/src/app/features/users/user-create.component.ts`
  - `Frontend/src/app/features/users/user-edit.component.ts`
  - `Frontend/src/app/features/users/user-permissions.component.ts`
  - `Frontend/src/app/features/users/users-management.component.ts`
  - `Frontend/src/app/features/users/user-password-reset-modal.component.ts`
- **Actions**:
  - Replace all occurrences of `bg-[#1C1426]`, `bg-[#120B1A]`, `border-[#453157]`, and `text-[#F2BE45]` with native Tailwind classes: `bg-[#FFFFFF] dark:bg-[#1C1F23]`, `border-[#D0DCD2] dark:border-[#2D3339]`, `text-[#111315] dark:text-[#F3F5F3]`, and `text-[#111315] dark:text-[#E9FF78]`.
  - Validate high-contrast readability in both Light and Dark modes.

#### Task 1.2: Re-Skin Sales Invoice Details
- **Target File**: `Frontend/src/app/features/sales/sales-invoice-details.component.ts`
- **Actions**:
  - Replace legacy purple containers and gold badges with modern MONO tokens.
  - Apply `font-mono` to all monetary values and line item pricing for clean decimal alignment.

#### Task 1.3: Add Collapsed Monogram to Navigation Sidebar
- **Target File**: `Frontend/src/app/layout/sidebar/sidebar.component.ts`
- **Actions**:
  - In collapsed state (`collapsed() && !isMobileDrawer()`), render a compact 28x28px MONO brand icon above the expand toggle button so the brand remains visible on desktop.

#### Task 1.4: Refactor `styles.scss` & Restore Transitions
- **Target File**: `Frontend/src/styles.scss`
- **Actions**:
  - Remove `transition-property: none !important;` from `*`.
  - Introduce `.disable-transitions` utility scoped exclusively to theme-switching events.
  - Remove redundant `.bg-[#1C1426]` attribute selectors once components are re-skinned.

---

### 3.2 Tier 2: High Priority (Phase 07 Scope)

#### Task 2.1: Implement Platform Administration Module
- **New Files**:
  - `Frontend/src/app/features/platform/platform.routes.ts`
  - `Frontend/src/app/features/platform/payment-reviews-list.component.ts`
  - `Frontend/src/app/features/platform/payment-review-modal.component.ts`
  - `Frontend/src/app/features/platform/subscription-plans-manager.component.ts`
- **Actions**:
  - Create route `/platform` guarded by `platformAdminGuard`.
  - Connect to existing `PlatformPaymentsController` and `PlatformPlansController` endpoints.
  - In `SidebarComponent`, conditionally show "إدارة المنصة" section when `authService.isSuperAdmin()` is true.

#### Task 2.2: Implement Sales & Profit Visibility Scope in User Management
- **Target Files**:
  - `Frontend/src/app/features/users/user-create.component.ts`
  - `Frontend/src/app/features/users/user-edit.component.ts`
- **Actions**:
  - Add "نطاق الوصول إلى المبيعات والأرباح" section with `AllSales` and `OwnSalesOnly` radio cards.
  - Bind to user creation and update DTOs.
  - Enforce least-privilege default (`OwnSalesOnly` for Cashier).

#### Task 2.3: Wire Orphaned Subscription Components
- **Target Files**:
  - `Frontend/src/app/features/settings/settings-overview.component.ts`
  - `Frontend/src/app/shared/components/pricing-card/pricing-card.component.ts`
  - `Frontend/src/app/shared/components/manual-payment-modal/manual-payment-modal.component.ts`
- **Actions**:
  - Add subscription status card in Settings Overview.
  - Allow store owner to trigger `ManualPaymentModalComponent` to renew subscription.

#### Task 2.4: Convert Sales History & Customers to `app-data-table`
- **Target Files**:
  - `Frontend/src/app/features/sales/sales-history-list.component.ts`
  - `Frontend/src/app/features/sales/outstanding-invoices-list.component.ts`
  - `Frontend/src/app/features/customers/customers-list.component.ts`
- **Actions**:
  - Replace raw `<table>` with `app-data-table`.
  - Add mobile card responsive slots (`table-mobile-cards`).

---

### 3.3 Tier 3: Medium Priority (Cleanup & Rebranding)

#### Task 3.1: Rebrand LocalStorage & SessionStorage Keys
- **Target Files**: `index.html`, `theme.service.ts`, `auth.service.ts`, `lock.service.ts`, `session-restoration.service.ts`.
- **Actions**:
  - Migrate keys from `finzone_*` to `mono_*`.
  - Add backward-compatibility fallback to migrate existing user sessions seamlessly.

#### Task 3.2: Delete Orphaned Brand Assets
- **Target File**: `Frontend/src/assets/images/finzone-logo.png`
- **Actions**: Remove file from repository.

#### Task 3.3: Clean Up Code Comments
- Update legacy header comments referring to "FINZONE POS" across models, services, and routes to "MONO POS".

---

### 3.4 Tier 4: Low Priority (Delight & Micro-Interactions)

#### Task 4.1: Tactile Button & Card Feedback
- Add subtle 150ms hover and active scale effects (`active:scale-[0.98] transition-transform duration-150`) to primary CTA buttons.

#### Task 4.2: Numeric Keypad ARIA Labels
- Add descriptive `aria-label` attributes to cashier keypad buttons (`زر رقم 1`, `مسح`, `تأكيد`).

---

## 4. Recommended Execution Schedule

```
┌─────────────────────────────────┬─────────────────┬──────────────────────────┐
│ Phase Milestone                 │ Target Scope    │ Expected Deliverable     │
├─────────────────────────────────┼─────────────────┼──────────────────────────┤
│ Pre-Phase 07 Remediation Gate   │ Tier 1 Tasks    │ Clean, unified theming,  │
│ (Estimated: 1 Focused Sprint)   │ (Tasks 1.1–1.4) │ transitions restored     │
├─────────────────────────────────┼─────────────────┼──────────────────────────┤
│ Phase 07 Implementation         │ Tier 2 Tasks    │ Sales Scope, Platform    │
│ (Core Planned Phase)            │ (Tasks 2.1–2.4) │ Admin, Unified Tables    │
├─────────────────────────────────┼─────────────────┼──────────────────────────┤
│ Post-Phase 07 Polish            │ Tier 3 & 4      │ Storage key migration,   │
│                                 │ (Tasks 3.1–4.2) │ Micro-interactions       │
└─────────────────────────────────┴─────────────────┴──────────────────────────┘
```
