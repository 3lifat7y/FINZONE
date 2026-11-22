# MONO POS – Buttons, Forms & Tables UI/UX Audit
**Document ID:** MONO-AUDIT-07-MICRO-UI  
**Audit Phase:** Pre-Phase 07 Complete Product Review  
**Date:** 2026-11-22  
**Status:** Audit Complete (Strictly Read-Only)  
**Target Environment:** Angular 19 Standalone, Tailwind CSS, TypeScript 5.6  

---

## 1. Executive Summary

This audit performs a forensic evaluation of the foundational micro-UI elements across MONO POS: **Buttons & Action Controls**, **Form Inputs & Validation**, and **Data Tables & Mobile Grids**.

While dedicated, high-quality shared primitives (`app-button`, `app-input`, `app-data-table`) exist in `src/app/shared/components/`, their adoption is fragmented. Multiple modules implement ad-hoc HTML controls with disparate heights (ranging from 32px to 48px), conflicting focus rings, divergent border radii, and custom table markups that lack mobile responsiveness.

---

## 2. Buttons & Action Controls Audit

### 2.1 The `ButtonComponent` Primitive (`app-button`)

- **File Path**: `Frontend/src/app/shared/components/button/button.component.ts`
- **Supported Variants**: `primary` (#E9FF78), `secondary` (#17191C), `success` (#10B981), `danger` (#EF4444), `edit` (#3B82F6), `warning` (#F59E0B), `print` (#0F766E), `outline`, `ghost`, `keypad`.
- **Supported Sizes**: `sm`, `md`, `lg`, `keypad`.
- **Strengths**:
  - Enforces minimum 44px touch targets (`min-h-[44px]` for md/lg).
  - Built-in accessible SVG loading spinner with `disabled` binding.
  - Full-pill geometry (`rounded-full`) matching MONO design tokens.

### 2.2 Button Fragmentation in Feature Components

Despite the availability of `app-button`, many components write raw `<button>` elements with conflicting styles:

| Feature / Screen | Button Implementation | Height | Border Radius | Accent / Color Used |
| :--- | :--- | :--- | :--- | :--- |
| **`app-button` Primitive** | Shared Component | **44px / 48px** | `rounded-full` | `#E9FF78` (Electric Lime) |
| **POS Cashier Register** | Raw `<button>` | **48px / 56px** | `rounded-xl` / `rounded-2xl` | `#E9FF78` (Lime) + `#10B981` (Cash) |
| **User Create / Edit** | Raw `<button>` | **40px** | `rounded-xl` | `#F2BE45` (Legacy Gold) |
| **Categories List** | Raw `<button>` + `app-button` | **36px / 40px** | `rounded-lg` / `rounded-xl` | Mixed (`#F2BE45` & `#E9FF78`) |
| **Sales History Table** | Raw `<button>` (Pills) | **32px** (Sub-standard)| `rounded-lg` | `#30213D` (Plum) |
| **Onboarding Wizard** | Raw `<button>` | **44px** | `rounded-xl` | `#E9FF78` (Lime) |

### 2.3 Critical Button Usability Findings

1. **Sub-40px Touch Targets in Tables**:  
   Action buttons in `sales-history-list.component.ts` and `outstanding-invoices-list.component.ts` have heights of `32px` (`py-1 px-2.5 text-xs`). On mobile and touch tablet terminals, operators struggle to tap these small targets without mis-tapping adjacent rows.
2. **Disabled State Visual Disparity**:  
   - `app-button` uses `disabled:opacity-50 disabled:cursor-not-allowed`.
   - Raw buttons in `user-create.component.ts` rely on global CSS which forces `background: #DFE7E1 !important` in Light Mode, making the disabled submit button look like an empty grey block with invisible text.

---

## 3. Form Inputs & Validation Audit

### 3.1 The `InputComponent` Primitive (`app-input`)

- **File Path**: `Frontend/src/app/shared/components/input/input.component.ts`
- **Implements**: `ControlValueAccessor` (seamless integration with Reactive Forms `formControlName`).
- **Features**:
  - Minimum 44px height (`min-h-[44px]`).
  - Integrated currency prefix (`ج.م` in LTR position).
  - Integrated barcode scanner icon slot.
  - Dedicated error message container (`text-xs text-[#EF4444]`).
  - Electric Lime focus ring (`focus:ring-2 focus:ring-[#E9FF78]/30`).

### 3.2 Form Input Deficits in Feature Views

`app-input` is utilized in only **4 modals** across the application. All major forms—including the User Creation Form, POS Fast Checkout, Customer Edit Modal, and Onboarding Wizard—use ad-hoc `<input>` tags:

1. **Inconsistent Border Radii & Heights**:  
   - Raw inputs in `user-create.component.ts`: `py-2.5 px-4 rounded-xl text-sm bg-[#120B1A] border-[#453157]`. Height is ~42px.
   - Raw inputs in `category-create-edit-modal`: `py-2 px-3.5 rounded-lg text-sm`. Height is ~38px.
   - Raw inputs in `onboarding-wizard`: `py-3 px-4 rounded-xl text-base`. Height is 48px.
2. **Missing Input Masking & Numerical Alignment**:  
   - When entering phone numbers or national IDs, inputs lack automatic hyphenation or formatting.
   - When typing in currency fields, decimal points and thousands separators are not formatted until the input loses focus.
3. **RTL Validation Error Alignment**:  
   - In several raw input forms, validation error messages appear with default left alignment or lack an error icon, making them easy to miss on high-resolution widescreen monitors.

---

## 4. Tables & Data Grids Audit

### 4.1 The `DataTableComponent` Primitive (`app-data-table`)

- **File Path**: `Frontend/src/app/shared/components/data-table/data-table.component.ts`
- **Architecture**:
  - Encloses table in `rounded-[24px]` outer frame with light border.
  - Header uses Soft Mint `#E9EFEB` in Light Mode and `#1E242B` in Dark Mode.
  - Supports automatic mobile card view (`hasMobileCards="true"` renders `block md:hidden`).
  - Built-in pagination footer slot.

### 4.2 Table Implementation Comparison

| Page / Component | Table Primitive Used | Mobile Card View? | Sticky Header? | Numeric Alignment (`font-mono`) |
| :--- | :--- | :--- | :--- | :--- |
| `ProductsListComponent` | **`app-data-table`** | Yes (Custom Slot) | No | Partial |
| `InventoryListComponent` | **`app-data-table`** | Yes (Custom Slot) | No | Yes |
| `CategoriesListComponent` | **`app-data-table`** | Yes (Custom Slot) | No | Partial |
| `SuppliersListComponent` | **`app-data-table`** | Yes (Custom Slot) | No | No |
| `PurchasesListComponent` | **`app-data-table`** | Yes (Custom Slot) | No | Yes |
| `SalesHistoryListComponent` | **Raw `<table>`** | **No** (Horizontal scroll only) | No | Yes |
| `OutstandingInvoicesListComponent` | **Raw `<table>`** | **No** (Horizontal scroll only) | No | Yes |
| `CustomersListComponent` | **Raw `<table>`** | **No** (Horizontal scroll only) | No | Yes |
| `UsersManagementComponent` | **Raw `<table>`** | Yes (Ad-hoc mobile cards) | No | Yes |
| `CustomerDetailsComponent` | **Raw `<table>`** | **No** (Horizontal scroll only) | No | Yes |

### 4.3 Key Table Usability Deficits

1. **Lack of Sticky Headers in Long Tables**:  
   None of the tables implement sticky headers (`sticky top-0 z-10`). When an operator scrolls through 50+ sales invoices or inventory items, column titles disappear, making it difficult to associate numbers with their respective headers (e.g., distinguishing total invoice amount from paid amount).
2. **Missing Mobile Card Views in Sales & Customers**:  
   `SalesHistoryListComponent` and `CustomersListComponent` do not implement mobile card transformations. On smartphone screens, operators must scroll horizontally across a wide table with 8 columns, resulting in high cognitive load and poor cashier mobility.
3. **Inconsistent Empty States**:  
   While `ProductsListComponent` and `CategoriesListComponent` display rich `app-empty-state` illustrations with actionable "Add Product" buttons, `CustomersListComponent` displays a bare text string when no customers match the search criteria.

---

## 5. Remediation Recommendations

1. **Standardize All Action Buttons to 44px Minimum**:
   Ensure all table row actions and modal buttons adhere to a minimum 44px touch target height.
2. **Migrate Raw Forms to `app-input`**:
   Refactor `UserCreateComponent`, `UserEditComponent`, and `CustomerCreateEditModalComponent` to utilize `app-input`.
3. **Unify All Data Tables under `app-data-table`**:
   Refactor `SalesHistoryListComponent`, `OutstandingInvoicesListComponent`, and `CustomersListComponent` to adopt `app-data-table` with dedicated mobile card slots.
4. **Implement Sticky Table Headers**:
   Add `sticky top-0 z-10` to `app-data-table thead` so that header rows remain visible during vertical scrolling.
