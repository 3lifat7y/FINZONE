# MONO POS – User Management UX & Access Control Audit
**Document ID:** MONO-AUDIT-05-USER-MANAGEMENT  
**Audit Phase:** Pre-Phase 07 Complete Product Review  
**Date:** 2026-11-22  
**Status:** Audit Complete (Strictly Read-Only)  
**Target Environment:** Angular 19 Standalone, Tailwind CSS, TypeScript 5.6  

---

## 1. Executive Summary

This audit evaluates the User Management and Access Control subsystem in MONO POS (`Frontend/src/app/features/users/`). The module encompasses user account listing, operator creation, profile editing, password resets, and granular section-level permissions.

The UX audit reveals that while the technical authorization and state management logic are robust (enforced by `adminGuard`, `UsersService`, and backend identity controllers), the user interface is **the most visually decoupled and outdated module in the entire application**. It remains completely styled with the legacy deep purple and gold theme (`#1C1426`, `#453157`, `#F2BE45`), lacks visual hierarchy in its permissions matrix, and requires UX restructuring prior to the introduction of the planned **Sales & Profit Visibility Scope** in Phase 07.

---

## 2. Module Views & Routing Inventory

User management routes are guarded by `adminGuard` and mounted under `/settings/users`:

```
/settings/users
 ├── /                 (UsersManagementComponent)
 ├── /create           (UserCreateComponent)
 ├── /:id/edit         (UserEditComponent)
 └── /:id/permissions  (UserPermissionsComponent)
```
In addition, `UserPasswordResetModalComponent` serves as a child modal triggered from `UsersManagementComponent`.

---

## 3. Visual Styling & Color Isolation Deficit

### 3.1 The Legacy Theme Island

Across all 5 components in `features/users/`:
- **Containers & Cards**: Styled with `bg-[#1C1426]` and `border-[#453157]`.
- **Accent Elements & Badges**: Styled with `bg-[#F2BE45]` (Gold) and `text-[#F2BE45]`.
- **Text Headings**: Hardcoded to `text-[#F4EFF8]` (Light Lavender).
- **Secondary Labels**: Hardcoded to `text-[#B9AFC2]`.
- **Form Inputs**: Styled with `bg-[#120B1A]` (Near-Black Plum) and `border-[#453157]`.

### 3.2 Visual Clash with Global Shell

When an administrator navigates from the modern Off-White/Charcoal MONO Dashboard (`#F3F5F3` / `#E9EFEB` / `#E9FF78`) to `/settings/users`, the screen abruptly turns into a dark plum/violet interface. This visual discord gives the impression of two separate applications stitched together.

---

## 4. UX & Usability Analysis of Specific Workflows

### 4.1 Create User Form (`user-create.component.ts`)

#### Breadcrumb Navigation & Header:
- Provides a clear 4-level breadcrumb (`الرئيسية / إعدادات النظام / إدارة المستخدمين / إضافة مستخدم جديد`), which aids wayfinding.
- The return button (`العودة لقائمة المستخدمين`) uses `min-h-[40px]`, which is slightly below the recommended 44px mobile touch target standard.

#### Form Layout:
- Grouped into two main cards:
  1. **Personal Information & Login Credentials**: Full Name, Phone Number, Password, Role (`StoreAdmin` vs `CashierOperator`).
  2. **Allowed System Sections (Permissions)**: Checkbox grid of authorized sections.

#### Password Visibility Toggle:
- In `user-create.component.ts` (lines 142–167), the password field features an eye icon button to toggle password masking (`showPassword` signal).
- *Finding*: While the toggle functions correctly, the button lacks an explicit `type="button"` attribute in some iterations, which can inadvertently trigger form submission in standard HTML forms. Furthermore, the icon color is hardcoded to `text-[#B9AFC2]` instead of the accessible theme token.

#### Role Selector:
- Uses a dropdown `<select>` element styled with plum background (`#120B1A`).
- *UX Deficit*: For a choice between two primary operational roles (`مدير فرع` vs `كاشير / مشغل نقاط بيع`), a segmented toggle or radio cards with descriptions (explaining the access implications of each role) would provide far clearer ergonomics than a simple dropdown.

---

### 4.2 Section Permissions Matrix (`user-permissions.component.ts` & `user-create.component.ts`)

In both `user-create.component.ts` and `user-permissions.component.ts`, section permissions are loaded from `SectionMetadataDto`:
```typescript
availableSections = [
  'Dashboard', 'Sales', 'Products', 'Inventory', 
  'Purchases', 'Customers', 'Categories', 'Suppliers', 'Settings'
];
```

#### UX Deficits in the Permissions Grid:
1. **Flat Checkbox Wall**:  
   The 9 sections are displayed as a flat 2-column or 3-column grid of identical checkboxes. There is no logical grouping (e.g., *Core Operations: POS & Sales* vs. *Inventory & Catalog: Products, Categories, Stock* vs. *Administration: Settings & Users*).
2. **Missing Granular Explanation**:  
   Each checkbox only displays the section name (e.g., `المبيعات`). An administrator cannot discern whether granting `المبيعات` also grants invoice cancellation, discount authority, or refund privileges.
3. **Checkbox Touch Targets**:  
   Checkboxes use standard browser checkboxes (`h-4 w-4`) inside cards without full-card click targets. Users must precisely hit the small 16px square on touch screens.
4. **"Select All" / "Presets" Missing**:  
   There is no fast preset action (e.g., `صلاحيات كاشير قياسي`, `صلاحيات أمين مخزن`, `تحديد الكل`). Administrators must manually check 7–9 individual boxes for every new hire.

---

### 4.3 Users Management Table (`users-management.component.ts`)

#### Table vs. Card Layout:
- Desktop renders a standard `<table>` with columns: User Name, Phone, Role, Status, Creation Date, Actions.
- Mobile transforms into stacked cards, which is commendable.

#### Actions Menu / Buttons:
- Table actions (Edit, Permissions, Reset Password, Deactivate) are rendered as small pill buttons directly in the row.
- *UX Deficit*: On medium desktop screens (1024px–1280px), row action buttons crowd each other, forcing text labels like `إعادة تعيين PIN` to wrap awkwardly into two lines.
- These action buttons should be consolidated into a clean, unified dropdown menu or high-contrast icon buttons with accessible tooltips.

---

## 5. Phase 07 Integration Readiness: Sales & Profit Data Visibility Scope

The user request specifies adding a dedicated authorization section in `UserCreateComponent` and `UserEditComponent`:
**"نطاق الوصول إلى المبيعات والأرباح"**
- **Option A**: All Sales & Profits (`AllSales`)
- **Option B**: Own Sales & Profits Only (`OwnSalesOnly`)

### 5.1 UX Design Recommendations for Scope Selector

1. **Placement**:  
   Place immediately below the **Role** selection field and above the **Section Permissions** matrix.
2. **UI Component Pattern**:  
   Use a **Two-Option Interactive Radio Card Group** rather than a hidden dropdown. Each card should feature:
   - Clear Arabic title:
     - `عرض كافة مبيعات وأرباح الفرع (All Sales & Profits)`
     - `عرض مبيعات وأرباح المستخدم فقط (Own Sales & Profits Only)`
   - Concise explanatory subtext detailing the exact visibility boundary.
   - Distinctive icon (e.g., Store icon for all sales vs. User badge for own sales).
3. **Least-Privilege Default**:  
   When creating a `CashierOperator`, default to `OwnSalesOnly`. When creating a `StoreAdmin`, default to `AllSales`.
4. **Color System Harmony**:  
   The scope card must use the unified MONO tokens (`bg-white dark:bg-[#1C1F23]`, `border-[#D0DCD2] dark:border-[#2D3339]`, active ring `#E9FF78`) to ensure it does not inherit legacy purple styling.

---

## 6. Actionable UX Remediation Checklist

1. **Theme Re-Skinning**:  
   Migrate all 5 files in `Frontend/src/app/features/users/` from legacy plum (`#1C1426`) to modern MONO tokens.
2. **Card-Based Section Permissions**:  
   Convert the permissions grid into touch-friendly selectable cards with section icons, short descriptions, and functional groupings (Operational / Inventory / Management).
3. **Add Permission Presets**:  
   Provide quick preset buttons (`كاشير مبيعات`, `أمين مخزن`, `مشرف فرع`) to accelerate user creation.
4. **Refactor Password Field**:  
   Verify that the password toggle has `type="button"`, proper `aria-label`, and matches the standard 44px height.
5. **Prepare Slot for Sales Visibility Scope**:  
   Structure the form layout to cleanly host the upcoming Phase 07 Sales Visibility Scope selector.
