# Finzone — Phase 03 Database Schema Changes
## Physical SQL Server Multi-Tenant Schema & Index Specification

**Document:** `Phase-03-Database-Schema-Changes.md`  
**Location:** `Implementation-Plans/Phase-03-Database-Schema-Changes.md`  
**Phase:** Phase 03 — Database Migration & Tenant Isolation  
**Status:** Official Pre-Implementation Deliverable (Step 3)  
**Date:** November 21, 2026  
**Architect:** Senior .NET 10 Solution Architect, Database Architect & Senior Backend Engineer  

---

## 1. Executive Summary

This specification defines the physical database schema modifications required to transition Finzone from a single-store SQL Server schema to a **Shared Database + Shared Schema** multi-tenant architecture partitioned by `TenantId`.

### Key Design Pillars:
1. **Core Tenancy Infrastructure:** Introduction of the `Tenants` root table.
2. **Atomic Counter Tables:** Introduction of `TenantInvoiceCounters` and `TenantBarcodeCounters` replacing global SQL Server sequences.
3. **Partitioning Column:** Addition of non-nullable `TenantId UNIQUEIDENTIFIER NOT NULL` to all 16 tenant-owned operational tables.
4. **Foreign Key Protection:** Foreign keys from all 16 tenant tables to `Tenants(Id)` configured with `ON DELETE RESTRICT` (preventing catastrophic cascade wipeout).
5. **Composite Unique Indexes:** Transformation of single-tenant unique indexes into composite `(TenantId, BusinessKey)` indexes.
6. **Rule 4 Retention:** Explicit preservation of system-wide global uniqueness on `PurchaseInvoices.InvoiceNumber`.

---

## 2. New Infrastructure Tables (DDL Specifications)

### 2.1 `Tenants` (Root Multi-Tenancy Table)
```sql
CREATE TABLE [dbo].[Tenants] (
    [Id] UNIQUEIDENTIFIER NOT NULL,
    [Name] NVARCHAR(200) NOT NULL,
    [Slug] NVARCHAR(100) NOT NULL,
    [IsActive] BIT NOT NULL CONSTRAINT [DF_Tenants_IsActive] DEFAULT (1),
    [CreatedAtUtc] DATETIME2 NOT NULL CONSTRAINT [DF_Tenants_CreatedAtUtc] DEFAULT (GETUTCDATE()),
    CONSTRAINT [PK_Tenants] PRIMARY KEY CLUSTERED ([Id] ASC)
);

CREATE UNIQUE NONCLUSTERED INDEX [IX_Tenants_Slug]
ON [dbo].[Tenants]([Slug] ASC);
```

### 2.2 `TenantInvoiceCounters` (Tenant-Scoped Sequential Numbering)
Replaces the global `SalesInvoiceSequence` and `ReturnInvoiceSequence` to guarantee independent sequences starting at `1` (or `100000`) per merchant:
```sql
CREATE TABLE [dbo].[TenantInvoiceCounters] (
    [TenantId] UNIQUEIDENTIFIER NOT NULL,
    [LastInvoiceNumber] BIGINT NOT NULL CONSTRAINT [DF_TenantInvoiceCounters_LastInvoiceNumber] DEFAULT (100000),
    [LastReturnNumber] BIGINT NOT NULL CONSTRAINT [DF_TenantInvoiceCounters_LastReturnNumber] DEFAULT (100000),
    [RowVersion] ROWVERSION NOT NULL,
    CONSTRAINT [PK_TenantInvoiceCounters] PRIMARY KEY CLUSTERED ([TenantId] ASC),
    CONSTRAINT [FK_TenantInvoiceCounters_Tenants_TenantId] FOREIGN KEY ([TenantId]) 
        REFERENCES [dbo].[Tenants] ([Id]) ON DELETE CASCADE
);
```

### 2.3 `TenantBarcodeCounters` (Tenant-Scoped Barcode Sequence)
Replaces the single-tenant `BarcodeSequence` (ADR-008), ensuring each tenant maintains independent internal barcode sequences starting at `100001`:
```sql
CREATE TABLE [dbo].[TenantBarcodeCounters] (
    [TenantId] UNIQUEIDENTIFIER NOT NULL,
    [LastSequenceNumber] BIGINT NOT NULL CONSTRAINT [DF_TenantBarcodeCounters_LastSequenceNumber] DEFAULT (100000),
    [RowVersion] ROWVERSION NOT NULL,
    CONSTRAINT [PK_TenantBarcodeCounters] PRIMARY KEY CLUSTERED ([TenantId] ASC),
    CONSTRAINT [FK_TenantBarcodeCounters_Tenants_TenantId] FOREIGN KEY ([TenantId]) 
        REFERENCES [dbo].[Tenants] ([Id]) ON DELETE CASCADE
);
```

---

## 3. Physical Alterations to Existing Tenant-Owned Tables

Every tenant-owned table is altered to add `TenantId` and establish an indexed foreign key to `Tenants(Id)`.

### 3.1 DDL Template for Tenant Column & Foreign Key Addition
For each table `[T]` in (`Categories`, `Suppliers`, `Customers`, `CustomerBalanceAdjustments`, `Products`, `Barcodes`, `BarcodeHistories`, `BarcodeReservations`, `InventoryItems`, `PurchaseInvoices`, `PurchaseInvoiceItems`, `SalesInvoices`, `SalesInvoiceItems`, `SalePayments`, `Returns`, `ReturnItems`):

```sql
-- 1. Add non-nullable column
ALTER TABLE [dbo].[T]
ADD [TenantId] UNIQUEIDENTIFIER NOT NULL;

-- 2. Add foreign key to Tenants table with DeleteBehavior.Restrict
ALTER TABLE [dbo].[T]
ADD CONSTRAINT [FK_T_Tenants_TenantId] FOREIGN KEY ([TenantId])
REFERENCES [dbo].[Tenants] ([Id]) ON DELETE NO ACTION;

-- 3. Add supporting index on TenantId for high-speed tenant partitioning
CREATE NONCLUSTERED INDEX [IX_T_TenantId]
ON [dbo].[T]([TenantId] ASC);
```

---

## 4. Index Transformations: Global Unique -> Composite Tenant Unique

To support multi-tenancy, single-tenant uniqueness constraints that would falsely trigger cross-tenant collisions must be replaced with composite indexes.

| Table | Existing Index / Constraint | Transformation Action | Multi-Tenant Composite Index Specification | Business Rationale |
|:---|:---|:---|:---|:---|
| `Categories` | `IX_Categories_Name` UNIQUE WHERE `[IsDeleted] = 0` | DROP & RECREATE | `CREATE UNIQUE INDEX [IX_Categories_TenantId_Name] ON Categories(TenantId, Name) WHERE [IsDeleted] = 0;` | Allows multiple stores to name categories "Perfumes", "Oils", or "Cosmetics" without collision. |
| `Suppliers` | `IX_Suppliers_Name` (Non-unique) | RECREATE | `CREATE INDEX [IX_Suppliers_TenantId_Name] ON Suppliers(TenantId, Name);` | Accelerates tenant-filtered supplier lookups by name. |
| `Customers` | `IX_Customers_PhoneNumber` (Non-unique) | RECREATE | `CREATE UNIQUE INDEX [IX_Customers_TenantId_PhoneNumber] ON Customers(TenantId, PhoneNumber) WHERE [IsDeleted] = 0 AND [PhoneNumber] IS NOT NULL;` | Allows different stores to independently register customers who share the same phone number. |
| `Products` | `IX_Products_Name` (Non-unique) | RECREATE | `CREATE INDEX [IX_Products_TenantId_Name] ON Products(TenantId, Name) WHERE [IsDeleted] = 0;` | Optimizes product search and barcode auto-complete within a store. |
| `Barcodes` | `IX_Barcodes_BarcodeNumber` UNIQUE | DROP & RECREATE | `CREATE UNIQUE INDEX [IX_Barcodes_TenantId_BarcodeNumber] ON Barcodes(TenantId, BarcodeNumber);` | Allows each store to independently issue internal barcodes starting at 100001, or scan identical manufacturer items. |
| `Barcodes` | `IX_Barcodes_ProductId` UNIQUE | DROP & RECREATE | `CREATE UNIQUE INDEX [IX_Barcodes_TenantId_ProductId] ON Barcodes(TenantId, ProductId);` | Enforces 1-to-1 relationship between product and active barcode within the tenant boundary. |
| `BarcodeReservations` | `PK_BarcodeReservations` on `(BarcodeNumber)` | DROP PK & RECREATE | `ALTER TABLE BarcodeReservations ADD CONSTRAINT [PK_BarcodeReservations] PRIMARY KEY CLUSTERED (TenantId, BarcodeNumber);` | Converts the single-column PK to a composite PK so independent stores can reserve identical numerical sequences. |
| `InventoryItems` | `IX_InventoryItems_ProductId` UNIQUE | DROP & RECREATE | `CREATE UNIQUE INDEX [IX_InventoryItems_TenantId_ProductId] ON InventoryItems(TenantId, ProductId);` | Enforces 1-to-1 relationship between product and on-hand stock within each store. |
| `SalesInvoices` | `IX_SalesInvoices_InvoiceNumber` UNIQUE | DROP & RECREATE | `CREATE UNIQUE INDEX [IX_SalesInvoices_TenantId_InvoiceNumber] ON SalesInvoices(TenantId, InvoiceNumber);` | Allows each store to start sales numbering from `INV-YYYYMMDD-0001` without colliding with other stores. |
| `Returns` | `IX_Returns_ReturnNumber` UNIQUE | DROP & RECREATE | `CREATE UNIQUE INDEX [IX_Returns_TenantId_ReturnNumber] ON Returns(TenantId, ReturnNumber);` | Allows each store to start return numbering from `RET-YYYYMMDD-0001` without cross-store collisions. |
| `PurchaseInvoices` | `UX_PurchaseInvoices_InvoiceNumber` UNIQUE | **PRESERVE GLOBAL** | **PRESERVED AS GLOBAL UNIQUE INDEX:** `CREATE UNIQUE INDEX [UX_PurchaseInvoices_InvoiceNumber] ON PurchaseInvoices(InvoiceNumber);` | **Explicit Mandate (Rule 4 / Decision 05):** Vendor purchase invoice numbers remain globally unique across the entire SaaS platform. |

---

## 5. Composite Foreign Key Isolation Architecture

To enforce isolation at the relational storage engine level, composite foreign keys guarantee that child entities cannot reference parent entities belonging to a different tenant.

### 5.1 Composite Keys Required on Parent Tables:
To support composite foreign keys in SQL Server, each parent table must define a composite UNIQUE constraint:
1. `Customers`: Composite UNIQUE on `(TenantId, Id)`.
2. `Products`: Composite UNIQUE on `(TenantId, Id)`.
3. `PurchaseInvoices`: Composite UNIQUE on `(TenantId, Id)`.
4. `SalesInvoices`: Composite UNIQUE on `(TenantId, Id)`.
5. `Returns`: Composite UNIQUE on `(TenantId, Id)`.

### 5.2 Composite Foreign Key Definitions:
```sql
-- 1. SalesInvoice -> Customer (Tenant-safe customer assignment)
ALTER TABLE [dbo].[SalesInvoices]
ADD CONSTRAINT [FK_SalesInvoices_Customers_Composite] FOREIGN KEY ([TenantId], [CustomerId])
REFERENCES [dbo].[Customers] ([TenantId], [Id]) ON DELETE NO ACTION;

-- 2. SalesInvoiceItems -> Product (Tenant-safe sold product)
ALTER TABLE [dbo].[SalesInvoiceItems]
ADD CONSTRAINT [FK_SalesInvoiceItems_Products_Composite] FOREIGN KEY ([TenantId], [ProductId])
REFERENCES [dbo].[Products] ([TenantId], [Id]) ON DELETE NO ACTION;

-- 3. InventoryItems -> Product (Tenant-safe inventory tracking)
ALTER TABLE [dbo].[InventoryItems]
ADD CONSTRAINT [FK_InventoryItems_Products_Composite] FOREIGN KEY ([TenantId], [ProductId])
REFERENCES [dbo].[Products] ([TenantId], [Id]) ON DELETE NO ACTION;

-- 4. PurchaseInvoiceItems -> Product (Tenant-safe purchase line)
ALTER TABLE [dbo].[PurchaseInvoiceItems]
ADD CONSTRAINT [FK_PurchaseInvoiceItems_Products_Composite] FOREIGN KEY ([TenantId], [ProductId])
REFERENCES [dbo].[Products] ([TenantId], [Id]) ON DELETE NO ACTION;

-- 5. ReturnItems -> Product (Tenant-safe return line)
ALTER TABLE [dbo].[ReturnItems]
ADD CONSTRAINT [FK_ReturnItems_Products_Composite] FOREIGN KEY ([TenantId], [ProductId])
REFERENCES [dbo].[Products] ([TenantId], [Id]) ON DELETE NO ACTION;
```

---

## 6. Sequence Generator Retirement Plan

The single-tenant SQL Server database sequences:
- `BarcodeSequence`
- `SalesInvoiceSequence`
- `ReturnInvoiceSequence`

will be retired in favor of the atomic row-level counter tables (`TenantInvoiceCounters`, `TenantBarcodeCounters`). The sequences may remain in the schema for backward compatibility until all legacy tests are verified, or dropped once the new atomic services are active.
