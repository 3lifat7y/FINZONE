# Phase 03 — Database Migration and Tenant Isolation

**Document:** `03-Database-Migration-Tenant-Isolation.md`  
**Location:** `Implementation-Plans/03-Database-Migration-Tenant-Isolation.md`  
**Status:** Approved Implementation Plan  
**Phase Sequence:** Phase 03 of 12  
**Prerequisites:** Phase 01 Modular Architecture & Phase 02 Multi-Tenancy Core Foundation Approved  
**Database Authorization:** First Phase Authorized to Create and Execute Database Migrations  

---

## 1. Phase Overview

### 1.1 Objective
Physically transform the single-tenant SQL Server database into a production-grade **Shared Database + Shared Schema** architecture partitioned by `TenantId`. This phase adds `TenantId` columns to all tenant-owned operational tables, converts single-tenant unique constraints into tenant-scoped composite indexes, introduces atomic concurrent sequence counters (`TenantInvoiceCounters`, `TenantBarcodeCounters`), establishes composite foreign keys, and executes verified EF Core migrations backed by non-destructive backup and restore procedures.

### 1.2 Current Project Status
- Database contains 19 tables generated across 18 EF Core migrations.
- Zero tables currently possess a `TenantId` column.
- Unique indexes (such as `Barcode.Value`, `Product.SKU`, `Customer.PhoneNumber`, `Supplier.Name`) are currently system-wide global unique constraints, which would cause false collisions across multiple stores.
- Barcode sequence reservation uses a single global `BarcodeReservation` row.

### 1.3 Expected Outcome
- Every operational tenant-owned table contains a non-nullable `TenantId` foreign key and composite index.
- Global tables (`AppUsers`, `Tenants`, `SubscriptionPlans`, `SystemSettings`) are explicitly separated from Tenant tables.
- All unique constraints are converted to composite `(TenantId, BusinessKey)` indexes.
- Atomic counters guarantee safe, independent sequential numbering for invoices and barcodes per store starting at `100001`.
- Verified backup, migration, validation, and rollback scripts are tested on a dedicated SQL Server instance.

---

## 2. Current State Audit & Table Classification

### 2.1 Table Ownership Matrix
An audit of all 19 entities in `PosSystem.Domain/Entities` establishes the following ownership classification:

| Table Name | Entity Class | Classification | Target Partitioning / Decision |
|:---|:---|:---|:---|
| `Tenants` | `Tenant` (New) | **Global / Platform** | Root multi-tenancy entity. No TenantId. |
| `AppUsers` | `AppUser` | **Global / Platform** | User identity table across all stores. No TenantId. |
| `TenantMemberships` | `TenantMembership` (New) | **Tenant-Owned** | Links `AppUser` to `Tenant` with store-specific role & PIN. Mandatory `TenantId`. |
| `Categories` | `Category` | **Tenant-Owned** | Add `TenantId`. Composite unique index on `(TenantId, Name)`. |
| `Suppliers` | `Supplier` | **Tenant-Owned** | Add `TenantId`. Composite index on `(TenantId, Name)`. |
| `Customers` | `Customer` | **Tenant-Owned** | Add `TenantId`. Composite unique index on `(TenantId, PhoneNumber)`. |
| `CustomerBalanceAdjustments`| `CustomerBalanceAdjustment` | **Tenant-Owned** | Add `TenantId`. Scoped financial balance audit log. |
| `Products` | `Product` | **Tenant-Owned** | Add `TenantId`. Composite unique index on `(TenantId, SKU)`. |
| `Barcodes` | `Barcode` | **Tenant-Owned** | Add `TenantId`. Composite unique index on `(TenantId, Value)`. |
| `BarcodeHistories` | `BarcodeHistory` | **Tenant-Owned** | Add `TenantId`. Audit log of barcode events. |
| `BarcodeReservations` | `BarcodeReservation` | **Tenant-Owned** | Replaced by `TenantBarcodeCounters` per store. |
| `InventoryItems` | `InventoryItem` | **Tenant-Owned** | Add `TenantId`. Composite unique index on `(TenantId, ProductId)`. |
| `PurchaseInvoices` | `PurchaseInvoice` | **Tenant-Owned** | Add `TenantId`. Global uniqueness on `InvoiceNumber` preserved per Rule 4. |
| `PurchaseInvoiceItems` | `PurchaseInvoiceItem` | **Tenant-Owned** | Add `TenantId`. Composite FK to `PurchaseInvoices`. |
| `SalesInvoices` | `SalesInvoice` | **Tenant-Owned** | Add `TenantId`. Composite unique index on `(TenantId, InvoiceNumber)`. |
| `SalesInvoiceItems` | `SalesInvoiceItem` | **Tenant-Owned** | Add `TenantId`. Line items with frozen `UnitPurchaseCost`. |
| `SalePayments` | `SalePayment` | **Tenant-Owned** | Add `TenantId`. Split payments per invoice. |
| `Returns` | `Return` | **Tenant-Owned** | Add `TenantId`. Sales returns per store. |
| `ReturnItems` | `ReturnItem` | **Tenant-Owned** | Add `TenantId`. Scoped return line items. |
| `SystemAuthSettings` | `SystemAuthSetting` | **Global / Tenant** | Split: Global system settings vs. `TenantSettings` (Phase 07). |
| `UserSectionPermissions` | `UserSectionPermission` | **Tenant-Owned** | Re-scoped to `TenantMembershipId` in Phase 04. |

---

## 3. Scope

### 3.1 Included Work
1. Create new core tenancy entity: `Tenant` (`Id`, `Name`, `Slug`, `CreatedAtUtc`, `IsActive`).
2. Add non-nullable `TenantId` column (`uniqueidentifier`) to all 16 tenant-owned tables.
3. Replace single-table unique indexes with tenant-scoped composite unique indexes.
4. Design and implement atomic counter tables:
   - `TenantInvoiceCounters` (`TenantId`, `LastInvoiceNumber`, `RowVersion`)
   - `TenantBarcodeCounters` (`TenantId`, `LastSequenceNumber`, `RowVersion`)
5. Establish composite Foreign Keys to prevent cross-tenant referencing (e.g., `SalesInvoice` referencing a `Customer` belonging to a different tenant).
6. Generate EF Core Migration `20261120_AddMultiTenancyAndTenantIsolation`.
7. Implement SQL pre-migration backup and post-migration data integrity verification scripts.
8. Validate migration execution against a dedicated SQL Server test database.

### 3.2 Excluded Work
- **Automatic Legacy Data Migration:** Legacy single-tenant data (e.g., Younes store data) is **NOT** automatically migrated to production.
- **Subscription Engine:** Billing tables and payment webhooks are deferred to Phase 05.
- **Onboarding UI:** Registration forms are built in Phase 06.

### 3.3 Dependencies & Prerequisites
- Phase 01 Modular Architecture & Phase 02 Multi-Tenancy Core Foundation.
- Dedicated SQL Server 2022 instance for migration testing.

---

## 4. Architecture Design & Composite Relationships

```mermaid
erDiagram
    TENANTS ||--o{ TENANT_MEMBERSHIPS : "has"
    APP_USERS ||--o{ TENANT_MEMBERSHIPS : "joins"
    TENANTS ||--o{ PRODUCTS : "owns"
    TENANTS ||--o{ CATEGORIES : "owns"
    TENANTS ||--o{ CUSTOMERS : "owns"
    TENANTS ||--o{ SUPPLIERS : "owns"
    TENANTS ||--o{ INVENTORY_ITEMS : "owns"
    TENANTS ||--o{ SALES_INVOICES : "owns"
    TENANTS ||--o{ PURCHASE_INVOICES : "owns"
    TENANTS ||--o{ BARCODES : "owns"
    TENANTS ||--o{ TENANT_INVOICE_COUNTERS : "tracks"
    TENANTS ||--o{ TENANT_BARCODE_COUNTERS : "tracks"

    PRODUCTS ||--o{ INVENTORY_ITEMS : "stock"
    PRODUCTS ||--o{ BARCODES : "assigned"
    SALES_INVOICES ||--o{ SALES_INVOICE_ITEMS : "contains"
    PURCHASE_INVOICES ||--o{ PURCHASE_INVOICE_ITEMS : "contains"
```

### 4.1 Cross-Tenant Reference Prevention (Composite Foreign Keys)
To guarantee that records cannot reference parent entities of a different store at the physical storage engine level, composite foreign keys are defined:
- `SalesInvoices (TenantId, CustomerId)` -> `Customers (TenantId, Id)`
- `SalesInvoiceItems (TenantId, ProductId)` -> `Products (TenantId, Id)`
- `InventoryItems (TenantId, ProductId)` -> `Products (TenantId, Id)`
- `PurchaseInvoiceItems (TenantId, ProductId)` -> `Products (TenantId, Id)`

---

## 5. Database Design & Migration Specification

### 5.1 Atomic Counter Tables
```sql
CREATE TABLE TenantInvoiceCounters (
    TenantId UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
    LastInvoiceNumber BIGINT NOT NULL DEFAULT 100000,
    RowVersion ROWVERSION NOT NULL,
    CONSTRAINT FK_TenantInvoiceCounters_Tenants FOREIGN KEY (TenantId) REFERENCES Tenants(Id) ON DELETE CASCADE
);

CREATE TABLE TenantBarcodeCounters (
    TenantId UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
    LastSequenceNumber BIGINT NOT NULL DEFAULT 100000,
    RowVersion ROWVERSION NOT NULL,
    CONSTRAINT FK_TenantBarcodeCounters_Tenants FOREIGN KEY (TenantId) REFERENCES Tenants(Id) ON DELETE CASCADE
);
```

### 5.2 Atomic Barcode Allocation Procedure
Internal barcodes must start at `100001` per tenant. Concurrency is handled via atomic atomic increment:
```sql
UPDATE TenantBarcodeCounters WITH (UPDLOCK, ROWLOCK)
SET LastSequenceNumber = LastSequenceNumber + 1
OUTPUT INSERTED.LastSequenceNumber
WHERE TenantId = @TenantId;
```

### 5.3 Composite Index Definitions
1. `IX_Products_TenantId_SKU` on `Products(TenantId, SKU)` UNIQUE.
2. `IX_Barcodes_TenantId_Value` on `Barcodes(TenantId, Value)` UNIQUE.
3. `IX_Categories_TenantId_Name` on `Categories(TenantId, Name)` UNIQUE.
4. `IX_Customers_TenantId_PhoneNumber` on `Customers(TenantId, PhoneNumber)` UNIQUE WHERE `PhoneNumber IS NOT NULL`.
5. `IX_SalesInvoices_TenantId_InvoiceNumber` on `SalesInvoices(TenantId, InvoiceNumber)` UNIQUE.
6. `IX_PurchaseInvoices_InvoiceNumber` on `PurchaseInvoices(InvoiceNumber)` UNIQUE (Global uniqueness across all tenants enforced per Rule 4).

---

## 6. Backend Implementation

### 6.1 Entity Updates in `PosSystem.Domain`
1. Create `Tenant.cs`:
   ```csharp
   public class Tenant : BaseEntity
   {
       public string Name { get; set; } = string.Empty;
       public string Slug { get; set; } = string.Empty;
       public bool IsActive { get; set; } = true;
       public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
   }
   ```
2. Update all 16 tenant-owned entities to implement `ITenantEntity`:
   ```csharp
   public Guid TenantId { get; set; }
   ```

### 6.2 EF Core Entity Configurations in `PosSystem.Infrastructure`
Update each configuration file under `src/PosSystem.Infrastructure/Persistence/Configurations/`:
- Add `builder.Property(x => x.TenantId).IsRequired();`
- Add composite indexes: `builder.HasIndex(x => new { x.TenantId, x.Property }).IsUnique();`
- Add composite foreign key constraints.

---

## 7. Frontend Implementation

- **API Compatibility:** Ensure all frontend API request payloads continue to omit `TenantId`; the client must never be responsible for providing its own tenant ownership keys.
- **Error Interception:** Add handling in `Frontend/src/app/core/interceptors/error.interceptor.ts` for tenant isolation errors (HTTP 403 Forbidden).

---

## 8. Industry Impact

- **Industry Schema Readiness:** Prepares clean composite index structures ready to receive industry extension tables (e.g., `ProductVariants`, `ProductBatches`, `DiningTables`) in Phase 08.
- All industry tables will strictly follow the composite `(TenantId, ...)` design established in this phase.

---

## 9. File Change Matrix

| File Path | Action | Responsible Module | Reason | Expected Changes | Risk |
|:---|:---|:---|:---|:---|:---|
| `Backend/src/PosSystem.Domain/Entities/Tenant.cs` | Create | Tenancy | Core entity | Defines root tenant entity | Low |
| `Backend/src/PosSystem.Domain/Entities/TenantInvoiceCounter.cs` | Create | POS / Tenancy | Atomic sequence | Tenant-scoped invoice counter | Medium |
| `Backend/src/PosSystem.Domain/Entities/TenantBarcodeCounter.cs` | Create | POS / Tenancy | Atomic sequence | Tenant-scoped barcode counter | Medium |
| `Backend/src/PosSystem.Domain/Entities/Product.cs` | Modify | POS Core | Multi-tenancy | Implements ITenantEntity, adds TenantId | Medium |
| `Backend/src/PosSystem.Domain/Entities/SalesInvoice.cs` | Modify | POS Core | Multi-tenancy | Implements ITenantEntity, adds TenantId | Medium |
| `Backend/src/PosSystem.Domain/Entities/PurchaseInvoice.cs` | Modify | POS Core | Multi-tenancy | Implements ITenantEntity, adds TenantId | Medium |
| `Backend/src/PosSystem.Domain/Entities/Customer.cs` | Modify | POS Core | Multi-tenancy | Implements ITenantEntity, adds TenantId | Medium |
| `Backend/src/PosSystem.Domain/Entities/InventoryItem.cs` | Modify | POS Core | Multi-tenancy | Implements ITenantEntity, adds TenantId | Medium |
| `Backend/src/PosSystem.Infrastructure/Persistence/ApplicationDbContext.cs` | Modify | Infrastructure | EF Core mappings | Registers Tenant entity and composite keys | High |
| `Backend/src/PosSystem.Infrastructure/Persistence/Migrations/*_AddMultiTenancyAndTenantIsolation.cs` | Create | Infrastructure | EF Migration | SQL schema migration script | High |

---

## 10. Implementation Task Breakdown

- **Task 03.1:** Create `Tenant`, `TenantInvoiceCounter`, and `TenantBarcodeCounter` domain entities.
- **Task 03.2:** Apply `ITenantEntity` to all 16 tenant-owned domain entities.
- **Task 03.3:** Update EF Core configurations in `PosSystem.Infrastructure` with composite indexes and constraints.
- **Task 03.4:** Generate EF Core migration `AddMultiTenancyAndTenantIsolation` using `dotnet ef migrations add`.
- **Task 03.5:** Review generated migration SQL script ensuring zero data loss and correct constraint syntax.
- **Task 03.6:** Execute database backup and run migration against dedicated SQL Server test database.
- **Task 03.7:** Execute composite constraint validation and atomic counter concurrency tests in `PosSystem.SqlServerTests`.

---

## 11. Testing Strategy

1. **Composite Uniqueness Tests:**
   - Seed product with `SKU = "ABC-123"` in Tenant 1.
   - Seed product with `SKU = "ABC-123"` in Tenant 2 -> Assert success (composite uniqueness allows same SKU across stores).
   - Seed product with `SKU = "ABC-123"` in Tenant 1 -> Assert `DbUpdateException` (unique violation within same store).
2. **Global Uniqueness Test (Rule 4):**
   - Seed purchase invoice with `InvoiceNumber = "PINV-999"` in Tenant 1.
   - Seed purchase invoice with `InvoiceNumber = "PINV-999"` in Tenant 2 -> Assert `DbUpdateException` (Rule 4 global uniqueness enforced).
3. **Atomic Barcode Counter Concurrency Test:**
   - Launch 50 concurrent threads requesting internal barcode generation for Tenant 1.
   - Assert all 50 sequence numbers are contiguous, unique, start at `100001`, and contain zero duplicates or gaps.

---

## 12. Acceptance Criteria

1. EF Core migration applies cleanly to SQL Server with zero errors.
2. All 16 tenant tables have non-nullable `TenantId` foreign keys referencing `Tenants(Id)`.
3. Composite unique indexes enforce tenant-scoped uniqueness while allowing identical identifiers across different tenants.
4. Rule 4 global uniqueness on purchase invoices is physically enforced.
5. Atomic barcode counters start at `100001` per tenant and operate safely under high concurrency.
6. Backup and restore procedures are tested and validated.

---

## 13. Risks and Mitigations

| Risk | Severity | Mitigation Strategy |
|:---|:---|:---|
| Existing data migration corruption | High | Dedicated backup script taken before migration; automated row count reconciliation post-migration. |
| Barcode counter contention | Medium | Use SQL Server `ROWLOCK, UPDLOCK` on counter rows to avoid full table locks. |
| Foreign Key deadlock on cascade deletes | Medium | Restrict cascade deletes on tenant deletion; use soft delete (`IsDeleted`) pattern. |

---

## 14. Documentation Requirements

- Complete Physical ERD with `TenantId` foreign keys and composite indexes.
- Migration Runbook (Pre-migration backup, execution, post-migration verification, rollback).
- Concurrency and Lock Strategy Whitepaper.

---

## 15. Phase Closure Report & Definition of Done

Phase 03 is complete when:
- Database schema physically reflects the Shared Database + Shared Schema multi-tenant model.
- EF Core migrations compile and execute successfully on SQL Server.
- Atomic counter tables are operational.
- All composite constraint tests pass on relational SQL Server.
- Phase 03 Migration Evidence Report is approved before moving to Phase 04.

---

## 16. Retrospective Frontend Scope Audit

### 16.1 Scope Determination
Phase 03 is strictly a **Backend / Database-Only** phase focused on physical SQL Server migrations, non-nullable `TenantId` foreign key columns, composite indexes, and atomic sequence counters (`TenantInvoiceCounter`, `TenantBarcodeCounter`).

### 16.2 Frontend Impact & Components
- **Frontend Code Modified:** None.
- **Frontend Requirements:** Zero screens, templates, or styles required for this phase.
- **Verification:** Verified that database schema changes do not alter frontend DTO shapes, contract validations, or client-side models. All 693 frontend unit tests continue to pass with zero regressions.
