# MONO — Controlled Development Database Reset Plan

**Document:** `DATABASE-RESET-PLAN.md`  
**Location:** `QA-Reports/MONO-System-Reset/DATABASE-RESET-PLAN.md`  
**Execution Phase:** Audit & Pre-Reset Planning  
**Status:** Awaiting Explicit User Approval  

---

## 1. Environment Identification & Verification

| Property | Value | Evidence / Verification Method |
| :--- | :--- | :--- |
| **Database Server** | `localhost` / `DESKTOP-E8QFVEI` | `SELECT @@SERVERNAME` via `System.Data.SqlClient` |
| **Database Name** | `FINZONEDb` | `SELECT DB_NAME()` via `System.Data.SqlClient` |
| **Database Engine** | Microsoft SQL Server 2025 Standard / Developer edition | `SELECT @@VERSION` |
| **ASP.NET Core Environment** | `Development` | `launchSettings.json`, `appsettings.Development.json` |
| **API Host URL** | `http://localhost:5072` / `https://localhost:7101` | `launchSettings.json`, `environment.ts` |
| **Frontend Host URL** | `http://localhost:4200` | `proxy.conf.json`, `environment.ts` |
| **Production Distinction** | Production is separately hosted on **RunASP.NET** (`https://finzone.runasp.net/`, `https://nabilbackend.runasp.net/`). The targeted database is strictly the **local development database**. | `environment.prod.ts`, `appsettings.Production.json` |

---

## 2. Database Backup & Restoration Verification

A full database backup was generated and independently verified before creating this plan.

- **Primary Backup Path:** `D:\Projects\Finzone\Backup\FINZONEDb_PreReset_20261122_Backup.bak`
- **Secondary Backup Path:** `C:\Program Files\Microsoft SQL Server\MSSQL17.MSSQLSERVER\MSSQL\Backup\FINZONEDb_PreReset_20261122_144350.bak`
- **Backup File Size:** `13,754,368 bytes` (~13.12 MB)
- **Backup Timestamp:** `2026-11-22 14:44:03 (Cairo Time)`
- **Verification Statement:** `RESTORE VERIFYONLY FROM DISK = 'D:\Projects\Finzone\Backup\FINZONEDb_PreReset_20261122_Backup.bak'`
- **Verification Result:** **SUCCESSFUL** (`RESTORE VERIFYONLY` completed without errors). The backup is fully readable and restorable.

---

## 3. Data Scope Analysis

### 3.1 Data That Must Survive (Preserved Platform Records)

The following system configuration, migration history, reference catalogs, and bootstrap records **will not be touched**:

| Table | Current Count | Purpose & Retention Rationale |
| :--- | :---: | :--- |
| `__EFMigrationsHistory` | 24 | Schema migration tracking. Must never be altered or reset. |
| `Industries` | 6 | Master industry catalog (`RETAIL_FOOD`, `RETAIL_FASHION`, `HEALTHCARE_PHARMACY`, `ELECTRONICS`, `RESTAURANT_CAFE`, `GENERAL_RETAIL`). |
| `BusinessSubtypes` | 13 | Master activity subtypes, default capabilities, and industry configurations. |
| `SubscriptionPlans` | 3 | Platform subscription tiers (`Starter`, `Professional`, `Enterprise`). |
| `PlanFeatures` | 42 | Platform feature definitions linked to subscription tiers. |
| `ManualPaymentConfigurations` | 3 | Platform billing payment methods (`InstaPay`, `VodafoneCash`, `WhatsApp`). |
| `SystemAuthSettings` | 1 | Platform master security settings / root pin configuration. |
| `AppUsers` (`Id = 1`) | 1 | Platform bootstrap administrator (`01004799796`, `المدير العام`, `Role: Admin`). |

### 3.2 Data Proposed for Deletion (Business & Operational Records)

| Table | Current Row Count | Data Being Cleared |
| :--- | :---: | :--- |
| `SalePayments` | 13 | Legacy invoice payment transactions |
| `SalesInvoiceItems` | 13 | Legacy invoice line items |
| `SalesInvoices` | 13 | Old sales invoices from demo store |
| `ReturnItems` | 0 | Sales return lines |
| `Returns` | 0 | Sales return headers |
| `PurchaseInvoiceItems` | 0 | Purchase invoice lines |
| `PurchaseInvoices` | 0 | Purchase invoice headers |
| `CustomerBalanceAdjustments` | 0 | Customer ledger balance movements |
| `Customers` | 0 | Tenant customer records |
| `Suppliers` | 0 | Tenant supplier records |
| `InventoryItems` | 1 | Stock item for demo product "p1" |
| `Barcodes` | 1 | Assigned barcode `100001` for demo product |
| `BarcodeHistories` | 0 | Historical barcode replacements |
| `BarcodeReservations` | 1 | Barcode reservation `100001` |
| `Products` | 1 | Demo product "p1" |
| `Categories` | 0 | Store product categories |
| `PaymentAuditLogs` | 0 | Platform payment audit logs |
| `PaymentTransactions` | 0 | Platform subscription payment transactions |
| `BillingInvoices` | 0 | Tenant billing invoices |
| `TenantSubscriptions` | 1 | Subscription for demo store |
| `TenantUsageRecords` | 1 | Usage record for demo store |
| `TenantInvoiceCounters` | 1 | Sequence counter for demo store |
| `TenantBarcodeCounters` | 1 | Sequence counter for demo store |
| `TenantSettings` | 0 | Store-level operational settings |
| `TenantBrandings` | 0 | Store-level branding & receipts |
| `TenantIndustryProfiles` | 0 | Store industry profile records |
| `StoreSwitchOperations` | 0 | Idempotency store switch logs |
| `RefreshTokens` | 39 | Stale user/session refresh tokens |
| `TerminalSessions` | 39 | Stale POS terminal sessions |
| `TenantMemberships` | 2 | Memberships for demo store (User 1 and User 2) |
| `Tenants` | 1 | Demo store `11111111-1111-1111-1111-111111111111` ("متجر تجريبي") |
| `UserSectionPermissions` | 9 | Permissions assigned to non-admin test user |
| `SecurityOutboxMessages` | 0 | Transactional outbox messages |
| `AppUsers` (`WHERE Id != 1`) | 1 | Non-admin test account (`ali`, `01027126332`) |

**Total Records Proposed for Deletion:** ~128 operational rows.  
**Total Preserved Platform Records:** 93 rows (`Industries`, `BusinessSubtypes`, `SubscriptionPlans`, `PlanFeatures`, `ManualPaymentConfigurations`, `SystemAuthSettings`, `__EFMigrationsHistory`, and bootstrap admin).

---

## 4. Foreign Key Dependency Analysis & Strict Deletion Order

Foreign key constraints require that child tables are truncated/deleted prior to parent tables:

```
[Level 1: Invoice & Return Transactions]
  SalePayments ───> SalesInvoices
  ReturnItems ───> Returns, SalesInvoiceItems, Products
  Returns ───> SalesInvoices
  SalesInvoiceItems ───> SalesInvoices, Products
  SalesInvoices ───> Customers, AppUsers, Tenants

[Level 2: Purchase & Customer Transactions]
  PurchaseInvoiceItems ───> PurchaseInvoices, Products
  PurchaseInvoices ───> Suppliers, AppUsers, Tenants
  CustomerBalanceAdjustments ───> Customers, AppUsers, Tenants
  Customers ───> Tenants
  Suppliers ───> Tenants

[Level 3: Catalog & Inventory]
  InventoryItems ───> Products, Tenants
  Barcodes ───> Products, BarcodeReservations, Tenants
  BarcodeHistories ───> BarcodeReservations, Products, Tenants
  BarcodeReservations ───> Products, Tenants
  Products ───> Categories, Suppliers, Tenants
  Categories ───> Tenants

[Level 4: Billing & Subscriptions]
  PaymentAuditLogs ───> PaymentTransactions
  PaymentTransactions ───> BillingInvoices, Tenants
  BillingInvoices ───> TenantSubscriptions, Tenants
  TenantSubscriptions ───> Tenants
  TenantUsageRecords ───> Tenants
  TenantInvoiceCounters ───> Tenants
  TenantBarcodeCounters ───> Tenants
  TenantSettings ───> Tenants
  TenantBrandings ───> Tenants
  TenantIndustryProfiles ───> Tenants

[Level 5: Identity, Sessions, and Stores]
  StoreSwitchOperations
  RefreshTokens ───> TerminalSessions, Tenants, AppUsers
  TerminalSessions ───> TenantMemberships, Tenants, AppUsers
  TenantMemberships ───> Tenants, AppUsers
  Tenants (Root Entity)
  UserSectionPermissions ───> AppUsers (WHERE UserId != 1)
  SecurityOutboxMessages
  AppUsers (WHERE Id != 1)
```

### Proposed Atomic T-SQL Execution Script (To Be Run ONLY After Explicit Approval)

```sql
BEGIN TRANSACTION;
BEGIN TRY
    -- 1. Sales & Invoices
    DELETE FROM [dbo].[SalePayments];
    DELETE FROM [dbo].[ReturnItems];
    DELETE FROM [dbo].[Returns];
    DELETE FROM [dbo].[SalesInvoiceItems];
    DELETE FROM [dbo].[SalesInvoices];

    -- 2. Purchases & Customers
    DELETE FROM [dbo].[PurchaseInvoiceItems];
    DELETE FROM [dbo].[PurchaseInvoices];
    DELETE FROM [dbo].[CustomerBalanceAdjustments];
    DELETE FROM [dbo].[Customers];
    DELETE FROM [dbo].[Suppliers];

    -- 3. Inventory & Barcodes & Products
    DELETE FROM [dbo].[InventoryItems];
    DELETE FROM [dbo].[Barcodes];
    DELETE FROM [dbo].[BarcodeHistories];
    DELETE FROM [dbo].[BarcodeReservations];
    DELETE FROM [dbo].[Products];
    DELETE FROM [dbo].[Categories];

    -- 4. Billing, Counters, and Tenant Settings
    DELETE FROM [dbo].[PaymentAuditLogs];
    DELETE FROM [dbo].[PaymentTransactions];
    DELETE FROM [dbo].[BillingInvoices];
    DELETE FROM [dbo].[TenantSubscriptions];
    DELETE FROM [dbo].[TenantUsageRecords];
    DELETE FROM [dbo].[TenantInvoiceCounters];
    DELETE FROM [dbo].[TenantBarcodeCounters];
    DELETE FROM [dbo].[TenantSettings];
    DELETE FROM [dbo].[TenantBrandings];
    DELETE FROM [dbo].[TenantIndustryProfiles];
    DELETE FROM [dbo].[StoreSwitchOperations];

    -- 5. Sessions, Tokens, and Memberships
    DELETE FROM [dbo].[RefreshTokens];
    DELETE FROM [dbo].[TerminalSessions];
    DELETE FROM [dbo].[TenantMemberships];

    -- 6. Tenants Root
    DELETE FROM [dbo].[Tenants];

    -- 7. User Permissions & Test Users
    DELETE FROM [dbo].[UserSectionPermissions] WHERE [UserId] != 1;
    DELETE FROM [dbo].[SecurityOutboxMessages];
    DELETE FROM [dbo].[AppUsers] WHERE [Id] != 1;

    -- Reseed Identity Counters where applicable
    DBCC CHECKIDENT ('[dbo].[SalesInvoices]', RESEED, 0);
    DBCC CHECKIDENT ('[dbo].[SalesInvoiceItems]', RESEED, 0);
    DBCC CHECKIDENT ('[dbo].[SalePayments]', RESEED, 0);
    DBCC CHECKIDENT ('[dbo].[Products]', RESEED, 0);
    DBCC CHECKIDENT ('[dbo].[Barcodes]', RESEED, 0);
    DBCC CHECKIDENT ('[dbo].[BarcodeReservations]', RESEED, 0);
    DBCC CHECKIDENT ('[dbo].[InventoryItems]', RESEED, 0);

    COMMIT TRANSACTION;
    PRINT 'FINZONEDb development data reset successfully executed.';
END TRY
BEGIN CATCH
    ROLLBACK TRANSACTION;
    THROW;
END CATCH;
```

---

## 5. Elimination of Accidental Legacy Defaults in Code

To prevent the development system from immediately re-creating the demo store or routing into the legacy generic cashier upon restart, the following architectural adjustments are prepared:

1. **`ApplicationDbContextInitializer.cs`**:
   - Deactivate automatic provisioning of default development tenant `11111111-1111-1111-1111-111111111111` ("متجر تجريبي").
   - Retain only the required platform bootstrap administrator (`AdminProvisioning`), `SystemAuthSettings`, subscription plans, manual payment configurations, and the industry catalog.
2. **`appsettings.Development.json`**:
   - Remove `"DefaultTenantId": "11111111-1111-1111-1111-111111111111"` so the backend never falls back to a non-existent demo store.
3. **`JwtTokenService.cs`**:
   - Remove the fallback to `Tenancy:DefaultTenantId` when a user has no active tenant. A user without a store must receive a token without an arbitrary tenant claim, guiding them to create their first store.
4. **Backend API**:
   - Implement `GET /api/v1/pos/industry-profile` so the POS can dynamically inspect the authenticated store's industry, subcategory, and enabled capabilities.
5. **Frontend POS Experience**:
   - If a store has an industry profile (e.g., Food & Beverage, Fashion, Pharmacy), load the industry-adapted UI and capabilities.
   - If a store lacks a valid industry profile, show a clear store configuration / onboarding state rather than silently defaulting to the legacy cashier.

---

## 6. Execution Gates

- [x] Step 1: Local environment verified (`localhost`, `FINZONEDb`, ASP.NET Core Development).
- [x] Step 2: Database backup created (`D:\Projects\Finzone\Backup\FINZONEDb_PreReset_20261122_Backup.bak`, 13.12 MB).
- [x] Step 3: Backup integrity verified (`RESTORE VERIFYONLY` PASSED).
- [x] Step 4: Foreign-key dependency graph and deletion order verified.
- [x] Step 5: Affected table rows documented (128 rows to delete, 93 system rows preserved).
- [ ] **Step 6: EXPLICIT OWNER APPROVAL REQUIRED BEFORE RUNNING DESTRUCTIVE SQL.**
