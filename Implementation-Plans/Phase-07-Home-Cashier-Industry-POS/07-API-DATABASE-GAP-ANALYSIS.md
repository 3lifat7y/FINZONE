# MONO – Phase 07 Pre-Implementation Audit
# Document 07: Backend API & Database Gap Analysis

**Document ID:** MONO-P07-AUDIT-07  
**Audit Date:** 2026-11-22  
**Target Entities & Controllers:** ASP.NET Core API Endpoints & Microsoft SQL Server Schema  
**Classification:** API Coverage & Database Gap Analysis  

---

## 1. Complete API Coverage Matrix

The following matrix documents all existing and required API endpoints across the domains relevant to Phase 07:

| Domain | Method | Route | Request Contract | Response Contract | Auth Policy | Current Status | Phase 07 Requirement |
| :--- | :---: | :--- | :--- | :--- | :--- | :---: | :--- |
| **Dashboard** | `GET` | `/api/v1/dashboard/daily-summary` | None | `DailySalesSummaryDto` | `Section.Dashboard` | **Complete** | Needs profit statistics for Store Admins; cashier view remains sales only. |
| **Dashboard** | `GET` | `/api/v1/dashboard/low-stock` | Query: `threshold`, `limit` | `IReadOnlyList<LowStockDto>`| `Section.Dashboard` | **MISSING** | **Must implement in Phase 07.1** to replace client-side inventory filtering. |
| **Dashboard** | `GET` | `/api/v1/dashboard/context` | None | `DashboardStoreContextDto` | `Section.Dashboard` | **MISSING** | Provide active store name, address, industry, and cashier session. |
| **POS** | `GET` | `/api/v1/pos/industry-profile` | None | `StoreIndustryProfileDto` | `Section.Sales` | **Complete** | Ready for capability slot consumption. |
| **POS** | `GET` | `/api/v1/pos/drafts` | None | `IReadOnlyList<DraftSummaryDto>`| `Section.Sales` | **Complete** | Preserve without changes. |
| **POS** | `POST` | `/api/v1/pos/drafts` | `SaveSalesDraftRequest` | `SalesInvoiceDraftDto` | `Section.Sales` | **Complete** | Update DTO to support decimal quantities in items. |
| **POS** | `PUT` | `/api/v1/pos/drafts/{id}` | `SaveSalesDraftRequest` | `SalesInvoiceDraftDto` | `Section.Sales` | **Complete** | Update DTO to support decimal quantities. |
| **POS** | `DELETE`| `/api/v1/pos/drafts/{id}` | None | `204 NoContent` | `Section.Sales` | **Complete** | Preserve without changes. |
| **POS** | `POST` | `/api/v1/pos/drafts/{id}/complete` | `CompleteSaleRequest` | `CompleteSaleResultDto` | `Section.Sales` | **Complete** | Support decimal quantities; support optional item attributes. |
| **POS** | `POST` | `/api/v1/pos/invoices/{id}/payments`| `AddPaymentDto` | `PaymentResultDto` | `Section.Sales` | **Complete** | Preserve without changes. |
| **POS** | `GET` | `/api/v1/pos/invoices/{id}/receipt` | None | `SimpleSalesReceiptDto` | `Section.Sales` | **Complete** | **PROTECTED:** Preserve Decision 07 strict 9 fields. |
| **POS** | `GET` | `/api/v1/pos/invoices/today` | None | `IReadOnlyList<InvoiceSummaryDto>`| `Section.Sales` | **Complete** | Preserve Cairo bounding. |
| **Sales** | `GET` | `/api/v1/sales` | Query: `from`, `to`, `scope` | `SalesPagedListDto` | `Section.Sales` | **Complete** | Enforces `ISalesVisibilityService`. |
| **Sales** | `GET` | `/api/v1/sales/{id}` | None | `SalesInvoiceDetailsDto` | `Section.Sales` | **Complete** | Enforces `ISalesVisibilityService`. |
| **Sales** | `GET` | `/api/v1/sales/report` | Query: `periodType`, `from`, `to`| `SalesReportDto` | `Section.Sales` | **Complete** | Enforces `ISalesVisibilityService`. |
| **Products**| `GET` | `/api/v1/products` | Query: `search`, `category` | `IReadOnlyList<ProductDto>` | `Lookup.Products` | **Complete** | Preserve catalog lookup. |
| **Barcodes**| `GET` | `/api/v1/barcodes/lookup/{barcode}`| None | `ProductDto` | `Section.Products` | **Complete** | Add weight-scale barcode decomposition support. |
| **Auth** | `POST` | `/api/v1/auth/unlock-terminal` | `UnlockTerminalRequest` | `204 NoContent` | `[Authorize]` | **Complete** | SessionId contract verified. |
| **Auth** | `POST` | `/api/v1/auth/lock-terminal` | `LockTerminalRequest` | `204 NoContent` | `[Authorize]` | **Complete** | SessionId contract verified. |
| **Auth** | `POST` | `/api/v1/auth/switch-store` | `SwitchStoreRequest` | `SwitchStoreResponseDto` | `[Authorize]` | **Complete** | Distributed locking verified. |
| **Auth** | `POST` | `/api/v1/auth/change-pin` | `ChangePersonalPinCommand`| `204 NoContent` | `[Authorize]` | **Complete** | 4-6 digit validation verified. |

---

## 2. Database Review & Schema Discrepancy Analysis

The local SQL Server database `FINZONEDb` was audited via `INFORMATION_SCHEMA` queries:

### 2.1 Critical Schema Discrepancy: `SalesVisibilityScope`
- **Location:** Table `TenantMemberships`.
- **C# Model:** [TenantMembership.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/TenantMembership.cs#L17) defines `SalesVisibilityScope`.
- **Database Status:** **COLUMN DOES NOT EXIST**.
- **Evidence:** `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'TenantMemberships'` returned 21 columns; `SalesVisibilityScope` is absent.
- **Remediation:** Mandatory EF Core migration required prior to Phase 07.

---

### 2.2 The Decimal Quantity Requirement
In commercial retail (Supermarkets, Hypermarkets, Roasteries, Butchers), items are sold in decimal quantities (e.g. `0.250 kg`, `1.750 kg`).

#### Current Schema:
```sql
-- SalesInvoiceItems
[QuantitySold] [int] NOT NULL

-- InventoryItems
[AvailableQuantity] [int] NOT NULL
```

#### Proposed Schema Migration for Phase 07.3:
```sql
-- Alter SalesInvoiceItems
ALTER TABLE [SalesInvoiceItems] ALTER COLUMN [QuantitySold] [decimal](18, 3) NOT NULL;

-- Alter InventoryItems
ALTER TABLE [InventoryItems] ALTER COLUMN [AvailableQuantity] [decimal](18, 3) NOT NULL;

-- Alter PurchaseInvoiceItems
ALTER TABLE [PurchaseInvoiceItems] ALTER COLUMN [QuantityReceived] [decimal](18, 3) NOT NULL;
```
> [!NOTE]
> Converting from `int` to `decimal(18,3)` in SQL Server is a safe, non-lossy schema migration. Existing integer values (e.g., `5`) translate cleanly to `5.000`.

---

## 3. Industry Extension Architecture: JSON Attributes vs. Relational Child Tables

When implementing industry-specific attributes (Expiry dates, Batches, Sizes, Colors, Serial Numbers), the architectural team must choose between:

### Option A: Normalized Relational Tables
Create dedicated tables for each industry (e.g., `ProductVariants`, `BatchRecords`, `SerialNumbers`).
- **Disadvantages:** High schema complexity, excessive joins, rigid migration requirements, high risk to existing core POS stability.

### Option B: Hybrid Structured JSON Attributes (APPROVED via DEC-07-06)
Utilize a structured JSON extension column `AttributesJson` (capped at 2,048 chars, flat key-value) on `SalesInvoiceItems` and `Products`.
- **Architectural Separation:**
  - `Product.AttributesJson`: Stores mutable catalog-level attribute definitions and available options (e.g. `{"availableSizes": ["S","M","L"], "colors": ["Red","Blue"]}`). Can be updated over time.
  - `SalesInvoiceItem.AttributesJson`: Stores a frozen, immutable historical snapshot of the exact sold item at checkout time (e.g. `{"size": "XL", "color": "Navy", "serial": "SN-84920"}`). Never mutates after invoice completion.
- **Advantages:**
  - Preserves 100% of existing core queries and relational integrity.
  - Zero database schema proliferation across the 13 industry subtypes.
  - Directly aligns with the existing pattern in `TenantIndustryProfile.ConfiguredCapabilitiesJson` and `CustomConfigurationsJson`.

---

## 4. Proposed ERD Changes for Phase 07

```mermaid
erDiagram
    Tenants ||--o{ TenantMemberships : contains
    Tenants ||--o{ TenantIndustryProfiles : configures
    Tenants ||--o{ Products : owns
    Tenants ||--o{ SalesInvoices : records
    
    TenantMemberships {
        Guid Id PK
        Guid TenantId FK
        int UserId FK
        string Role
        string Status
        string SalesVisibilityScope "FIX (Phase 07.0): Add missing column"
        string PinHash
        string PinSalt
    }

    SalesInvoices {
        int Id PK
        Guid TenantId FK
        string InvoiceNumber
        datetime2 InvoiceDate
        decimal TotalAmount
        decimal PaidAmount
        decimal RemainingAmount
        string Status
        int CashierUserId
        string OrderType "NEW (DEC-07-08): DineIn / Takeaway / Delivery"
        string Notes "NEW (Optional): Delivery address, table, or cashier note"
    }

    SalesInvoiceItems {
        int Id PK
        int SalesInvoiceId FK
        int ProductId FK
        string ProductNameSnapshot
        decimal QuantitySold "MIGRATE (DEC-07-02): from int to decimal(18,3)"
        decimal SellingPricePerUnit
        decimal LineTotal
        decimal UnitPurchaseCost
        string AttributesJson "NEW (DEC-07-06): Frozen historical line snapshot"
    }

    Products {
        int Id PK
        Guid TenantId FK
        string Name
        string Barcode
        decimal Price
        string AttributesJson "NEW (DEC-07-06): Product master attribute options"
    }

    InventoryItems {
        int Id PK
        Guid TenantId FK
        int ProductId FK
        decimal AvailableQuantity "MIGRATE (DEC-07-02): from int to decimal(18,3)"
        datetime2 LastUpdatedUtc
    }
```
