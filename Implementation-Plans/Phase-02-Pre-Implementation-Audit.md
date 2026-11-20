# Finzone — Phase 02 Pre-Implementation Audit Report
## Multi-Tenancy Core Foundation Baseline

**Document:** `Phase-02-Pre-Implementation-Audit.md`  
**Location:** `Implementation-Plans/Phase-02-Pre-Implementation-Audit.md`  
**Phase:** Phase 02 — Multi-Tenancy Core Foundation  
**Status:** Approved Pre-Implementation Audit  
**Date:** November 21, 2026  
**Auditor / Architect:** Senior .NET 10 Solution Architect & SaaS Multi-Tenancy Specialist  
**Commit Reference:** `bf8e8e75438b8095fe77847473f06b2b9fdf78ae` (`bf8e8e7`) on branch `main`  

---

## 1. Executive Summary

Prior to introducing any source code changes for **Phase 02 (Multi-Tenancy Core Foundation)**, a comprehensive, multi-layer repository audit was conducted.

The audit verified:
1. The working tree is clean with zero uncommitted changes at commit `bf8e8e7`.
2. All 1,116 automated tests from Phase 01 pass cleanly (100% pass rate).
3. The existing authentication, authorization, ORM, raw SQL, storage, caching, background processing, and frontend layers have been evaluated against multi-tenancy requirements.
4. **Critical Schema Boundary Identified:** The existing physical database and EF Core model contain **zero `TenantId` columns**. In strict accordance with Phase 02 instructions, **zero database migrations, zero schema modifications, and zero shadow properties** will be applied. Physical columns, table indexes, and operational global query filters belong to **Phase 03**.

---

## 2. Working Tree & Git State

- **Branch:** `main` (synchronized with `origin/main`).
- **HEAD Commit:** `bf8e8e75438b8095fe77847473f06b2b9fdf78ae` (`feat(architecture): complete Phase 01 modular architecture foundation and enforcement tests`).
- **Working Tree State:** Clean (`git status --short` returns 0 modified, 0 staged, 0 untracked files).
- **Phase 01 Deliverables:** 100% preserved, tested, committed, and pushed.

---

## 3. Pre-Implementation Architectural Audit

### 3.1 Authentication & JWT Claims (`JwtTokenService.cs`)
- **Current Claims Generated:**
  - `ClaimTypes.NameIdentifier`: User ID (int)
  - `ClaimTypes.Name`: Full name or username
  - `"username"`: Username string
  - `ClaimTypes.Role`: Role string (`Admin` or `Cashier`)
  - `ClaimTypes.MobilePhone`: Phone number string
  - `JwtRegisteredClaimNames.Jti`: Unique JWT GUID
  - `"section"`: Section permission keys for authorized views
- **Tenancy Finding:** Currently, tokens do **not** contain a `tenant_id` claim because `AppUser` is a single-tenant entity. Multi-store memberships and multi-tenant authentication are scheduled for **Phase 04**.
- **Phase 02 Mandate:** `TenantResolutionMiddleware` must extract `tenant_id` if present (for tests and future tokens). If an authenticated token lacks `tenant_id`, the middleware must leave `TenantContext` unresolved (`IsResolved = false`) rather than fabricating a synthetic tenant ID. If an authenticated user without a `tenant_id` claim sends an `X-Tenant-ID` header, the request must be rejected with HTTP 403 Forbidden to prevent unauthorized tenant claiming.

### 3.2 Middleware Pipeline (`Program.cs`)
- **Current Pipeline Sequence:**
  1. `UseForwardedHeaders`
  2. `UseMiddleware<GlobalExceptionHandlerMiddleware>`
  3. `UseResponseCompression`
  4. `UseSerilogRequestLogging`
  5. `UseSwagger` & `UseSwaggerUI` (Development/Testing)
  6. `UseCors("DefaultCorsPolicy")`
  7. `UseHttpsRedirection`
  8. `UseRateLimiter`
  9. `UseAuthentication`
  10. `UseAuthorization`
  11. `MapControllers`
- **Phase 02 Insertion Point:** `app.UseMiddleware<TenantResolutionMiddleware>()` must be inserted **immediately after `UseAuthentication()` and before `UseAuthorization()`**. This guarantees:
  - `HttpContext.User` is already populated by `JwtBearerHandler`.
  - `TenantResolutionMiddleware` can inspect claims and enforce anti-spoofing against `X-Tenant-ID`.
  - `UseAuthorization()` executes with the verified `ITenantContext` active.

### 3.3 EF Core DbContext & Interceptors (`ApplicationDbContext.cs`)
- **Current Interceptors:** `AuditableEntitySaveChangesInterceptor` is registered as scoped and handles timestamps and soft delete (`IsDeleted = true`).
- **Existing Soft-Delete Query Filters:** 13 entities under `Persistence/Configurations/` configure `builder.HasQueryFilter(e => !e.IsDeleted);`.
- **Critical EF Core Dependency:**
  - EF Core global query filters are entity-level and compiled into SQL queries (`WHERE [e].[IsDeleted] = 0 AND [e].[TenantId] = @TenantId`).
  - Because `TenantId` does not physically exist in the database tables yet, adding `TenantId` to production domain entities or activating tenant query filters on `ApplicationDbContext` in Phase 02 would cause all SQL queries to fail at runtime with `Invalid column name 'TenantId'`.
  - **Resolution:** In Phase 02:
    - `ITenantEntity` is defined in `PosSystem.Domain/Common/`.
    - `TenantSaveChangesInterceptor` is implemented in `PosSystem.Infrastructure/` and registered with the container. It checks for `ITenantEntity` instances. Since production entities do not implement `ITenantEntity` until Phase 03, production operations pass through without regression.
    - Comprehensive unit and integration tests validate the interceptor and query filter mechanics using dedicated test entities.
    - Physical database schema changes, entity properties, and production query filters are formally deferred to **Phase 03**.

### 3.4 Raw SQL Operations (`InventoryService.cs`)
- **Current Raw SQL Queries:**
  - `InventoryService.DeductStockAtomicAsync` executes two raw SQL queries using `_context.Database.ExecuteSqlInterpolatedAsync`:
    1. Direct decrement: `UPDATE InventoryItems SET AvailableQuantity = AvailableQuantity - {agg.Quantity}, LastUpdatedUtc = {now} WHERE ProductId = {agg.ProductId};`
    2. Concurrency-safe upsert: `IF EXISTS (SELECT 1 FROM InventoryItems WITH (UPDLOCK, HOLDLOCK) WHERE ProductId = {agg.ProductId}) ... ELSE ...`
- **Phase 02 Mandate:**
  - These queries must **not** be modified to reference `TenantId` in Phase 02 because `TenantId` does not exist on the `InventoryItems` SQL table. Modifying the raw SQL now would immediately break sales transactions and test suites.
  - The exact tenant-parameterized SQL statements are documented and prepared in `Phase-02-Raw-SQL-Isolation-Audit.md` for Phase 03 execution.

### 3.5 Storage & Caching
- **Current State:** Zero dedicated storage or caching services exist in `Backend/src`.
- **Phase 02 Implementation:** Introduce `ITenantStorageService` and `ITenantCacheService` abstractions:
  - File path structure: `storage/tenants/{tenantId}/{module}/{year}/{month}/{fileGuid}.ext`
  - Cache key structure: `cache:tenant:{tenantId}:{module}:{key}`

### 3.6 Background Jobs & Hosted Services
- **Current State:** Zero hosted services or background jobs exist in `Backend/src`.
- **Phase 02 Implementation:** Introduce `ITenantScopeExecutor` to allow background operations to run within an isolated DI scope and explicitly bound `TenantId`.

### 3.7 Angular 19 Frontend
- **Current State:** `TokenStorageService` manages JWT tokens in memory, sessionStorage, and localStorage. `auth.interceptor.ts` attaches `Bearer {token}`. No tenant selection or headers exist.
- **Phase 02 Implementation:** Prepare `TenantStateService` and `tenantInterceptor` in `Frontend/src/app/core/` without attaching unauthenticated or spoofed `X-Tenant-ID` headers to standard authenticated calls.

---

## 4. Phase 03 Dependencies (Cannot Be Operational in Phase 02)

| Multi-Tenancy Mechanism | Phase 02 State | Phase 03 Dependency | Reason for Deferral |
|---|---|---|---|
| **Physical `TenantId` Columns** | Forbidden | Phase 03 Schema Migration | Phase 02 must not alter physical database schema. |
| **Production Entity Properties** | Deferred | Phase 03 Entity Updates | Adding `TenantId` to `Product`, `Customer`, etc. alters EF Core model and breaks SQL queries against existing DB. |
| **Operational Global Query Filters** | Prepared / Verified in Tests | Phase 03 DbContext Activation | Filters generate SQL `WHERE [e].[TenantId] = @TenantId` which fails on non-existent column. |
| **Raw SQL `@TenantId` Clauses** | Audited & Documented | Phase 03 Migration Execution | Raw SQL execution fails with `Invalid column name 'TenantId'`. |
| **Composite Database Indexes** | Forbidden | Phase 03 Index Migration | Requires physical schema alteration. |

---

## 5. Audit Conclusion

The repository is in a pristine state. The boundaries between Phase 02 (code abstractions, middleware, security rules, interceptors, test validation) and Phase 03 (physical database schema, entity properties, operational query filters) are clearly established. We proceed to Phase 02 implementation.
