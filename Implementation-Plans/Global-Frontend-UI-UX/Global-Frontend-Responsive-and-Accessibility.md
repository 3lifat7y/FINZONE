# FINZONE — GLOBAL FRONTEND RESPONSIVE & ACCESSIBILITY
## MULTI-DEVICE ERGONOMICS, TOUCH TARGETS & WCAG ACCESSIBILITY SPECIFICATION

**Document:** `Global-Frontend-Responsive-and-Accessibility.md`  
**Location:** `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Responsive-and-Accessibility.md`  
**Status:** Approved Permanent Architectural Standard  
**Parent Document:** [Global-Frontend-UI-UX-Design-System.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md)  
**Target Framework:** Angular 19 / Tailwind CSS v4 / WCAG 2.1 Level AA/AAA  
**Author:** Senior Frontend Architect & A11y Engineer  
**Date:** November 21, 2026  

---

## 1. Executive Summary

Finzone is deployed across a demanding spectrum of physical environments: high-volume retail touch registers, rugged warehouse barcode terminals, store manager tablets, desktop back-office monitors, and mobile smartphones.

This document establishes the responsive layout rules, viewport breakpoints, touch ergonomics, and accessibility (A11y) standards required to guarantee optimal cashier velocity, zero data entry mis-hits, and full compliance with **WCAG 2.1 Level AA/AAA** guidelines.

---

## 2. Breakpoint Architecture & Device Matrix

Finzone adopts standard Tailwind CSS v4 breakpoint boundaries aligned with retail hardware:

```
[ Mobile Devices (< 768px) ]   [ Tablets / Touch Terminals (768px - 1023px) ]   [ Desktop / All-in-One POS (>= 1024px) ]
+----------------------------+  +----------------------------------------------+  +---------------------------------------+
|  Full Bleed Container      |  |  Inset Bezel Container (12px padding)        |  |  Floating Container (24px padding)   |
|  Slide-out Drawer Nav      |  |  Compact Sidebar / Slide Drawer              |  |  Floating Collapsed Sidebar (64px)    |
|  Single Column Layout      |  |  2-Column Grid / Stacked Split               |  |  Multi-Column Grid (3-4 Columns)      |
|  Table Rows as Cards       |  |  Priority Tables with Scroll                 |  |  Full Data Tables with Sticky Headers |
|  Bottom Action Sheets      |  |  Centered Modals (max-w-lg)                  |  |  Expansive Modals (max-w-2xl)         |
+----------------------------+  +----------------------------------------------+  +---------------------------------------+
```

### 2.1 Viewport Breakpoint Definitions

| Breakpoint | Pixel Range | Representative Devices | Architectural Shell Adaptation |
|---|---|---|---|
| **Compact Mobile (`xs`)** | `< 640px` | iPhone SE, small Android handhelds, mobile barcode terminals. | Outer sage frame collapses to 0px; container occupies 100vw/100dvh; sidebar becomes slide-out drawer; full-width pill buttons. |
| **Standard Mobile (`sm`)** | `640px – 767px` | Modern smartphones (iPhone 15 Pro, Galaxy S24). | Outer frame 4px–8px; single column forms; metric cards in 2-column grid; table rows convert to structured cards. |
| **Tablet Portrait (`md`)** | `768px – 1023px` | iPad 10.2", Galaxy Tab A9, compact 10" POS registers. | Outer frame 12px; container radius 20px; sidebar defaults to compact overlay or collapsed icon strip; 2-column forms. |
| **Desktop / POS Screen (`lg`)** | `1024px – 1279px` | 15" All-in-One Touch POS terminals, 13" laptops. | **Full Floating Shell standard:** 20px outer sage frame, 28px container radius; **sidebar collapsed by default (64px)**; full tables. |
| **Wide Desktop (`xl`)** | `1280px – 1535px` | 24" Store Manager desktop monitors, 1080p displays. | Floating shell with 24px outer frame; 4-column metric cards; side-by-side cart and product grid in POS workspace. |
| **Ultra-Wide Screen (`2xl`)**| `>= 1536px` | 27"+ QHD / 4K Administrative monitors. | Content horizontally constrained to `max-w-7xl` (1280px–1440px) to prevent excessive line length and visual drift. |

---

## 3. Responsive Component Behavior

### 3.1 Floating Sidebar Multi-Device Transformation
1. **Desktop Viewports (`>= 1024px`):**
   - Defaults to detached vertical collapsed rectangle (`width: 64px`, `height: calc(100% - 32px)`, `radius: 24px`).
   - Expands to `240px` upon clicking toggle button or keyboard shortcut (`Ctrl + \`).
   - Floats inside the container with `16px` margins, never docking to the browser edge.
2. **Tablet Viewports (`768px - 1023px`):**
   - Auto-collapses to `64px` icon-only mode.
   - If screen width is constrained, expands as an overlay drawer without pushing content or triggering horizontal scroll.
3. **Mobile Viewports (`< 768px`):**
   - Permanently hidden from normal document flow.
   - Operated via the persistent Header Hamburger button (`min-h-[44px]`).
   - Slides smoothly from the right edge (in RTL) as a fixed modal drawer (`w-72 max-w-[85vw] bg-sidebar-charcoal shadow-overlay z-50`).
   - **Auto-Close Invariants:** Closes automatically upon route navigation, tapping the backdrop, or pressing the `Escape` key.

---

### 3.2 Data Tables: Desktop to Mobile Card Transformation
Traditional data tables with 6+ columns cause severe usability failures on mobile screens. Finzone enforces an automatic dual-mode rendering strategy:

```html
<!-- Responsive Table Container -->
<div class="w-full">
  <!-- Desktop / Tablet View (>= 768px): Full Data Grid -->
  <div class="hidden md:block rounded-2xl border border-border-subtle overflow-hidden bg-surface-card shadow-sm">
    <table class="w-full text-right" dir="rtl">
      <thead class="bg-surface-secondary text-xs font-bold text-text-secondary sticky top-0">
        <tr>
          <th class="py-3.5 px-4">رقم الفاتورة</th>
          <th class="py-3.5 px-4">العميل</th>
          <th class="py-3.5 px-4">التاريخ والوقت</th>
          <th class="py-3.5 px-4">طريقة الدفع</th>
          <th class="py-3.5 px-4">الإجمالي</th>
          <th class="py-3.5 px-4">الحالة</th>
          <th class="py-3.5 px-4 text-center">الإجراءات</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-border-subtle">
        <!-- Rows -->
      </tbody>
    </table>
  </div>

  <!-- Mobile View (< 768px): Structured Interactive Cards -->
  <div class="md:hidden flex flex-col gap-3">
    @for (invoice of invoices(); track invoice.id) {
      <div class="p-4 rounded-2xl bg-surface-card border border-border-subtle shadow-sm flex flex-col gap-2.5">
        <div class="flex items-center justify-between">
          <span class="font-mono font-bold text-sm text-text-primary">#{{ invoice.invoiceNumber }}</span>
          <app-badge [variant]="invoice.statusVariant" [label]="invoice.statusText" />
        </div>
        <div class="text-xs text-text-secondary flex items-center justify-between">
          <span>{{ invoice.customerName }}</span>
          <span class="font-mono">{{ invoice.createdAtFormatted }}</span>
        </div>
        <div class="flex items-center justify-between pt-2 border-t border-border-subtle">
          <span class="text-xs text-text-muted">{{ invoice.paymentMethodName }}</span>
          <span class="font-mono font-extrabold text-base text-text-primary">{{ invoice.totalFormatted }} ج.م</span>
        </div>
      </div>
    }
  </div>
</div>
```

---

### 3.3 Form Layouts & Touch Entry
- **Desktop:** Multi-column grid (`grid grid-cols-2 gap-5` or `grid grid-cols-3 gap-5`).
- **Tablet:** 2-column grid with full-width address and note blocks.
- **Mobile:** Strict single-column stack (`flex flex-col gap-4`).
- **Touch Targets:** All inputs, dropdown triggers, and buttons maintain a strict minimum height of `44px` (`h-11`).
- **Virtual Keyboard Ergonomics:** Form modals on mobile include `padding-bottom: env(safe-area-inset-bottom, 24px)` to ensure submit buttons are never obscured by iOS/Android virtual keyboards.

---

## 4. Web Accessibility (WCAG 2.1 AA/AAA) Standards

Finzone is designed for high-stress cashier environments where visual clarity and rapid keyboard accessibility directly dictate transaction throughput.

### 4.1 Contrast Standards & Color Independence
1. **WCAG AAA Compliance for Primary Typography:**
   - Light Mode: `#111315` on `#FFFFFF` / `#F3F5F3` achieves a contrast ratio of **15.2:1** (exceeding the 7:1 AAA threshold).
   - Dark Mode: `#F3F5F3` on `#1C1F23` / `#242A30` achieves a contrast ratio of **14.8:1** (exceeding 7:1 AAA).
2. **WCAG AA Compliance for Secondary Typography:**
   - Light Mode: `#5A6860` on `#FFFFFF` achieves **6.4:1** (exceeding 4.5:1 AA).
   - Dark Mode: `#9BAAA0` on `#1C1F23` achieves **7.1:1** (exceeding 4.5:1 AA).
3. **Color Independence Rule:** No operational state (e.g., payment status, low stock, out of sync) may be communicated by color alone. Every badge, alert, or indicator must pair its color with an explicit text label or unambiguous vector icon.

---

### 4.2 Keyboard Navigation & Focus Ring System
1. **Uninterrupted Tab Order:** Logical tab order flowing from Topbar -> Page Actions -> Filter Pills -> Table Cells -> Pagination.
2. **Focus Visible Rings:**
   ```scss
   /* Global Accessible Focus Ring */
   :focus-visible {
     outline: 2px solid var(--accent-lime) !important;
     outline-offset: 2px !important;
     box-shadow: 0 0 0 4px rgba(23, 25, 28, 0.25) !important;
   }
   ```
3. **POS Keyboard Shortcuts Standard:**
   - `F1`: Open Cashier POS Register.
   - `F2`: Instant focus to Barcode / Product Search input.
   - `F4`: Toggle Cash / Card tender payment modal.
   - `F7`: Open Active Suspended Drafts Drawer.
   - `Ctrl + \`: Toggle Navigation Sidebar (Collapsed / Expanded).
   - `Ctrl + K`: Open Global Command Palette.
   - `Ctrl + L`: Inactivity Lock Terminal immediately.
   - `Escape`: Close active modal, drawer, or dropdown.

---

### 4.3 Screen Reader & ARIA Implementation

| UI Pattern | Required ARIA Attributes & Semantics |
|---|---|
| **Floating Sidebar** | `<aside role="navigation" aria-label="شريط التنقل الرئيسي" [attr.aria-expanded]="!collapsed()">` |
| **Navigation Item** | `<a [attr.aria-current]="isActive() ? 'page' : null" [attr.aria-label]="label">` |
| **Pill Filter Tabs** | Container `role="tablist"`, items `role="tab"`, `[attr.aria-selected]="isSelected"`, `aria-controls="panel-id"` |
| **Modal Dialog** | Container `role="dialog"`, `aria-modal="true"`, `[attr.aria-labelledby]="titleId"`, focus trapped inside |
| **Toggle Switch** | `<button role="switch" [attr.aria-checked]="checked()" [attr.aria-label]="settingName">` |
| **Cart Quantity** | `<input type="number" aria-label="الكمية" min="1" step="1">` |
| **Toast Notifications**| Container `<div role="status" aria-live="polite">` |
| **Offline Alert Banner**| Container `<div role="alert" aria-live="assertive">` |

---

### 4.4 Reduced Motion & Hardware Performance
In compliance with WCAG Criterion 2.3.3 (Animation from Interactions) and to guarantee maximum responsiveness on low-cost POS registers:
- **Prefers-Reduced-Motion:** When the user OS has enabled reduced motion, all CSS transitions and animations are collapsed to `0s`:
  ```scss
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
    }
  }
  ```
- **GPU Blur Filter Ban:** Expensive CSS filters (`backdrop-filter: blur(...)`) are completely forbidden across all components, eliminating GPU pipeline stalls on Intel Celeron / Atom POS hardware.
