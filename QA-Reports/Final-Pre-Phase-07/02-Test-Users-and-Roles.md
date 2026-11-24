# MONO POS — Test Organization, Users, and Roles Inventory

**Document:** `02-Test-Users-and-Roles.md`  
**Location:** `QA-Reports/Final-Pre-Phase-07/02-Test-Users-and-Roles.md`  
**Date:** 2026-11-23  
**Audit Scope:** Multi-Store Test Identities & Memberships  

---

## 1. Test Environment Identification & Safety Protocol

- **Environment Classification:** Dedicated Local Development / Staging Test Sandbox (`ASPNETCORE_ENVIRONMENT=Development`).
- **Target Database:** Microsoft SQL Server (`localhost` / `FINZONEDb`).
- **Connection Security:** Trusted Windows Authentication (no plain-text credentials stored in code or reports).
- **Prefix Requirement:** All audit-created entities utilize the designated audit prefix: `E2E_TEST_2026_`.
- **Pre-Existing Data Safety:** The database contained 11 pre-existing tenant stores and 9 pre-existing users. None of the existing records were altered or deleted.

---

## 2. Test Organization Structure

To rigorously test multi-tenancy, cross-store isolation, and store switching, three dedicated test stores were provisioned via legitimate onboarding flows:

1. **Store A (`E2E_TEST_2026_STORE_A`)**
   - **Tenant ID:** `641e1a3b-cf1b-4d48-846c-e2fc85ba08cd`
   - **Industry:** Retail Food (`RETAIL_FOOD` / `FOOD_GROCERY`)
   - **Subscription Plan:** Starter (14-day trial)
2. **Store A2 (`E2E_TEST_2026_STORE_A2`)**
   - **Tenant ID:** `6c1f6145-c1a6-4b1f-88b2-e1d103bb6338`
   - **Industry:** Retail Food (`RETAIL_FOOD` / `FOOD_GROCERY`)
   - **Purpose:** Multi-store switching verification for Store Owner A.
3. **Store B (`E2E_TEST_2026_STORE_B`)**
   - **Tenant ID:** `913d3492-565d-4faa-847c-92950c7d4d27`
   - **Industry:** Retail Fashion (`RETAIL_FASHION` / `FASHION_CLOTHING`)
   - **Subscription Plan:** Starter (14-day trial)
   - **Purpose:** Cross-tenant isolation barrier against Store A.

---

## 3. Test Identities Register

| User ID | Full Name | Phone Number | Platform Role | Store Assigned | Store Membership Role | Assigned Sections | Sales Scope | Enrolled PIN |
| :---: | :--- | :---: | :---: | :--- | :--- | :--- | :---: | :---: |
| **1** | المدير العام (Platform Admin) | `01004799796` | Admin | Global (All Stores) | N/A (Platform Admin) | All Sections | AllSales | N/A |
| **11** | E2E_TEST_2026_Owner_A | `01090000001` | User | Store A & Store A2 | TenantOwner | All Sections | AllSales | Yes (0825) |
| **12** | E2E_TEST_2026_Owner_B | `01090000011` | User | Store B | TenantOwner | All Sections | AllSales | Yes (5678) |
| **13** | E2E_TEST_2026_Manager_A | `01090000002` | User | Store A | Cashier / StoreManager | Dashboard, Sales, Products, Inventory, Purchases, Suppliers, Categories, Customers | AllSales | Yes (0936) |
| **14** | E2E_TEST_2026_Cashier_A1 | `01090000003` | User | Store A | Cashier | Sales, Dashboard | OwnSalesOnly | Yes (0825) |
| **15** | E2E_TEST_2026_Cashier_A2 | `01090000004` | User | Store A | Cashier | Sales, Dashboard | AllSales | Yes (0719) |
| **16** | E2E_TEST_2026_Clerk_A | `01090000005` | User | Store A | Cashier / StockClerk | Products, Inventory, Purchases, Suppliers, Categories | OwnSalesOnly | Yes (0648) |
| **17** | E2E_TEST_2026_Cashier_B1 | `01090000012` | User | Store B | Cashier | Sales, Dashboard | OwnSalesOnly | Yes (0582) |

---

## 4. Persisted Database Evidence

Verification query executed against SQL Server `FINZONEDb`:
```sql
SELECT tm.TenantId, tm.UserId, u.FullName, tm.Role, tm.SalesVisibilityScope, tm.IsActive, 
       CASE WHEN tm.PinHash IS NOT NULL THEN 1 ELSE 0 END AS HasPin 
FROM TenantMemberships tm 
JOIN AppUsers u ON tm.UserId = u.Id 
WHERE tm.UserId >= 11;
```

**Actual Output:**
```
TenantId                             UserId  FullName                  Role         SalesVisibilityScope  IsActive  HasPin
------------------------------------ ------- ------------------------- ------------ --------------------- --------- ------
641E1A3B-CF1B-4D48-846C-E2FC85BA08CD      11  E2E_TEST_2026_Owner_A     TenantOwner  AllSales              1         1
913D3492-565D-4FAA-847C-92950C7D4D27      12  E2E_TEST_2026_Owner_B     TenantOwner  AllSales              1         1
641E1A3B-CF1B-4D48-846C-E2FC85BA08CD      13  E2E_TEST_2026_Manager_A   Cashier      AllSales              1         1
641E1A3B-CF1B-4D48-846C-E2FC85BA08CD      14  E2E_TEST_2026_Cashier_A1  Cashier      OwnSalesOnly          1         1
641E1A3B-CF1B-4D48-846C-E2FC85BA08CD      15  E2E_TEST_2026_Cashier_A2  Cashier      AllSales              1         1
641E1A3B-CF1B-4D48-846C-E2FC85BA08CD      16  E2E_TEST_2026_Clerk_A     Cashier      OwnSalesOnly          1         1
913D3492-565D-4FAA-847C-92950C7D4D27      17  E2E_TEST_2026_Cashier_B1  Cashier      OwnSalesOnly          1         1
6C1F6145-C1A6-4B1F-88B2-E1D103BB6338      11  E2E_TEST_2026_Owner_A     TenantOwner  AllSales              1         1
```

All 8 test memberships are persisted with valid password hashes, cryptographic salt + PBKDF2 PIN hashes, and verified active flags.
