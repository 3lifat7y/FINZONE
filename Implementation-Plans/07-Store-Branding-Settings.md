# Phase 07 — Store Branding and Settings

**Document:** `07-Store-Branding-Settings.md`  
**Location:** `Implementation-Plans/07-Store-Branding-Settings.md`  
**Status:** Approved Implementation Plan  
**Phase Sequence:** Phase 07 of 16  
**Phase Classification:** Full-Stack (Backend Branding & Settings + Frontend ThemeService & Settings UI)  
**Prerequisites:** Phase 06 Registration & Onboarding Approved  
**Global Frontend Dependency:** Mandatory adherence to `Global-Frontend-UI-UX-Design-System.md`, shell geometry preservation, and shared component reuse  
**Strict Policy Enforcement:** Zero Bypass of Mandatory Personal PIN; No Store Setting Can Disable Personal PIN  

---

## 1. Phase Overview

### 1.1 Objective
Empower every tenant to configure an independent visual identity, operational settings, dynamic receipt layouts, and industry-specific defaults while preserving unified security invariants. This phase delivers dynamic UI theme variables, tenant-scoped thermal receipt printing, store timezone and currency formatting, and structured industry operational settings.

### 1.2 Current Project Status
- The existing frontend uses hardcoded branding colors and static receipt headers in `SettingsComponent`.
- System settings are stored in a single table `SystemAuthSettings` without tenant scoping.
- Thermal printer service references static store labels.

### 1.3 Expected Outcome
- `TenantBranding` entity stores: `StoreName`, `LogoUrl`, `PrimaryColor`, `AccentColor`, `ReceiptHeader`, `ReceiptFooter`, `Currency`.
- `TenantSetting` entity stores: `Timezone`, `AutoLockDurationSeconds`, `ThermalPrinterPaperWidth`, and structured industry preferences.
- Dynamic theme injector applies tenant primary/accent colors to the Angular DOM at runtime.
- `ThermalPrinterService` dynamically formats 80mm receipts with current tenant logo, store details, and receipt headers/footers.
- Strict security verification confirms that **no store setting** exists to disable the mandatory personal PIN requirement.

---

## 2. Current State Audit

### 2.1 Backend Existing State
- **Entity:** `src/PosSystem.Domain/Entities/SystemAuthSetting.cs` holds global settings for session auto-lock.
- **Controller:** `src/PosSystem.Api/Controllers/SettingsController.cs` updates system-wide configuration without tenant isolation.

### 2.2 Frontend Existing State
- **Settings Component:** `Frontend/src/app/features/settings/settings.component.ts` manages auto-lock timer and basic preferences.
- **Thermal Printing:** `Frontend/src/app/core/services/thermal-printer.service.ts` constructs ESC/POS bytes with hardcoded business details.

---

## 3. Scope

### 3.1 Included Work
1. Create `TenantBranding` and `TenantSetting` domain entities in `PosSystem.Domain/Entities/`.
2. Implement tenant-scoped settings query and update handlers in `PosSystem.Application/Features/Settings/`.
3. Build Angular `ThemeService` dynamically binding CSS custom properties (`--primary-color`, `--accent-color`).
4. Update `ThermalPrinterService` to pull active `TenantBranding` data (Logo, Name, Header, Footer, Tax Number, Currency) for receipt generation.
5. Provide structured, typed industry setting sections (e.g., Pharmacy expiry alert threshold, Butcher weight decimal places).
6. Implement logo file upload via `TenantScopedStorageService`.

### 3.2 Excluded Work
- Excision of mandatory personal PIN: Explicitly prohibited. `TenantSetting.AllowPinUnlock` is forbidden.
- Rebuilding the entire settings UI from scratch (preserve existing form layout).

### 3.3 Dependencies & Prerequisites
- Phase 03 multi-tenant database & Phase 06 onboarding.

---

## 4. Architecture Design & Dynamic Theme Pipeline

```mermaid
graph TD
    User["Tenant User Logs In / Switches Store"] --> Load["TenantStateService Loads TenantBranding"]
    Load --> Theme["ThemeService Updates CSS Variables (--primary, --accent)"]
    Load --> Topbar["Topbar Updates Store Logo & Name"]
    Load --> POS["POS Checkout Adapts Currency ($ / EGP / SAR)"]
    Load --> Print["ThermalPrinterService Injects Receipt Header/Footer"]
```

---

## 5. Database Design

### 5.1 Entities Specification
```sql
CREATE TABLE TenantBrandings (
    Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    TenantId UNIQUEIDENTIFIER NOT NULL UNIQUE,
    StoreName NVARCHAR(150) NOT NULL,
    LogoUrl NVARCHAR(500) NULL,
    PrimaryColor NVARCHAR(20) NOT NULL DEFAULT '#2563eb',
    AccentColor NVARCHAR(20) NOT NULL DEFAULT '#1e40af',
    ReceiptHeader NVARCHAR(500) NULL,
    ReceiptFooter NVARCHAR(500) NULL,
    Currency NVARCHAR(10) NOT NULL DEFAULT 'EGP',
    UpdatedAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    CONSTRAINT FK_TenantBrandings_Tenants FOREIGN KEY (TenantId) REFERENCES Tenants(Id) ON DELETE CASCADE
);

CREATE TABLE TenantSettings (
    Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    TenantId UNIQUEIDENTIFIER NOT NULL UNIQUE,
    Timezone NVARCHAR(50) NOT NULL DEFAULT 'Egypt Standard Time',
    AutoLockDurationSeconds INT NOT NULL DEFAULT 300,
    ThermalPrinterWidthMm INT NOT NULL DEFAULT 80,
    IndustrySettingsJson NVARCHAR(MAX) NULL,
    UpdatedAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    CONSTRAINT FK_TenantSettings_Tenants FOREIGN KEY (TenantId) REFERENCES Tenants(Id) ON DELETE CASCADE
);
```

> [!CAUTION]
> **Security Guardrail:** Under no circumstances shall a column named `AllowPinUnlock`, `EnablePin`, or `BypassPin` be added to `TenantSettings`. Mandatory PIN enforcement is immutable.

---

## 6. Backend Implementation

### 6.1 Handlers & Commands
- `GetTenantBrandingQuery` & `UpdateTenantBrandingCommand`.
- `GetTenantSettingsQuery` & `UpdateTenantSettingsCommand`.
- Image upload handler in `SettingsController.cs` validating file magic bytes (PNG, JPEG), resizing logo to maximum 400x400px, and storing under `storage/tenants/{tenantId}/branding/logo.png`.

### 6.2 Industry Settings Serialization
- Strongly typed industry setting classes (e.g., `PharmacySettings`, `ButcherSettings`) serialized safely into `IndustrySettingsJson` with JSON schema validation.

---

## 7. Frontend Implementation

### 7.1 Dynamic CSS Theming & Shell Preservation Invariant
In `Frontend/src/app/core/services/theme.service.ts`:
- Note: `ThemeService` already exists in the application; this phase extends it with the `applyBranding(branding: TenantBranding)` method.
- **Critical Architectural Guardrail:** Dynamic tenant branding applies custom tenant brand accents (e.g. `--primary-color`, `--accent-color`) without mutating or replacing the underlying Finzone Global Design System foundations:
  - The Outer Sage canvas (`--color-outer-sage: #AAB8AF`) remains intact.
  - The Floating Application Container (`--color-main-canvas: #F3F5F3`, radius 28px) remains immutable.
  - The Deep Charcoal floating sidebar (`--color-sidebar-charcoal: #17191C`) remains universal.
  - Full pill geometry (`rounded-full`) for buttons and badges is preserved.
  - WCAG AA contrast standards are strictly enforced on custom colors (automatic contrast validation on color pickers).

```typescript
applyBranding(branding: TenantBranding): void {
  // Dynamically inject tenant branding properties while preserving global shell tokens
  document.documentElement.style.setProperty('--primary-color', branding.primaryColor);
  document.documentElement.style.setProperty('--accent-color', branding.accentColor);
}
```

### 7.2 Updated Thermal Printing Service
In `Frontend/src/app/core/services/thermal-printer.service.ts`:
- Replace hardcoded store headers with reactive values from `TenantStateService`.
- Center-align dynamic store name and custom receipt header.
- Print formatted invoice total with dynamic tenant currency symbol.
- Print tenant-customized footer note.
- Guarantee strict `@media print` CSS isolation preventing any web UI or sidebar leakage onto 80mm thermal receipts.

### 7.3 Global UI/UX Design System Integration & Settings View
The Settings component (`Frontend/src/app/features/settings/settings.component.ts`) must strictly consume the shared component catalog:
1. **Layout Structure:**
   - Mounts within `AppShellComponent`.
   - Wrapped by `PageContainerComponent` with standardized `PageHeaderComponent` ("إعدادات المتجر والهوية البصرية").
2. **Form Controls:**
   - Text inputs: `AppInputComponent` (Store Name, Receipt Header, Receipt Footer) with 44px touch targets.
   - Boolean toggles: `AppSwitchComponent` (Auto-Lock toggle, Auto-Cut receipt toggle).
   - Selection menus: `AppSelectComponent` (Timezone dropdown, Currency dropdown).
   - Color picker: Integrated with luminance contrast validator, providing preset accessible palette options.
   - Logo upload: Drag-and-drop container (`rounded-2xl border-dashed border-2 border-border-default`) with image preview.
3. **Receipt Preview Card:**
   - 80mm simulated receipt container (`bg-white text-black font-mono p-6 rounded-2xl shadow-sm border border-border-subtle`).
   - Western digits `0-9` exclusively for prices and invoice numbers.
4. **Action Buttons:**
   - `AppButtonComponent` with full pill geometry (`rounded-full`):
     - Primary: Electric Lime (`bg-accent-lime text-text-primary`) for "حفظ التغييرات".
     - Neutral: Soft Mint (`bg-surface-secondary text-text-primary`) for "إعادة ضبط".
5. **Feedback & Alerts:**
   - `ToastComponent` for instant feedback upon successful settings save.

```markdown
> ### MANDATORY GLOBAL FRONTEND DESIGN STANDARD
> Before implementing any frontend page, component, workflow, or UI modification, read and follow:
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Design-Tokens.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Component-Catalog.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Layout-and-Navigation.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Responsive-and-Accessibility.md`
>
> Also inspect the existing implemented shared design-system components in `Frontend/src/app/shared/components/` and tokens in `Frontend/src/assets/styles/tokens.scss`.
>
> All frontend work must reuse and comply with the global Finzone visual identity:
> - Outer Sage Green canvas (`#AAB8AF`).
> - Floating off-white application container (`#F3F5F3`, radius 28px).
> - Floating collapsible charcoal navigation sidebar (`#17191C`, collapsed by default on desktop).
> - Electric Lime accent (`#E9FF78`) for primary CTAs and active route indicators.
> - Soft Mint surfaces (`#E9EFEB`) and pure white cards (`#FFFFFF`).
> - Rounded pill action buttons and horizontal pill tabs (`rounded-full`).
> - Minimal outline icons (`@lucide/angular`) with 44px minimum touch targets.
> - Standard Western Arabic digits (`0-9`) for all financial amounts, stock balances, and barcodes.
>
> Do not introduce a separate visual design system, rogue UI libraries, or conflicting component styles.
> If a new UI pattern is required, extend the global design system centrally and document the extension.
```

---

## 8. Industry Impact

- **Industry Setting Defaults:**
  - **Supermarket:** Default barcode label template, default unit (Piece vs. Kg).
  - **Butcher:** Weight precision (2 vs. 3 decimals), digital scale communication baud rate.
  - **Pharmacy:** Expiry alert threshold (e.g., alert when expiry is within 90 days).
  - **Restaurant:** Kitchen printer IP address, table reservation timeout.

---

## 9. File Change Matrix

| File Path | Action | Responsible Module | Reason | Expected Changes | Risk |
|:---|:---|:---|:---|:---|:---|
| `Backend/src/PosSystem.Domain/Entities/TenantBranding.cs` | Create | Tenancy | Domain model | Holds store visual identity | Low |
| `Backend/src/PosSystem.Domain/Entities/TenantSetting.cs` | Create | Tenancy | Domain model | Holds operational configuration | Low |
| `Backend/src/PosSystem.Application/Features/Settings/Commands/UpdateTenantBrandingCommand.cs` | Create | Tenancy / Settings | Command | Updates store name, colors, and receipt text | Low |
| `Backend/src/PosSystem.Application/Features/Settings/Commands/UpdateTenantSettingsCommand.cs` | Create | Tenancy / Settings | Command | Updates auto-lock, printer, and industry JSON | Low |
| `Backend/src/PosSystem.Api/Controllers/SettingsController.cs` | Modify | Api | Controller | Scoped to active tenant | Medium |
| `Frontend/src/app/core/services/theme.service.ts` | Modify | Frontend Core | Dynamic theme | Extends runtime tenant branding injection while preserving tokens | Low |
| `Frontend/src/app/core/services/thermal-printer.service.ts` | Modify | Frontend POS | Receipts | Uses tenant branding in 80mm ESC/POS output | Medium |
| `Frontend/src/app/features/settings/settings.component.ts` | Modify | Frontend Settings | UI Component | Integrates branding editor, color picker, and receipt preview using shared components | Low |

---

## 10. Implementation Task Breakdown

- **Task 07.1:** Create `TenantBranding` and `TenantSetting` entities and EF Core configurations.
- **Task 07.2:** Implement branding and settings MediatR commands and queries.
- **Task 07.3:** Implement secure logo upload endpoint with MIME and magic-byte inspection.
- **Task 07.4:** Extend Angular `ThemeService` to apply tenant branding CSS variables dynamically while preserving Global UI/UX shell tokens.
- **Task 07.5:** Refactor Angular `ThermalPrinterService` to pull branding dynamically.
- **Task 07.6:** Update Angular Settings view with visual branding editor (color pickers, receipt preview) consuming shared components (`AppInputComponent`, `AppSwitchComponent`, `AppButtonComponent`).
- **Task 07.7:** Author automated tests verifying branding isolation across stores.

---

## 11. Testing Strategy

1. **Branding Isolation Test:**
   - Store 1 configures `StoreName = "Alpha Mart"`, `PrimaryColor = "#FF0000"`.
   - Store 2 configures `StoreName = "Beta Boutique"`, `PrimaryColor = "#00FF00"`.
   - Query branding for Store 1 -> Verify Alpha Mart and `#FF0000`.
   - Query branding for Store 2 -> Verify Beta Boutique and `#00FF00`. Zero data bleeding.
2. **Thermal Receipt Verification Test:**
   - Trigger receipt generation in Store 1 -> Assert receipt string contains "Alpha Mart" and Store 1 header.
3. **Mandatory PIN Non-Bypass Test:**
   - Inspect all setting properties and database columns -> Assert zero settings exist that can disable PIN.

---

## 12. Acceptance Criteria

1. Every store can independently update its name, logo, primary/accent colors, and receipt texts.
2. Theme colors dynamically update in the Angular UI without full page refresh.
3. Thermal printer output faithfully prints tenant-specific store details and currency on 80mm paper.
4. Auto-lock duration setting updates correctly and triggers terminal lock screen accordingly.
5. Mandatory personal PIN cannot be disabled through store settings.

---

## 13. Risks and Mitigations

| Risk | Severity | Mitigation Strategy |
|:---|:---|:---|
| Contrast issues from poor merchant color choices | Medium | Enforce luminance contrast checks on client-side color picker. |
| Large logo images breaking ESC/POS buffer | Medium | Server-side image resizing and monochrome bitmap conversion for thermal printing. |

---

## 14. Documentation Requirements

- Tenant Branding & Theme Guide.
- ESC/POS Dynamic Receipt Layout Specification.
- Industry Settings Schema Documentation.

---

## 15. Phase Closure Report & Definition of Done

Phase 07 is complete when:
- Tenant branding and settings are fully isolated and persistent.
- Thermal receipt generator uses dynamic tenant branding.
- Zero options exist to bypass personal PIN.
- Phase 07 Verification Report is approved.
