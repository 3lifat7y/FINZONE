# Finzone — Phase 03 Entity Tenant Classification
## Mandatory Comprehensive Entity Ownership Classification

**Document:** `Phase-03-Entity-Tenant-Classification.md`  
**Location:** `Implementation-Plans/Phase-03-Entity-Tenant-Classification.md`  
**Phase:** Phase 03 — Database Migration & Tenant Isolation  
**Status:** Official Pre-Implementation Deliverable (Step 2)  
**Date:** November 21, 2026  
**Architect:** Senior .NET 10 Solution Architect, Database Architect & Senior Backend Engineer  

---

## 1. Executive Summary & Objective

In accordance with Section 5 of the Phase 03 Implementation Execution Specification, before introducing any `TenantId` column or physical schema alteration, an exhaustive physical source-code audit was conducted on every domain entity in `Backend/src/PosSystem.Domain/Entities/`.

Every entity has been classified into one of three strict architectural categories:
1. **Category A: Tenant-Owned Entities** — Operational data belonging strictly to a single store/tenant, requiring `TenantId`, EF Core global query filters, composite unique indexes, and SaveChanges interception.
2. **Category B: Platform-Level Entities** — Global, multi-tenant, or infrastructure data shared across the entire SaaS platform or managed exclusively by platform administrators.
3. **Category C: Supporting or Dependent Entities** — Entities whose tenant isolation is derived from or tightly coupled to a parent entity, requiring special architectural evaluation to prevent redundant or conflicting keys.

### 1.1 Summary Audit Metrics
- **Total Physical Domain Entities Audited:** **19 concrete entities**.
- **Tenant-Owned Entities (Category A):** **16 entities** (84.2%).
- **Platform-Level Entities (Category B):** **2 entities** (10.5%).
- **Supporting / Dependent Transitory Entities (Category C):** **1 entity** (5.3%).

---

## 2. Exhaustive Entity-by-Entity Classification Matrix

| # | Entity Name | Module | Classification | Requires `TenantId`? | Parent / Child Relationships | Existing Foreign Keys | Required Tenant Isolation Behavior | Rationale & Architectural Justification |
|:---:|:---|:---|:---:|:---:|:---|:---|:---|:---|
| **1** | `AppUser` | Identity | **Platform-Level (B)** | **NO** | Parent to `UserSectionPermission`, `SalesInvoice` (Cashier/Created/Completed), `PurchaseInvoice`, `Return`. | None (Root Entity) | Platform-wide user directory. In Phase 04, store association is established through `TenantMembership`. | Per ADR-002, ADR-005, and Phase 04 architecture, users authenticate at platform level with Phone Number + Password and can belong to multiple stores. A user is not owned by a single tenant. |
| **2** | `SystemAuthSetting` | Identity | **Platform-Level (B)** | **NO** | None (Singleton entity with `Id = 1`). | None | System-wide fallback authentication parameters (PIN lock, auto-lock timeout). | Singleton table for platform runtime. In Phase 07, store-specific branding and settings will be partitioned into a separate `TenantSetting` table. Adding `TenantId` to a singleton entity would break current startup configuration. |
| **3** | `UserSectionPermission` | Identity | **Supporting / Transitory (C)** | **NO (Phase 03)** | Child of `AppUser` (1-to-many). References assigner `AppUser`. | `UserId` -> `AppUsers(Id)`, `AssignedByUserId` -> `AppUsers(Id)` | Currently isolated strictly through its parent `AppUser`. In Phase 04, it will be re-anchored to `TenantMembershipId`. | Modifying this table to add `TenantId` prior to introducing `TenantMembership` in Phase 04 would create an orphaned tenant reference and break the existing RBAC permission pipeline. |
| **4** | `Category` | POS (Catalog) | **Tenant-Owned (A)** | **YES** (`ITenantEntity`) | Parent to `Product` (optional 1-to-many). | None (Root Catalog Entity) | Strictly isolated by `TenantId`. Global query filter `TenantId == _tenantContext.TenantId`. Tenant-scoped unique composite index `(TenantId, Name)`. | Product categories are created by and belong exclusively to an individual store. Different stores may use the same category names (e.g. "French Perfumes", "Oils") without cross-tenant collisions. |
| **5** | `Supplier` | POS (Suppliers) | **Tenant-Owned (A)** | **YES** (`ITenantEntity`) | Parent to `Product` (optional 1-to-many) and `PurchaseInvoice` (1-to-many). | None (Root Vendor Entity) | Strictly isolated by `TenantId`. Global query filter. Composite index `(TenantId, Name)`. | Suppliers, vendor credit terms, and contact records belong to a specific store. Different stores manage independent vendor relationships. |
| **6** | `Customer` | POS (Customers) | **Tenant-Owned (A)** | **YES** (`ITenantEntity`) | Parent to `CustomerBalanceAdjustment` (1-to-many) and `SalesInvoice` (optional 1-to-many). | None (Root Client Entity) | Strictly isolated by `TenantId`. Global query filter. Composite unique index `(TenantId, PhoneNumber)` where `PhoneNumber IS NOT NULL`. | Customer directories, ledger balances, and credit profiles belong exclusively to one store. Two stores can register customers with identical phone numbers independently. |
| **7** | `CustomerBalanceAdjustment` | POS (Customers) | **Tenant-Owned (A)** | **YES** (`ITenantEntity`) | Child of `Customer` (1-to-many). References `AppUser` (AdjustedByUser). | `CustomerId` -> `Customers(Id)`, `AdjustedByUserId` -> `AppUsers(Id)` | Strictly isolated by `TenantId`. Global query filter. Composite index `(TenantId, CustomerId)`. | Financial audit ledger for manual balance corrections. Denormalizing `TenantId` directly onto this ledger guarantees defense-in-depth, preventing accidental cross-tenant ledger queries without requiring joins. |
| **8** | `Product` | POS (Catalog) | **Tenant-Owned (A)** | **YES** (`ITenantEntity`) | Child of `Category` (optional) and `Supplier` (optional). Parent to `Barcode` (1-to-1), `InventoryItem` (1-to-1), `BarcodeHistory`, `BarcodeReservation`, `SalesInvoiceItem`, `PurchaseInvoiceItem`. | `CategoryId` -> `Categories(Id)`, `SupplierId` -> `Suppliers(Id)` | Strictly isolated by `TenantId`. Global query filter. Composite index `(TenantId, Name)` filtered `[IsDeleted] = 0`. | Products and retail pricing belong to an individual merchant catalog. Identical product names in different stores must not conflict. |
| **9** | `Barcode` | POS (Barcodes) | **Tenant-Owned (A)** | **YES** (`ITenantEntity`) | 1-to-1 child of `Product`. 1-to-1 child of `BarcodeReservation`. | `ProductId` -> `Products(Id)`, `BarcodeNumber` -> `BarcodeReservations(BarcodeNumber)` | Strictly isolated by `TenantId`. Global query filter. Composite unique index `(TenantId, BarcodeNumber)`. | Stores independently generate internal barcodes (starting at `100001` per ADR-008) or scan identical manufacturer barcodes (e.g. EAN-13). Single-tenant global uniqueness on `BarcodeNumber` must be converted to composite `(TenantId, BarcodeNumber)`. |
| **10** | `BarcodeHistory` | POS (Barcodes) | **Tenant-Owned (A)** | **YES** (`ITenantEntity`) | Child of `Product` (1-to-many). References `AppUser` (ReplacedByUser). | `ProductId` -> `Products(Id)`, `ReplacedByUserId` -> `AppUsers(Id)` | Strictly isolated by `TenantId`. Global query filter. Composite index `(TenantId, ProductId)`. | Audit trail of replaced barcodes. Must be tenant-isolated to prevent exposing product barcode transition histories across tenants. |
| **11** | `BarcodeReservation` | POS (Barcodes) | **Tenant-Owned (A)** | **YES** (`ITenantEntity`) | Child of `Product`. References `AppUser` (CreatedByUser). | `ProductId` -> `Products(Id)`, `CreatedByUserId` -> `AppUsers(Id)` | Strictly isolated by `TenantId`. Primary Key / Unique constraint must become composite `(TenantId, BarcodeNumber)`. | Master registry permanently locking assigned barcode numbers against reassignment. Because each store has independent sequences starting at 100001, uniqueness must be tenant-scoped. |
| **12** | `InventoryItem` | POS (Inventory) | **Tenant-Owned (A)** | **YES** (`ITenantEntity`) | 1-to-1 child of `Product`. | `ProductId` -> `Products(Id)` | Strictly isolated by `TenantId`. Global query filter. Composite unique index `(TenantId, ProductId)`. Raw SQL queries must explicitly include `TenantId`. | Physical on-hand stock is strictly per-store merchandise. Under no circumstances may an inventory deduction or projection cross store boundaries. |
| **13** | `PurchaseInvoice` | POS (Purchases) | **Tenant-Owned (A)** | **YES** (`ITenantEntity`) | Child of `Supplier`. Parent to `PurchaseInvoiceItem` (1-to-many). References `AppUser` (CreatedBy, ReceivedBy, CancelledBy). | `SupplierId` -> `Suppliers(Id)`, `CreatedByUserId`, `ReceivedByUserId`, `CancelledByUserId` -> `AppUsers(Id)` | Strictly isolated by `TenantId`. Global query filter. Global unique index on `InvoiceNumber` (`UX_PurchaseInvoices_InvoiceNumber`) preserved per Rule 4 / Decision 05. | Commercial procurement document. Tenant ownership guarantees tenant isolation, while system-wide unique `InvoiceNumber` is preserved per explicit business rule ADR-010 / Rule 4. |
| **14** | `PurchaseInvoiceItem` | POS (Purchases) | **Tenant-Owned (A)** | **YES** (`ITenantEntity`) | Child of `PurchaseInvoice` (1-to-many). Child of `Product`. | `PurchaseInvoiceId` -> `PurchaseInvoices(Id)`, `ProductId` -> `Products(Id)` | Strictly isolated by `TenantId`. Global query filter. Composite index `(TenantId, PurchaseInvoiceId)`. | Line items representing received goods with frozen purchase costs. Denormalizing `TenantId` onto items guarantees relational foreign-key integrity and query filter defense. |
| **15** | `SalesInvoice` | POS (Sales) | **Tenant-Owned (A)** | **YES** (`ITenantEntity`) | Child of `Customer` (optional). Parent to `SalesInvoiceItem` (1-to-many) and `SalePayment` (1-to-many). References `AppUser` (Cashier, CreatedBy, CompletedBy). | `CustomerId` -> `Customers(Id)`, `CashierUserId`, `CreatedByUserId`, `CompletedByUserId` -> `AppUsers(Id)` | Strictly isolated by `TenantId`. Global query filter. Composite unique index `(TenantId, InvoiceNumber)`. | Central transaction entity for sales and draft carts. Each store generates invoice numbers independently (e.g. `INV-20261121-0001`). |
| **16** | `SalesInvoiceItem` | POS (Sales) | **Tenant-Owned (A)** | **YES** (`ITenantEntity`) | Child of `SalesInvoice` (1-to-many). Child of `Product`. | `SalesInvoiceId` -> `SalesInvoices(Id)`, `ProductId` -> `Products(Id)` | Strictly isolated by `TenantId`. Global query filter. Composite index `(TenantId, SalesInvoiceId)`. | Sold line items with frozen `UnitPurchaseCost`. Denormalized `TenantId` ensures that sales reporting and margin calculations never cross store boundaries. |
| **17** | `SalePayment` | POS (Sales) | **Tenant-Owned (A)** | **YES** (`ITenantEntity`) | Child of `SalesInvoice` (1-to-many). References `AppUser` (CollectedByUser). | `SalesInvoiceId` -> `SalesInvoices(Id)`, `CollectedByUserId` -> `AppUsers(Id)` | Strictly isolated by `TenantId`. Global query filter. Composite index `(TenantId, SalesInvoiceId)`. | Tender receipts (Cash, ElectronicWallet) settled against sales invoices. Direct `TenantId` partitioning ensures financial reconciliation is strictly tenant-scoped. |
| **18** | `Return` | POS (Returns) | **Tenant-Owned (A)** | **YES** (`ITenantEntity`) | Child of `SalesInvoice`. Parent to `ReturnItem` (1-to-many). References `AppUser` (ProcessedByUser). | `SalesInvoiceId` -> `SalesInvoices(Id)`, `ProcessedByUserId` -> `AppUsers(Id)` | Strictly isolated by `TenantId`. Global query filter. Composite unique index `(TenantId, ReturnNumber)`. | Customer return transactions and refund settlements. Sequential return numbering (`RET-20261121-0001`) is isolated per tenant. |
| **19** | `ReturnItem` | POS (Returns) | **Tenant-Owned (A)** | **YES** (`ITenantEntity`) | Child of `Return` (1-to-many). Child of `SalesInvoiceItem`. Child of `Product`. | `ReturnId` -> `Returns(Id)`, `SalesInvoiceItemId` -> `SalesInvoiceItems(Id)`, `ProductId` -> `Products(Id)` | Strictly isolated by `TenantId`. Global query filter. Composite index `(TenantId, ReturnId)`. | Restored merchandise line items. Denormalized `TenantId` guarantees stock restoral and refund lines cannot be attributed to another tenant. |

---

## 3. Discrepancy Analysis: Example Entity List vs Physical Codebase

Section 5 of the execution prompt listed theoretical examples of tenant-owned entities. A physical verification confirms:
1. **Present in Repository:** `Categories`, `Suppliers`, `Customers`, `CustomerBalanceAdjustments`, `Products`, `Barcodes`, `BarcodeHistories`, `BarcodeReservations`, `InventoryItems`, `PurchaseInvoices`, `PurchaseInvoiceItems`, `SalesInvoices`, `SalesInvoiceItems`, `SalePayments`, `Returns`, `ReturnItems`.
2. **Not in Repository (Future Phases / Excluded):**
   - *Payments (standalone general ledger):* Finzone currently models invoice payments strictly via `SalePayments` (tender receipts) and `CustomerBalanceAdjustments`. Standalone general payment entities do not exist.
   - *Expenses:* Not present in the existing POS codebase; slated for future accounting/expense modules.
   - *Store-specific Settings:* Currently modeled as singleton `SystemAuthSetting`. Dedicated `TenantSettings` entity is scheduled for Phase 07 (Store Branding & Settings).

---

## 4. Architectural Rules for Tenant-Owned Entities

1. **Mandatory Interface:** Every entity classified as Category A must implement `PosSystem.Domain.Common.ITenantEntity`.
2. **Property Definition:** `public Guid TenantId { get; set; }` with non-nullable SQL Server type `UNIQUEIDENTIFIER NOT NULL`.
3. **Immutability Enforcement:** `TenantSaveChangesInterceptor` guarantees that once persisted, `TenantId` cannot be updated or reassigned to another tenant.
4. **Denormalization Justification for Child Tables:** Line items and dependent audit records (`SalesInvoiceItems`, `PurchaseInvoiceItems`, `SalePayments`, `ReturnItems`, `BarcodeHistories`, `CustomerBalanceAdjustments`) receive an explicit `TenantId` column. This provides **Defense-in-Depth**:
   - Enables fast, index-supported queries on child tables without joining the parent header.
   - Allows EF Core Global Query Filters to evaluate directly on every table.
   - Prevents composite foreign-key anomalies.
