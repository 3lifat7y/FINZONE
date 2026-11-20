# Finzone — Phase 02 Raw SQL Isolation Audit
## Raw SQL Inventory, Concurrency Semantics & Tenant Isolation Standard

**Document:** `Phase-02-Raw-SQL-Isolation-Audit.md`  
**Location:** `Implementation-Plans/Phase-02-Raw-SQL-Isolation-Audit.md`  
**Phase:** Phase 02 — Multi-Tenancy Core Foundation  
**Status:** Approved Technical Audit & Standards Specification  
**Date:** November 21, 2026  
**Auditor / Architect:** Senior .NET 10 Solution Architect & Database Concurrency Specialist  

---

## 1. Executive Summary

This document presents the exhaustive audit of all raw SQL statements in the Finzone codebase, evaluates their concurrency locks (`UPDLOCK`, `HOLDLOCK`), and establishes the standardized parameterized SQL syntax required for **Phase 03**.

In accordance with strict Phase 02 safety rules, **no `TenantId` predicates have been added to the executable raw SQL in Phase 02**, as the `InventoryItems` table in SQL Server does not yet contain a `TenantId` column. Adding a `TenantId` predicate in Phase 02 would cause all sales checkouts to fail at runtime with SQL Server error `Invalid column name 'TenantId'`.

---

## 2. Inventory of Raw SQL Occurrences

A solution-wide scan identified exactly **two** raw SQL execution sites in `Backend/src/`:

- **File:** `Backend/src/PosSystem.Infrastructure/Services/InventoryService.cs`
- **Method:** `DeductStockAtomicAsync(IReadOnlyList<StockDeductionItem> items, CancellationToken cancellationToken)`
- **Target Table:** `InventoryItems`
- **Execution Mechanism:** `_context.Database.ExecuteSqlInterpolatedAsync(...)` (safe against SQL injection via parameterized `FormattableString`).

---

## 3. Detailed Query Analysis & Phase 03 Migration Specifications

### 3.1 Statement 1: Direct Inventory Decrement

#### Current Implementation (Phase 01 / Phase 02):
```csharp
var rowsAffected = await _context.Database.ExecuteSqlInterpolatedAsync(
    $"UPDATE InventoryItems SET AvailableQuantity = AvailableQuantity - {agg.Quantity}, LastUpdatedUtc = {now} WHERE ProductId = {agg.ProductId}",
    cancellationToken);
```

#### Phase 03 Standardized Multi-Tenant Query:
```csharp
var rowsAffected = await _context.Database.ExecuteSqlInterpolatedAsync(
    $"UPDATE InventoryItems SET AvailableQuantity = AvailableQuantity - {agg.Quantity}, LastUpdatedUtc = {now} WHERE ProductId = {agg.ProductId} AND TenantId = {tenantId}",
    cancellationToken);
```

#### Concurrency & Business Rules:
- Supports negative inventory on completed sales (no `AvailableQuantity >= 0` restriction).
- Uses atomic database update.

---

### 3.2 Statement 2: Concurrency-Safe First-Sale Upsert

#### Current Implementation (Phase 01 / Phase 02):
```csharp
await _context.Database.ExecuteSqlInterpolatedAsync(
    $@"IF EXISTS (SELECT 1 FROM InventoryItems WITH (UPDLOCK, HOLDLOCK) WHERE ProductId = {agg.ProductId})
       BEGIN
           UPDATE InventoryItems SET AvailableQuantity = AvailableQuantity - {agg.Quantity}, LastUpdatedUtc = {now} WHERE ProductId = {agg.ProductId};
       END
       ELSE
       BEGIN
           INSERT INTO InventoryItems (ProductId, AvailableQuantity, LastUpdatedUtc) VALUES ({agg.ProductId}, {-agg.Quantity}, {now});
       END",
    cancellationToken);
```

#### Phase 03 Standardized Multi-Tenant Query:
```csharp
await _context.Database.ExecuteSqlInterpolatedAsync(
    $@"IF EXISTS (SELECT 1 FROM InventoryItems WITH (UPDLOCK, HOLDLOCK) WHERE ProductId = {agg.ProductId} AND TenantId = {tenantId})
       BEGIN
           UPDATE InventoryItems SET AvailableQuantity = AvailableQuantity - {agg.Quantity}, LastUpdatedUtc = {now} WHERE ProductId = {agg.ProductId} AND TenantId = {tenantId};
       END
       ELSE
       BEGIN
           INSERT INTO InventoryItems (TenantId, ProductId, AvailableQuantity, LastUpdatedUtc) VALUES ({tenantId}, {agg.ProductId}, {-agg.Quantity}, {now});
       END",
    cancellationToken);
```

#### Concurrency & Locking Semantics:
- `UPDLOCK`: Places an update lock on the row immediately during the `IF EXISTS` check, preventing concurrent transactions from acquiring shared or update locks on the same row.
- `HOLDLOCK`: Serializes access to the row/key-range until the encompassing transaction commits or rolls back, completely preventing race condition insertion anomalies between concurrent cashiers.

---

## 4. Architectural Rules for Raw SQL in Finzone

1. **Mandatory Parameterization:** Raw SQL queries must **never** concatenate raw strings. All parameters must be passed via `FormattableString` interpolation (`ExecuteSqlInterpolatedAsync`) or explicit `SqlParameter` objects.
2. **Explicit Tenant Predicate:** In Phase 03 and beyond, every raw `SELECT`, `UPDATE`, and `DELETE` on a tenant-scoped table must include `TenantId = @TenantId`.
3. **Never Rely on Ambient Global Filters for Raw SQL:** EF Core Global Query Filters do **not** apply to `ExecuteSqlRaw`, `ExecuteSqlInterpolated`, or `FromSqlRaw` with direct SQL text. Raw SQL must explicitly specify tenant predicates.
4. **Preserve Database Concurrency:** Concurrency locks (`UPDLOCK`, `HOLDLOCK`) must be retained across all inventory update mutations.
