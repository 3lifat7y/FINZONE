# Finzone — Phase 02 Tenant Isolation Matrix
## Five-Layer Tenant Isolation & Entity Classification

**Document:** `Phase-02-Tenant-Isolation-Matrix.md`  
**Location:** `Implementation-Plans/Phase-02-Tenant-Isolation-Matrix.md`  
**Phase:** Phase 02 — Multi-Tenancy Core Foundation  
**Status:** Approved Technical Isolation Matrix  
**Date:** November 21, 2026  
**Auditor / Architect:** Senior .NET 10 Solution Architect & SaaS Multi-Tenancy Specialist  

---

## 1. Five-Layer Tenant Defense Model

Finzone implements a defense-in-depth isolation architecture spanning five distinct runtime tiers:

| Tier | Isolation Mechanism | Active Implementation in Phase 02 | Full Enforcement Milestone |
|---|---|---|:---:|
| **Tier 1: Request Pipeline** | `TenantResolutionMiddleware` | Authoritative JWT `tenant_id` extraction, anti-spoofing header rejection (HTTP 403). | **Active & Enforced** |
| **Tier 2: Application Context** | `TenantContext` & `ITenantScopeExecutor` | Scoped in-memory context; immutable upon resolution; explicit DI scopes for background jobs. | **Active & Enforced** |
| **Tier 3: Persistence Interception** | `TenantSaveChangesInterceptor` | Auto-assignment of `TenantId` on creation, immutability check on update, cross-tenant mutation rejection. | **Active & Enforced (Verified in Tests)** |
| **Tier 4: ORM Query Filtering** | EF Core Global Query Filters | Combined soft-delete and tenant filtering logic (`!e.IsDeleted && e.TenantId == context.TenantId`). | Prepared in Phase 02; **Operational in Phase 03** |
| **Tier 5: Raw SQL Predicates** | Parameterized SQL clauses | Strict `@TenantId` parameter binding standard for direct queries (e.g. `InventoryService`). | Audited in Phase 02; **Operational in Phase 03** |

---

## 2. Domain Entity Multi-Tenancy Classification

All entities in `PosSystem.Domain` are classified as either **Tenant-Scoped** (will implement `ITenantEntity` in Phase 03) or **Global / Platform-Scoped**:

| Entity Name | Domain Location | Isolation Classification | Target Interface | Migration Phase |
|---|---|:---:|:---:|:---:|
| `Product` | `Entities/Product.cs` | **Tenant-Scoped** | `ITenantEntity` | Phase 03 |
| `Category` | `Entities/Category.cs` | **Tenant-Scoped** | `ITenantEntity` | Phase 03 |
| `Supplier` | `Entities/Supplier.cs` | **Tenant-Scoped** | `ITenantEntity` | Phase 03 |
| `Customer` | `Entities/Customer.cs` | **Tenant-Scoped** | `ITenantEntity` | Phase 03 |
| `CustomerBalanceAdjustment` | `Entities/CustomerBalanceAdjustment.cs` | **Tenant-Scoped** | `ITenantEntity` | Phase 03 |
| `InventoryItem` | `Entities/InventoryItem.cs` | **Tenant-Scoped** | `ITenantEntity` | Phase 03 |
| `SalesInvoice` | `Entities/SalesInvoice.cs` | **Tenant-Scoped** | `ITenantEntity` | Phase 03 |
| `SalesInvoiceItem` | `Entities/SalesInvoiceItem.cs` | **Tenant-Scoped** | `ITenantEntity` | Phase 03 |
| `SalePayment` | `Entities/SalePayment.cs` | **Tenant-Scoped** | `ITenantEntity` | Phase 03 |
| `PurchaseInvoice` | `Entities/PurchaseInvoice.cs` | **Tenant-Scoped** | `ITenantEntity` | Phase 03 |
| `PurchaseInvoiceItem` | `Entities/PurchaseInvoiceItem.cs` | **Tenant-Scoped** | `ITenantEntity` | Phase 03 |
| `Return` | `Entities/Return.cs` | **Tenant-Scoped** | `ITenantEntity` | Phase 03 |
| `ReturnItem` | `Entities/ReturnItem.cs` | **Tenant-Scoped** | `ITenantEntity` | Phase 03 |
| `Barcode` | `Entities/Barcode.cs` | **Tenant-Scoped** | `ITenantEntity` | Phase 03 |
| `BarcodeHistory` | `Entities/BarcodeHistory.cs` | **Tenant-Scoped** | `ITenantEntity` | Phase 03 |
| `BarcodeReservation` | `Entities/BarcodeReservation.cs` | **Tenant-Scoped** | `ITenantEntity` | Phase 03 |
| `AppUser` | `Entities/AppUser.cs` | **Global / Multi-Store** | Phase 04 Memberships | Phase 04 |
| `UserSectionPermission` | `Entities/UserSectionPermission.cs` | **Global / Multi-Store** | Phase 04 Memberships | Phase 04 |
| `SystemAuthSetting` | `Entities/SystemAuthSetting.cs` | **Global / System** | Global Platform | Phase 04 |

---

## 3. SaveChanges Interceptor Enforcement Rules

`TenantSaveChangesInterceptor` guarantees:
1. **Creation:** When `EntityState == Added` on an `ITenantEntity`:
   - If `TenantId == Guid.Empty`: Automatically assigns `_tenantContext.TenantId.Value`.
   - If `_tenantContext.IsResolved == false`: Throws `InvalidOperationException`.
   - If explicit `TenantId` conflicts with `_tenantContext.TenantId`: Throws `SecurityException`.
2. **Update:** When `EntityState == Modified`:
   - Verifies `TenantId` property modification: Throws `SecurityException` if `TenantId` changed.
   - Verifies cross-tenant ownership: Throws `SecurityException` if entity `TenantId` does not match active context.
3. **Deletion:** When `EntityState == Deleted`:
   - Verifies cross-tenant ownership: Throws `SecurityException` if entity `TenantId` does not match active context.
4. **Passthrough:** Entities not implementing `ITenantEntity` are unaffected.
