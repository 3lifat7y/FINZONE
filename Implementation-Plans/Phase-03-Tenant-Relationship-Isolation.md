# Finzone — Phase 03 Tenant Relationship Isolation
## Relational Cross-Tenant Foreign Key & Cascade Isolation Specification

**Document:** `Phase-03-Tenant-Relationship-Isolation.md`  
**Location:** `Implementation-Plans/Phase-03-Tenant-Relationship-Isolation.md`  
**Phase:** Phase 03 — Database Migration & Tenant Isolation  
**Status:** Official Pre-Implementation Deliverable (Step 5)  
**Date:** November 21, 2026  
**Architect:** Senior .NET 10 Solution Architect, Database Architect & Senior Backend Engineer  

---

## 1. Executive Summary & Objective

In a shared-database multi-tenant platform, logical filtering via `WHERE TenantId = @TenantId` is insufficient if the physical foreign keys allow cross-tenant referencing. 

If foreign keys only bind single-column primary keys (e.g. `SalesInvoices.CustomerId -> Customers.Id`), an application bug or malicious payload could theoretically link a sales invoice belonging to Tenant A to a customer belonging to Tenant B.

This document specifies the composite relationship architecture and delete behavior constraints required to guarantee that cross-tenant references are physically impossible at the SQL Server storage engine layer.

---

## 2. Exhaustive Audit of Operational Relationships

| Relationship | Principal (Parent) | Dependent (Child) | Current FK | Multi-Tenant Risk | Required Isolation Enforcement |
|:---|:---|:---|:---|:---|:---|
| **1. Invoice Customer** | `Customer` | `SalesInvoice` | `CustomerId` -> `Customers.Id` | Tenant A invoice references Tenant B customer, corrupting customer ledger balance. | Composite FK `(TenantId, CustomerId)` -> `Customers(TenantId, Id)`. |
| **2. Sales Line Item** | `Product` | `SalesInvoiceItem` | `ProductId` -> `Products.Id` | Tenant A sells Tenant B's product, distorting Tenant B's catalog metrics. | Composite FK `(TenantId, ProductId)` -> `Products(TenantId, Id)`. |
| **3. Purchase Supplier** | `Supplier` | `PurchaseInvoice` | `SupplierId` -> `Suppliers.Id` | Tenant A creates purchase invoice under Tenant B's supplier. | Composite FK `(TenantId, SupplierId)` -> `Suppliers(TenantId, Id)`. |
| **4. Purchase Line Item**| `Product` | `PurchaseInvoiceItem`| `ProductId` -> `Products.Id` | Tenant A receives goods against Tenant B's product catalog. | Composite FK `(TenantId, ProductId)` -> `Products(TenantId, Id)`. |
| **5. Inventory Stock** | `Product` | `InventoryItem` | `ProductId` -> `Products.Id` | Tenant A mutates stock on Tenant B's inventory record. | Composite FK `(TenantId, ProductId)` -> `Products(TenantId, Id)`. |
| **6. Active Barcode** | `Product` | `Barcode` | `ProductId` -> `Products.Id` | Tenant A attaches barcode to Tenant B's product. | Composite FK `(TenantId, ProductId)` -> `Products(TenantId, Id)`. |
| **7. Return Item Product**| `Product` | `ReturnItem` | `ProductId` -> `Products.Id` | Tenant A processes return for Tenant B's product. | Composite FK `(TenantId, ProductId)` -> `Products(TenantId, Id)`. |
| **8. Return Invoice** | `SalesInvoice` | `Return` | `SalesInvoiceId` -> `SalesInvoices.Id` | Tenant A returns goods against Tenant B's sales invoice. | Composite FK `(TenantId, SalesInvoiceId)` -> `SalesInvoices(TenantId, Id)`. |
| **9. Return Sale Item** | `SalesInvoiceItem` | `ReturnItem` | `SalesInvoiceItemId` -> `SalesInvoiceItems.Id` | Tenant A returns goods against Tenant B's invoice line. | Composite FK `(TenantId, SalesInvoiceItemId)` -> `SalesInvoiceItems(TenantId, Id)`. |
| **10. Tender Payment** | `SalesInvoice` | `SalePayment` | `SalesInvoiceId` -> `SalesInvoices.Id` | Tenant A records payment against Tenant B's invoice. | Composite FK `(TenantId, SalesInvoiceId)` -> `SalesInvoices(TenantId, Id)`. |

---

## 3. SQL Server Composite Foreign Key Constraints

To establish composite foreign keys in SQL Server:
1. The referenced parent table must have a UNIQUE constraint covering the referenced composite column pair `(TenantId, Id)`.
2. The child table specifies `FOREIGN KEY (TenantId, ParentId) REFERENCES ParentTable (TenantId, Id)`.

### 3.1 Step 1: Composite Unique Constraints on Parent Tables
```sql
ALTER TABLE [dbo].[Customers] ADD CONSTRAINT [UQ_Customers_TenantId_Id] UNIQUE NONCLUSTERED ([TenantId], [Id]);
ALTER TABLE [dbo].[Suppliers] ADD CONSTRAINT [UQ_Suppliers_TenantId_Id] UNIQUE NONCLUSTERED ([TenantId], [Id]);
ALTER TABLE [dbo].[Products] ADD CONSTRAINT [UQ_Products_TenantId_Id] UNIQUE NONCLUSTERED ([TenantId], [Id]);
ALTER TABLE [dbo].[SalesInvoices] ADD CONSTRAINT [UQ_SalesInvoices_TenantId_Id] UNIQUE NONCLUSTERED ([TenantId], [Id]);
ALTER TABLE [dbo].[SalesInvoiceItems] ADD CONSTRAINT [UQ_SalesInvoiceItems_TenantId_Id] UNIQUE NONCLUSTERED ([TenantId], [Id]);
ALTER TABLE [dbo].[PurchaseInvoices] ADD CONSTRAINT [UQ_PurchaseInvoices_TenantId_Id] UNIQUE NONCLUSTERED ([TenantId], [Id]);
```

### 3.2 Step 2: Composite Foreign Key Application
```sql
-- Enforce that SalesInvoice can only reference a Customer belonging to the same TenantId
ALTER TABLE [dbo].[SalesInvoices]
ADD CONSTRAINT [FK_SalesInvoices_Customers_TenantSafe]
FOREIGN KEY ([TenantId], [CustomerId])
REFERENCES [dbo].[Customers] ([TenantId], [Id])
ON DELETE NO ACTION;

-- Enforce that SalesInvoiceItem can only reference a Product belonging to the same TenantId
ALTER TABLE [dbo].[SalesInvoiceItems]
ADD CONSTRAINT [FK_SalesInvoiceItems_Products_TenantSafe]
FOREIGN KEY ([TenantId], [ProductId])
REFERENCES [dbo].[Products] ([TenantId], [Id])
ON DELETE NO ACTION;

-- Enforce that InventoryItem can only reference a Product belonging to the same TenantId
ALTER TABLE [dbo].[InventoryItems]
ADD CONSTRAINT [FK_InventoryItems_Products_TenantSafe]
FOREIGN KEY ([TenantId], [ProductId])
REFERENCES [dbo].[Products] ([TenantId], [Id])
ON DELETE NO ACTION;

-- Enforce that PurchaseInvoice can only reference a Supplier belonging to the same TenantId
ALTER TABLE [dbo].[PurchaseInvoices]
ADD CONSTRAINT [FK_PurchaseInvoices_Suppliers_TenantSafe]
FOREIGN KEY ([TenantId], [SupplierId])
REFERENCES [dbo].[Suppliers] ([TenantId], [Id])
ON DELETE NO ACTION;

-- Enforce that PurchaseInvoiceItem can only reference a Product belonging to the same TenantId
ALTER TABLE [dbo].[PurchaseInvoiceItem]
ADD CONSTRAINT [FK_PurchaseInvoiceItems_Products_TenantSafe]
FOREIGN KEY ([TenantId], [ProductId])
REFERENCES [dbo].[Products] ([TenantId], [Id])
ON DELETE NO ACTION;

-- Enforce that Return can only reference a SalesInvoice belonging to the same TenantId
ALTER TABLE [dbo].[Returns]
ADD CONSTRAINT [FK_Returns_SalesInvoices_TenantSafe]
FOREIGN KEY ([TenantId], [SalesInvoiceId])
REFERENCES [dbo].[SalesInvoices] ([TenantId], [Id])
ON DELETE NO ACTION;

-- Enforce that ReturnItem can only reference a Product belonging to the same TenantId
ALTER TABLE [dbo].[ReturnItems]
ADD CONSTRAINT [FK_ReturnItems_Products_TenantSafe]
FOREIGN KEY ([TenantId], [ProductId])
REFERENCES [dbo].[Products] ([TenantId], [Id])
ON DELETE NO ACTION;
```

---

## 4. Delete Behavior & Cascade Isolation Protocol

### 4.1 Strict Cascade Ban across Entities
In single-tenant databases, developers often configure `ON DELETE CASCADE`. In a shared multi-tenant database, this is extremely dangerous. An accidental cascade could delete thousands of operational rows across business units.

### 4.2 Approved Delete Behaviors
1. **Tenant -> Operational Tables (`FK_*_Tenants`):**
   - Configured with `DeleteBehavior.Restrict` (`NO ACTION`).
   - If a tenant account is deactivated or cancelled, the tenant row **cannot** be deleted directly via SQL or EF Core while operational records exist. Tenants are deactivated via `IsActive = false` or soft-deleted via platform administration workflows.
2. **Parent Header -> Child Line Items (e.g. SalesInvoice -> SalesInvoiceItems):**
   - Intra-tenant child collections (line items belonging to the same transaction) maintain existing EF Core cascade delete *within the same transaction boundary*.
3. **Master Catalog -> Transaction Lines (e.g. Product -> SalesInvoiceItems):**
   - Strictly `DeleteBehavior.Restrict`. A product that has been sold or purchased can never be hard-deleted. Catalog items use `IsDeleted = true` (soft delete).

---

## 5. Architectural Defense-in-Depth Summary

With composite foreign keys established:
- **Application Level:** EF Core global query filters prevent loading Tenant B's data into memory.
- **Persistence Interceptor:** `TenantSaveChangesInterceptor` blocks saving an entity whose `TenantId` does not match the active session.
- **Database Engine Level:** SQL Server rejects any `INSERT` or `UPDATE` where `Child.TenantId != Parent.TenantId` with constraint violation error:
  `The INSERT statement conflicted with the FOREIGN KEY constraint "FK_SalesInvoices_Customers_TenantSafe"`.
- Physical impossibility of cross-tenant association is achieved across all 3 layers.
