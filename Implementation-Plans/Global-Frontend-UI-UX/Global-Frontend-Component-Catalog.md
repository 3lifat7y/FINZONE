# FINZONE — GLOBAL FRONTEND COMPONENT CATALOG
## REUSABLE COMPONENT SPECIFICATIONS & INTERACTION STANDARDS

**Document:** `Global-Frontend-Component-Catalog.md`  
**Location:** `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Component-Catalog.md`  
**Status:** Approved Permanent Architectural Standard  
**Parent Document:** [Global-Frontend-UI-UX-Design-System.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md)  
**Target Framework:** Angular 19 / Standalone Components / Signals / Tailwind CSS v4  
**Author:** Senior Frontend Architect & UI/UX Specialist  
**Date:** November 21, 2026  

---

## 1. Catalog Architecture & Governance

The Finzone Component Catalog provides a production-grade inventory of reusable, accessible, and high-performance UI components. Every component adheres to:
1. **Angular 19 Standalone Architecture:** All components are standalone, declare their imports explicitly, and utilize Angular Signals (`input()`, `output()`, `computed()`, `signal()`).
2. **OnPush Change Detection:** Enforced across 100% of components to maximize render performance.
3. **Design Token Compliance:** Direct consumption of CSS custom properties defined in `Global-Frontend-Design-Tokens.md`.
4. **WCAG AA/AAA Accessibility:** Full keyboard navigation, ARIA semantics, focus management, and screen-reader compatibility.
5. **Touch & POS Hardware Optimization:** Strict 44px minimum touch targets, zero GPU blur filters on low-end cash register hardware, and native thermal printing isolation.

---

## 2. Layout Components

### 2.1 Application Shell (`AppShellComponent`)
- **Purpose:** Top-level host for authenticated workspaces. Houses the outer sage canvas, floating main container, floating sidebar, operational header, and router outlet.
- **Visuals:** Outer sage frame (`var(--app-outer-bg)`), rounded off-white canvas (`var(--app-container-bg)`, radius `28px`), floating elevation shadow (`var(--shadow-floating)`).
- **Responsive Behavior:** Converts from floating container on desktop (`>= 1024px`) to full-bleed mobile container (`< 768px`) with zero layout shift.
- **Inputs / Signals:**
  - `sidebarCollapsed: Signal<boolean>` — Desktop collapse state.
  - `mobileMenuOpen: Signal<boolean>` — Mobile overlay drawer visibility.

---

### 2.2 Floating Collapsible Sidebar (`FloatingSidebarComponent`)
- **Purpose:** Primary application navigation anchor.
- **Dimensions:**
  - Collapsed: Width `64px`, Height `calc(100% - 32px)`, Radius `24px–28px`.
  - Expanded: Width `240px–250px`, Height `calc(100% - 32px)`, Radius `24px–28px`.
- **Colors:** Deep Charcoal surface (`#17191C`), active tile (`#2C3036`), active indicator (`#E9FF78`), inactive icons (`#8B9690`).
- **States:**
  - *Default:* Inactive outline icon.
  - *Hover:* Background `#24272C`, icon color White (`#FFFFFF`), instant tooltip.
  - *Active:* Elevated rounded tile (`radius-xl`), Lime accent indicator dot (`#E9FF78`).
  - *Focus-Visible:* Inset focus ring `2px solid var(--accent-lime)`.
- **A11y:** `role="navigation"`, `aria-label="التنقل الرئيسي"`, `[attr.aria-expanded]="!collapsed()"`.

---

### 2.3 Page Container (`PageContainerComponent`)
- **Purpose:** Wraps page-level content with consistent horizontal containment and vertical rhythm.
- **Dimensions & Spacing:** `w-full max-w-7xl mx-auto flex flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8`.
- **Intended Use:** Standard wrapper for all feature view components.

---

### 2.4 Page Header (`PageHeaderComponent`)
- **Purpose:** Standardized title block placed at the top of every feature page.
- **Structure:**
  - Left/Trailing: Breadcrumbs, Title (`H1`, 24px, Bold), Subtitle / Description (`text-sm`, `text-secondary`).
  - Right/Leading: Action pill buttons (e.g., Primary "إنشاء جديد", Secondary "تصدير Excel").
- **Visuals:** Flex row on desktop, wrapping to stacked column on mobile (`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4`).

---

### 2.5 Responsive Grid (`ResponsiveGridComponent`)
- **Purpose:** Flexible content grid for dashboard KPI widgets and product cards.
- **CSS Utility Classes:**
  - 4-Column Metric Grid: `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6`.
  - 2-Column Split: `grid grid-cols-1 lg:grid-cols-3 gap-6` (Main 2 cols, Sidebar 1 col).
  - Product Card Grid: `grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4`.

---

## 3. Navigation Components

### 3.1 Horizontal Pill Tabs (`PillTabsComponent`)
- **Purpose:** Filter content or switch sub-views without navigating to a new route (e.g. Sales Invoices: "الكل", "مكتملة", "مسودة", "مرتجعة").
- **Visuals:**
  - Outer Container: Rounded pill frame (`rounded-full bg-surface-secondary p-1 flex items-center gap-1.5 w-fit border border-border-subtle`).
  - Inactive Tab: Transparent background, `text-text-secondary`, font medium (`px-4 py-1.5 rounded-full text-xs font-semibold hover:text-text-primary transition-all`).
  - Active Tab: High-contrast Charcoal or White surface with crisp shadow (`bg-surface-primary text-text-primary rounded-full px-4 py-1.5 shadow-sm font-bold`).
- **Touch Target:** Minimum `44px` height and `44px` click boundary.
- **A11y:** `role="tablist"`, each button `role="tab"`, `[attr.aria-selected]="activeTab() === tab.id"`.

```html
<!-- Example Usage -->
<app-pill-tabs
  [tabs]="[
    { id: 'all', label: 'جميع الفواتير', count: 124 },
    { id: 'completed', label: 'مكتملة', count: 110 },
    { id: 'drafts', label: 'معلقة (F7)', count: 14 }
  ]"
  [activeTab]="selectedFilter()"
  (tabChange)="onFilterSelect($event)"
/>
```

---

### 3.2 Floating Tooltip (`TooltipDirective`)
- **Purpose:** Displays descriptive text when hovering or focusing collapsed sidebar icons and compact toolbar buttons.
- **Visuals:** Solid Charcoal (`bg-[#17191C]`), text White (`text-xs font-medium`), rounded (`rounded-md px-2.5 py-1.5`), shadow (`shadow-md`), high z-index (`z-50`).
- **Positioning:** Floating outside the collapsed sidebar (`left-full ml-3` in RTL, `right-full mr-3` in LTR). Includes a subtle arrow pointing to the anchor.
- **A11y:** Linked via `aria-describedby` or rendered with `role="tooltip"`.

---

### 3.3 Breadcrumbs (`BreadcrumbsComponent`)
- **Purpose:** Secondary hierarchical navigation for deep workflows (e.g. `المبيعات / تفاصيل الفاتورة #100234`).
- **Visuals:** `text-xs text-text-muted flex items-center gap-2`. Separator uses minimal chevron icon (`lucide-chevron-left` in RTL).

---

## 4. Data Display Components

### 4.1 Metric KPI Card (`MetricCardComponent`)
- **Purpose:** Displays high-priority business metrics on dashboards and list headers.
- **Visuals:**
  - Container: White card (`bg-surface-card`), rounded 20px–24px (`rounded-2xl`), border `1px solid var(--border-subtle)`, padding `p-5 lg:p-6`.
  - Icon Badge: Rounded pill or squircle (`w-10 h-10 rounded-xl bg-surface-secondary flex items-center justify-center text-text-primary`).
  - Metric Value: Large bold numeric display (`text-2xl lg:text-3xl font-extrabold font-mono text-text-primary`).
  - Metric Label: Subtitle text (`text-xs font-semibold text-text-secondary uppercase tracking-wider`).
  - Trend Badge: Rounded pill showing percentage delta (Green for positive `+12.4%`, Red for negative `-3.2%`).

---

### 4.2 Highlight Banner Card (`HighlightCardComponent`)
- **Purpose:** Emphasizes high-impact announcements, AI insights, or critical alerts.
- **Visuals:**
  - Background: Electric Lime tint (`bg-[#E9FF78]/20` with `border border-[#E9FF78]`) or solid Mint (`bg-surface-secondary`).
  - Typography: Dark Charcoal text (`text-[#111315]`), bold headline, actionable CTA button.

---

### 4.3 Data Table (`AppTableComponent`)
- **Purpose:** Core enterprise table rendering invoices, products, inventory, customers, and users.
- **Visual Architecture:**
  - Outer Wrapper: Rounded container (`rounded-2xl border border-border-subtle overflow-hidden bg-surface-card shadow-sm`).
  - Table Header (`<thead>`): Soft Mint surface (`bg-surface-secondary`), sticky positioning (`sticky top-0 z-10`), typography `text-xs font-bold text-text-secondary uppercase tracking-wider`, padding `px-4 py-3.5`.
  - Table Body (`<tbody>`): White rows (`bg-surface-primary`), borders `border-b border-border-subtle`, hover effect (`hover:bg-surface-secondary/50 transition-colors`).
  - Row Padding: Generous vertical padding (`py-3.5 px-4`) to support touch interaction and visual scanning.
  - Monetary / Numeric Cells: Right-aligned (in RTL) with standard monospace digits (`font-mono font-semibold`).
- **Responsive Card View:** On mobile screens (`< 768px`), table rows convert to structured cards with key-value pairs, preventing uncomfortable horizontal page overflow.

---

### 4.4 Status Badge (`AppBadgeComponent`)
- **Purpose:** Communicates the operational lifecycle state of invoices, stock, users, and subscriptions.
- **Visuals:** Full pill geometry (`rounded-full px-3 py-1 text-xs font-bold flex items-center gap-1.5 w-fit`).
- **Variants:**
  - *Success (Paid / In Stock / Active):* Surface `#ECFDF5`, Border `#A7F3D0`, Text `#065F46`, Dot `#10B981`.
  - *Warning (Pending / Low Stock / Draft):* Surface `#FFFBEB`, Border `#FDE68A`, Text `#92400E`, Dot `#F59E0B`.
  - *Danger (Cancelled / Out of Stock / Overdue):* Surface `#FEF2F2`, Border `#FECACA`, Text `#991B1B`, Dot `#EF4444`.
  - *Info (Cached / Synchronized / New):* Surface `#EFF6FF`, Border `#BFDBFE`, Text `#1E40AF`, Dot `#3B82F6`.
  - *Neutral (Archived / Closed):* Surface `#E9EFEB`, Border `#D0DCD2`, Text `#5A6860`, Dot `#8B9690`.

---

### 4.5 Empty State (`EmptyStateComponent`)
- **Purpose:** Rendered when lists, search queries, or drawers contain zero items.
- **Visuals:** Centered layout (`py-16 px-4 flex flex-col items-center justify-center text-center`), minimal vector outline icon inside rounded-full mint container (`w-16 h-16 rounded-full bg-surface-secondary text-text-muted`), bold title (`H3`, 18px), explanatory subtext (`text-sm text-text-secondary max-w-sm mt-1`), and primary pill action button.

---

### 4.6 Loading Skeleton (`SkeletonLoaderComponent`)
- **Purpose:** Fluid placeholders preventing jarring content jumps during data fetches.
- **Visuals:** Rounded rectangles with gentle animated pulse (`bg-surface-secondary animate-pulse rounded-xl`). Blur filters are explicitly omitted for performance.

---

## 5. Input Components

### 5.1 Text Input Field (`AppInputComponent`)
- **Purpose:** Primary reactive form input for text, numbers, emails, and passwords.
- **Visuals:**
  - Geometry: Rounded 12px–14px (`rounded-xl`), height `44px` (touch standard), padding `px-4`.
  - Colors: Surface White (`bg-surface-primary`), border `1px solid var(--border-default)`, text `var(--text-primary)`, placeholder `var(--text-muted)`.
  - Label: Placed above the field (`text-xs font-bold text-text-primary mb-1.5 block`).
  - Prefix / Suffix: Embedded outline icons (e.g. search magnifying glass, currency symbol).
- **States:**
  - *Default:* Border `var(--border-default)`.
  - *Focus:* Border `var(--sidebar-bg)` (Light) or `var(--accent-lime)` (Dark), plus subtle glow ring (`ring-2 ring-accent-lime/20`).
  - *Invalid / Error:* Border `#EF4444`, ring `ring-2 ring-danger/20`, inline Arabic error message below (`text-xs text-danger font-medium mt-1 flex items-center gap-1`).
  - *Disabled:* Background `var(--surface-secondary)`, text `var(--text-disabled)`, cursor not-allowed.

---

### 5.2 Pill Search Field (`SearchFieldComponent`)
- **Purpose:** High-speed filter and product barcode search bar.
- **Visuals:** Full pill geometry (`rounded-full`), height `44px`, background `var(--surface-primary)` or `var(--surface-secondary)`, embedded search icon, clear button (`(X)`), and keyboard shortcut badge (`Ctrl + K`).
- **Interaction:** Debounced search event (`250ms`) with immediate Enter-key activation for hardware barcode scanners.

---

### 5.3 Select Menu (`AppSelectComponent`)
- **Purpose:** Dropdown selection for categories, suppliers, payment methods, and roles.
- **Visuals:** Rounded 12px–14px, custom chevron indicator, native or accessible custom popover panel with hover highlights.

---

### 5.4 Toggle Switch (`AppSwitchComponent`)
- **Purpose:** Instant boolean setting toggles (e.g. "تفعيل الطباعة التلقائية", "قفل الشاشة التلقائي").
- **Visuals:**
  - Track: Rounded-full pill (`w-12 h-6.5 rounded-full p-0.5 transition-colors`).
  - Inactive Track: `bg-border-default`.
  - Active Track: Electric Lime `bg-accent-lime` (Light) or Emerald Green `bg-status-success` (Dark).
  - Thumb: Circular White disc (`w-5.5 h-5.5 rounded-full bg-white shadow-md transition-transform`).
- **A11y:** `role="switch"`, `[attr.aria-checked]="checked()"`.

---

## 6. Action Components

### 6.1 Pill Action Button (`AppButtonComponent`)
- **Purpose:** Universal trigger for primary, secondary, and destructive actions.
- **Geometry:** Full rounded pill standard (`rounded-full`), minimum touch target `44px` height (`h-11 px-6 text-sm font-bold`).
- **Variants:**
  - *Primary (Default High-Visibility):* Electric Lime background (`bg-accent-lime text-text-primary hover:bg-accent-lime/90 active:scale-98 shadow-sm`). Used for "إتمام البيع", "حفظ", "إضافة منتج".
  - *Secondary (High-Contrast Charcoal):* Deep Charcoal background (`bg-sidebar-charcoal text-white hover:bg-sidebar-charcoal/90 active:scale-98 shadow-sm`). Used for "عرض الفاتورة", "طباعة".
  - *Neutral / Outline:* Soft Mint background or Subtle Border (`bg-surface-secondary text-text-primary hover:bg-surface-hover`). Used for "إلغاء", "رجوع", "تصفية".
  - *Danger:* High-contrast Red (`bg-status-danger text-white hover:bg-danger/90`). Used for "حذف", "إلغاء الفاتورة".
- **States:**
  - *Loading:* Disables button, hides icon, displays integrated spinner while preserving button width.
  - *Disabled:* `opacity-50 cursor-not-allowed pointer-events-none`.

---

### 6.2 Icon Button (`IconButtonComponent`)
- **Purpose:** Compact triggers for actions in table rows and toolbars (Edit, Delete, Print, Copy).
- **Dimensions:** Square `44px x 44px` with full rounded pill or `12px` rounded corners.
- **States:** Transparent background hovering to `bg-surface-secondary`, text `text-text-secondary` hovering to `text-text-primary`.

---

## 7. Overlay Components

### 7.1 Modal Dialog (`AppModalComponent`)
- **Purpose:** High-focus modal interactions (Payment settlement, Product form, Customer balance adjustment).
- **Visuals:**
  - Backdrop: Deep charcoal overlay (`bg-[#17191C]/60 backdrop-blur-none z-50 fixed inset-0 flex items-center justify-center p-4`).
  - Dialog Shell: Large rounded container (`rounded-3xl bg-surface-primary border border-border-subtle shadow-overlay w-full max-w-lg lg:max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-scale-in`).
  - Header: Sticky header (`p-6 border-b border-border-subtle flex items-center justify-between`). Includes title and rounded close button.
  - Body: Scrollable content (`p-6 overflow-y-auto space-y-4`).
  - Footer: Action pill bar (`p-6 border-t border-border-subtle bg-surface-secondary/40 flex items-center justify-end gap-3`).
- **A11y:** Focus trap, Escape key closes dialog, `role="dialog"`, `aria-modal="true"`, `aria-labelledby="modal-title"`.

---

### 7.2 Slide-Out Drawer (`DrawerComponent`)
- **Purpose:** Secondary view overlays (Active Drafts `F7`, Return Invoice Selector, Mobile Navigation Menu).
- **Visuals:** Fixed overlay sliding smoothly from the trailing edge (right in RTL, left in LTR) with width `w-80 sm:w-96 max-w-[85vw] bg-surface-primary shadow-overlay border-l border-border-subtle`.

---

### 7.3 Toast Notification (`ToastComponent`)
- **Purpose:** Non-blocking asynchronous feedback (e.g. "تم حفظ الفاتورة بنجاح", "تم نسخ الباركود").
- **Visuals:** Floating pill or rounded card (`rounded-2xl bg-sidebar-charcoal text-white px-5 py-3.5 shadow-lg border border-border-subtle/20 flex items-center gap-3 z-50`).
- **Positioning:** Placed at the bottom-start corner (`bottom-6 right-6` in RTL) with automatic 4-second dismissal.
