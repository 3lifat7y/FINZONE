# System Defects Register & Remediation Plan

**Document Reference:** `QA-Reports/Final-Pre-Phase-07/12-Defects-and-Remediation-Plan.md`  
**Audit Date:** 2026-11-23  
**Status:** 3 DEFECTS IDENTIFIED — REMEDIATION PLAN DOCUMENTED  
**Target Phase:** Phase 07 Entry Gate

---

## 1. Executive Summary

During the extensive End-to-End User Simulation, Multi-Tenant Isolation, RBAC, and System Acceptance Audit of MONO POS SaaS, the application demonstrated zero critical security flaws, zero cross-tenant data leakage vulnerabilities, and zero authorization bypasses.

However, three non-critical defects and operational anomalies were uncovered during boundary testing and business workflow verification:
1. **DEF-06 (Severity: Medium):** Customer creation endpoint fails with `INVALID_CUSTOMER_ID` when passing an initial non-zero balance (`initialBalance > 0`).
2. **DEF-07 (Severity: Low):** Database identity counter reseed to 0 (`DBCC CHECKIDENT('<Table>', RESEED, 0)`) causes newly inserted rows to receive `Id = 0`, conflicting with FluentValidation `.GreaterThan(0)` rules.
3. **DEF-08 (Severity: Low):** Legacy frontend Playwright mock spec contains a hardcoded expired token timestamp (`2026-11-20T10:00:00Z`), causing mock session tests to fail against current date clocks.

None of these defects prevent Phase 07 commencement because reliable workarounds exist and production operations are not blocked. This document details the root causes, evidence, reproduction steps, impact, and remediation plans for each defect.

---

## 2. Defect Register

### 2.1 DEF-06: Customer Creation Fails When Initial Balance Is Non-Zero

- **Defect ID:** `DEF-06`
- **Severity:** Medium (Functional Bug / Workflow Inconvenience)
- **Component:** Backend Application Layer (`PosSystem.Application`)
- **Source File:** [Backend/src/PosSystem.Application/Features/Customers/Commands/CreateCustomer/CreateCustomerCommand.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Customers/Commands/CreateCustomer/CreateCustomerCommand.cs#L61-L80)
- **Endpoint:** `POST /api/v1/customers`
- **Discovered In:** Business Workflow Scenario BWF-06 (Customer Credit Operations)

#### Symptom & Error Output
Submitting a valid customer creation payload with `initialBalance: 150.00` returns HTTP 400 Bad Request:
```json
{
  "status": 400,
  "code": "INVALID_CUSTOMER_ID",
  "message": "Valid customer ID is required."
}
```

#### Root Cause Analysis
In [CreateCustomerCommand.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Customers/Commands/CreateCustomer/CreateCustomerCommand.cs#L61-L80):
```csharp
var customer = new Customer(trimmedName, trimmedPhone, request.InitialBalance);
_context.Customers.Add(customer);

var currentUserId = _currentUserService.UserId ?? 1;

if (request.InitialBalance != 0m)
{
    var initialAudit = new CustomerBalanceAdjustment(
        customer.Id, // <-- DEFECT: customer.Id is 0 before SaveChangesAsync()
        request.InitialBalance,
        balanceBefore: 0m,
        balanceAfter: request.InitialBalance,
        reason: "Initial customer opening balance",
        adjustedByUserId: currentUserId,
        adjustedAtUtc: DateTime.UtcNow);

    _context.CustomerBalanceAdjustments.Add(initialAudit);
}

await _context.SaveChangesAsync(cancellationToken);
```
1. In SQL Server with `IDENTITY` columns, `customer.Id` remains `0` in memory until `_context.SaveChangesAsync()` is executed.
2. The domain entity `CustomerBalanceAdjustment` has an invariant check:
   `if (customerId <= 0) throw new BusinessRuleValidationException("INVALID_CUSTOMER_ID", "Valid customer ID is required.");`
3. Because `customer.Id` is still `0`, the constructor throws `INVALID_CUSTOMER_ID` before the record is saved to the database.

#### Impact
- New customers cannot be created in a single API call with an opening balance.
- Users must create the customer with `initialBalance = 0`, then issue a separate `POST /api/v1/customers/{id}/balance-adjustment` call.

#### Remediation Plan
Two alternative fixes are recommended:
1. **Option A (Save customer first):**
   ```csharp
   await _context.SaveChangesAsync(cancellationToken);

   if (request.InitialBalance != 0m)
   {
       var initialAudit = new CustomerBalanceAdjustment(
           customer.Id,
           request.InitialBalance,
           balanceBefore: 0m,
           balanceAfter: request.InitialBalance,
           reason: "Initial customer opening balance",
           adjustedByUserId: currentUserId,
           adjustedAtUtc: DateTime.UtcNow);

       _context.CustomerBalanceAdjustments.Add(initialAudit);
       await _context.SaveChangesAsync(cancellationToken);
   }
   ```
2. **Option B (Domain Navigation Collection):**
   Add `customer.AddInitialBalanceAdjustment(request.InitialBalance, currentUserId)` which adds to `Customer.BalanceAdjustments` collection so EF Core manages the foreign key fixup automatically upon `SaveChangesAsync()`.
- **Target Release:** Phase 07 Sprint 1.

---

### 2.2 DEF-07: SQL Server `DBCC CHECKIDENT` Reseed to 0 Generates ID 0

- **Defect ID:** `DEF-07`
- **Severity:** Low (Database Seeding / Development Reset Artifact)
- **Component:** Infrastructure / Database Seeding Scripts
- **Discovered In:** Test Organization Provisioning & Schema Inspection

#### Symptom & Reproduction
When running a database reset script using `DBCC CHECKIDENT('<Table>', RESEED, 0)` on an empty table:
- In Microsoft SQL Server, the next row inserted receives `Id = 0`.
- In ASP.NET Core FluentValidation, foreign key validations (e.g., `RuleFor(x => x.CategoryId).GreaterThan(0)`) fail because `CategoryId = 0` is treated as unassigned or default.

#### Root Cause Analysis
- Unlike PostgreSQL or SQLite, Microsoft SQL Server's `RESEED, 0` behavior on an empty table assigns `0` to the very first row.
- FluentValidation and Clean Architecture domain entities treat `Id <= 0` as invalid IDs.

#### Impact
- If a seed script reseeds to 0, the first created Category or Supplier gets `Id = 0`, and attempting to create a product referencing that category fails validation.

#### Remediation Plan
1. Update all development reset scripts and migration seeders to never reseed to 0.
2. Always reseed with `DBCC CHECKIDENT('<Table>', RESEED, 1)` or let SQL Server default to identity seed 1.
3. Add a check in test harness scripts to verify minimum entity IDs are >= 1.
- **Target Release:** Immediate / Phase 07 Dev Guidelines.

---

### 2.3 DEF-08: Legacy Playwright Mock Spec Uses Hardcoded Past Timestamp

- **Defect ID:** `DEF-08`
- **Severity:** Low (Test Fixture Maintenance)
- **Component:** Frontend E2E Test Suite (`Frontend/e2e/`)
- **Source File:** [Frontend/e2e/user-management-workflow.e2e.spec.ts](file:///d:/Projects/Finzone/Frontend/e2e/user-management-workflow.e2e.spec.ts#L12)
- **Discovered In:** Automated Test Suite Regression Run

#### Symptom & Reproduction
Running `npx playwright test Frontend/e2e/user-management-workflow.e2e.spec.ts` against the live clock on or after `2026-11-21` causes session mock tests to redirect to `/login`.

#### Root Cause Analysis
In [user-management-workflow.e2e.spec.ts](file:///d:/Projects/Finzone/Frontend/e2e/user-management-workflow.e2e.spec.ts#L12):
```typescript
let currentAdminUser = {
  token: 'jwt-admin-token-mock',
  id: 1,
  userId: 1,
  fullName: 'المدير العام',
  phoneNumber: '01004799796',
  role: 'Admin',
  assignedSections: ['Dashboard', 'Sales', ...],
  expiresAtUtc: '2026-11-20T10:00:00Z' // <-- DEFECT: Hardcoded date is in the past!
};
```
The client-side `AuthStore` checks `new Date(expiresAtUtc) <= new Date()`. Since the hardcoded date is in the past, the mock user is immediately evaluated as unauthenticated.

#### Impact
- Legacy mock spec fails if run without time mocking.
- Live E2E tests (`run_e2e_simulation.js`) using live tokens were not affected and passed 100%.

#### Remediation Plan
Update `user-management-workflow.e2e.spec.ts` line 12 to use dynamic future timestamp:
```typescript
expiresAtUtc: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
```
- **Target Release:** Phase 07 Sprint 1.

---

## 3. Defect Remediation Tracking Table

| Defect ID | Title | Severity | Priority | Component | Remediation Effort | Target Phase |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **DEF-06** | Customer creation initial balance adjustment fails with ID 0 | Medium | High | Backend / Customers | 1 hour | Phase 07 Sprint 1 |
| **DEF-07** | DBCC CHECKIDENT reseed to 0 produces ID 0 | Low | Medium | DB Seeding Scripts | 30 minutes | Phase 07 Setup |
| **DEF-08** | Legacy E2E mock token expired on 2026-11-20 | Low | Low | Frontend E2E Fixtures | 15 minutes | Phase 07 Sprint 1 |

---

## 4. Acceptance Conclusion

None of the three identified defects pose a security, tenant-isolation, data corruption, or architectural risk. All core multi-tenant POS features are operating reliably. The remediation plan is clear, low-risk, and scheduled for early Phase 07 sprints.
