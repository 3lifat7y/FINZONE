# Phase XX — [Phase Title]

**Document:** `XX-[Phase-Slug].md`  
**Location:** `Implementation-Plans/XX-[Phase-Slug].md`  
**Status:** Draft / Planned / In Progress / Completed  
**Phase Sequence:** Phase XX of 16  
**Prerequisites:** Phase XX-1 Approved and Verified  
**Strict Phase Boundaries:** [Define explicit phase boundaries, e.g., No DB migrations, Frontend-only, etc.]  

---

> ### MANDATORY GLOBAL FRONTEND DESIGN STANDARD (Enforced for all Frontend Work)
> If this phase includes ANY frontend development, page creation, component authoring, workflow UI, or styling modifications, the implementing agent/developer MUST read and strictly adhere to:
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Design-Tokens.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Component-Catalog.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Layout-and-Navigation.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Responsive-and-Accessibility.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Future-Phase-Integration.md`
>
> All frontend work must reuse the global Finzone visual identity:
> 1. **Outer Sage Canvas** (`#AAB8AF` Light / `#0F1113` Dark).
> 2. **Floating Application Container** (`#F3F5F3` Light / `#1C1F23` Dark, radius 28px).
> 3. **Floating Collapsible Sidebar** (`#17191C`, collapsed by default on desktop, 60–64px width, tooltips on hover).
> 4. **Electric Lime Accent** (`#E9FF78`) for primary calls-to-action and active navigation indicators.
> 5. **Soft Mint Surfaces** (`#E9EFEB`) and pure white card surfaces (`#FFFFFF`).
> 6. **Rounded Pill Standard** (`rounded-full`) for buttons and horizontal filter tabs.
> 7. **Minimal Outline Vector Icons** (`@lucide/angular`) with 44px minimum touch targets.
> 8. **Western Arabic Numerals** (`0-9`) for all financial amounts, quantities, and barcodes.
>
> Do not introduce conflicting component libraries, independent sidebar/shell implementations, or rogue hex colors.

---

## 1. Phase Overview

### 1.1 Objective
[Clear, concise description of what this phase achieves.]

### 1.2 Current Project Status
[Summary of baseline repository state and relevant components prior to this phase.]

### 1.3 Expected Outcome
[Measurable deliverables, API endpoints, schema entities, or UI views delivered upon completion.]

---

## 2. Current State Audit & Repository Inspection

### 2.1 Backend Existing State
- **Entities & Schema:** [Existing domain entities, tables, relationships]
- **Services & Handlers:** [Existing application services, queries, commands]
- **Controllers / APIs:** [Existing endpoints, routes, middleware]

### 2.2 Frontend Existing State
- **Routes & Navigation:** [Existing routes in app.routes.ts]
- **Layout & Shell:** [Mounted under AppShellComponent]
- **Shared Components Reused:** [List of components from Frontend/src/app/shared/components]
- **Design Tokens Bound:** [Verified CSS custom properties from tokens.scss]

---

## 3. Scope of Work

### 3.1 Included Work
1. [Deliverable 1]
2. [Deliverable 2]
3. [Deliverable 3]

### 3.2 Excluded Work
- [Explicit boundary exclusions]
- [Out of scope items deferred to subsequent phases]

### 3.3 Dependencies & Prerequisites
- [Preceding phase dependencies]

---

## 4. Technical Architecture & Implementation Details

### 4.1 Backend Implementation Details (if applicable)
[DTOs, Domain models, EF Core configurations, MediatR handlers, API contracts]

### 4.2 Frontend Implementation Details (if applicable)
- **Component Architecture:** Angular 19 Standalone Components with Signals (`signal`, `computed`, `effect`) and `ChangeDetectionStrategy.OnPush`.
- **Layout Integration:** Child route of `AppShellComponent`.
- **Navigation Registration:** Item in `FloatingSidebarComponent`.
- **Pill Geometry & Tokens:** Styling verified against `Global-Frontend-Design-Tokens.md`.
- **Responsive Adaptations:** Desktop floating layout, tablet 2-column stack, mobile full-bleed container with card conversion.
- **Accessibility:** ARIA landmarks, focus rings, WCAG AA/AAA contrast ratios.

---

## 5. Testing & Verification Battery

### 5.1 Automated Test Plan
- **Unit Tests:** [Unit test specifications for domain, application, and frontend]
- **Integration Tests:** [Integration test specifications for database, API, and auth]
- **Architecture Tests:** [Validation of module boundaries and dependencies]

### 5.2 Verification Commands
```bash
# Backend Build & Test
dotnet build Backend/PosSystem.sln
dotnet test Backend/PosSystem.sln --logger "console;verbosity=normal"

# Frontend Build & Test
cd Frontend
npm run build:prod
npm test -- --watch=false --browsers=ChromeHeadless
```

---

## 6. Phase Acceptance Criteria & Closure Gate

The phase is complete only when:
1. All planned functional deliverables are implemented.
2. If frontend work was involved, the UI strictly complies with the Global Frontend UI/UX Design System.
3. 100% of automated unit and integration tests pass.
4. Clean production build succeeds with zero compiler errors or warnings.
5. Evidence logs are compiled in `Implementation-Reports/Phase-XX/`.
6. Phase Closure Report is authored and presented for user review.
7. **STOP and wait for explicit approval** before proceeding to the subsequent phase.
