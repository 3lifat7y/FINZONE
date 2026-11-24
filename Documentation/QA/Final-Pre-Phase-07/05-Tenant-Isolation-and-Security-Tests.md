# MONO POS — Multi-Tenant Isolation & Cross-Store Attack Simulation

**Document:** `05-Tenant-Isolation-and-Security-Tests.md`  
**Location:** `QA-Reports/Final-Pre-Phase-07/05-Tenant-Isolation-and-Security-Tests.md`  
**Date:** 2026-11-23  
**Audit Scope:** Cross-Store Data Leakage, IDOR, Header Tampering, and Isolation Verification  

---

## 1. Executive Summary

A comprehensive multi-vector penetration simulation was executed across two isolated stores:
- **Store A (`E2E_TEST_2026_STORE_A`):** `641e1a3b-cf1b-4d48-846c-e2fc85ba08cd`
- **Store B (`E2E_TEST_2026_STORE_B`):** `913d3492-565d-4faa-847c-92950c7d4d27`

All requests were authenticated using genuine JWT tokens issued to operators of Store A or Store B.

---

## 2. Cross-Tenant Attack Scenarios & Results

| Attack ID | Attack Scenario | Endpoint & Payload | Expected Result | Actual Result | Status | Security Mechanism |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- |
| **ATK-01** | Store A user reads Store B's Product 4 | `GET /api/v1/products/4` | **404 Not Found** | **HTTP 404** | **PASS** | EF Core Global Query Filter on `Product` |
| **ATK-02** | Store A user updates Store B's Product 4 | `PUT /api/v1/products/4` | **404 Not Found** | **HTTP 404** | **PASS** | `TenantSaveChangesInterceptor` & query filter |
| **ATK-03** | Store A user deletes Store B's Product 4 | `DELETE /api/v1/products/4` | **404 Not Found** | **HTTP 404** | **PASS** | Query filter prevents locating cross-tenant entity |
| **ATK-04** | Store A user reads Store B's Customer 2 | `GET /api/v1/customers/2` | **404 Not Found** | **HTTP 404** | **PASS** | Global Query Filter on `Customer` |
| **ATK-05** | Store A user adjusts Store B's Customer 2 Balance | `POST /api/v1/customers/2/balance-adjustment` | **404 Not Found** | **HTTP 404** | **PASS** | Global Query Filter on `Customer` |
| **ATK-06** | Store A user reads Store B's Supplier 2 | `GET /api/v1/suppliers/2` | **404 Not Found** | **HTTP 404** | **PASS** | Global Query Filter on `Supplier` |
| **ATK-07** | Store A user reads Store B's Category 2 | `GET /api/v1/categories/2` | **404 Not Found** | **HTTP 404** | **PASS** | Global Query Filter on `Category` |
| **ATK-08** | Store A user reads Store B's Sales Invoice 6 Details | `GET /api/v1/sales/6/details` | **404 Not Found** | **HTTP 404** | **PASS** | Query Filter on `SalesInvoice` |
| **ATK-09** | Store A user prints Store B's Sales Receipt 6 | `GET /api/v1/pos/invoices/6/receipt` | **404 Not Found** | **HTTP 404** | **PASS** | Query Filter on `SalesInvoice` |
| **ATK-10** | Store A user reads Store B's Purchase Invoice 3 | `GET /api/v1/purchases/3` | **404 Not Found** | **HTTP 404** | **PASS** | Query Filter on `PurchaseInvoice` |
| **ATK-11** | Store A user cancels Store B's Purchase Invoice 3 | `POST /api/v1/purchases/3/cancel` | **404 Not Found** | **HTTP 404** | **PASS** | Query Filter on `PurchaseInvoice` |
| **ATK-12** | Header Tampering: Client injects `X-Tenant-ID: Store_B_Guid` | `GET /api/v1/products` with `X-Tenant-ID: 913d3492-...` | **403 Forbidden / Ignored** | **HTTP 403 Forbidden** | **PASS** | `TenantResolutionMiddleware` detects tampering and blocks request |
| **ATK-13** | Cross-tenant foreign key creation attempt: Store A product referencing Store B's Category 2 | `POST /api/v1/products` with `categoryId = 2` | **404 Not Found** | **HTTP 404** | **PASS** | Backend validates category ownership before saving |
| **ATK-14** | Reverse attack: Store B user reads Store A's Product 1 | `GET /api/v1/products/1` | **404 Not Found** | **HTTP 404** | **PASS** | Query Filter on `Product` |
| **ATK-15** | Reverse attack: Store B user reads Store A's Sales Invoice 3 | `GET /api/v1/sales/3/details` | **404 Not Found** | **HTTP 404** | **PASS** | Query Filter on `SalesInvoice` |
| **ATK-16** | Reverse attack: Store B user reads Store A's Customer 1 | `GET /api/v1/customers/1` | **404 Not Found** | **HTTP 404** | **PASS** | Query Filter on `Customer` |

**Score:** **16 / 16 PASS (100% Isolation)**

---

## 3. Store Switching & Local State Sanitization

Owner A holds dual memberships:
- Store A: `641e1a3b-cf1b-4d48-846c-e2fc85ba08cd` (3 products: Juice, Milk, Soda)
- Store A2: `6c1f6145-c1a6-4b1f-88b2-e1d103bb6338` (0 products)

**Live Execution Test:**
1. In Store A: `GET /api/v1/products` returned **3 products**.
2. Switched to Store A2 via `POST /api/v1/auth/switch-store`: Issued new `AccessToken` scoped to Store A2.
3. In Store A2: `GET /api/v1/products` returned **0 products** (Zero leakage of Store A data).
4. Switched back to Store A: `GET /api/v1/products` returned **3 products**.

No cached data, shopping carts, or drafts crossed the tenant boundary.
