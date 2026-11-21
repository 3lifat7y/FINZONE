# Finzone — Phase 03 EF Core Global Query Filters
## Automated Row-Level Multi-Tenant Isolation Specification

**Document:** `Phase-03-EF-Core-Query-Filters.md`  
**Location:** `Implementation-Plans/Phase-03-EF-Core-Query-Filters.md`  
**Phase:** Phase 03 — Database Migration & Tenant Isolation  
**Status:** Official Pre-Implementation Deliverable (Step 4)  
**Date:** November 21, 2026  
**Architect:** Senior .NET 10 Solution Architect, Database Architect & Senior Backend Engineer  

---

## 1. Executive Summary

This specification establishes the architecture, lifecycle mechanics, security invariants, and entity-by-entity definitions for EF Core Global Query Filters in Finzone.

Global query filters constitute Layer 3 of Finzone's 5-Layer Multi-Tenancy Isolation Defense:
1. **Layer 1:** HTTP Middleware & JWT Claim Authority (`TenantResolutionMiddleware`).
2. **Layer 2:** Request-Scoped Immutable Context (`ITenantContext`, `TenantContext`).
3. **Layer 3:** EF Core Global Query Filters (Automatic query predicate injection).
4. **Layer 4:** EF Core Persistence Interceptor (`TenantSaveChangesInterceptor`).
5. **Layer 5:** Explicit Parameterized SQL Predicates (`ExecuteSqlInterpolatedAsync`).

---

## 2. Dynamic Evaluation Mechanics & DbContext Scoping

### 2.1 The Static Capture Antipattern
In EF Core, `OnModelCreating` is invoked only once when the `DbContext` model is compiled and cached by the runtime. If a query filter expression accesses a local variable captured during model compilation (e.g. `var id = tenantContext.TenantId; builder.HasQueryFilter(e => e.TenantId == id);`), the tenant ID is frozen into the compiled model, causing catastrophic cross-tenant data leakage between requests.

### 2.2 Standardized Instance-Property Pattern
To evaluate tenant identity dynamically on every query across scoped `DbContext` instances, the filter expression must reference a member property on the `ApplicationDbContext` instance itself.

In `ApplicationDbContext.cs`:
```csharp
public class ApplicationDbContext : DbContext, IApplicationDbContext
{
    private readonly ITenantContext _tenantContext;

    // Evaluated per DbContext instance / request scope
    public Guid CurrentTenantId => _tenantContext?.TenantId ?? Guid.Empty;
    public bool IsTenantResolved => _tenantContext?.IsResolved == true && _tenantContext.TenantId.HasValue;

    public ApplicationDbContext(
        DbContextOptions<ApplicationDbContext> options,
        AuditableEntitySaveChangesInterceptor auditableInterceptor,
        ITenantContext tenantContext,
        TenantSaveChangesInterceptor? tenantInterceptor = null)
        : base(options)
    {
        _auditableInterceptor = auditableInterceptor;
        _tenantContext = tenantContext;
        _tenantInterceptor = tenantInterceptor;
    }
}
```

In entity configurations:
```csharp
// Evaluates context.CurrentTenantId dynamically for each SQL query generated
builder.HasQueryFilter(e => e.TenantId == CurrentTenantId);
```

When EF Core compiles LINQ queries, it generates parameterized SQL referencing the DbContext instance property:
```sql
SELECT ... FROM [Products] AS [p]
WHERE [p].[IsDeleted] = 0 AND [p].[TenantId] = @__CurrentTenantId_0
```

---

## 3. Unresolved Tenant Context Behavior (Closed-by-Default Security)

### 3.1 The Fail-Open Vulnerability (Rejected)
A common multi-tenancy bug is writing:
```csharp
// DANGEROUS ANTIPATTERN - NEVER PERMITTED IN FINZONE
builder.HasQueryFilter(e => CurrentTenantId == Guid.Empty || e.TenantId == CurrentTenantId);
```
Under this flawed filter, if an unauthenticated user or an unresolved request queries a tenant table, `CurrentTenantId == Guid.Empty` evaluates to `true`, and the database returns **every single tenant's data across the entire system**.

### 3.2 The Fail-Closed Implementation (Approved Standard)
In Finzone, query filters must enforce **Closed-by-Default Security**:
```csharp
// FINZONE STANDARD: FAIL-CLOSED
builder.HasQueryFilter(e => e.TenantId == CurrentTenantId);
```
- If the tenant context is resolved: `CurrentTenantId` is the authenticated store GUID. The query returns strictly that store's records.
- If the tenant context is unresolved: `CurrentTenantId` is `Guid.Empty`. Because all valid tenants possess non-empty random GUIDs, `e.TenantId == Guid.Empty` yields exactly **0 records**.
- Zero data leakage occurs under any unauthenticated or unresolved request.

---

## 4. Entity-by-Entity Filter Matrix

| # | Entity | Soft-Delete Filter | Tenant Filter | Complete Combined Filter Expression |
|:---|:---|:---:|:---:|:---|
| **1** | `Category` | Yes (`!IsDeleted`) | Yes | `builder.HasQueryFilter(c => !c.IsDeleted && c.TenantId == CurrentTenantId);` |
| **2** | `Supplier` | Yes (`!IsDeleted`) | Yes | `builder.HasQueryFilter(s => !s.IsDeleted && s.TenantId == CurrentTenantId);` |
| **3** | `Customer` | Yes (`!IsDeleted`) | Yes | `builder.HasQueryFilter(c => !c.IsDeleted && c.TenantId == CurrentTenantId);` |
| **4** | `CustomerBalanceAdjustment` | No | Yes | `builder.HasQueryFilter(a => a.TenantId == CurrentTenantId);` |
| **5** | `Product` | Yes (`!IsDeleted`) | Yes | `builder.HasQueryFilter(p => !p.IsDeleted && p.TenantId == CurrentTenantId);` |
| **6** | `Barcode` | No | Yes | `builder.HasQueryFilter(b => b.TenantId == CurrentTenantId);` |
| **7** | `BarcodeHistory` | No | Yes | `builder.HasQueryFilter(h => h.TenantId == CurrentTenantId);` |
| **8** | `BarcodeReservation` | No | Yes | `builder.HasQueryFilter(r => r.TenantId == CurrentTenantId);` |
| **9** | `InventoryItem` | No | Yes | `builder.HasQueryFilter(i => i.TenantId == CurrentTenantId);` |
| **10** | `PurchaseInvoice` | Yes (`!IsDeleted`) | Yes | `builder.HasQueryFilter(p => !p.IsDeleted && p.TenantId == CurrentTenantId);` |
| **11** | `PurchaseInvoiceItem` | Via Parent | Yes | `builder.HasQueryFilter(i => !i.PurchaseInvoice!.IsDeleted && i.TenantId == CurrentTenantId);` |
| **12** | `SalesInvoice` | Yes (`!IsDeleted`) | Yes | `builder.HasQueryFilter(s => !s.IsDeleted && s.TenantId == CurrentTenantId);` |
| **13** | `SalesInvoiceItem` | Via Parent | Yes | `builder.HasQueryFilter(i => !i.SalesInvoice!.IsDeleted && i.TenantId == CurrentTenantId);` |
| **14** | `SalePayment` | Via Parent | Yes | `builder.HasQueryFilter(p => !p.SalesInvoice!.IsDeleted && p.TenantId == CurrentTenantId);` |
| **15** | `Return` | Yes (`!IsDeleted`) | Yes | `builder.HasQueryFilter(r => !r.IsDeleted && r.TenantId == CurrentTenantId);` |
| **16** | `ReturnItem` | Via Parent | Yes | `builder.HasQueryFilter(i => !i.Return!.IsDeleted && i.TenantId == CurrentTenantId);` |

---

## 5. Navigation Property Leakage Prevention

Because both parent and child entities define identical query filters (`TenantId == CurrentTenantId`), eager loading (`Include`), explicit loading, and projection queries are double-guarded:
- Even if a query attempts `_context.SalesInvoices.Include(i => i.Items).Include(i => i.Customer)`, EF Core applies the filter to both the root query and the joined subqueries.
- If an invoice somehow attempted to reference a customer belonging to Tenant B, the customer navigation would resolve to `null`, completely preventing cross-tenant data exposure.

---

## 6. Controlled Administrative Filter Bypass (`IgnoreQueryFilters`)

### 6.1 Strict Prohibition in Normal Code
`IgnoreQueryFilters()` is strictly prohibited in:
- Standard feature commands and queries (`Features/Pos`, `Features/Sales`, `Features/Products`, etc.).
- Normal repository methods or domain services.
- Public or store-facing controllers.

### 6.2 Legitimate Cross-Tenant Scenarios
The only permitted usages of `IgnoreQueryFilters()` are:
1. **SuperAdmin Platform Telemetry (Phase 11):** Aggregating total invoice count or system-wide GMV for platform analytics.
2. **Platform Database Maintenance & Migration Verification:** Verification scripts checking total database row counts.
3. **Background Cross-Tenant Sweepers:** Only when wrapped in explicit platform execution contracts.

Whenever `IgnoreQueryFilters()` is invoked, it must be:
- Documented with an inline architectural comment citing the specific ADR.
- Restricted to controllers or services decorated with `[Authorize(Roles = Roles.SuperAdmin)]`.
