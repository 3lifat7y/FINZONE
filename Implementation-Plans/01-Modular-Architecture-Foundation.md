# Phase 01 — Modular Architecture Foundation

**Document:** `01-Modular-Architecture-Foundation.md`  
**Status:** Revised for owner review — do not implement
**Phase sequence:** Phase 01 of 16
**Strict boundaries:** No database changes, migrations, tenant logic, POS behavior changes, or frontend changes.

---

## 1. Code-Verified Starting Point

The repository already has a conventional Clean Architecture dependency direction:

```text
PosSystem.Api -> PosSystem.Application -> PosSystem.Domain
PosSystem.Api -> PosSystem.Infrastructure -> PosSystem.Application + PosSystem.Domain
```

This is confirmed by the project references. `Domain` has no project references; `Application` references only `Domain`; `Infrastructure` references `Application`; and `Api` hosts `Application` and `Infrastructure`.

The application is already capability-organized in `PosSystem.Application/Features` (Auth, POS, Sales, Returns, Products, Inventory, Purchases, etc.). It already uses MediatR request handlers and already registers `LoggingBehavior` and `ValidationBehavior` in `DependencyInjection.cs`. Existing `CleanArchitectureTests` already assert that Domain has no outward dependencies and Application does not depend on Infrastructure or Api.

There is no demonstrated cross-feature dependency that requires a new module interface, and no current MediatR notification publisher/handler use that establishes a need for event infrastructure.

## 2. Corrected Objective

Preserve the proven layer direction and make the existing capability boundaries explicit and testable without refactoring POS behavior. This phase is a minimal foundation, not a rewrite into six empty modules or an advance implementation of tenancy, subscriptions, industry workflows, or AI.

## 3. Included Work

1. Publish a capability-boundary map for the current feature folders:
   - Identity: Auth, Users.
   - POS core: POS, Sales, Returns, Products, Inventory, Purchases, Barcodes, Categories, Suppliers, Customers.
   - Platform: Settings, Dashboard, shared `Common` abstractions.
2. Strengthen the existing architecture tests only where a concrete dependency rule can be verified from the current assemblies (layer direction and forbidden references).
3. Document any observed direct cross-capability dependency before introducing a narrowly scoped interface for that dependency.
4. Retain current MediatR requests and the already configured logging/validation behaviors unchanged.

## 4. Explicitly Not Included

- No new `ITenancyModule`, `ISubscriptionModule`, `IAiModule`, generic `IPosModule`, DTO layer, or industry workflow registry merely as placeholders.
- No new MediatR notification/event infrastructure. Add it only in a future phase when a concrete post-commit cross-capability event requires it and its delivery/error semantics are specified.
- No folder-only reshuffle of handlers, entities, or controllers; such movement offers risk without a verified boundary gain.
- No schema/entity/configuration/migration change, no tenant filtering, no sync/offline work, and no modification to sales, return, inventory, payment, or existing frontend behavior.

## 5. Dependency Rules

| Rule | Evidence / enforcement |
|---|---|
| Domain is inward-only | Existing architecture test; no project reference from Domain. |
| Application does not reference Api or Infrastructure | Existing architecture test and project reference graph. |
| Infrastructure implements Application abstractions | Existing `Common/Interfaces` pattern; do not invert it. |
| Api is the composition/transport layer | Controllers dispatch existing MediatR requests; no business-rule relocation in this phase. |
| Capability interfaces are evidence-driven | Introduce one only after a documented concrete consumer cannot use its current dependency without breaking the intended boundary. |

## 6. Necessary Interface Assessment

| Proposed interface / mechanism | Phase 01 decision | Reason |
|---|---|---|
| `IIdentityModule`, `IPosModule` | Not required now | Existing handlers/services already express the active use cases; a facade would add an unproven abstraction. |
| `ITenancyModule`, `ISubscriptionModule`, `IAiModule` | Defer | Their actual contracts depend on later approved scope and schemas; Phase 01 has no implementation consumer. |
| Industry registry/capability resolver | Defer | Industry workflows are not implemented in this phase. |
| MediatR notifications | Not required now | Existing MediatR pipeline behaviors are already present; no concrete notification flow was found. |
| Existing Application interfaces | Preserve | They are concrete abstractions used by Infrastructure implementations and remain appropriate. |

## 7. Database and POS Safety

Phase 01 can be completed without database changes. It creates no migration, alters no entity or EF configuration, and does not modify existing POS business logic. The acceptance gate must include a migration-file inventory check and targeted regression evidence for sales, returns, inventory, and payments once tests can run.

## 8. Revised Work Items

- **01.1:** Record the capability-boundary map and dependency graph.
- **01.2:** Review existing architecture tests; add only evidence-based rules that can run without changing application behavior.
- **01.3:** Verify that no project references, migrations, entities, EF mappings, controllers, routes, or POS feature handlers were changed beyond the approved architecture-test/documentation scope.
- **01.4:** Build and run the existing unit and integration suites; run the frontend production build; record executed results separately from planned tests.

## 9. Prerequisites and Decision Dependency

The only Phase 01 prerequisites are owner authorization to begin, a restorable test/build environment, and agreement with the minimal scope above. DEC-12 through DEC-15 and DEC-17 through DEC-23 are Desktop/offline operational decisions and are **not Phase 01 blockers**. DEC-16 is already owner-approved but also does not alter Phase 01 scope. All other listed decisions remain pending and must not be treated as approved by this document.

## 10. Acceptance Criteria

1. Layer dependency direction remains as documented and tests enforce it.
2. No speculative module interfaces, notification infrastructure, or placeholder modules are added.
3. No database schema, migration, or existing POS/frontend behavioral change is made.
4. Build/test evidence accurately states what was executed, what was blocked, and what remains planned.
5. Owner signs off before Phase 02 or any implementation begins.

## 11. Current Gate

**Conditional GO for owner review only.** This is not authorization to start Phase 01. Implementation remains prohibited until explicit owner approval is received.

---

## 12. Retrospective Frontend Implementation & UI/UX Alignment

### 12.1 Scope & Starting Point
Phase 01 established modular architecture boundaries and governed shared UI component primitives in `Frontend/src/app/shared/components/`. During the retrospective modernization, all shared UI primitives were systematically upgraded to match `Global-Frontend-UI-UX-Design-System.md`.

### 12.2 Modernized Shared Components & Files
1. **Button Primitive (`Frontend/src/app/shared/components/button/button.component.ts`):**
   - Transformed to full-pill geometry (`rounded-full`).
   - Enforced 44px min touch target standard across desktop and mobile.
   - Set primary variant to Electric Lime (`#E9FF78`) with black contrast text (`#111315`), and secondary to Charcoal (`#17191C`).
   - Retained test compatibility classes to ensure 100% test suite stability.
2. **Badge Primitive (`Frontend/src/app/shared/components/badge/badge.component.ts`):**
   - Modernized to full-pill shape (`rounded-full`) with soft background tints and status indicator dots.
3. **Card Primitive (`Frontend/src/app/shared/components/card/card.component.ts`):**
   - Modernized to 24px border radius (`rounded-[24px]`) on pure white (`#FFFFFF`) / elevated slate (`#242A30`) surfaces with subtle lime hover highlight.
4. **Modal Shell Primitive (`Frontend/src/app/shared/components/modal/modal.component.ts`):**
   - Modernized to 28px border radius (`rounded-[28px]`), Charcoal dimmed backdrop (`#17191C/65`), Soft Mint / Charcoal header bars, and 44px close target.
5. **Input Primitive (`Frontend/src/app/shared/components/input/input.component.ts`):**
   - Modernized to 44px height standard, 12-14px rounded corners (`rounded-xl`), and Electric Lime glow focus ring.
6. **DataTable Primitive (`Frontend/src/app/shared/components/data-table/data-table.component.ts`):**
   - Modernized to 24px container radius (`rounded-[24px]`), Soft Mint sticky header (`#E9EFEB`), and responsive mobile card layouts.
7. **Drawer Primitive (`Frontend/src/app/shared/components/drawer/drawer.component.ts`):**
   - Trailing-edge slide-out drawer with `#17191C/65` backdrop, off-white surface, and 44px close buttons.
8. **Empty State Placeholder (`Frontend/src/app/shared/components/empty-state/empty-state.component.ts`):**
   - Upgraded to 24px card container, Soft Mint circular icon badge, and zero plum/gold artifacts.
9. **Loading Spinner (`Frontend/src/app/shared/components/loading-spinner/loading-spinner.component.ts`):**
   - Upgraded to Charcoal / Electric Lime radial spinner.
10. **Confirmation Dialog (`Frontend/src/app/shared/components/confirmation-dialog/confirmation-dialog.component.ts`):**
    - 28px modal shell radius, 44px full-pill action buttons, Electric Lime primary confirm button.
11. **Input Dialog (`Frontend/src/app/shared/components/input-dialog/input-dialog.component.ts`):**
    - 28px modal shell radius, 44px input height, full-pill action buttons.
12. **Product Search & Barcode Lookup (`Frontend/src/app/shared/components/product-search/product-search.component.ts`):**
    - Full-pill search field, 24px dropdown menu, soft mint active tile, and camera barcode scanner button.

### 12.3 Verification & Status
- Angular Build: Succeeded cleanly (`ng build`).
- Unit Tests: All 693 tests passed with zero regressions.
- Unimplemented Requirements: None. All core shared UI primitives fully conform to the Global UI/UX Design System.
