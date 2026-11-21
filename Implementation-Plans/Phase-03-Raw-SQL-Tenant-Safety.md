# Finzone — Phase 03 Raw SQL Tenant Safety
## Solution-Wide Raw SQL & Direct ADO.NET Multi-Tenancy Audit

**Document:** `Phase-03-Raw-SQL-Tenant-Safety.md`  
**Location:** `Implementation-Plans/Phase-03-Raw-SQL-Tenant-Safety.md`  
**Phase:** Phase 03 — Database Migration & Tenant Isolation  
**Status:** Official Pre-Implementation Deliverable (Step 6)  
**Date:** November 21, 2026  
**Architect:** Senior .NET 10 Solution Architect, Database Architect & Senior Backend Engineer  

---

## 1. Executive Summary

EF Core Global Query Filters automatically inject `WHERE TenantId = @TenantId` predicates into LINQ queries translated by the EF Core query pipeline. However, **Global Query Filters do NOT apply to raw SQL execution APIs**:
- `ExecuteSqlRaw` / `ExecuteSqlRawAsync`
- `ExecuteSqlInterpolated` / `ExecuteSqlInterpolatedAsync`
- Direct ADO.NET commands (`DbCommand.ExecuteScalarAsync`, `ExecuteNonQueryAsync`, `ExecuteReaderAsync`)

Any direct database statement that omits an explicit tenant predicate represents an immediate, critical cross-tenant data leakage or corruption vulnerability.

This document presents the complete audit of all direct database operations across the Finzone repository, analyzes their execution context, and defines the standardized multi-tenant queries required for Phase 03 implementation.

---

## 2. Solution-Wide Direct Database Operations Inventory

An exhaustive static code analysis was conducted across `Backend/src/`:

| # | Service / Location | Method | API Used | Target Entity / Table | Tenant-Scoped? | Concurrency Locks |
|:---:|:---|:---|:---|:---|:---:|:---:|
| **1** | `PosSystem.Infrastructure/Services/InventoryService.cs` (Line 38) | `DeductStockAtomicAsync` | `ExecuteSqlInterpolatedAsync` | `InventoryItems` | **YES** | Atomic math decrement |
| **2** | `PosSystem.Infrastructure/Services/InventoryService.cs` (Line 60) | `DeductStockAtomicAsync` | `ExecuteSqlInterpolatedAsync` | `InventoryItems` | **YES** | `UPDLOCK, HOLDLOCK` |
| **3** | `PosSystem.Infrastructure/Services/BarcodeSequenceGenerator.cs` (Line 38) | `GetNextBarcodeNumberAsync` | `DbCommand.ExecuteScalarAsync` | `BarcodeSequence` (SQL Sequence) | **YES** | Atomic sequence value |
| **4** | `PosSystem.Infrastructure/Services/SalesInvoiceNumberGenerator.cs` (Line 45) | `GenerateInvoiceNumberAsync` | `DbCommand.ExecuteScalarAsync` | `SalesInvoiceSequence` (SQL Sequence) | **YES** | Atomic sequence value |
| **5** | `PosSystem.Infrastructure/Services/ReturnInvoiceNumberGenerator.cs` (Line 45) | `GenerateReturnNumberAsync` | `DbCommand.ExecuteScalarAsync` | `ReturnInvoiceSequence` (SQL Sequence) | **YES** | Atomic sequence value |

Zero third-party bulk extensions (e.g. `EFCore.BulkExtensions`, `Z.EntityFramework.Extensions`) exist in the repository.
Zero stored procedures exist in the database.
Zero unparameterized string concatenations (`ExecuteSqlRaw("... " + var)`) exist in the solution.

---

## 3. Query-by-Query Multi-Tenant Migration Specifications

### 3.1 Operation 1: Direct Inventory Decrement (`InventoryService.cs`)

#### Existing Implementation (Single-Tenant):
```csharp
var rowsAffected = await _context.Database.ExecuteSqlInterpolatedAsync(
    $"UPDATE InventoryItems SET AvailableQuantity = AvailableQuantity - {agg.Quantity}, LastUpdatedUtc = {now} WHERE ProductId = {agg.ProductId}",
    cancellationToken);
```

#### Multi-Tenant Security Risk:
If two tenants sell a product with the same internal `ProductId` (e.g. in separate tenant testing or multi-tenant catalog), omitting `TenantId` would decrement inventory belonging to Tenant B!

#### Approved Phase 03 Parameterized Implementation:
```csharp
var tenantId = _tenantContext.TenantId ?? throw new InvalidOperationException("Tenant context unresolved.");

var rowsAffected = await _context.Database.ExecuteSqlInterpolatedAsync(
    $"UPDATE InventoryItems SET AvailableQuantity = AvailableQuantity - {agg.Quantity}, LastUpdatedUtc = {now} WHERE ProductId = {agg.ProductId} AND TenantId = {tenantId}",
    cancellationToken);
```
- **Parameterization:** Passed via `FormattableString`, translating to `UPDATE InventoryItems ... WHERE ProductId = @p0 AND TenantId = @p1`. SQL injection is physically impossible.
- **Negative Inventory Preservation:** Retains support for negative stock sales (ADR-009).

---

### 3.2 Operation 2: First-Sale Stock Upsert with Concurrency Locks (`InventoryService.cs`)

#### Existing Implementation (Single-Tenant):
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

#### Approved Phase 03 Parameterized Implementation:
```csharp
var tenantId = _tenantContext.TenantId ?? throw new InvalidOperationException("Tenant context unresolved.");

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
- **`UPDLOCK`:** Places an update lock on the exact tenant key range immediately during check.
- **`HOLDLOCK`:** Serializes access until the enclosing transaction completes, preventing insertion race conditions across concurrent checkouts in the same store.
- **Complete Tenant Isolation:** Both the `IF EXISTS`, the `UPDATE`, and the `INSERT` branch are strictly pinned to `TenantId`.

---

### 3.3 Operations 3, 4, 5: Sequence Generators Transition to Atomic Counter Tables

In a multi-tenant shared database, SQL Server `SEQUENCE` objects (`SELECT NEXT VALUE FOR SequenceName`) are database-global. Using a single sequence would mean Tenant A gets invoice #1, Tenant B gets invoice #2, Tenant A gets invoice #3, leaking business volume between competing merchants and violating tenant independence.

#### Phase 03 Replacement Specification:
Transition to atomic row-level counter tables (`TenantInvoiceCounters`, `TenantBarcodeCounters`):

```sql
-- Atomic sequence allocation with UPDLOCK, ROWLOCK
UPDATE TenantInvoiceCounters WITH (UPDLOCK, ROWLOCK)
SET LastInvoiceNumber = LastInvoiceNumber + 1
OUTPUT INSERTED.LastInvoiceNumber
WHERE TenantId = @TenantId;
```

#### C# Service Implementation Pattern:
```csharp
public async Task<string> GenerateInvoiceNumberAsync(CancellationToken cancellationToken = default)
{
    var tenantId = _tenantContext.TenantId ?? throw new InvalidOperationException("Tenant context unresolved.");
    var cairoZone = GetSimpleReceiptQueryHandler.GetCairoTimeZone();
    var cairoNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, cairoZone);
    var datePrefix = cairoNow.ToString("yyyyMMdd");

    var sql = @"
        UPDATE TenantInvoiceCounters WITH (UPDLOCK, ROWLOCK)
        SET LastInvoiceNumber = LastInvoiceNumber + 1
        OUTPUT INSERTED.LastInvoiceNumber
        WHERE TenantId = @p0;";

    // Parameterized scalar query execution
    var result = await _context.Database.SqlQueryRaw<long>(sql, tenantId).FirstOrDefaultAsync(cancellationToken);
    
    return $"INV-{datePrefix}-{result:D4}";
}
```

---

## 4. Architectural Rules for Future Raw SQL

1. **Rule 1 (Zero String Concatenation):** String concatenation in SQL statements is permanently banned. Only `ExecuteSqlInterpolated[Async]` or `SqlQueryRaw` with explicit parameters is allowed.
2. **Rule 2 (Mandatory Tenant Predicate):** Every SQL query touching a Category A table must explicitly parameterize `TenantId = @TenantId`.
3. **Rule 3 (Fail-Closed Context Guard):** Before executing any raw query, the service must verify `_tenantContext.IsResolved && _tenantContext.TenantId.HasValue`. If unresolved, it must immediately throw `InvalidOperationException`.
