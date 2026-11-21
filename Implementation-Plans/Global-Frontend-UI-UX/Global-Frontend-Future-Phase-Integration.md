# FINZONE — GLOBAL FRONTEND FUTURE PHASE INTEGRATION
## MANDATORY GOVERNANCE PROTOCOL, AGENT CONTRACT & PHASE AUDIT CHECKLIST

**Document:** `Global-Frontend-Future-Phase-Integration.md`  
**Location:** `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Future-Phase-Integration.md`  
**Status:** Approved Permanent Architectural Standard  
**Parent Document:** [Global-Frontend-UI-UX-Design-System.md](file:///d:/Projects/Finzone/Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md)  
**Target Audience:** Software Architects, Frontend Developers & Autonomous Coding Agents  
**Date:** November 21, 2026  

---

## 1. Executive Governance Mandate

The **Finzone Global Frontend UI/UX Design System** is an immutable, cross-phase architectural foundation. It is not an isolated one-off visual skin; it is a permanent project-wide technical contract.

### 1.1 The Golden Rule of Finzone Frontend Development
> **Any future implementation phase, pull request, or autonomous agent task that touches the frontend (`Frontend/src/*`) MUST reuse, comply with, and uphold the Global Frontend UI/UX Design System.**
>
> **Creating divergent visual designs, writing unshared shell or navigation implementations, introducing arbitrary hex colors, or pulling in conflicting third-party UI component libraries is strictly prohibited.**

---

## 2. Mandatory 12-Step Future Phase Workflow

Every software engineer or AI agent assigned to implement a phase involving frontend features must strictly execute the following twelve-step verification and development protocol:

```mermaid
flowchart TD
    S1["1. Read Global UI/UX Design System & Token Docs"] --> S2["2. Inspect Implemented Shared Components & Tokens"]
    S2 --> S3["3. Identify Reusable Existing Shared Components"]
    S3 --> S4["4. Evaluate If New Components Are Strictly Justified"]
    S4 --> S5["5. Mount Within Global Application Shell (AppShellComponent)"]
    S5 --> S6["6. Register Routes Under Floating Collapsible Sidebar"]
    S6 --> S7["7. Bind Exclusively to Central Design Tokens (CSS/Tailwind)"]
    S7 --> S8["8. Comply with Standard Component Visual Specs (Pills, Radii)"]
    S8 --> S9["9. Enforce Responsive Breakpoints & WCAG AA/AAA A11y"]
    S9 --> S10["10. Execute Visual Verification Against Reference Identity"]
    S10 --> S11["11. Document Any Approved Design System Extensions"]
    S11 --> S12["12. Verify Zero Style Duplication & Run Build Verification"]

    style S1 fill:#E9FF78,stroke:#17191C,stroke-width:2px,color:#111315
    style S5 fill:#E9EFEB,stroke:#17191C,stroke-width:1px,color:#111315
    style S6 fill:#E9EFEB,stroke:#17191C,stroke-width:1px,color:#111315
    style S12 fill:#10B981,stroke:#17191C,stroke-width:2px,color:#FFFFFF
```

1. **Step 1 — Read Design System:** Review `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md` and related token documents before writing any code.
2. **Step 2 — Inspect Repository State:** Verify existing components in `Frontend/src/app/shared/components/` and tokens in `Frontend/src/assets/styles/tokens.scss`.
3. **Step 3 — Identify Reusable Components:** Maximize reuse of existing shared components (`AppButtonComponent`, `AppModalComponent`, `AppInputComponent`, `AppTableComponent`, `AppBadgeComponent`, `PillTabsComponent`).
4. **Step 4 — Justify New Components:** If a required UI pattern does not exist, determine whether an existing shared component can be extended cleanly via variant inputs rather than duplicated.
5. **Step 5 — Mount in Global Shell:** Ensure all new pages are mounted as children of `AppShellComponent`. Never create independent application shells or layout wrappers.
6. **Step 6 — Integrate with Global Sidebar:** Register new routes within the navigation dataset of the shared `FloatingSidebarComponent`.
7. **Step 7 — Bind to Design Tokens:** Style exclusively using semantic CSS custom properties and mapped Tailwind classes (`bg-main-canvas`, `text-text-primary`, `bg-lime-accent`). Hardcoded hex colors are rejected during review.
8. **Step 8 — Follow Component Specs:** Adhere to the established shape and sizing rules: full pill buttons (`rounded-full`), large card radii (`rounded-2xl` to `rounded-3xl`), and 44px minimum touch targets.
9. **Step 9 — Ensure Responsive & Accessible Ergonomics:** Test across Desktop, Tablet, and Mobile breakpoints. Ensure full keyboard navigation, screen reader ARIA labels, and WCAG AA contrast compliance.
10. **Step 10 — Visual Consistency Check:** Visually audit the new page to ensure it seamlessly belongs to the same Finzone product identity (Sage, Charcoal, Mint, Lime).
11. **Step 11 — Document System Extensions:** If a genuine design-system extension was introduced, update `Global-Frontend-Component-Catalog.md` immediately.
12. **Step 12 — Verify Zero Duplication & Run Clean Build:** Execute `npm run build:prod` and `npm test` to certify that zero regressions were introduced.

---

## 3. Mandatory Prompt Contract for Future Phase Tasks

Whenever an implementation plan, user instruction, or autonomous agent prompt is drafted for a phase involving frontend work, the following prompt block **MUST BE INCLUDED VERBATIM**:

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

## 4. Phase-by-Phase Frontend Impact & Adoption Matrix

The table below outlines how each future roadmap phase must apply the Global Frontend UI/UX Design System:

| Phase | Phase Name | Primary Frontend Work | Required Design System Assets & Directives |
|---|---|---|---|
| **Phase 04** | Identity & Authorization | Login Screen, Multi-Store Switcher, Cashier PIN Lock Modal, User Administration. | Use `AppModalComponent` for PIN lock; rounded pill buttons; floating login card on Sage canvas; `AppBadgeComponent` for role tags. |
| **Phase 05** | Subscription & Entitlements | Pricing Tier Cards, Usage Quota Progress Bars, Feature Gate Upgrade Drawers. | Use `MetricCardComponent` for quota limits; `HighlightCardComponent` for upgrade alerts; Electric Lime CTA pill buttons. |
| **Phase 06** | Registration & Onboarding | 20-Step Merchant Onboarding Wizard, Industry Profile Selector, Store Creation. | Centered multi-step wizard card on Sage canvas; pill progress indicator; industry selection cards with Lucide icons; `AppButtonComponent` (Lime), `AppInputComponent`. |
| **Phase 07** | Store Branding & Settings | Store Settings, Dynamic Color Binding, Receipt Layout Designer, Logo Upload. | Dynamically inject `--primary-color` and `--accent-color` while preserving shell geometry; use `AppInputComponent`, `AppSwitchComponent`, `AppButtonComponent`, monospace receipt preview. |
| **Phase 08** | POS Integration & Industry Workflows | High-Speed Cashier Register, Beauty Retail Fragrance Profiles, Draft Drawer, Refund Settlement. | Mount inside `AppShellComponent` with collapsed floating sidebar (64px); preserve F-key shortcuts; use `PillTabsComponent` for category browsing; `VariantSelectorModalComponent` reusing `AppModalComponent`. |
| **Phase 09** | AI Integration Infrastructure | Zero Frontend Work (**Backend-Only**). | Prepares .NET AI integration module, Polly client, and contracts consumed by Phase 10. |
| **Phase 10** | AI Features Integration & Consumption | Supplier Invoice OCR Split-Screen Review, AI Stockout Badges, Demand Forecast Charts. | 50/50 split-screen review canvas; `AppTableComponent` for extracted line items; `AppBadgeComponent` for confidence tags; `HighlightCardComponent` for scan summaries; Lime CTA pills. |
| **Phase 11** | SaaS Platform Administration | SuperAdmin Portal, Multi-Tenant Directory, ARR/MRR BI Charts, Platform Telemetry. | Reuse universal `AppShellComponent` and `FloatingSidebarComponent` with Platform Navigation Dataset; 4-column metric grids (`MetricCardComponent`); `AppTableComponent` for tenant listing; suspend/activate dialog (`AppModalComponent`). |
| **Phase 12** | Cloud Production Readiness | Platform-Wide Visual Regression, Axe-Core WCAG AA/AAA Audits, Responsive Certification. | Execute Playwright visual regression snapshots; verify zero WCAG AA/AAA violations; verify zero horizontal overflow on mobile/tablet; verify thermal print CSS isolation. |
| **Phase 13** | Windows Desktop Foundation | WPF WebView2 Container, Desktop Bridge, Connectivity Status Banner. | Single Angular codebase reuse; render offline warning banner at top of container; online/offline status indicator pill (`AppBadgeComponent`) in topbar header. |
| **Phase 14** | Offline POS Engine | Offline Cashier Register against local SQLite, Local Offline Returns Modal (DEC-16). | Cashier POS operates against `127.0.0.1`; `LocalReturnModalComponent` reusing `AppModalComponent`; offline return audit disclaimer banner (`HighlightCardComponent`); queue counter pill badge in header. |
| **Phase 15** | Cloud Synchronization Engine | Topbar Sync Telemetry Indicator, Manual Sync Trigger, Conflict Review Drawer. | Reusable `AppBadgeComponent` for sync states (Synced, Syncing, Conflict); manual "Sync Now" pill button (`AppButtonComponent` F8); `DrawerComponent` for conflict review; monospace timestamps. |
| **Phase 16** | Desktop Distribution & Certification | Store Owner Device Administration View (`/settings/devices`), Revocation Modal. | Mounts under `AppShellComponent`; 3-column `MetricCardComponent` summary grid; `AppTableComponent` for terminal directory; `AppModalComponent` for remote device revocation; 5-pillar desktop certification. |

---

## 5. Strict Prohibitions & Anti-Patterns

Any code change exhibiting any of the following anti-patterns will be **summarily rejected**:

1. **Rogue Hex Values:** Using arbitrary hex codes in feature SCSS or inline HTML styles instead of token variables (e.g. `style="background: #34495e"`).
2. **Independent Shells:** Creating alternate navigation layouts, topbar headers, or sidebars outside `Frontend/src/app/layout/`.
3. **Mismatched Border Radii:** Using sharp rectangular corners (`rounded-none`, `rounded-sm`) on primary buttons or cards, violating the pill and 24px–28px rounded system.
4. **Third-Party UI Libraries:** Introducing Material UI, Bootstrap, Ant Design, or PrimeNG. All components must be native Angular standalone components styled with Tailwind CSS v4 and design tokens.
5. **Eastern Arabic Numerals in Tables:** Displaying prices or quantities using Hindi/Eastern digits (`١ ٢ ٣`). Western digits (`0-9`) are mandatory.
6. **Heavy Blur Filters:** Re-introducing `backdrop-blur-*` filters that degrade performance on low-spec retail terminals.
7. **Expanded Sidebar by Default:** Forcing the desktop sidebar into an expanded state by default, robbing cashiers of critical horizontal invoice canvas space.
8. **Inaccessible Touch Targets:** Implementing interactive elements smaller than `44px x 44px`.

---

## 6. Design System Extension Decision Protocol

When an implementing engineer or agent encounters a user requirement that appears unfulfilled by existing shared components, they must follow this 4-step decision tree:

```
[ New UI Requirement Encountered ]
               |
               v
  Can an existing component be used directly?
  (e.g., AppButtonComponent, AppModalComponent, AppTableComponent)
         /             \
       YES              NO
        |                |
        v                v
  [ USE EXISTING ]   Can an existing component be extended cleanly
                     via a new typed input variant without breaking existing usages?
                            /             \
                          YES              NO
                           |                |
                           v                v
                     [ EXTEND SHARED ]    [ AUTHOR NEW SHARED COMPONENT ]
                     (Add variant,        (Place in shared/components/,
                      update tests)        bind strictly to design tokens,
                                           document in Component Catalog)
```

1. **Evaluate Reuse:** Always prioritize composing existing components.
2. **Evaluate Extension:** If a minor variation is needed (e.g. an outline button variant, a compact table mode), add a strongly typed input property to the existing shared component.
3. **Central Authoring:** If a genuinely novel pattern is required, implement it inside `Frontend/src/app/shared/components/`, not in a private feature directory.
4. **Synchronize Documentation:** Update `Global-Frontend-Component-Catalog.md` with the new component's visual specification and intended use case.
