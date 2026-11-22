# MONO POS – Global Logo & Branding Consistency Audit
**Document ID:** MONO-AUDIT-04-BRANDING  
**Audit Phase:** Pre-Phase 07 Complete Product Review  
**Date:** 2026-11-22  
**Status:** Audit Complete (Strictly Read-Only)  
**Target Environment:** Angular 19 Standalone, Tailwind CSS, TypeScript 5.6  

---

## 1. Executive Summary

This audit assesses the deployment, asset integrity, and visual presence of the **MONO** brand identity across the entire frontend application.

The evaluation demonstrates that the centralized brand asset primitive—`BrandLogoComponent` (`Frontend/src/app/shared/components/brand-logo/brand-logo.component.ts`)—was successfully engineered to automatically switch between the **MONO Fluorescent Logo** (Dark Mode) and the **MONO Black Logo** (Light Mode) while preserving the exact 1024x270 aspect ratio (approx 3.79:1).

However, the audit uncovers **three critical brand deployment gaps**:
1. **Severe Under-Utilization**: `BrandLogoComponent` is deployed in only **three locations** in the entire application (`login`, `onboarding wizard`, and `sidebar`).
2. **Missing Collapsed Logo Mark**: In the desktop navigation sidebar (`sidebar.component.ts`), when the sidebar is collapsed (default 64px width), the MONO logo is completely removed from the DOM, leaving only a lone chevron collapse toggle. No compact monogram or icon mark is rendered.
3. **Legacy Branding Remnants**: The codebase contains hundreds of occurrences of "FINZONE", including orphaned image assets (`Frontend/src/assets/images/finzone-logo.png`), browser `localStorage` and `sessionStorage` keys, environment configuration comments, and documentation headers.

---

## 2. Branding Asset Inventory & Integrity

### 2.1 Brand Image Assets in `Frontend/src/assets/images/`

The brand asset directory contains the official vector-rendered PNGs and original rasters:

```
Frontend/src/assets/images/
 ├── branding/
 │    ├── mono-logo-black.png           (Official Light Mode Transparent PNG - 1024x270)
 │    ├── mono-logo-black.jpg           (Light Mode Raster JPG - 1024x270)
 │    ├── mono-logo-fluorescent.png     (Official Dark Mode Fluorescent Lime PNG - 1024x270)
 │    └── mono-logo-fluorescent.jpg     (Dark Mode Raster JPG - 1024x270)
 ├── finzone-logo.png                   [ORPHANED LEGACY ASSET - 512x512]
 ├── favicon.svg                        (Adaptive SVG Favicon)
 ├── favicon.ico
 └── icons/                             (PWA icons: 72x72 to 512x512)
```

**Audit Findings on Assets:**
- Both official PNG assets (`mono-logo-black.png` and `mono-logo-fluorescent.png`) have clean alpha channels, crisp typography, and matching dimensions (1024x270).
- `finzone-logo.png` is an orphaned asset left over from the original pre-MONO phase and is no longer referenced anywhere in active code.
- PWA manifests and apple-touch-icons have been updated to reference MONO icons.

---

## 3. Brand Logo Component Implementation Audit

### 3.1 Architecture of `BrandLogoComponent`

File: `Frontend/src/app/shared/components/brand-logo/brand-logo.component.ts`

```typescript
@Component({
  selector: 'app-brand-logo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <img
      [src]="logoSrc()"
      [alt]="alt()"
      [class]="computedClasses()"
      loading="eager"
      decoding="async"
      [attr.data-theme-logo]="isDark() ? 'fluorescent' : 'black'"
      [attr.data-size]="size()"
    />
  `,
  // ...
})
```

**Strengths:**
- Preserves aspect ratio across predefined size tiers:
  - `compact`: `max-h-5 sm:max-h-6`
  - `sm`: `max-h-6 sm:max-h-7`
  - `md`: `max-h-8 sm:max-h-9`
  - `lg`: `max-h-9 sm:max-h-10`
  - `xl`: `max-h-11 sm:max-h-12`
- Reacts instantly to reactive Angular signal changes in `ThemeService.currentTheme()`.
- Supports manual theme override via `[forceTheme]="'dark' | 'light' | null"`.

---

## 4. Usage Across the Application & Missing Placements

### 4.1 Current Deployments (Only 3 Files)

1. **Login Page (`system-pin-login.component.ts`, line 21)**:
   ```html
   <app-brand-logo size="xl" />
   ```
   *Behavior*: Properly switches to Black in Light Mode and Fluorescent in Dark Mode.
2. **Onboarding Registration Wizard (`onboarding-wizard.component.ts`, line 35)**:
   ```html
   <app-brand-logo size="lg" />
   ```
   *Behavior*: Properly adapts dynamically across all 7 registration steps.
3. **Sidebar Header (`sidebar.component.ts`, line 59)**:
   ```html
   @if (isMobileDrawer() || !collapsed()) {
     <div class="flex items-center gap-2.5 overflow-hidden">
       <app-brand-logo size="lg" forceTheme="dark" />
     </div>
   ```
   *Behavior*: Hardcoded to `forceTheme="dark"` inside a black container (`bg-[#000000]`).

### 4.2 Critical Deficit 1: Disappearing Logo in Collapsed Desktop Sidebar

In `sidebar.component.ts` (lines 80–95):
```html
@else {
  <!-- Collapsed Header: Centered Restored Expand Toggle Button (No MONO logo in collapsed state) -->
  <div class="w-full h-full flex items-center justify-center">
    <button
      type="button"
      (click)="toggleCollapse.emit()"
      class="w-10 h-10 min-w-[40px] min-h-[40px] p-2 rounded-full bg-[#24272C] border border-[#2D3339] text-[#8B9690] hover:text-[#E9FF78] hover:bg-[#2C3036] flex items-center justify-center cursor-pointer shadow-xs transition-colors"
      title="توسيع القائمة الجانبية"
      aria-label="توسيع القائمة الجانبية"
    >
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
      </svg>
    </button>
  </div>
}
```

**Issue**:  
When desktop users operate in the default 64px collapsed sidebar mode, the MONO brand completely vanishes from the screen. Because the application's topbar (`header.component.ts`) only displays the active store name (e.g., "متجر فرع النزهة"), **the entire application runs without any visible MONO brand mark anywhere in the viewport**.

**Solution**:  
In collapsed mode, render an official compact MONO mark / monogram `M` (28x28px) positioned above or adjacent to the expand button.

### 4.3 Critical Deficit 2: Absence in Topbar Header

In `Frontend/src/app/layout/topbar/header.component.ts`, the right section (in RTL) contains the mobile drawer toggle and the store name:
```html
<div class="min-w-0 truncate">
  <h2 class="text-xs sm:text-sm md:text-base font-bold text-[#111315] dark:text-[#F3F5F3] tracking-tight truncate max-w-[130px] min-[360px]:max-w-[170px] sm:max-w-none font-sans">
    {{ storeDisplayName() }}
  </h2>
</div>
```
There is no small brand pill (e.g. `MONO POS` tag or compact logo) connecting the store title to the platform branding.

### 4.4 Critical Deficit 3: Absence in Thermal Print Receipts & Reports

In `SimpleReceiptModalComponent` (`features/pos/simple-receipt-modal.component.ts`) and `SalesReportPrintModalComponent` (`features/sales/sales-report-print-modal.component.ts`), print templates display plain text headers without option for the MONO system branding or high-contrast monochrome thermal logo mark.

---

## 5. Legacy "FINZONE" References Audit

A codebase-wide grep for `finzone` reveals that although user-facing titles display "MONO POS", legacy naming persists in technical layers:

### 5.1 Storage Keys
- `localStorage.getItem('finzone_pos_theme')` in `index.html` and `theme.service.ts`.
- `sessionStorage.getItem('finzone_pos_user_info')` in `auth.service.ts` and `daily-sales-report-modal.component.ts`.
- `localStorage.getItem('finzone_pos_lock_state')` in `lock.service.ts`.
- `localStorage.getItem('finzone_purchase_draft_snapshot')` in `purchase-draft.service.ts`.
- `localStorage.getItem('finzone_pos_session_snapshot')` in `session-restoration.service.ts`.
- `localStorage.getItem('finzone_terminal_lockout_until')` in `terminal-lock-modal.component.ts`.

### 5.2 Application Route Comments & SCSS Files
- `Frontend/src/app/app.routes.ts`: `* Application Route Tree for FINZONE POS`
- `Frontend/src/assets/styles/tokens.scss`: `* FINZONE GLOBAL DESIGN TOKENS`
- `Frontend/src/assets/styles/animations.scss`: `* High-Performance Animation Policy — FINZONE POS`
- `Frontend/src/styles.scss`: `/* FINZONE GLOBAL THEME SYSTEM: LIGHT & DARK MODE ADAPTATION */`

### 5.3 Production Environment
- `Frontend/src/environments/environment.prod.ts`:
  ```typescript
  * Frontend: https://finzone.runasp.net/
  ```

---

## 6. Recommendations & Branding Action Plan

1. **Deploy Collapsed Sidebar Monogram**:
   Update `SidebarComponent` collapsed state to render an official 28x28px MONO icon mark above the expand toggle button.
2. **Add Brand Watermark / Tag to Topbar**:
   Add a subtle, refined `MONO` indicator badge next to the store name in `header.component.ts`.
3. **Purge Orphaned Assets**:
   Delete `Frontend/src/assets/images/finzone-logo.png`.
4. **Migrate Storage Keys**:
   Introduce a migration utility in `AuthService` and `ThemeService` that reads legacy `finzone_*` keys and transparently rewrites them to `mono_*` (`mono_pos_theme`, `mono_pos_user_info`, etc.).
5. **Update Code Comments & Metadata**:
   Clean up legacy comment headers across TypeScript, SCSS, and environment files.
