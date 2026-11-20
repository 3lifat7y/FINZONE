# Finzone — Phase 02 Tenant Architecture Report
## Multi-Tenancy Core Foundation Architecture

**Document:** `Phase-02-Tenant-Architecture-Report.md`  
**Location:** `Implementation-Plans/Phase-02-Tenant-Architecture-Report.md`  
**Phase:** Phase 02 — Multi-Tenancy Core Foundation  
**Status:** Approved Technical Architecture Baseline  
**Date:** November 21, 2026  
**Auditor / Architect:** Senior .NET 10 Solution Architect & SaaS Multi-Tenancy Specialist  

---

## 1. Executive Summary

This report establishes the technical architecture for Finzone's application-level multi-tenancy core foundation.

In Phase 02, Finzone establishes tenant context management, authoritative JWT tenant claim resolution, anti-spoofing defense, persistence interceptors, tenant-scoped storage and caching abstractions, isolated background execution scoping, and frontend reactive state without modifying the physical database schema or altering existing POS retail business logic.

---

## 2. Core Architectural Principles

1. **Clean Architecture Alignment:**
   - **Domain Layer (`PosSystem.Domain`):** Defines `ITenantEntity` contract (`Guid TenantId { get; set; }`). Zero external dependencies.
   - **Application Layer (`PosSystem.Application`):** Defines `ITenantContext`, `ITenantStorageService`, `ITenantCacheService`, and `ITenantScopeExecutor`.
   - **Infrastructure Layer (`PosSystem.Infrastructure`):** Implements `TenantContext` (scoped), `TenantSaveChangesInterceptor` (scoped), `TenantStorageService`, `TenantCacheService`, and `TenantScopeExecutor`.
   - **API Presentation Layer (`PosSystem.Api`):** Implements `TenantResolutionMiddleware` in the HTTP pipeline.
   - **Frontend Layer (Angular 19):** Implements `TenantStateService` and `tenantInterceptor`.

2. **Strict Database Boundary:**
   - **Phase 02:** Prepares and validates the code contracts, interceptors, and resolution pipeline.
   - **Phase 03:** Executes the physical database migration, adds `TenantId` columns and composite indexes, updates production entity properties, and activates operational global query filters on `ApplicationDbContext`.

3. **Authoritative Identity Precedence:**
   - Client-provided headers (`X-Tenant-ID`) are **never** treated as authoritative identity sources.
   - The authenticated server-issued JWT `tenant_id` claim is the sole authoritative tenant identifier.
   - Any client request presenting an `X-Tenant-ID` that contradicts the authenticated JWT claim is rejected immediately with HTTP 403 Forbidden.

---

## 3. Component Architecture & Lifetimes

| Component | Layer | Interface | Lifetime | Architectural Responsibility |
|---|---|---|---|---|
| `ITenantEntity` | Domain | `ITenantEntity` | N/A | Marker contract for tenant-isolated entities. |
| `TenantContext` | Infrastructure | `ITenantContext` | **Scoped** | In-memory request-scoped container for active tenant identity. Immutable once resolved. |
| `TenantResolutionMiddleware` | API | N/A | Pipeline | Intercepts HTTP requests, resolves tenant from JWT, validates headers, populates `ITenantContext`. |
| `TenantSaveChangesInterceptor` | Infrastructure | `SaveChangesInterceptor` | **Scoped** | Enforces automatic `TenantId` assignment, immutability, and cross-tenant mutation guards. |
| `TenantStorageService` | Infrastructure | `ITenantStorageService` | **Scoped** | Standardizes file paths: `storage/tenants/{tenantId}/{module}/{year}/{month}/{fileGuid}.ext`. |
| `TenantCacheService` | Infrastructure | `ITenantCacheService` | **Scoped** | Standardizes cache keys: `cache:tenant:{tenantId}:{module}:{key}`. |
| `TenantScopeExecutor` | Infrastructure | `ITenantScopeExecutor` | **Scoped** | Creates isolated DI scopes with explicit tenant contexts for background or batch jobs. |
| `TenantStateService` | Frontend Core | N/A | Singleton (`root`) | Reactive Angular signal store for active client-side tenant context. |
| `tenantInterceptor` | Frontend Core | `HttpInterceptorFn` | Pipeline | Functional HTTP interceptor respecting server authority without spoofing headers. |

---

## 4. Middleware Pipeline Placement

```text
HTTP Request
  │
  ▼
[GlobalExceptionHandlerMiddleware]  (Transforms exceptions to RFC 7807 ProblemDetails)
  │
  ▼
[UseAuthentication()]               (Validates JWT Bearer and establishes ClaimsPrincipal)
  │
  ▼
[TenantResolutionMiddleware]        ◄── NEW PHASE 02 COMPONENT
  │                                   - Reads 'tenant_id' claim from ClaimsPrincipal
  │                                   - Enforces Anti-Spoofing vs 'X-Tenant-ID' header
  │                                   - Populates scoped ITenantContext
  │                                   - Rejects spoofing with HTTP 403 Forbidden
  ▼
[UseAuthorization()]                (Evaluates RBAC Section Policies with active TenantContext)
  │
  ▼
[Controller / Endpoint Execution]
```

---

## 5. Architectural Invariants Preserved

1. **Preservation of Clean Architecture:** Project reference directions remain inward-pointing (`Domain` <- `Application` <- `Infrastructure` / `Api`).
2. **Preservation of Single-Tenant POS Operability:** Existing POS cashier operations execute with `IsResolved = false` or single-tenant context without crashing or requiring database columns.
3. **Immutability of Tenant Context:** Once resolved for an HTTP request, `TenantContext` rejects any mutation attempt, preventing session contamination.
4. **Zero Shadow Properties:** No silent EF Core shadow properties were introduced, preserving exact physical model parity with SQL Server until Phase 03.
