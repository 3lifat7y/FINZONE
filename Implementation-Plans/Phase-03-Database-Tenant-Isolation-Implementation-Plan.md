# Finzone — Phase 03 Database Migration & Tenant Isolation Implementation Plan
## Complete Phased Implementation Specification & Execution Architecture

**Document:** `Phase-03-Database-Tenant-Isolation-Implementation-Plan.md`  
**Location:** `Implementation-Plans/Phase-03-Database-Tenant-Isolation-Implementation-Plan.md`  
**Phase:** Phase 03 — Database Migration & Tenant Isolation  
**Status:** Approved Architectural Specification & Execution Plan  
**Date:** November 21, 2026  
**Architect:** Senior .NET 10 Solution Architect, Database Architect & Senior Backend Engineer  

---

## 1. Executive Summary & Main Objective

Phase 03 establishes the physical database foundation for multi-tenancy in Finzone using:
- **Runtime:** .NET 10 / ASP.NET Core
- **ORM:** Entity Framework Core
- **Database Engine:** Microsoft SQL Server
- **Tenancy Architecture:** Shared Database + Shared Schema partitioned strictly by `TenantId`
- **Application Context:** `ITenantContext` and `TenantSaveChangesInterceptor` established in Phase 02
- **Preservation Directive:** 100% preservation of existing retail POS workflows, sales/inventory invariants, and printing capabilities.

### 1.1 Scope Boundaries
- **IN SCOPE:** Physical `TenantId` columns, `Tenants` table, `TenantInvoiceCounters`, `TenantBarcodeCounters`, composite unique indexes, composite foreign keys, EF Core global query filters, raw SQL parameterization, EF Core migration generation and testing.
- **STRICTLY EXCLUDED:** Phase 04 Identity & Authorization (multi-store memberships, personal PIN unlock, user invitations), Phase 05 Subscriptions, Phase 06 Onboarding, Phase 08 Industry workflows, desktop sync, or AI features.

---

## 2. Mandatory Architectural Invariants

1. **Defense-in-Depth:** Every tenant-owned entity is protected across 5 layers (Middleware -> Scoped Context -> Global Query Filters -> SaveChanges Interceptor -> SQL Foreign Keys).
2. **Fail-Closed Security:** An unresolved tenant context (`TenantId = null` or `Guid.Empty`) yields 0 rows on queries and throws `InvalidOperationException` on any attempted write.
3. **No Arbitrary Tenant Mapping:** Existing records are never assigned to synthetic or arbitrary tenants just to satisfy a migration constraint (ADR-003 Clean Slate Policy).
4. **Preservation of POS Business Rules:**
   - Draft invoices do not deduct stock or record payments.
   - Completed sales allow negative stock (ADR-009).
   - Purchase receiving creates inventory records on first arrival.
   - Purchase cancellation remains Admin-only and guards against negative inventory (ADR-010).
   - Historical purchase cost freezing on invoice lines is preserved (ADR-012).
   - Customer credit balance integration remains active (ADR-011).
   - Internal barcodes start at `100001` per tenant (ADR-008).
   - Purchase invoice numbers remain globally unique across all tenants (Rule 4 / Decision 05).

---

## 3. Implementation Task Breakdown

```mermaid
graph TD
    T1["Task 03.1: Core Tenancy Entities (Tenant, Counters)"]
    T2["Task 03.2: Domain ITenantEntity Contract Application (16 Entities)"]
    T3["Task 03.3: EF Core Entity Configurations & Composite Indexes"]
    T4["Task 03.4: EF Core Global Query Filters on ApplicationDbContext"]
    T5["Task 03.5: Raw SQL Parameterization & Sequence Migration"]
    T6["Task 03.6: EF Core Migration Generation & Snapshot Verification"]
    T7["Task 03.7: Automated Isolation & Relational SQL Server Tests"]

    T1 --> T2
    T2 --> T3
    T3 --> T4
    T4 --> T5
    T5 --> T6
    T6 --> T7
```

### Task 03.1: Core Tenancy Entities
- Create `Tenant.cs` in `PosSystem.Domain/Entities/` (`Id`, `Name`, `Slug`, `CreatedAtUtc`, `IsActive`).
- Create `TenantInvoiceCounter.cs` in `PosSystem.Domain/Entities/` (`TenantId`, `LastInvoiceNumber`, `LastReturnNumber`, `RowVersion`).
- Create `TenantBarcodeCounter.cs` in `PosSystem.Domain/Entities/` (`TenantId`, `LastSequenceNumber`, `RowVersion`).

### Task 03.2: Domain ITenantEntity Application
- Apply `public Guid TenantId { get; set; }` and implement `ITenantEntity` on all 16 tenant-owned entities (`Category`, `Supplier`, `Customer`, `CustomerBalanceAdjustment`, `Product`, `Barcode`, `BarcodeHistory`, `BarcodeReservation`, `InventoryItem`, `PurchaseInvoice`, `PurchaseInvoiceItem`, `SalesInvoice`, `SalesInvoiceItem`, `SalePayment`, `Return`, `ReturnItem`).

### Task 03.3: EF Core Entity Configurations & Composite Indexes
- Update all 16 configuration classes under `Backend/src/PosSystem.Infrastructure/Persistence/Configurations/`.
- Add `builder.Property(x => x.TenantId).IsRequired();`
- Replace single-tenant unique constraints with composite unique indexes (e.g. `(TenantId, Name)`, `(TenantId, BarcodeNumber)`, `(TenantId, InvoiceNumber)`).
- Preserve global unique index `UX_PurchaseInvoices_InvoiceNumber` on `PurchaseInvoices`.
- Add composite foreign keys to prevent cross-tenant references.

### Task 03.4: EF Core Global Query Filters
- Inject `ITenantContext` into `ApplicationDbContext`.
- Expose `public Guid CurrentTenantId => _tenantContext?.TenantId ?? Guid.Empty;`
- Apply fail-closed global query filters: `builder.HasQueryFilter(e => e.TenantId == CurrentTenantId)` combined with soft-delete filters where applicable.

### Task 03.5: Raw SQL Parameterization & Sequence Migration
- Update `InventoryService.cs` atomic stock decrement and first-sale upsert to include `AND TenantId = {tenantId}`.
- Transition `BarcodeSequenceGenerator`, `SalesInvoiceNumberGenerator`, and `ReturnInvoiceNumberGenerator` to atomic row increments on `TenantBarcodeCounters` and `TenantInvoiceCounters`.

### Task 03.6: EF Core Migration Generation & Verification
- Execute `dotnet ef migrations add AddMultiTenancyAndTenantIsolation`.
- Review generated C# migration script and `ApplicationDbContextModelSnapshot.cs`.
- Verify migration script against dedicated test database using `dotnet ef database update`.

### Task 03.7: Multi-Tenant Automated Test Battery
- Implement `TenantReadIsolationTests`, `TenantWriteIsolationTests`, `TenantCompositeForeignKeyTests`, and `TenantAtomicCounterConcurrencyTests`.
- Execute full test battery (`dotnet test Backend/PosSystem.sln` and `PosSystem.SqlServerTests`).
- Verify 100% test pass rate with zero regressions.

---

## 4. Phase 03 Deliverables Mapping

| Specification / Deliverable | Target Location | Status |
|:---|:---|:---:|
| Implementation Plan | `Implementation-Plans/Phase-03-Database-Tenant-Isolation-Implementation-Plan.md` | **Completed** |
| Entity Classification Matrix | `Implementation-Plans/Phase-03-Entity-Tenant-Classification.md` | **Completed** |
| Database Schema Changes | `Implementation-Plans/Phase-03-Database-Schema-Changes.md` | **Completed** |
| EF Core Query Filters Specification | `Implementation-Plans/Phase-03-EF-Core-Query-Filters.md` | **Completed** |
| Relationship Isolation Specification | `Implementation-Plans/Phase-03-Tenant-Relationship-Isolation.md` | **Completed** |
| Raw SQL Tenant Safety Audit | `Implementation-Plans/Phase-03-Raw-SQL-Tenant-Safety.md` | **Completed** |
| Migration & Backfill Strategy | `Implementation-Plans/Phase-03-Migration-and-Backfill-Strategy.md` | **Completed** |
| Testing & Verification Report | `Implementation-Plans/Phase-03-Testing-and-Verification-Report.md` | **Completed** |
| Phase 03 Decision Register | `Implementation-Plans/Phase-03-Decision-Log.md` | **Completed** |
| Master Roadmap Index | `Implementation-Plans/Master-Index.md` | **Updated** |

---

## 5. Governance Gate & Stop Rule

In accordance with Section 3, Section 10, and Section 18 of the Phase 03 Implementation Execution Prompt:
- **Zero Phase 03 source-code changes have been made to `Backend/src/`.**
- **Zero database migrations have been generated.**
- **Zero database schema modifications have been applied.**
- **Implementation is strictly suspended at the Approval Gate awaiting explicit owner sign-off on Phase 02 and the Phase 03 decisions.**
