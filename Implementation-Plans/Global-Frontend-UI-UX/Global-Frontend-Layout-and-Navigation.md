# FINZONE — GLOBAL FRONTEND LAYOUT & NAVIGATION
## APPLICATION SHELL & FLOATING COLLAPSIBLE SIDEBAR ARCHITECTURAL SPECIFICATION

**Document:** `Global-Frontend-Layout-and-Navigation.md`  
**Location:** `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Layout-and-Navigation.md`  
**Status:** Approved Permanent Architectural Standard  
**Parent Document:** [Global-Frontend-UI-UX-Design-System.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md)  
**Target Framework:** Angular 19 / Standalone Components / Tailwind CSS v4  
**Author:** Senior Frontend Architect & UI/UX Specialist  
**Date:** November 21, 2026  

---

## 1. Executive Layout Architecture

The Finzone platform layout moves away from traditional edge-to-edge web layouts by employing a **Nested Floating Container Architecture**. This creates a physical, software-like environment that grounds operational cashiers and administrators in a focused workspace.

The architecture comprises four nested concentric layers:
1. **Layer 1: Viewport Outer Sage Frame (`--app-outer-bg`)** — A generous organic border framing the screen.
2. **Layer 2: Floating Main Application Container (`--app-container-bg`)** — A large, rounded off-white canvas with subtle elevation.
3. **Layer 3: Floating Collapsible Sidebar (`--sidebar-bg`)** — A detached, rounded charcoal vertical navigation pill resting inside the container.
4. **Layer 4: Operational Content Viewport** — The primary scrollable workspace housing the header, data cards, tables, and workflows.

```
+===================================================================================================+
| LAYER 1: OUTER SAGE CANVAS (100vw, 100dvh, Padding: 16px sm / 20px md / 24px lg)                 |
|                                                                                                   |
|  +---------------------------------------------------------------------------------------------+  |
|  | LAYER 2: FLOATING APPLICATION CONTAINER (Radius: 28px, Shadow: floating, Inset: 16px-24px) |  |
|  |                                                                                             |  |
|  |  +----------+  +-------------------------------------------------------------------------+  |  |
|  |  | LAYER 3: |  | LAYER 4: OPERATIONAL VIEWPORT (Flex Column, Inset Scrollable Canvas)     |  |  |
|  |  | FLOATING |  |                                                                         |  |  |
|  |  | SIDEBAR  |  |  +-------------------------------------------------------------------+  |  |  |
|  |  |          |  |  | HEADER BAR (h-16, Store Identity, Live Cairo Clock, Profile Menu) |  |  |  |
|  |  | Charcoal |  |  +-------------------------------------------------------------------+  |  |  |
|  |  | #17191C  |  |                                                                         |  |  |
|  |  |          |  |  +-------------------------------------------------------------------+  |  |  |
|  |  | Radius   |  |  | PAGE TITLE & ACTION PILL BAR                                      |  |  |  |
|  |  | 24-28px  |  |  +-------------------------------------------------------------------+  |  |  |
|  |  |          |  |                                                                         |  |  |
|  |  | Inset:   |  |  +-------------------------------------------------------------------+  |  |  |
|  |  | 16px all |  |  | HORIZONTAL PILL TABS / FILTERS                                    |  |  |  |
|  |  | sides    |  |  +-------------------------------------------------------------------+  |  |  |
|  |  |          |  |                                                                         |  |  |
|  |  | Width:   |  |  +-------------------------------------------------------------------+  |  |  |
|  |  | 60-64px  |  |  | MAIN CONTENT (Responsive Grid, Data Tables, Forms, Overlays)      |  |  |  |
|  |  | (Col.)   |  |  |                                                                   |  |  |  |
|  |  |          |  |  |                                                                   |  |  |  |
|  |  | 240px    |  |  |                                                                   |  |  |  |
|  |  | (Exp.)   |  |  |                                                                   |  |  |  |
|  |  +----------+  +--+-------------------------------------------------------------------+--+  |  |
|  +---------------------------------------------------------------------------------------------+  |
+===================================================================================================+
```

---

## 2. Floating Application Container Specification

The application container is the physical stage for all authenticated operations.

### 2.1 Dimensional & Visual Specifications
- **Outer Frame Padding:**
  - Desktop (`>= 1024px`): `20px` to `24px` on all four edges.
  - Tablet (`768px - 1023px`): `12px` to `16px`.
  - Mobile (`< 768px`): `0px` to `6px` (container occupies full viewport to maximize usable touch space).
- **Container Geometry:**
  - Border Radius: `28px` on desktop, `20px` on tablet, `0px` or `12px` on mobile.
  - Background Color: `var(--app-container-bg)` (`#F3F5F3` in light mode, `#1C1F23` in dark mode).
  - Border: `1px solid var(--border-subtle)` (`#E2E8E3` light, `#2D3339` dark).
  - Box Shadow: `var(--shadow-floating)` (`0 16px 40px -8px rgba(17, 19, 21, 0.12)`).
- **Internal Layout:**
  - CSS Flexbox row (`flex flex-row overflow-hidden h-full w-full relative`).
  - Text direction: `dir="rtl"` (default for Arabic store management) or `dir="ltr"` (English / international).
  - In RTL, the floating sidebar is placed on the **right** with an inset margin, and content expands to the left. In LTR, the sidebar is on the **left**.

---

## 3. Mandatory Global Floating Sidebar Specification

The floating collapsible sidebar is the iconic navigation anchor of Finzone. It is a single, universal Angular component reused across all application zones (SaaS Administration, Store Operations, Cashier POS).

```
   COLLAPSED STATE (Desktop Default)                  EXPANDED STATE (On User Demand)
        Width: 60-64px                                        Width: 220-250px
+------------------------------+             +-------------------------------------------------+
|  [F] (Brand Glyph)           |             |  [F]  FINZONE (Brand Logo & Text)          [<]  |
|                              |             +-------------------------------------------------+
|  +------------------------+  |             |  OPERATIONS                                     |
|  | (o) POS Register       |  |             |  +-------------------------------------------+  |
|  |     (Lime Active Dot)  |  |             |  | (o) نقطة البيع (POS)          [Lime Dot]  |  |
|  +------------------------+  |             |  +-------------------------------------------+  |
|  | [=] Sales Invoices     |  |             |  | [=] فواتير المبيعات                       |  |
|  | [*] Products Catalog   |  |             |  | [*] كتالوج المنتجات                       |  |
|  | [#] Inventory Tracking |  |             |  | [#] المستودع والمخزون                     |  |
|  | [>] Purchases Receiving|  |             |  | [>] المشتريات والتوريد                     |  |
|  | [@] Customers Ledger   |  |             |  | [@] العملاء والحسابات                     |  |
|  | [%] Daily Reports      |  |             |  | [%] التقارير والإحصائيات                  |  |
|  | [?] AI Document OCR    |  |             |  | [?] المسح الذكي للفواتير       [AI Pill]  |  |
|  |                        |  |             |                                                 |
|  |                        |  |             |  ADMINISTRATION                                 |
|  |                        |  |             |  | [!] المستخدمين والصلاحيات                 |  |
|  |                        |  |             |  | [$] خطط الاشتراك والفوترة                 |  |
|  |                        |  |             |  | {*} إعدادات المتجر والهوية                |  |
|  +------------------------+  |             +-------------------------------------------------+
|  | (O) Operator Avatar    |  |             |  [Avatar]  أحمد محمود (كاشير رئيسي)        [^]  |
+------------------------------+             +-------------------------------------------------+
```

### 3.1 Collapsed State (Default Desktop Standard)
In strict accordance with the visual reference:
- **Default State on Desktop:** The sidebar **MUST** default to the collapsed state on initial load (`sidebarCollapsed = signal(true)`).
- **Physical Shape:** Detached floating vertical rectangle positioned inside the floating container.
- **Insets:** Floating with a `16px` inset margin from the container's top, bottom, and outer edge (`my-4 mr-4` in RTL; `my-4 ml-4` in LTR).
- **Height:** Approximately `calc(100% - 32px)` (92% to 96% of container height). It **must not** touch the viewport top or bottom edge.
- **Width:** `60px` to `64px` (target: `64px`).
- **Border Radius:** `24px` to `28px` on all four corners.
- **Surface Color:** Deep Charcoal `var(--sidebar-bg)` (`#17191C` light mode, `#111315` dark mode).
- **Border:** `1px solid var(--sidebar-border)` (subtle slate border in dark mode, invisible shadow in light mode).
- **Top Brand Element:** Centered circular or squircle brand glyph (`36px x 36px`) with the Finzone logo or store initial.
- **Navigation Icons:**
  - Vertically stacked with `8px` vertical gap.
  - Minimal vector outline icons (`@lucide/angular`, `20px x 20px`, stroke width `1.75px`).
  - Inactive State: Light Slate `var(--sidebar-icon-color)` (`#8B9690`), hovering to White (`#FFFFFF`).
  - Active State: Framed inside an elevated rounded tile (`44px x 44px`, radius `16px`, `bg-[#2C3036]`), with an Electric Lime accent indicator (`w-1.5 h-1.5 rounded-full bg-[#E9FF78]`).
- **Labels:** Permanently hidden in the collapsed state.
- **Tooltips on Hover:** Rapid, accessible floating tooltip bubble rendered to the outside edge (left in RTL, right in LTR), with zero clipping (`z-50`, `bg-[#17191C]`, text White, radius `8px`).
- **Bottom Element:** Circular operator avatar (`36px x 36px`) with online presence badge (`8px` green dot). Clicking triggers the operator profile popover.

---

### 3.2 Expanded State (On Operator Demand)
When expanded via user toggle:
- **Width:** Expands smoothly from `64px` to `240px` (or `250px`).
- **Animation:** GPU-accelerated CSS transition (`transition: width 220ms cubic-bezier(0.16, 1, 0.3, 1)`).
- **Geometry:** Retains identical detached floating rectangle, `24px–28px` corner radius, and top/bottom insets.
- **Header:** Brand glyph smoothly pairs with the full "FINZONE" typography and tenant store name. A collapse chevron button (`min-h-[44px]`) appears at the top corner.
- **Navigation Items:**
  - Outline icon remains anchored at the inner edge.
  - Localized Arabic text label fades in smoothly (`opacity 180ms ease-in-out`).
  - Badges (e.g. pending draft count `F7`, low stock count, AI badge) display on the trailing edge.
- **Categorized Sections:** In expanded mode, navigation items are grouped into captioned sections (e.g., "العمليات اليومية", "الكتالوج والمخزون", "إدارة النظام").

---

### 3.3 State Persistence & Keyboard Ergonomics
1. **Local Storage Memory:** User sidebar state preference is stored in `localStorage` (`finzone_sidebar_collapsed: "true" | "false"`).
2. **Keyboard Shortcut:** Toggling the sidebar is accessible via `Ctrl + \` or `Alt + M`.
3. **Keyboard Navigation:** Full arrow key navigation (`ArrowUp` / `ArrowDown`) through navigation items, with `Enter` activating the route and `Tab` traversing to sub-controls.
4. **ARIA Standard:**
   ```html
   <aside
     role="navigation"
     aria-label="قائمة التنقل الرئيسية"
     [attr.aria-expanded]="!sidebarCollapsed()"
   >
   ```

---

## 4. Operational Header Bar Specification

The Header Bar provides continuous operational situational awareness without dominating vertical screen height.

### 4.1 Header Placement & Geometry
- **Height:** Fixed `64px` (`h-16`).
- **Border:** Bottom border `1px solid var(--border-subtle)` (`#E2E8E3`).
- **Background:** `var(--surface-primary)` with subtle blur or solid `#FFFFFF` in light mode.
- **Padding:** `px-4 sm:px-6`.

### 4.2 Essential Header Controls
```
+---------------------------------------------------------------------------------------------------+
| [Mobile Hamburger]                                                                                |
| STORE IDENTITY: "FINZONE"                                      [Search Ctrl+K]  [Theme]  [Profile]|
|                         [LIVE CAIRO CLOCK: الجمعة 21 نوفمبر | 14:30:15]                           |
+---------------------------------------------------------------------------------------------------+
```
1. **Store Identity:** Active store name in bold typography (`text-sm font-bold text-text-primary`), truncated gracefully if long.
2. **Horizontal Center — Live Cairo Operational Clock:**
   - Powered by `CairoDateService`.
   - Localized Arabic date paired with standard English digits (`0-9`) for time.
   - Example: `الجمعة، 21 نوفمبر 2026 · 14:32:05`.
   - Enclosed in a subtle rounded pill container (`rounded-full bg-surface-secondary px-3.5 py-1 text-xs font-mono`).
3. **Global Search / Command Palette Trigger (`Ctrl + K`):**
   - Rounded pill input or trigger button (`rounded-full bg-surface-secondary px-4 py-1.5 text-xs text-text-muted`).
   - Allows instant navigation to products, invoices, customers, and system settings.
4. **Theme Toggle Button:**
   - Independent 44px touch target icon button toggling light and dark modes via `ThemeService`.
5. **Operator Profile & Status Dropdown:**
   - Displays user name (`authService.fullName()`), role badge ("مشرف عام" or "كاشير"), and online indicator.
   - Dropdown menu provides quick actions:
     - Inactivity Lock Terminal (`Ctrl + L`).
     - Active Suspended Drafts (`F7`).
     - PWA / Windows Desktop sync status.
     - Profile settings.
     - Secure Logout.

---

## 5. Main Content Region Architecture

The main viewport is where feature views are mounted via Angular `<router-outlet />`.

### 5.1 Scrolling & Layout Ergonomics
- **Scroll Container:** `flex-1 overflow-y-auto overflow-x-hidden`.
- **Viewport Inset:** Inner padding `p-4 sm:p-6 lg:p-8`.
- **Scrollbar Styling:**
  - Desktop: Minimal 6px custom scrollbar (`track: transparent`, `thumb: var(--border-default)`, `radius: 3px`).
  - Mobile & Tablet: Native momentum touch scroll with scrollbars visually hidden (`hide-scrollbar touch-scroll`).
- **Touch Gesture Integration:** Includes `PullToRefreshIndicatorComponent` at the top of the scroll canvas on touch devices.

---

## 6. Multi-Workspace Navigation Configuration

The floating sidebar accepts typed navigation configurations, allowing different operational areas to reuse the exact same shell component:

### 6.1 Store Operations Navigation Dataset (Default)
- **POS Register:** Route `/pos`, Icon `shopping-cart`, Keybinding `F1`.
- **Sales Invoices:** Route `/sales`, Icon `receipt`.
- **Products Catalog:** Route `/products`, Icon `package`.
- **Inventory & Stock:** Route `/inventory`, Icon `boxes`.
- **Purchases Receiving:** Route `/purchases`, Icon `truck`.
- **Customers Ledger:** Route `/customers`, Icon `users`.
- **Returns & Refunds:** Route `/returns`, Icon `rotate-ccw`.
- **Store Settings:** Route `/settings`, Icon `settings`.

### 6.2 SaaS Platform Administration Navigation Dataset (Phase 11)
- **Platform Overview:** Route `/platform/dashboard`, Icon `layout-dashboard`.
- **Tenants Directory:** Route `/platform/tenants`, Icon `building-2`.
- **Subscriptions & Plans:** Route `/platform/plans`, Icon `credit-card`.
- **AI Telemetry & Quotas:** Route `/platform/ai-telemetry`, Icon `cpu`.
- **Audit & Security Logs:** Route `/platform/audit-logs`, Icon `shield-check`.
- **System Telemetry:** Route `/platform/health`, Icon `activity`.

---

## 7. Future Page Integration Protocol

Whenever a future phase introduces a new page or workflow, it must integrate into this shell:

1. **Route Declaration:** Mount child routes under `AppShellComponent` in `Frontend/src/app/app.routes.ts`.
2. **Zero Shell Duplication:** Do not create separate headers, outer backgrounds, or sidebars within feature components.
3. **Page Container Standard:** Feature templates must wrap their root content in the standardized `<app-page-container>` or equivalent utility classes (`flex flex-col gap-6 w-full max-w-7xl mx-auto`).
4. **Header Consistency:** Use the standardized `<app-page-header>` for title, description, and primary pill CTA buttons.
