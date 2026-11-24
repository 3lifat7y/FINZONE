# MONO POS — Role-Based Access Control (RBAC) & Section Matrix Test Results

**Document:** `03-RBAC-Permission-Matrix.md`  
**Location:** `QA-Reports/Final-Pre-Phase-07/03-RBAC-Permission-Matrix.md`  
**Date:** 2026-11-23  
**Audit Scope:** Verification of Coarse-Grained & Fine-Grained Authorization Policies  

---

## 1. Executive Summary

Every role in MONO POS was verified against the application's endpoints and navigation guards. 
Tests verified that authorization is strictly enforced by the **backend** (ASP.NET Core policy handlers) and is not merely reliant on hiding frontend buttons or links.

---

## 2. RBAC Policy Enforcement Matrix

| Test ID | User / Role | Operation / Endpoint Tested | Policy Tested | Expected Result | Actual Result | Status | Technical Evidence |
| :---: | :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **RBAC-01** | Cashier A1 (`Cashier`) | Query Physical Inventory (`GET /api/v1/inventory`) | `Section.Inventory` | **403 Forbidden** | **HTTP 403 Forbidden** | **PASS** | Backend rejected Cashier A1 because token claim lacked `Section.Inventory`. |
| **RBAC-02** | Clerk A (`StockClerk`) | Query Physical Inventory (`GET /api/v1/inventory`) | `Section.Inventory` | **200 OK** | **HTTP 200 OK** | **PASS** | Permitted; returned Store A inventory items. |
| **RBAC-03** | Clerk A (`StockClerk`) | Cancel Received Purchase Invoice (`POST /api/v1/purchases/1/cancel`) | `Purchases.CancelReceived` | **403 Forbidden** | **HTTP 403 Forbidden** | **PASS** | Policy `Purchases.CancelReceived` requires `TenantOwner` or `Admin`. Clerk A blocked. |
| **RBAC-04** | Owner A (`TenantOwner`) | Cancel Received Purchase Invoice (`POST /api/v1/purchases/3/cancel`) | `Purchases.CancelReceived` | **200 OK** | **HTTP 200 OK** | **PASS** | Permitted for TenantOwner; invoice cancelled and inventory reversed to 0. |
| **RBAC-05** | Cashier A1 (`Cashier`) | Manage Users (`GET /api/v1/users`) | `Users.Manage` | **403 Forbidden** | **HTTP 403 Forbidden** | **PASS** | Policy `Users.Manage` requires `TenantOwner` or `Admin`. Cashier A1 blocked. |
| **RBAC-06** | Cashier A1 (`Cashier`) | Create User (`POST /api/v1/users`) | `Users.Manage` | **403 Forbidden** | **HTTP 403 Forbidden** | **PASS** | Cashier A1 cannot create accounts. |
| **RBAC-07** | Owner A (`TenantOwner`) | Create User (`POST /api/v1/users`) | `Users.Manage` | **201 Created** | **HTTP 201 Created** | **PASS** | Permitted; created Manager A, Cashier A1, Cashier A2, Clerk A. |
| **RBAC-08** | Cashier A1 (`Cashier`) | Access Settings (`GET /api/v1/settings`) | `Section.Settings` | **403 Forbidden** | **HTTP 403 Forbidden** | **PASS** | Cashier A1 lacks `Section.Settings`. |
| **RBAC-09** | Cashier A1 (`Cashier`) | Direct Browser URL to `/settings/users` | Frontend `adminGuard` | Redirect to Login/Pos | **Redirected to `/login`** | **PASS** | Playwright test `UI-14`: Route guard intercepted unauthorized URL access. |
| **RBAC-10** | Cashier A1 (`Cashier`) | Access POS Register (`GET /api/v1/pos/drafts`) | `Section.Sales` | **200 OK** | **HTTP 200 OK** | **PASS** | Cashier A1 has `Section.Sales`. |
| **RBAC-11** | Clerk A (`StockClerk`) | Access POS Register (`GET /api/v1/pos/drafts`) | `Section.Sales` | **403 Forbidden** | **HTTP 403 Forbidden** | **PASS** | Clerk A lacks `Section.Sales`. Blocked from cashier register. |
| **RBAC-12** | Owner A (`TenantOwner`) | Access Platform Plans (`GET /api/v1/platformplans`) | `Platform.AdminOnly` | **403 Forbidden** | **HTTP 403 Forbidden** | **PASS** | TenantOwner cannot access platform super-admin endpoints. |
| **RBAC-13** | Platform Admin (User 1) | Access Platform Plans (`GET /api/v1/platformplans`) | `Platform.AdminOnly` | **200 OK** | **HTTP 200 OK** | **PASS** | Platform Admin permitted. |

---

## 3. Section Reciprocal Policy Verification

Code verification of [DependencyInjection.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/DependencyInjection.cs#L248-L251):
```csharp
context.User.HasClaim(c => c.Type == "section" && (c.Value == section ||
    (section == Sections.Purchases && c.Value == Sections.Suppliers) ||
    (section == Sections.Suppliers && c.Value == Sections.Purchases)))
```
Users possessing `Purchases` section claim are automatically authorized for `Suppliers` lookup, and vice-versa, guaranteeing that procurement operators can register vendors without permission fragmentation.

---

## 4. Conclusion
RBAC is strictly enforced at both backend filter levels and frontend route guards. There is zero evidence of client-side-only authorization or role escalation.
