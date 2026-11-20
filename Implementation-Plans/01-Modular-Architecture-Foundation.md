# Phase 01 — Modular Architecture Foundation

**Document:** `01-Modular-Architecture-Foundation.md`  
**Location:** `Implementation-Plans/01-Modular-Architecture-Foundation.md`  
**Status:** Approved Implementation Plan  
**Phase Sequence:** Phase 01 of 12  
**Prerequisites:** Phase 00 Architecture Baseline Approved  
**Strict Phase Boundaries:** Zero Database Changes, Zero Migrations, Zero Multi-Tenancy DB Logic, Zero POS Behavioral Changes  

---

## 1. Phase Overview

### 1.1 Objective
Transform the backend solution into a strictly bounded **Modular Monolith** architecture while preserving 100% of the existing single-tenant POS application behavior. This phase establishes clean module boundaries, public interfaces, cross-module contract abstractions, MediatR pipeline behaviors, and architecture reflection tests to permanently prevent circular dependencies and coupling.

### 1.2 Current Project Status
- The existing backend code resides in four monolithic layer projects (`PosSystem.Api`, `PosSystem.Application`, `PosSystem.Domain`, `PosSystem.Infrastructure`).
- Cross-cutting concerns and business logic across Auth, Catalog, Purchases, and Sales currently reference internal services directly without formal module boundaries.
- Build status is clean (.NET 10 LTS, 0 errors, 0 warnings).
- Automated test baseline passes: 234 unit tests and 181 integration tests (415 total passing).

### 1.3 Expected Outcome
- The solution structure is organized into 6 mandatory logical modules: `Platform`, `Identity`, `Tenancy`, `Subscription`, `POS`, and `AI`.
- Public contracts and in-memory DTOs govern all cross-module interactions.
- Architecture unit tests (using `NetArchTest.Rules` or equivalent reflection tests) enforce dependency rules and prevent architectural regressions.
- The existing POS application and Angular frontend continue to function identically with all 415 existing automated tests passing.

---

## 2. Current State Audit

### 2.1 Backend Existing State
- **Project Structure:**
  - `PosSystem.Domain/Entities`: 19 entity files intermingled in a single folder.
  - `PosSystem.Application/Features`: 14 folders representing features, some depending on internal commands or handlers of other features directly.
  - `PosSystem.Infrastructure/Persistence`: Single `ApplicationDbContext` registering all 19 entities without module scoping.
  - `PosSystem.Api/Controllers`: 16 controllers querying MediatR requests without module abstraction.
- **Deficiencies & Technical Debt:**
  - No interface segregation between internal feature services and public module entry points.
  - Direct database queries across domain boundaries.
  - Lack of architectural enforcement rules to stop developers from introducing circular references.

### 2.2 Frontend Existing State
- Angular 19 standalone application located in `Frontend/src/app/`.
- Features are arranged by operational area (`pos`, `sales`, `purchases`, `products`, `inventory`, `returns`, `settings`, `users`, `customers`, `suppliers`, `categories`, `dashboard`).
- Layout components (`layout/shell`, `layout/sidebar`, `layout/topbar`) are hardcoded to the existing retail feature set.

---

## 3. Scope

### 3.1 Included Work
1. Define the 6 mandatory module boundaries in `PosSystem.Application` and `PosSystem.Domain`:
   - `Modules/Platform`
   - `Modules/Identity`
   - `Modules/Tenancy`
   - `Modules/Subscription`
   - `Modules/POS` (Core & Industry extension abstractions)
   - `Modules/AI`
2. Structure internal POS module sub-domains:
   - Core: `Products`, `Categories`, `Suppliers`, `Customers`, `Sales`, `SalesDrafts`, `Inventory`, `Purchases`, `Returns`, `Payments`, `Barcodes`, `Reports`, `CashierRegister`, `ThermalPrinting`.
   - Industry: `Catalog`, `Profiles`, `Capabilities`, `Workflows`, `Extensions`.
3. Create public contract interfaces (`IIdentityModule`, `ITenancyModule`, `ISubscriptionModule`, `IPosModule`, `IAiModule`).
4. Establish cross-module event dispatching via in-process domain/integration events (MediatR notifications).
5. Implement architecture reflection tests in `tests/PosSystem.UnitTests/Architecture/ModularArchitectureTests.cs`.
6. Audit and map existing Angular feature directories to align with target modular boundaries without altering existing pages or routing.

### 3.2 Excluded Work (Strict Boundaries)
- **NO Database Schema Changes:** No alterations to table structures, column definitions, or constraints.
- **NO EF Core Migrations:** No migrations generated or applied.
- **NO Multi-Tenancy Logic:** No `TenantId` injection, query filters, or database partitioning.
- **NO POS Logic Modifications:** Existing calculations, inventory rules, barcode allocations, and workflows remain untouched.
- **NO Deletion of Frontend Code:** Zero frontend pages, routes, or components deleted.

### 3.3 Dependencies & Prerequisites
- Existing baseline passing 415 automated tests.
- .NET 10 SDK toolchain (`net10.0`).

---

## 4. Architecture Design

### 4.1 Module Responsibility Matrix

```mermaid
graph TB
    subgraph Host["Host Application"]
        Api["PosSystem.Api (Controllers, Middleware, Host)"]
    end

    subgraph Modules["Application Modules (MediatR / In-Process Contracts)"]
        Platform["Platform Module"]
        Identity["Identity Module"]
        Tenancy["Tenancy Module"]
        Subscription["Subscription Module"]
        POS["POS Module (Core + Industry Extensions)"]
        AI["AI Module"]
    end

    subgraph Infrastructure["Infrastructure & Persistence"]
        Infra["PosSystem.Infrastructure (EF Core, Repositories, Hardware/IO)"]
    end

    Api --> Modules
    Modules --> Infrastructure
    POS -.->|Contract| Identity
    POS -.->|Contract| Tenancy
    POS -.->|Contract| Subscription
    AI -.->|Contract| Tenancy
    AI -.->|Contract| Subscription
```

1. **`Platform Module`:** Global system configuration, system telemetry, platform health, global administrative operations.
2. **`Identity Module`:** User credentials, password hashing, JWT claims generation, session security, cashier PIN verification logic.
3. **`Tenancy Module`:** Tenant definitions, store profiles, tenant state contracts (foundation for Phase 02).
4. **`Subscription Module`:** Plan definitions, entitlement contracts, feature flags, quota counters (foundation for Phase 05).
5. **`POS Module`:** Complete point of sale core engine (Sales, Purchases, Inventory, Products, Barcodes, Thermal Printing) and Industry Extension registry interfaces.
6. **`AI Module`:** Orchestration and integration contracts between .NET application and the external AI service (foundation for Phase 09).

### 4.2 Inter-Module Communication Rules
- Direct references between internal handlers of different modules are prohibited.
- Modules communicate exclusively through:
  1. Public service interfaces registered in Dependency Injection (e.g., `IPosModuleContract`, `IIdentityContract`).
  2. In-process MediatR integration events implementing `INotification`.
  3. Immutable request/response DTOs residing in `Contracts/` folders.

---

## 5. Database Design

> [!IMPORTANT]
> **Strict Boundary:** Phase 01 introduces **ZERO database modifications**.
> - Table schemas, column names, foreign keys, and indexes remain 100% identical to the audited baseline.
> - `ApplicationDbContext` maintains existing entity mappings.
> - No EF Core migration is generated or executed.

---

## 6. Backend Implementation

### 6.1 Solution & Project Layout
Within `PosSystem.Application`, establish the following folder hierarchy:
```
src/PosSystem.Application/
  ├── Common/
  │   ├── Behaviors/               -> LoggingBehavior, ValidationBehavior, PerformanceBehavior
  │   ├── Exceptions/              -> ValidationException, NotFoundException, ForbiddenAccessException
  │   └── Interfaces/              -> IApplicationDbContext, IDateTime, ICurrentUserService
  ├── Contracts/                   -> Cross-module public contract interfaces & DTOs
  │   ├── Identity/                -> IIdentityContract.cs, UserDto.cs, PinVerificationResultDto.cs
  │   ├── Tenancy/                 -> ITenancyContract.cs, TenantInfoDto.cs
  │   ├── Subscription/            -> ISubscriptionContract.cs, FeatureCheckResultDto.cs
  │   ├── POS/                     -> IPosContract.cs, ProductSummaryDto.cs
  │   └── AI/                      -> IAiContract.cs, OcrTaskRequestDto.cs
  └── Modules/
      ├── Identity/                -> Commands, Queries, EventHandlers for Auth & Users
      ├── Tenancy/                 -> Initial Tenancy contracts & handlers
      ├── Subscription/            -> Initial Subscription contracts & handlers
      ├── POS/
      │   ├── Core/                -> Features (Sales, Purchases, Inventory, Products, Barcodes, etc.)
      │   └── Industry/            -> Catalog, Profiles, Capabilities, Workflows abstractions
      ├── Platform/                -> System telemetry, health, global settings
      └── AI/                      -> AI orchestration handlers & contracts
```

### 6.2 Architecture Unit Tests
Create `tests/PosSystem.UnitTests/Architecture/ModularArchitectureTests.cs`:
- **Rule 1:** `Domain` project must not reference `Application`, `Infrastructure`, or `Api`.
- **Rule 2:** `Application` project must not reference `Infrastructure` or `Api`.
- **Rule 3:** Feature handlers in `Modules/POS` must not directly reference handlers or private types in `Modules/Identity`.
- **Rule 4:** All cross-module service dependencies must depend on interfaces located under `Contracts/`.

---

## 7. Frontend Implementation

### 7.1 Existing Code Preservation
- **100% Preservation:** All existing routes, components, and services in `Frontend/src/app` remain intact and functional.
- No components are deleted or rewritten in Phase 01.
- Audit mapping documentation created to catalog existing components against target modules:
  - `features/auth` -> `Identity Module`
  - `features/pos`, `features/sales`, `features/purchases`, `features/inventory`, `features/products`, `features/returns` -> `POS Core Module`
  - `features/settings` -> `Platform & Tenancy Modules`

---

## 8. Industry Impact

- **Hybrid POS Architecture Baseline:** Introduces abstract interfaces for Industry Catalog, Capabilities, and Workflow registration (`IIndustryWorkflowRegistry`, `IProductProfileProvider`) under `PosSystem.Application/Modules/POS/Industry/Abstractions/`.
- No industry-specific workflows are implemented in Phase 01; only the clean architectural contracts are established.

---

## 9. File Change Matrix

| File Path | Action | Responsible Module | Reason | Expected Changes | Risk |
|:---|:---|:---|:---|:---|:---|
| `Backend/src/PosSystem.Application/Common/Behaviors/LoggingBehavior.cs` | Create | Platform | Cross-cutting logging | MediatR pipeline IPipelineBehavior for structured logging | Low |
| `Backend/src/PosSystem.Application/Common/Behaviors/ValidationBehavior.cs` | Create | Platform | Cross-cutting validation | MediatR pipeline IPipelineBehavior for FluentValidation | Low |
| `Backend/src/PosSystem.Application/Contracts/Identity/IIdentityContract.cs` | Create | Identity | Module contract | Defines public user & PIN verification contracts | Low |
| `Backend/src/PosSystem.Application/Contracts/Tenancy/ITenancyContract.cs` | Create | Tenancy | Module contract | Defines public tenant query contracts | Low |
| `Backend/src/PosSystem.Application/Contracts/Subscription/ISubscriptionContract.cs` | Create | Subscription | Module contract | Defines public entitlement contracts | Low |
| `Backend/src/PosSystem.Application/Contracts/POS/IPosContract.cs` | Create | POS | Module contract | Defines public POS core query contracts | Low |
| `Backend/src/PosSystem.Application/Contracts/AI/IAiContract.cs` | Create | AI | Module contract | Defines public AI dispatching contracts | Low |
| `Backend/src/PosSystem.Application/Modules/POS/Industry/Abstractions/IIndustryWorkflowRegistry.cs` | Create | POS / Industry | Industry architecture | Workflow registry interface | Low |
| `Backend/tests/PosSystem.UnitTests/Architecture/ModularArchitectureTests.cs` | Create | Architecture Tests | Enforce boundaries | Reflection unit tests validating layer separation | Low |
| `Backend/src/PosSystem.Application/DependencyInjection.cs` | Modify | Platform | Service registration | Register pipeline behaviors and module contracts | Low |

---

## 10. Implementation Task Breakdown

- **Task 01.1:** Solution structure audit and logical folder scaffolding in `PosSystem.Application`.
- **Task 01.2:** Implement public contract interfaces and DTOs in `PosSystem.Application/Contracts/`.
- **Task 01.3:** Configure MediatR pipeline behaviors (`LoggingBehavior`, `ValidationBehavior`) in `PosSystem.Application/Common/Behaviors/`.
- **Task 01.4:** Define Industry Architecture contract abstractions (`IIndustryWorkflowRegistry`, `ICapabilityResolver`).
- **Task 01.5:** Implement automated architecture tests in `PosSystem.UnitTests/Architecture/ModularArchitectureTests.cs`.
- **Task 01.6:** Verify solution compilation (`dotnet build Backend/PosSystem.sln`) with zero warnings and zero errors.
- **Task 01.7:** Execute complete regression test suite (`dotnet test Backend/PosSystem.sln`) verifying all 415 existing tests pass.

---

## 11. Testing Strategy

1. **Architecture Tests (`ModularArchitectureTests.cs`):**
   - Test that `Domain` has zero outward dependencies.
   - Test that `Application` does not depend on EF Core or Web API namespaces.
   - Test that all inter-module references use `Contracts` interfaces.
2. **Existing Unit Tests:** Run `PosSystem.UnitTests` (234 tests must pass).
3. **Existing Integration Tests:** Run `PosSystem.IntegrationTests` (181 tests must pass).
4. **Target:** 415 baseline tests + new architecture tests = 100% passing.

---

## 12. Acceptance Criteria

1. Backend solution compiles cleanly with 0 errors and 0 warnings on .NET 10.
2. Architecture reflection tests execute and pass without violations.
3. All 415 pre-existing single-tenant unit and integration tests execute and pass.
4. No database migration files are created; database schema remains completely unchanged.
5. Frontend compiles cleanly (`ng build`) with zero modifications to existing components.
6. Module boundaries and public contracts are fully documented.

---

## 13. Risks and Mitigations

| Risk | Severity | Mitigation Strategy |
|:---|:---|:---|
| Accidental breaking of existing MediatR handlers | Medium | Retain existing handler signatures; wrap cross-cutting logic strictly in pipeline behaviors. |
| Circular dependencies between Application and Contracts | High | Place all contracts in a dedicated namespace with no dependencies on feature handlers. |
| Build regression across tests | Medium | Run automated test suite continuously during scaffolding. |

---

## 14. Documentation Requirements

- Updated Solution Structure Diagram.
- Module Dependency Graph.
- Architecture Test Results Summary.
- Phase 01 Completion & Verification Report.

---

## 15. Phase Closure Report & Definition of Done

Phase 01 is officially complete when:
- All 6 module folder boundaries and contracts are established.
- Zero code modifications were made to database entities, EF Core configurations, or migrations.
- Architecture tests verify layer separation.
- `dotnet build` succeeds with 0 errors.
- `dotnet test` executes and passes all 415 baseline tests plus new architecture tests.
- Phase 01 Completion Report is signed off before initiating Phase 02.
