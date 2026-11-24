# MONO POS — Sales Visibility Scope Simulation Test Results

**Document:** `06-Sales-Visibility-Scope-Tests.md`  
**Location:** `QA-Reports/Final-Pre-Phase-07/06-Sales-Visibility-Scope-Tests.md`  
**Date:** 2026-11-23  
**Audit Scope:** Verification of `OwnSalesOnly` vs `AllSales` Scopes  

---

## 1. Executive Summary

MONO POS supports per-membership sales visibility scoping (`TenantMembership.SalesVisibilityScope`).
This feature was tested end-to-end between two cashiers operating in Store A:
- **Cashier A1 (`01090000003`, UserId: 14):** Assigned `SalesVisibilityScope.OwnSalesOnly`.
- **Cashier A2 (`01090000004`, UserId: 15):** Assigned `SalesVisibilityScope.AllSales`.

---

## 2. Invoices Attributed to Cashiers in Store A

Three completed sales invoices exist in Store A for date `2026-11-23`:
1. **Invoice 3 (`INV-20261123-100002`):** Total = 250 EGP. Created and completed by **Cashier A1** (UserId: 14).
2. **Invoice 4 (`INV-20261123-100003`):** Total = 175 EGP. Created and completed by **Cashier A2** (UserId: 15).
3. **Invoice 5 (`INV-20261123-100004`):** Total = 60 EGP. Created and completed by **Cashier A1** (UserId: 14).

---

## 3. Comparative Scope Matrix

| Test Metric / Action | Cashier A1 (`OwnSalesOnly`) | Cashier A2 (`AllSales`) | Security Evaluation |
| :--- | :--- | :--- | :--- |
| **Sales Invoices List (`GET /api/v1/sales`)** | Returned **2 invoices** (`INV-20261123-100004`, `INV-20261123-100002`) | Returned **3 invoices** (`INV-20261123-100004`, `INV-20261123-100003`, `INV-20261123-100002`) | **PASS** — Invoice 4 (created by Cashier A2) was strictly filtered out for Cashier A1. |
| **Period Total Amount** | **310.00 EGP** (250 + 60) | **485.00 EGP** (250 + 175 + 60) | **PASS** — Aggregate totals strictly match visible invoices. |
| **Sales Analytics Report (`GET /api/v1/sales/report`)** | Total Sales = **310.00 EGP** | Total Sales = **485.00 EGP** | **PASS** — Financial summaries respect visibility scope. |
| **Access Own Invoice Details (`GET /api/v1/sales/3/details`)** | **HTTP 200 OK** (Full details returned) | **HTTP 200 OK** (Full details returned) | **PASS** |
| **Access Other Cashier's Invoice Details (`GET /api/v1/sales/4/details`)** | **HTTP 404 Not Found** (IDOR Attempt Blocked) | **HTTP 200 OK** (Permitted by AllSales scope) | **PASS** — Cashier A1 was denied access to Cashier A2's invoice with zero data leakage. |
| **Search by Invoice Number** | Searching for `INV-20261123-100003` returns **0 results** for Cashier A1 | Searching for `INV-20261123-100003` returns **1 result** for Cashier A2 | **PASS** |

---

## 4. Technical Architecture Verification

Source of truth: [SalesVisibilityService.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Services/SalesVisibilityService.cs#L91-L115)

```csharp
public async Task<IQueryable<SalesInvoice>> ApplySalesFilterAsync(IQueryable<SalesInvoice> query, CancellationToken cancellationToken = default)
{
    var scope = await GetEffectiveScopeAsync(cancellationToken);
    if (scope == SalesVisibilityScope.AllSales)
    {
        return query;
    }

    var currentUserId = _currentUserService.UserId ?? 0;
    return query.Where(i => i.CashierUserId == currentUserId || i.CreatedByUserId == currentUserId || i.CompletedByUserId == currentUserId);
}
```

The filter is applied at the query level before execution, guaranteeing that:
1. Unauthorized invoice rows are never loaded into memory.
2. Direct ID lookups throw `EntityNotFoundException` (HTTP 404), rendering IDOR attacks impossible.
3. Aggregations (sums, counts, profit calculations) automatically compute over the filtered dataset.
