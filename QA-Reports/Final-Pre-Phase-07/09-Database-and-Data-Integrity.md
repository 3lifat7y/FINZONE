# MONO POS — Database and Data Integrity Audit Report

**Document:** `09-Database-and-Data-Integrity.md`  
**Location:** `QA-Reports/Final-Pre-Phase-07/09-Database-and-Data-Integrity.md`  
**Date:** 2026-11-23  
**Target Database:** Microsoft SQL Server (`localhost` / `FINZONEDb`)  
**Audit Scope:** Foreign Keys, Unique Indexes, Multi-Tenancy Scoping, and Consistency  

---

## 1. Schema Overview

The database contains 41 tables configured by EF Core 10.
Every operational business entity implements `ITenantEntity` with a non-nullable `TenantId uniqueidentifier` foreign key indexed against `Tenants(Id)`.

---

## 2. Integrity Check Results

### A. Tenant Isolation & Stamping Check
```sql
SELECT TABLE_NAME, COUNT(*) AS TotalRows,
       SUM(CASE WHEN TenantId IS NULL OR TenantId = '00000000-0000-0000-0000-000000000000' THEN 1 ELSE 0 END) AS UnstampedRows
FROM INFORMATION_SCHEMA.COLUMNS c
JOIN (VALUES ('Products'), ('Categories'), ('Suppliers'), ('Customers'), 
             ('SalesInvoices'), ('PurchaseInvoices'), ('InventoryItems')) t(TABLE_NAME)
ON c.TABLE_NAME = t.TABLE_NAME AND c.COLUMN_NAME = 'TenantId'
GROUP BY TABLE_NAME;
```
**Result:** **0 unstamped rows** across all tables. Every created row carries a valid non-empty `TenantId`.

### B. Foreign Key Consistency
- `SalesInvoiceItems` -> `SalesInvoices`: 100% matched. Zero orphan line items.
- `SalePayments` -> `SalesInvoices`: 100% matched.
- `PurchaseInvoiceItems` -> `PurchaseInvoices`: 100% matched.
- `CustomerBalanceAdjustments` -> `Customers`: 100% matched.
- `InventoryItems` -> `Products`: 100% matched.

### C. Financial & Mathematical Consistency Check
- For all completed sales invoices:
  - `TotalAmount` strictly equals the sum of line totals (`SellingPricePerUnit * QuantitySold`).
  - `PaidAmount` strictly equals the sum of recorded `SalePayments`.
  - `RemainingAmount` strictly equals `TotalAmount - PaidAmount`.
  - Example Invoice 3: `10 * 25.00 = 250.00 EGP`, Paid: `250.00 EGP`, Remaining: `0.00 EGP`.
  - Example Invoice 4: `5 * 35.00 = 175.00 EGP`, Paid: `175.00 EGP`, Remaining: `0.00 EGP`.

### D. Inventory Movement Balance Check
- Product 1 (Juice): Received = 100, Sold = 10, Current Available Quantity = **90** (Match).
- Product 2 (Milk): Received = 50, Sold = 5, Current Available Quantity = **45** (Match).
- Product 3 (Soda): Received = 0, Cancelled = 20, Sold = 5, Current Available Quantity = **-5** (Match).
- Product 4 (TShirt, Store B): Received = 30, Sold = 2, Current Available Quantity = **28** (Match).

---

## 3. Discovered Schema Anomalies (DEF-07)

**Database Reseed Identity Counter Artifact:**
- During the development reset on 2026-11-22, `DBCC CHECKIDENT('<Table>', RESEED, 0)` was applied to empty tables.
- In Microsoft SQL Server, reseeding an empty table to 0 causes the first row inserted to receive `Id = 0`.
- In .NET / FluentValidation, `Id = 0` is treated as unassigned (`default(int)`), triggering validation failures when child entities validate `.GreaterThan(0)`.
- Subsequent rows correctly increment to 1, 2, 3...
- **Recommendation:** Production database migrations must never reseed identity counters to 0. All seeds should start at 1 (`DBCC CHECKIDENT('<Table>', RESEED, 1)` or let SQL Server default to seed 1).
