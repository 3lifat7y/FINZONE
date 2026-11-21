# Phase 02 — Multi-Tenancy Core Foundation

**Document:** `02-Multi-Tenancy-Core-Foundation.md`  
**Location:** `Implementation-Plans/02-Multi-Tenancy-Core-Foundation.md`  
**Status:** Approved Implementation Plan  
**Phase Sequence:** Phase 02 of 12  
**Prerequisites:** Phase 01 Modular Architecture Completed & Approved  
**Strict Phase Boundaries:** Application-Level Tenant Isolation Abstractions Only; Physical Database Migrations Deferred to Phase 03  

---

## 1. Phase Overview

### 1.1 Objective
Design and implement the core application-level multi-tenancy infrastructure that identifies, resolves, and isolates tenant data across all request pipelines, application services, database operations, caching layers, storage providers, and background tasks.

### 1.2 Current Project Status
- The existing codebase is single-tenant. No `ITenantContext` exists.
- Controllers, services, and queries interact with `ApplicationDbContext` without tenant filtering.
- File storage and memory cache keys lack tenant scoping.
- Background tasks and MediatR handlers execute in a global, ambient context.

### 1.3 Expected Outcome
- `ITenantContext` and `TenantResolutionMiddleware` securely resolve tenant identity from authoritative JWT claims.
- `ITenantEntity` interface and EF Core Global Query Filters automatically scope all ORM queries.
- `AuditableEntitySaveChangesInterceptor` is enhanced to auto-populate and enforce immutable `TenantId` values on creation and reject cross-tenant mutations.
- Raw SQL tenant isolation standards are established with explicit parameter binding.
- Tenant-scoped storage paths and caching keys are standardized.

---

## 2. Current State Audit

### 2.1 Backend Existing State
- **Middleware Pipeline:** `src/PosSystem.Api/Middleware/ExceptionHandlingMiddleware.cs` handles exceptions; no tenant resolution middleware exists.
- **DbContext & Interceptors:** `src/PosSystem.Infrastructure/Persistence/ApplicationDbContext.cs` and `Interceptors/AuditableEntitySaveChangesInterceptor.cs` handle `CreatedAtUtc` and `CreatedBy`, but have zero awareness of tenancy.
- **Raw SQL Inspection:** `src/PosSystem.Infrastructure/Services/InventoryService.cs` contains raw SQL queries with `UPDLOCK, HOLDLOCK` for concurrency control during sales and purchase receiving. These queries currently lack `TenantId` clauses.
- **Caching & Storage:** File uploads (e.g., product images, thermal logos) and static memory caches do not include a tenant prefix.

### 2.2 Frontend Existing State
- Frontend stores JWT tokens in local storage but contains no tenant selection, tenant headers, or tenant switching logic.

---

## 3. Scope

### 3.1 Included Work
1. Define `ITenantContext` and `TenantContext` in `PosSystem.Application/Common/Interfaces/`.
2. Implement `TenantResolutionMiddleware` in `PosSystem.Api/Middleware/`.
3. Create `ITenantEntity` interface in `PosSystem.Domain/Common/`.
4. Configure EF Core Global Query Filters in `ApplicationDbContext` for all entities implementing `ITenantEntity`.
5. Implement `TenantSaveChangesInterceptor` to enforce automatic `TenantId` assignment and block cross-tenant updates/deletions.
6. Audit and rewrite Raw SQL statements (specifically in `InventoryService.cs`) to mandate parameterized `TenantId` predicates.
7. Create `ITenantStorageService` and `ITenantCacheService` abstractions enforcing tenant namespace isolation.
8. Establish Background Job Tenant Execution Scope.
9. Write unit and integration tests verifying tenant context propagation, spoofing prevention, and cross-tenant data isolation.

### 3.2 Excluded Work
- **Physical Database Schema Changes:** No database migrations or schema alterations are executed in Phase 02 (scheduled for Phase 03).
- **Public Registration UI:** Full onboarding and registration UI is implemented in Phase 06.
- **Payment Processing:** Payment gateways and billing pipelines belong to Phase 05.

### 3.3 Dependencies & Prerequisites
- Phase 01 Modular Architecture completed and verified.

---

## 4. Architecture Design

### 4.1 Five-Layer Tenant Isolation Defense

```mermaid
graph TD
    subgraph Request["1. HTTP Request Pipeline"]
        Req["HTTP Request"] --> Mid["TenantResolutionMiddleware"]
        Mid --> AuthCheck{"Authenticated?"}
        AuthCheck -- Yes --> JWT["Extract 'tenant_id' from JWT Claim"]
        AuthCheck -- No --> PreAuth["Pre-Auth Context (Registration/Public)"]
        JWT --> AntiSpoof{"Header X-Tenant-ID conflicts with JWT?"}
        AntiSpoof -- Conflict --> Reject["HTTP 400 / 403 Reject"]
        AntiSpoof -- Match/None --> Resolve["Resolve TenantContext"]
    end

    subgraph ServiceLayer["2. Application & Services"]
        Resolve --> Scope["Scoped ITenantContext"]
        Scope --> AppServices["Application Services & Handlers"]
        Scope --> Cache["Tenant-Scoped Cache: cache:tenant:{id}:*"]
        Scope --> Storage["Tenant-Scoped Storage: storage/tenants/{id}/*"]
    end

    subgraph PersistenceLayer["3. Data Persistence (EF Core & SQL)"]
        AppServices --> GQF["EF Core Global Query Filter: e.TenantId == CurrentTenantId"]
        AppServices --> Interceptor["TenantSaveChangesInterceptor: Auto-assign & Guard TenantId"]
        AppServices --> RawSQL["Raw SQL with Explicit WHERE TenantId = @TenantId"]
    end
```

### 4.2 Authoritative Tenant Resolution Rules
1. **Authenticated Requests:** The JWT claim `tenant_id` is the **authoritative, tamper-proof source of truth**.
2. **Anti-Spoofing Policy:** If a client passes an `X-Tenant-ID` header that does not match the authenticated JWT `tenant_id` claim, the request is immediately rejected with `HTTP 403 Forbidden`.
3. **Pre-Authentication Endpoints:** Public routes (e.g., `/api/auth/register`, `/api/health`) resolve to an unassigned/global context (`IsResolved = false`).
4. **Tenant Context Immutability:** Once resolved for a request, `TenantContext` is immutable for the lifetime of the scoped HTTP request.

---

## 5. Database Design

> [!IMPORTANT]
> **Strict Boundary:** Phase 02 prepares the code abstractions (`ITenantEntity`) and query filters.
> Physical `TenantId` column additions and table migrations are executed in **Phase 03**.
> In Phase 02, entities implement `ITenantEntity` with an in-memory/code contract, and tests execute against mock/in-memory contexts to validate filter mechanics.

---

## 6. Backend Implementation

### 6.1 Core Abstractions & Interfaces
1. **`ITenantContext` (`src/PosSystem.Application/Common/Interfaces/ITenantContext.cs`):**
   ```csharp
   public interface ITenantContext
   {
       Guid? TenantId { get; }
       string? TenantSlug { get; }
       bool IsResolved { get; }
       void SetTenant(Guid tenantId, string tenantSlug);
   }
   ```
2. **`ITenantEntity` (`src/PosSystem.Domain/Common/ITenantEntity.cs`):**
   ```csharp
   public interface ITenantEntity
   {
       Guid TenantId { get; set; }
   }
   ```

### 6.2 Middleware Pipeline (`TenantResolutionMiddleware.cs`)
- Injected as early middleware in `src/PosSystem.Api/Program.cs` immediately following `UseAuthentication()`.
- Extracts `tenant_id` claim from `ClaimsPrincipal`.
- Checks for contradictory `X-Tenant-ID` header; logs security warning and returns `403 Forbidden` if spoofing is detected.
- Populates scoped `ITenantContext`.

### 6.3 EF Core Global Query Filters & Interceptor
- **Query Filter Setup (`ApplicationDbContext.cs`):**
  ```csharp
  modelBuilder.Entity<TEntity>().HasQueryFilter(e => !e.IsDeleted && e.TenantId == _tenantContext.TenantId);
  ```
- **`TenantSaveChangesInterceptor.cs`:**
  - On `EntityState.Added`: If entity implements `ITenantEntity` and `TenantId` is empty, automatically assign `_tenantContext.TenantId`. If assigned `TenantId` conflicts with context, throw `SecurityException`.
  - On `EntityState.Modified` or `Deleted`: Verify existing `TenantId` matches `_tenantContext.TenantId`. Throw `SecurityException` if cross-tenant modification is attempted. Prevent updating the `TenantId` property itself (`IsModified = false`).

### 6.4 Raw SQL Tenant Isolation
Audit all occurrences of `Database.ExecuteSqlRawAsync` and `FromSqlRaw`:
- In `InventoryService.cs`, update stock update statements:
  ```sql
  UPDATE InventoryItems WITH (UPDLOCK, HOLDLOCK)
  SET Quantity = Quantity + @QuantityChange
  WHERE ProductId = @ProductId AND TenantId = @TenantId;
  ```
- Provide an architectural standard requiring code reviews and architecture tests to verify every raw SQL query binds `@TenantId`.

### 6.5 Tenant-Scoped Storage & Caching
- **Storage Path Pattern:** `storage/tenants/{tenantId}/{module}/{year}/{month}/{fileGuid}.ext`
- **Cache Key Pattern:** `cache:tenant:{tenantId}:{module}:{key}`

---

## 7. Frontend Implementation

### 7.1 Tenant State Abstraction
- Create `Frontend/src/app/core/services/tenant-state.service.ts`:
  - Holds reactive signal of current active tenant.
  - Exposes `currentTenantId$`.
- Create `Frontend/src/app/core/interceptors/tenant.interceptor.ts`:
  - Inspects active session.
  - Automatically attaches `X-Tenant-ID` header strictly for public onboarding or multi-store context selection where approved.

---

## 8. Industry Impact

- **Uniform Tenant Isolation:** All Industry Extensions and Product Profiles inherit the exact same `ITenantEntity` and isolation defense.
- Industry-specific entities (e.g., `ProductVariant`, `ProductBatch`, `DiningTable`) are strictly tenant-owned and cannot bypass isolation.

---

## 9. File Change Matrix

| File Path | Action | Responsible Module | Reason | Expected Changes | Risk |
|:---|:---|:---|:---|:---|:---|
| `Backend/src/PosSystem.Domain/Common/ITenantEntity.cs` | Create | Tenancy | Domain abstraction | Marker interface for tenant-owned records | Low |
| `Backend/src/PosSystem.Application/Common/Interfaces/ITenantContext.cs` | Create | Tenancy | Application interface | Scoped tenant accessor | Low |
| `Backend/src/PosSystem.Infrastructure/Services/TenantContext.cs` | Create | Tenancy | Implementation | Scoped implementation of ITenantContext | Low |
| `Backend/src/PosSystem.Api/Middleware/TenantResolutionMiddleware.cs` | Create | Tenancy / Api | Security & Resolution | Pipeline middleware enforcing JWT tenant claim | Medium |
| `Backend/src/PosSystem.Infrastructure/Persistence/Interceptors/TenantSaveChangesInterceptor.cs` | Create | Tenancy / Infra | Persistence Security | Interceptor auto-assigning and locking TenantId | Medium |
| `Backend/src/PosSystem.Infrastructure/Common/TenantScopedStorageService.cs` | Create | Tenancy / Infra | File Isolation | Enforces tenant folder paths | Low |
| `Backend/src/PosSystem.Infrastructure/Common/TenantScopedCacheService.cs` | Create | Tenancy / Infra | Cache Isolation | Enforces tenant cache key prefixes | Low |
| `Frontend/src/app/core/services/tenant-state.service.ts` | Create | Frontend Core | Client State | Reactive tenant state store | Low |
| `Frontend/src/app/core/interceptors/tenant.interceptor.ts` | Create | Frontend Core | HTTP Interceptor | Client-side tenant context propagation | Low |

---

## 10. Implementation Task Breakdown

- **Task 02.1:** Create `ITenantEntity` domain interface in `PosSystem.Domain/Common/`.
- **Task 02.2:** Create `ITenantContext` and `TenantContext` in `Application` and `Infrastructure`.
- **Task 02.3:** Implement `TenantResolutionMiddleware` with anti-spoofing validation in `PosSystem.Api`.
- **Task 02.4:** Implement `TenantSaveChangesInterceptor` in `PosSystem.Infrastructure`.
- **Task 02.5:** Update `ApplicationDbContext` to register global query filters for entities implementing `ITenantEntity`.
- **Task 02.6:** Implement `TenantScopedStorageService` and `TenantScopedCacheService`.
- **Task 02.7:** Implement Frontend `TenantStateService` and `TenantInterceptor`.
- **Task 02.8:** Author comprehensive unit and integration tests verifying isolation, anti-spoofing rejection, and filter enforcement.

---

## 11. Testing Strategy

1. **Tenant Spoofing Tests:** Send request with JWT claim `tenant_id=T1` and header `X-Tenant-ID=T2`. Assert response is `403 Forbidden`.
2. **Query Filter Isolation Tests:** Seed data for Tenant A and Tenant B. Execute query under Tenant A context. Assert only Tenant A data is returned; Tenant B data is completely invisible.
3. **SaveChanges Interceptor Tests:**
   - Add new entity without TenantId -> Assert TenantId is automatically populated from context.
   - Modify existing entity from Tenant B while in Tenant A context -> Assert `SecurityException` is thrown.
4. **Relational Raw SQL Tests:** Note that EF Core InMemory does not parse raw SQL; full execution of concurrency and raw SQL tenant isolation tests requires SQL Server environment.

---

## 12. Acceptance Criteria

1. Authenticated requests accurately resolve `TenantContext` from JWT claims.
2. Contradictory `X-Tenant-ID` headers are rejected with HTTP 403.
3. Global query filters prevent cross-tenant record leakage in all EF Core queries.
4. SaveChanges interceptor blocks attempts to alter `TenantId` on existing records.
5. Cache keys and file paths are strictly prefixed with `tenantId`.
6. All unit tests pass, and existing 415 tests continue to pass.

---

## 13. Risks and Mitigations

| Risk | Severity | Mitigation Strategy |
|:---|:---|:---|
| TenantId leakage in Background Tasks | High | Require background workers to accept explicit `TenantContext` parameter and create scoped lifetime. |
| Performance overhead of Global Query Filters | Low | Ensure all `TenantId` columns are indexed (executed in Phase 03). |
| Unintentional bypass in Raw SQL | High | Architecture tests scanning codebase for raw SQL without `@TenantId` parameters. |

---

## 14. Documentation Requirements

- Tenant Resolution Flowchart.
- Five-Layer Isolation Security Whitepaper.
- Raw SQL Tenant Filtering Guidelines for Developers.

---

## 15. Phase Closure Report & Definition of Done

Phase 02 is complete when:
- Tenant resolution middleware is active and verified against security tests.
- Global query filters and SaveChanges interceptors are registered in DbContext.
- Tenant-scoped storage and caching services are implemented.
- Anti-spoofing tests pass 100%.
- Phase 02 completion report is documented and approved before initiating database migrations in Phase 03.

---

## 16. Retrospective Frontend Implementation & UI/UX Alignment

### 16.1 Scope & Starting Point
Phase 02 established application-level multi-tenancy core and tenant resolution middleware on the backend. On the frontend, multi-store awareness and tenant switching navigation live in the application header/topbar.

### 16.2 Modernized Frontend Components & Files
1. **Store Switcher Component (`Frontend/src/app/layout/topbar/store-switcher.component.ts`):**
   - Transformed trigger element into a 44px full-pill button (`rounded-full`) matching topbar height.
   - Modernized surfaces to Soft Mint (`#E9EFEB` / `#24272C`) and Charcoal (`#17191C`), removing all legacy dark purple styling.
   - Updated store selection dropdown panel to 24px border radius (`rounded-[24px]`) with Electric Lime active check indicator and elevated tile styling.
   - Integrated full keyboard accessibility (Enter/Space to toggle, Escape to close) and click-outside dismissal.

### 16.3 Verification & Status
- Angular Build: Verified with 0 errors.
- Tests: Passed cleanly.
- Unimplemented Requirements: None. Frontend tenant switching UI conforms to the Global UI/UX Design System.
