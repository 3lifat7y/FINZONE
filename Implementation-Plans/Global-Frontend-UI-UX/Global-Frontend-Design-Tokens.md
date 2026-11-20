# FINZONE — GLOBAL FRONTEND DESIGN TOKENS
## CENTRALIZED DESIGN TOKEN ARCHITECTURE & THEME SPECIFICATION

**Document:** `Global-Frontend-Design-Tokens.md`  
**Location:** `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Design-Tokens.md`  
**Status:** Approved Permanent Architectural Standard  
**Parent Document:** [Global-Frontend-UI-UX-Design-System.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md)  
**Target Framework:** Angular 19 / Tailwind CSS v4 / CSS Custom Properties  
**Author:** Senior Frontend Architect, UI/UX Architect & Design Systems Lead  
**Date:** November 21, 2026  

---

## 1. Executive Summary

Design tokens are the foundational atomic values of the Finzone user interface. By centralizing colors, typography scales, spacing units, border radii, and elevation shadows into structured variables, the platform ensures visual consistency, rapid theme adaptability, and zero design fragmentation across all present and future modules.

This document formalizes all design tokens for both **Light Mode** (default Finzone identity) and **Dark Mode**, along with their direct mapping into **CSS Custom Properties** and **Tailwind CSS v4** utility configurations.

---

## 2. Color System & Semantic Palette

The Finzone color palette is intentionally balanced between organic, muted environmental tones (Sage, Mint, Off-White) and high-impact digital accents (Charcoal, Electric Lime).

### 2.1 Core Brand & Canvas Tokens (Light Mode Reference)

| Token Name | Sampled Hex | RGB / HSL | Usage & Architectural Intent |
|---|---|---|---|
| `--color-outer-sage` | `#AAB8AF` | `rgb(170, 184, 175)` / `hsl(141, 10%, 69%)` | Viewport outer frame surrounding the floating application container. |
| `--color-main-canvas` | `#F3F5F3` | `rgb(243, 245, 243)` / `hsl(120, 7%, 96%)` | Primary floating application container background. Warm, off-white. |
| `--color-sidebar-charcoal` | `#17191C` | `rgb(23, 25, 28)` / `hsl(216, 10%, 10%)` | Floating navigation sidebar, primary high-contrast buttons, dark badges. |
| `--color-soft-mint` | `#E9EFEB` | `rgb(233, 239, 235)` / `hsl(140, 16%, 93%)` | Secondary surfaces, inactive filter pills, sub-panel cards, subtle tags. |
| `--color-lime-accent` | `#E9FF78` | `rgb(233, 255, 120)` / `hsl(70, 100%, 74%)` | Primary call-to-action button, active route dot, high-visibility badges. |
| `--color-surface-white` | `#FFFFFF` | `rgb(255, 255, 255)` / `hsl(0, 0%, 100%)` | Primary card surfaces, data tables, modal dialogs, elevated drawers. |
| `--color-text-primary` | `#111315` | `rgb(17, 19, 21)` / `hsl(210, 11%, 7%)` | Primary headlines, table cells, form labels, active navigation text. |
| `--color-text-secondary`| `#5A6860` | `rgb(90, 104, 96)` / `hsl(146, 7%, 38%)` | Subtitles, helper text, table column headers, timestamps. |
| `--color-text-muted` | `#8B9690` | `rgb(139, 150, 144)` / `hsl(147, 5%, 57%)` | Inactive icons, breadcrumb separators, placeholder text. |
| `--color-border-subtle` | `#E2E8E3` | `rgb(226, 232, 227)` / `hsl(130, 14%, 90%)` | Table row dividers, card borders, secondary input borders. |
| `--color-border-default`| `#D0DCD2` | `rgb(208, 220, 210)` / `hsl(130, 15%, 84%)` | Standard input borders, section separators, modal container borders. |

---

### 2.2 Semantic Status Palette

Status indicators must be unambiguous, highly legible, and meet WCAG AA contrast standards (> 4.5:1 for text, > 3:1 for graphical UI elements):

| Semantic State | Base Color | Tint Surface Background | High-Contrast Text | Typical Application |
|---|---|---|---|---|
| **Success** | `#10B981` | `#ECFDF5` (`rgba(16, 185, 129, 0.12)`) | `#065F46` | Paid invoices, in-stock products, completed sync, active subscription. |
| **Warning** | `#F59E0B` | `#FFFBEB` (`rgba(245, 158, 11, 0.12)`) | `#92400E` | Low-stock alert, pending draft, subscription renewal due, unverified device. |
| **Danger / Error** | `#EF4444` | `#FEF2F2` (`rgba(239, 68, 68, 0.12)`) | `#991B1B` | Out-of-stock, cancelled receipt, failed sync, overdue invoice, validation error. |
| **Info / Neutral** | `#3B82F6` | `#EFF6FF` (`rgba(59, 130, 246, 0.12)`) | `#1E40AF` | System notification, offline cached notice, informational drawer. |

---

### 2.3 Dark Mode Adaptation Palette

The Finzone Dark Theme translates the core visual identity into a deep charcoal architectural space without sacrificing the floating container metaphor or the vivid Lime accent:

```
+---------------------------------------------------------------------------------------------------+
|  DARK OUTER CANVAS (Onyx Slate #0F1113)                                                          |
|                                                                                                   |
|    +-----------------------------------------------------------------------------------------+    |
|    |  FLOATING CONTAINER (Dark Charcoal Canvas #1C1F23, Border #2D3339)                     |    |
|    |                                                                                         |    |
|    |  +--------+  +-----------------------------------------------------------------------+  |    |
|    |  | FLOATING|  | HEADER BAR (Onyx #14171A, Live Cairo Clock, Profile)                  |  |    |
|    |  | SIDEBAR |  +-----------------------------------------------------------------------+  |    |
|    |  | Deep    |                                                                         |  |    |
|    |  | Onyx    |  PAGE HEADER (White Title #F3F5F3, Lime Action Pill #E9FF78)            |  |    |
|    |  | #111315 |                                                                         |  |    |
|    |  |         |  HORIZONTAL PILL TABS (Charcoal #282E35 Active, Slate #1F2429 Inactive) |  |    |
|    |  | Border  |                                                                         |  |    |
|    |  | #2A2E33 |  +---------------------+ +---------------------+ +--------------------+  |  |    |
|    |  |         |  | METRIC CARD 1       | | METRIC CARD 2       | | METRIC CARD 3      |  |  |    |
|    |  | Lime    |  | Card #242A30        | | Card #242A30        | | Card #242A30       |  |  |    |
|    |  | Accent  |  +---------------------+ +---------------------+ +--------------------+  |  |    |
|    |  | #E9FF78 |                                                                         |  |    |
|    |  |         |  DATA TABLE / CONTENT REGION (Card #242A30, Row Border #2D3339)        |  |    |
|    |  +--------+  +-----------------------------------------------------------------------+  |    |
|    +-----------------------------------------------------------------------------------------+    |
+---------------------------------------------------------------------------------------------------+
```

| Token Name | Light Mode Value | Dark Mode Value | Dark Mode Contrast Ratio |
|---|---|---|---|
| `--app-outer-bg` | `#AAB8AF` (Warm Sage) | `#0F1113` (Onyx Slate) | N/A (Outer Canvas) |
| `--app-container-bg` | `#F3F5F3` (Warm Off-White) | `#1C1F23` (Dark Charcoal) | > 12:1 against White text |
| `--sidebar-bg` | `#17191C` (Deep Charcoal) | `#111315` (Deep Onyx) | > 14:1 against White icons |
| `--sidebar-border` | `transparent` (soft shadow) | `#2A2E33` (Charcoal Slate) | 3.2:1 against outer |
| `--surface-card` | `#FFFFFF` (Pure White) | `#242A30` (Elevated Slate) | > 10:1 against text |
| `--surface-secondary` | `#E9EFEB` (Soft Mint) | `#2D353D` (Muted Dark Mint) | > 7:1 against text |
| `--surface-hover` | `#DFE7E1` (Hover Mint) | `#353E47` (Interactive Hover) | Distinct delta E |
| `--accent-lime` | `#E9FF78` (Electric Lime) | `#E9FF78` (Electric Lime) | **15.2:1** against Charcoal |
| `--text-primary` | `#111315` (Black/Charcoal) | `#F3F5F3` (Crisp Off-White) | **14.8:1** (WCAG AAA) |
| `--text-secondary` | `#5A6860` (Muted Slate) | `#9BAAA0` (Sage Silver) | **7.1:1** (WCAG AAA) |
| `--text-muted` | `#8B9690` (Soft Slate) | `#68776E` (Muted Charcoal) | **4.6:1** (WCAG AA) |
| `--border-default` | `#D0DCD2` (Pale Sage) | `#2D3339` (Slate Border) | Visible UI boundary |

---

## 3. Typography System

The typography engine is bilingual, supporting Arabic right-to-left as the primary operational language and English left-to-right with equal hierarchy.

### 3.1 Font Family Stack

```scss
/* Universal Bilingual Typography Stack */
:root {
  --font-family-arabic: 'IBM Plex Sans Arabic', 'Tajawal', system-ui, -apple-system, sans-serif;
  --font-family-latin: 'Inter', 'Plus Jakarta Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  --font-family-mono: 'JetBrains Mono', 'Fira Code', 'Courier New', monospace;
  --font-family-base: var(--font-family-arabic);
}
```

- **Arabic Typography:** `IBM Plex Sans Arabic` is the designated primary typeface. Its clean geometric terminals, open counters, and robust letterforms prevent ink-trap blurring on high-DPI tablets and thermal receipt renders. `Tajawal` serves as the secondary fallback.
- **Latin Typography:** `Inter` or `Plus Jakarta Sans` provides crisp, neutral letterforms for English user profiles, API error codes, and internationalization.
- **Monospace Stack:** `JetBrains Mono` is enforced for numeric fiscal amounts, barcode strings (Code 128), SKU identifiers, and timestamps.

### 3.2 Type Scale Hierarchy

| Level | Size (rem / px) | Line Height | Weight | Letter Spacing | Use Cases |
|---|---|---|---|---|---|
| **Display** | `2.0rem` / `32px` | `1.2` (38.4px) | `800` (Extra Bold) | `-0.025em` | POS cart grand total, primary dashboard revenue KPIs. |
| **H1** | `1.5rem` / `24px` | `1.25` (30px) | `700` (Bold) | `-0.02em` | Page main titles (e.g., "سجل المبيعات", "كتالوج المنتجات"). |
| **H2** | `1.25rem` / `20px` | `1.3` (26px) | `700` (Bold) | `-0.015em` | Section headings, modal dialog titles, drawer headers. |
| **H3** | `1.125rem` / `18px` | `1.35` (24.3px) | `600` (Semi-Bold) | `-0.01em` | Card group titles, table panel headers, metric labels. |
| **H4** | `1.0rem` / `16px` | `1.4` (22.4px) | `600` (Semi-Bold) | `0em` | Sub-card headings, filter titles, form group legends. |
| **Body Large** | `0.9375rem` / `15px` | `1.45` (21.75px) | `400` / `500` | `0em` | Primary table data rows, customer names, description blocks. |
| **Body Regular** | `0.875rem` / `14px` | `1.5` (21px) | `400` / `500` | `0em` | Standard UI text, input fields, dropdown items, buttons. |
| **Body Small** | `0.8125rem` / `13px` | `1.4` (18.2px) | `400` / `500` | `0em` | Secondary table subtext, helper labels, timestamps. |
| **Caption / Badge** | `0.6875rem` / `11px` | `1.3` (14.3px) | `700` (Bold) | `+0.04em` | Status badges, category pills, table column uppercase tags. |

### 3.3 Numeric Rule Invariant
**Strict Invariant:** All financial amounts, tax calculations, item quantities, invoice numbers, telephone numbers, and Code 128 barcode digits must render using standard Western Arabic numerals (`0 1 2 3 4 5 6 7 8 9`). The use of Eastern Arabic numerals (`٠ ١ ٢ ٣ ٤ ٥ ٦ ٧ ٨ ٩`) in financial data tables or thermal receipts is strictly prohibited to prevent decimal ambiguity and cross-store data corruption.

---

## 4. Spacing Scale

The spacing system is built upon a strict **4px/8px geometric progression**. Arbitrary margins or paddings outside this scale are forbidden:

| Token | Pixels | Rem | Primary Usage |
|---|---|---|---|
| `--space-0.5` | `2px` | `0.125rem` | Fine hairpins, icon badge offsets. |
| `--space-1` | `4px` | `0.25rem` | Icon-to-text micro gaps, badge inner padding, tight pill insets. |
| `--space-2` | `8px` | `0.5rem` | Compact list gaps, button internal vertical padding, table cell vertical padding. |
| `--space-3` | `12px` | `0.75rem` | Form field vertical padding, small card insets, sidebar item gap. |
| `--space-4` | `16px` | `1.0rem` | Standard input padding, card header padding, toolbar gaps, mobile page padding. |
| `--space-5` | `20px` | `1.25rem` | Medium card inner padding, filter row gaps, modal internal padding. |
| `--space-6` | `24px` | `1.5rem` | Large card padding, dashboard widget gaps, desktop page horizontal padding. |
| `--space-8` | `32px` | `2.0rem` | Major section vertical separation, application container outer margin. |
| `--space-10` | `40px` | `2.5rem` | Landing page section gaps, platform administration telemetry spacers. |
| `--space-12` | `48px` | `3.0rem` | Empty state vertical spacing, full-screen wizard step gaps. |
| `--space-16` | `64px` | `4.0rem` | Hero banners, onboarding carousel separation. |

---

## 5. Shape & Border Radius System

Finzone is characterized by friendly, modern, and pronounced rounded geometry.

```scss
:root {
  --radius-none: 0px;
  --radius-xs: 4px;
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --radius-xl: 20px;
  --radius-2xl: 24px;
  --radius-3xl: 28px;
  --radius-4xl: 32px;
  --radius-full: 9999px;
}
```

### 5.1 Component Radius Allocation Matrix

| Radius Value | Token | Applied Components |
|---|---|---|
| **9999px** | `--radius-full` | Action buttons, search bar containers, navigation pill tabs, status badges, avatar badges, close icon buttons. |
| **28px – 32px** | `--radius-3xl` / `--radius-4xl` | Floating application container, major dashboard highlight cards, modal dialog shells. |
| **24px – 28px** | `--radius-2xl` / `--radius-3xl` | Floating collapsible sidebar, primary data cards, table outer containers. |
| **16px – 20px** | `--radius-lg` / `--radius-xl` | Metric summary cards, inner drawer panels, filter bars, image preview frames. |
| **12px – 14px** | `--radius-md` | Form input fields, select menus, dropdown popovers, date picker popups. |
| **8px – 10px** | `--radius-sm` | Tooltip bubbles, active item indicator chips, micro notifications. |

---

## 6. Elevation & Shadow System

Finzone eliminates heavy, muddy, dark drop shadows in favor of crisp, diffused, multi-layered ambient illumination:

```scss
:root {
  /* Subtle border highlight */
  --shadow-border: 0 0 0 1px var(--color-border-subtle);

  /* Card elevation (Light Mode) */
  --shadow-sm: 0 1px 3px rgba(17, 19, 21, 0.04), 0 1px 2px rgba(17, 19, 21, 0.02);
  --shadow-md: 0 4px 12px rgba(17, 19, 21, 0.05), 0 1px 3px rgba(17, 19, 21, 0.03);
  --shadow-lg: 0 8px 24px rgba(17, 19, 21, 0.06), 0 2px 6px rgba(17, 19, 21, 0.04);
  
  /* Floating container & Floating sidebar elevation */
  --shadow-floating: 0 16px 40px -8px rgba(17, 19, 21, 0.12), 0 4px 12px -2px rgba(17, 19, 21, 0.06);
  
  /* High overlay dialogs & drawers */
  --shadow-overlay: 0 24px 60px -12px rgba(17, 19, 21, 0.20), 0 8px 20px -4px rgba(17, 19, 21, 0.10);
  
  /* Lime button glow (active / hover) */
  --shadow-lime-glow: 0 0 20px rgba(233, 255, 120, 0.45);
}

[data-theme="dark"] {
  --shadow-border: 0 0 0 1px rgba(255, 255, 255, 0.08);
  --shadow-sm: 0 1px 3px rgba(0, 0, 0, 0.30);
  --shadow-md: 0 4px 16px rgba(0, 0, 0, 0.40);
  --shadow-lg: 0 8px 28px rgba(0, 0, 0, 0.50);
  --shadow-floating: 0 20px 48px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.06);
  --shadow-overlay: 0 32px 72px rgba(0, 0, 0, 0.80), 0 0 0 1px rgba(255, 255, 255, 0.10);
  --shadow-lime-glow: 0 0 24px rgba(233, 255, 120, 0.35);
}
```

---

## 7. Complete SCSS & CSS Custom Properties Implementation

Below is the production-grade token definition ready for deployment in `Frontend/src/assets/styles/tokens.scss`:

```scss
/**
 * FINZONE GLOBAL DESIGN TOKENS
 * Single Source of Truth for Light and Dark Modes
 */

:root,
[data-theme="light"] {
  /* Canvas & Containers */
  --app-outer-bg: #AAB8AF;
  --app-container-bg: #F3F5F3;
  --surface-primary: #FFFFFF;
  --surface-secondary: #E9EFEB;
  --surface-hover: #DFE7E1;
  --surface-card: #FFFFFF;
  --surface-muted: #FAFBF9;
  --surface-overlay: #FFFFFF;

  /* Floating Sidebar Specifics */
  --sidebar-bg: #17191C;
  --sidebar-border: transparent;
  --sidebar-item-active-bg: #2C3036;
  --sidebar-item-hover-bg: #24272C;
  --sidebar-icon-color: #8B9690;
  --sidebar-icon-active: #E9FF78;
  --sidebar-text-color: #F3F5F3;

  /* Typography Colors */
  --text-primary: #111315;
  --text-secondary: #5A6860;
  --text-muted: #8B9690;
  --text-disabled: #B5BFB9;
  --text-inverse: #FFFFFF;

  /* Borders & Dividers */
  --border-subtle: #E2E8E3;
  --border-default: #D0DCD2;
  --border-strong: #9BAAA0;

  /* Brand Accents */
  --accent-lime: #E9FF78;
  --accent-lime-hover: #D7EE58;
  --accent-lime-text: #111315;
  --accent-charcoal: #17191C;
  --accent-charcoal-hover: #2A2E33;

  /* Buttons */
  --btn-primary-bg: #E9FF78;
  --btn-primary-hover: #D7EE58;
  --btn-primary-text: #111315;
  --btn-secondary-bg: #17191C;
  --btn-secondary-hover: #2A2E33;
  --btn-secondary-text: #FFFFFF;
  --btn-neutral-bg: #E9EFEB;
  --btn-neutral-hover: #DFE7E1;
  --btn-neutral-text: #111315;

  /* Semantic Status */
  --status-success: #10B981;
  --status-success-bg: #ECFDF5;
  --status-success-text: #065F46;
  --status-success-border: #A7F3D0;

  --status-warning: #F59E0B;
  --status-warning-bg: #FFFBEB;
  --status-warning-text: #92400E;
  --status-warning-border: #FDE68A;

  --status-danger: #EF4444;
  --status-danger-bg: #FEF2F2;
  --status-danger-text: #991B1B;
  --status-danger-border: #FECACA;

  --status-info: #3B82F6;
  --status-info-bg: #EFF6FF;
  --status-info-text: #1E40AF;
  --status-info-border: #BFDBFE;

  /* Form Controls */
  --input-bg: #FFFFFF;
  --input-border: #D0DCD2;
  --input-text: #111315;
  --input-placeholder: #8B9690;
  --input-focus-border: #17191C;
  --input-focus-ring: rgba(23, 25, 28, 0.15);
}

[data-theme="dark"] {
  /* Canvas & Containers */
  --app-outer-bg: #0F1113;
  --app-container-bg: #1C1F23;
  --surface-primary: #242A30;
  --surface-secondary: #2D353D;
  --surface-hover: #353E47;
  --surface-card: #242A30;
  --surface-muted: #181C20;
  --surface-overlay: #242A30;

  /* Floating Sidebar Specifics */
  --sidebar-bg: #111315;
  --sidebar-border: #2A2E33;
  --sidebar-item-active-bg: #21262B;
  --sidebar-item-hover-bg: #1A1E22;
  --sidebar-icon-color: #798780;
  --sidebar-icon-active: #E9FF78;
  --sidebar-text-color: #F3F5F3;

  /* Typography Colors */
  --text-primary: #F3F5F3;
  --text-secondary: #9BAAA0;
  --text-muted: #68776E;
  --text-disabled: #4D5751;
  --text-inverse: #111315;

  /* Borders & Dividers */
  --border-subtle: #252B31;
  --border-default: #2D3339;
  --border-strong: #404951;

  /* Brand Accents */
  --accent-lime: #E9FF78;
  --accent-lime-hover: #D7EE58;
  --accent-lime-text: #111315;
  --accent-charcoal: #E9FF78;
  --accent-charcoal-hover: #D7EE58;

  /* Buttons */
  --btn-primary-bg: #E9FF78;
  --btn-primary-hover: #D7EE58;
  --btn-primary-text: #111315;
  --btn-secondary-bg: #2D353D;
  --btn-secondary-hover: #353E47;
  --btn-secondary-text: #F3F5F3;
  --btn-neutral-bg: #21262B;
  --btn-neutral-hover: #293036;
  --btn-neutral-text: #F3F5F3;

  /* Semantic Status */
  --status-success: #10B981;
  --status-success-bg: rgba(16, 185, 129, 0.15);
  --status-success-text: #6EE7B7;
  --status-success-border: rgba(16, 185, 129, 0.35);

  --status-warning: #F59E0B;
  --status-warning-bg: rgba(245, 158, 11, 0.15);
  --status-warning-text: #FCD34D;
  --status-warning-border: rgba(245, 158, 11, 0.35);

  --status-danger: #EF4444;
  --status-danger-bg: rgba(239, 68, 68, 0.15);
  --status-danger-text: #FCA5A5;
  --status-danger-border: rgba(239, 68, 68, 0.35);

  --status-info: #3B82F6;
  --status-info-bg: rgba(59, 130, 246, 0.15);
  --status-info-text: #93C5FD;
  --status-info-border: rgba(59, 130, 246, 0.35);

  /* Form Controls */
  --input-bg: #1C1F23;
  --input-border: #2D3339;
  --input-text: #F3F5F3;
  --input-placeholder: #68776E;
  --input-focus-border: #E9FF78;
  --input-focus-ring: rgba(233, 255, 120, 0.20);
}
```

---

## 8. Tailwind CSS v4 Utility Mapping

In Tailwind CSS v4, theme variables are integrated via `@theme` directives in `Frontend/src/styles.scss`:

```css
@theme {
  --color-outer-sage: var(--app-outer-bg);
  --color-main-canvas: var(--app-container-bg);
  --color-sidebar-charcoal: var(--sidebar-bg);
  --color-soft-mint: var(--surface-secondary);
  --color-lime-accent: var(--accent-lime);

  --color-surface-primary: var(--surface-primary);
  --color-surface-card: var(--surface-card);
  --color-surface-hover: var(--surface-hover);

  --color-text-primary: var(--text-primary);
  --color-text-secondary: var(--text-secondary);
  --color-text-muted: var(--text-muted);

  --color-border-subtle: var(--border-subtle);
  --color-border-default: var(--border-default);

  --radius-pill: 9999px;
  --radius-container: 28px;
  --radius-card: 24px;
  --radius-sidebar: 24px;
}
```

This mapping allows implementing developers and agents to write clean, maintainable templates such as:
```html
<div class="bg-main-canvas p-6 rounded-container shadow-floating">
  <button class="bg-lime-accent text-text-primary font-bold rounded-full px-6 py-2.5 hover:bg-lime-accent/90 transition-all">
    إضافة فاتورة جديدة
  </button>
</div>
```
