# Phase 14 — Offline POS Engine

**Document:** `14-Offline-POS-Engine.md`  
**Location:** `Implementation-Plans/14-Offline-POS-Engine.md`  
**Status:** Proposed Implementation Plan  
**Phase Sequence:** Phase 14 of 16  
**Phase Classification:** Full-Stack (Backend Desktop Host SQLite/Catalog Sync/Local POS + Frontend Offline Cashier Workflows)  
**Prerequisites:** Phase 13 (Windows Desktop Foundation) Approved and Verified  
**Global Frontend Dependency:** Mandatory adherence to `Global-Frontend-UI-UX-Design-System.md`, offline return dialogs, and shared component reuse  
**Execution Objective:** Implement Local SQLite Database, Full Product Catalog Download, Local Image Cache, durable offline sales and owner-approved returns, local inventory projections, and local ESC/POS thermal printing

---

## 1. Phase Overview

### 1.1 Objective
Implement the local offline processing engine for Finzone Desktop, empowering retail cashiers to conduct uninterrupted, high-speed sales operations during internet outages. The engine utilizes an embedded SQLite relational database with Write-Ahead Logging (WAL), executes atomic local sales transactions conforming strictly to all approved Finzone retail invariants (including negative stock allowance and frozen historical purchase costs), manages a durable local product catalog and image cache, and prints 80mm thermal receipts locally without cloud connectivity.

### 1.2 Current State Findings & Gap Analysis
- **Current State:** In the web application, all product queries, barcode lookups, inventory deductions, and draft/sale completions are handled directly by the cloud SQL Server database via EF Core.
- **Audit Findings:**
  1. *Negative Stock Invariant (ADR-009):* `InventoryService.DeductStockAtomicAsync` explicitly supports negative inventory and creates records with negative balances if products have not yet been received.
  2. *Draft Non-Deduction Invariant (Rule 1):* Draft sales never deduct stock or record payments; stock is deducted only upon `CompleteSaleCommand`.
  3. *Cost Freezing Invariant (ADR-012):* Product purchase cost is frozen into `SalesInvoiceItem.UnitPurchaseCost` at the moment of sale.
  4. *Thermal Printing Invariant (DEC-07):* 80mm continuous thermal receipt layout strictly contains 9 approved items without tax lines or customer debt totals.
- **Gaps Identified:**
  1. No client-side database schema exists for storing catalog data or local sales.
  2. No catalog synchronization mechanism exists to download products, categories, variants, and images to local storage.
  3. No offline transaction engine exists to persist completed sales locally with crash durability.
  4. No local receipt printing pipeline exists to bypass browser print dialogs during offline operation.

### 1.3 Expected Outcome
- Comprehensive SQLite relational schema deployed at `%LocalAppData%\Finzone\data\finzone_offline.db`.
- Automated full catalog synchronization engine downloading all tenant-authorized products, variants, categories, barcodes, and images.
- Uninterrupted offline cashier sales with sub-50ms barcode lookup and local sale completion.
- Exact adherence to all approved retail business rules (negative stock allowed, draft non-deduction, historical cost snapshot).
- Direct local thermal receipt printing via Windows printer spooler or WebView2 printing.
- Durable local transaction recovery: zero sales lost across application crashes, Windows reboots, or sudden power loss.

---

## 2. Architecture & Offline Processing Flow

```mermaid
sequenceDiagram
    autonumber
    actor Cashier as Cashier Terminal
    participant UI as Angular POS (WebView2)
    participant LocalApi as Local .NET Runtime (127.0.0.1)
    participant LocalDb as SQLite Local Database (WAL)
    participant Printer as Local Thermal Printer (USB/Spooler)

    Note over Cashier,LocalDb: Internet Connection Severed (Offline Mode Active)
    
    Cashier->>UI: Scan Barcode (Hardware Keystroke Burst)
    UI->>LocalApi: GET /api/pos/barcodes/lookup?code=100045
    LocalApi->>LocalDb: SELECT * FROM LocalProducts WHERE Barcode = '100045'
    LocalDb-->>LocalApi: Product Record (Price, Name, Snapshot Stock)
    LocalApi-->>UI: BarcodeLookupDto
    UI->>UI: Add Line Item to Cart (Signal State)

    Cashier->>UI: Tender Payment & Complete Sale (F2 Fast Cash)
    UI->>LocalApi: POST /api/pos/complete-sale (LocalSalePayload)
    
    rect rgb(240, 248, 255)
        Note over LocalApi,LocalDb: Atomic SQLite Transaction Boundary
        LocalApi->>LocalDb: BEGIN IMMEDIATE TRANSACTION;
        LocalApi->>LocalDb: INSERT INTO LocalSales (OperationId, LocalInvoiceId, TenantId, ...);
        LocalApi->>LocalDb: INSERT INTO LocalSaleItems (...);
        LocalApi->>LocalDb: INSERT INTO LocalPayments (...);
        LocalApi->>LocalDb: UPDATE LocalInventorySnapshots SET ProjectedQuantity = ProjectedQuantity - SoldQuantity;
        LocalApi->>LocalDb: INSERT INTO SyncQueue (OperationId, OperationType, PayloadJson, Status='Pending');
        LocalApi->>LocalDb: COMMIT TRANSACTION;
    end

    LocalApi->>Printer: Dispatch Raw ESC/POS Print Job (9 Approved Fields)
    Printer-->>Cashier: Physical Thermal Receipt Cut
    LocalApi-->>UI: CompleteSaleResultDto (LocalInvoiceId, Status='CompletedOffline')
    UI->>UI: Clear Cart, Increment Offline Queue Counter, Ready Next Customer
```

---

## 3. Scope

### 3.1 Included Work
1. **SQLite Database Architecture & Optimization:**
   - Configure SQLite with Write-Ahead Logging (`PRAGMA journal_mode=WAL;`), full synchronization (`PRAGMA synchronous=NORMAL;`), foreign key enforcement (`PRAGMA foreign_keys=ON;`), and cache sizing.
   - Design and deploy the local tables required for catalog, sales, and Full Offline Returns, including the return snapshot/history, return, return-item, and refund records below.
2. **Stage B: Full Product Catalog Download & Local Image Cache:**
   - Full catalog initial download endpoint consumption (`GET /api/sync/catalog/full`).
   - Incremental delta synchronization (`GET /api/sync/catalog/delta?since={version}`).
   - Product image download, hash verification, local storage in `%LocalAppData%\Finzone\cache\images\`, and URL mapping.
   - Chunked pagination, interrupted download resumption, and SHA-256 catalog checksum verification.
3. **Stage C: Offline Mode Activation & Shell Telemetry:**
   - Seamless switch to offline mode upon connection drop; zero cashier blocking or freezing.
   - Reactive UI indicator showing "Offline Mode" and timestamp of last successful sync.
4. **Stage D & E: Offline POS Transaction Operations & Persistence:**
   - Offline product search by name, category, and barcode.
   - Local sales invoice creation, item addition/editing/removal, line calculations, and draft saving.
   - Local sale completion, split payment recording (Cash, ElectronicWallet), and durable persistence.
   - Generation of collision-resistant local invoice numbers (`OFF-{DeviceId}-{Sequence}`).
   - Durable atomic transaction boundary committing sale and enqueuing to `SyncQueue`.
5. **Stage F: Offline Inventory Projections:**
   - Maintain `ProjectedQuantity` in `LocalInventorySnapshots`.
   - Deduct full sold quantity; allow negative projected inventory per ADR-009.
   - Reconcile local projections against authoritative cloud snapshots during sync.
6. **Local Thermal Receipt Printing:**
   - Format 80mm continuous receipt conforming strictly to DEC-07 (9 approved fields).
   - Direct spooling via `winspool.drv` / `RawPrinterHelper` or WebView2 print bridge.
7. **Full Offline Returns (DEC-16):**
   - Persist each locally completed return, its refund allocation, and its sync-outbox operation atomically.
   - Cache the original invoice's immutable line snapshots and accepted-return history required to calculate a terminal-local returnable-quantity projection.
   - Restock the local inventory projection when the return commits; authoritative inventory acceptance remains a server decision during Phase 15.
   - Do not offer offline customer-debt settlement: use a cached customer-debt snapshot only to display that the amount is non-authoritative and record the locally tendered refund allocation. No offline debt mutation is permitted.

### 3.2 Excluded Work
- Transmitting queued operations to Cloud (owned by Phase 15).
- Cloud-side idempotency storage and conflict resolution handling (owned by Phase 15).
- Master product creation, price edits, and category management (strictly Online-only per DEC-16).
- Supplier purchase order receiving and stock incrementing (strictly Online-only per DEC-16).
- Customer debt and credit balance adjustments (strictly Online-only per DEC-16 and ADR-011).
- AI Supplier Invoice OCR and Sales Demand Forecasting (strictly Online-only).

---

## 4. Local Database Schema & Storage Architecture

The local SQLite schema comprises the baseline catalog/sales tables plus dedicated return snapshot, history, return, return-item, and refund tables, storing strictly the data required for authorized offline retail workflows:

```mermaid
erDiagram
    LocalProducts ||--o{ LocalProductVariants : "has variants"
    LocalProducts ||--o{ LocalSaleItems : "referenced in"
    LocalCategories ||--o{ LocalProducts : "categorizes"
    LocalProducts ||--o| LocalInventorySnapshots : "tracks stock"
    LocalSales ||--|{ LocalSaleItems : "contains"
    LocalSales ||--|{ LocalPayments : "tendered by"
    LocalSales ||--|| SyncQueue : "enqueued into"
    LocalReturns ||--|{ LocalReturnItems : "contains"
    LocalReturns ||--|{ LocalRefunds : "refunded by"
    LocalReturns ||--|| SyncQueue : "enqueued into"
    LocalInvoiceReturnSnapshots ||--|{ LocalInvoiceReturnLineSnapshots : "contains"
    LocalInvoiceReturnSnapshots ||--o{ LocalReturnHistory : "tracks past returns"
    SyncQueue ||--o| SyncConflicts : "may encounter"

    LocalProducts {
        INTEGER Id PK
        INTEGER TenantId
        TEXT Name
        TEXT SKU
        TEXT BarcodeNumber
        TEXT ManufacturerBarcode
        DECIMAL SellingPrice
        DECIMAL DefaultPurchaseCost
        INTEGER CategoryId
        TEXT ImageRelativePath
        BOOLEAN IsActive
        INTEGER CatalogVersion
    }

    LocalInventorySnapshots {
        INTEGER ProductId PK
        INTEGER TenantId
        INTEGER CloudAuthoritativeQuantity
        INTEGER ProjectedQuantity
        TEXT LastUpdatedUtc
    }

    LocalSales {
        TEXT OperationId PK
        INTEGER TenantId
        TEXT DeviceId
        TEXT LocalInvoiceId UK
        INTEGER CashierUserId
        TEXT CreatedAtUtc
        DECIMAL TotalAmount
        DECIMAL PaidAmount
        DECIMAL RemainingAmount
        TEXT Status
        TEXT SyncStatus
        TEXT ServerInvoiceNumber
    }

    LocalReturns {
        TEXT ReturnOperationId PK
        INTEGER TenantId
        TEXT DeviceId
        INTEGER OriginalInvoiceId
        INTEGER CashierUserId
        TEXT CommittedAtUtc
        TEXT Status
        TEXT FinancialAuditStatus
        TEXT InventoryRestockStatus
        TEXT QuantityValidationStatus
        INTEGER ConflictId
    }

    LocalReturnItems {
        INTEGER Id PK
        TEXT ReturnOperationId FK
        INTEGER OriginalInvoiceItemId
        INTEGER ProductId
        INTEGER QuantityReturned
        DECIMAL UnitRefundPriceSnapshot
        TEXT Reason
    }

    LocalRefunds {
        INTEGER Id PK
        TEXT ReturnOperationId FK
        DECIMAL Amount
        TEXT Method
        DECIMAL CustomerDebtSnapshotAmount
        TEXT RecordedAtUtc
    }

    LocalInvoiceReturnSnapshots {
        INTEGER OriginalInvoiceId PK
        INTEGER TenantId
        TEXT InvoiceNumber
        INTEGER CustomerId
        TEXT CompletedAtUtc
        INTEGER SnapshotVersion
        TEXT CachedAtUtc
    }

    SyncQueue {
        TEXT OperationId PK
        INTEGER TenantId
        TEXT DeviceId
        TEXT OperationType
        TEXT PayloadJson
        INTEGER Priority
        TEXT EnqueuedAtUtc
        TEXT Status
        INTEGER RetryCount
        TEXT LastError
    }
```

### 4.1 Detailed Table Specifications

#### 1. `LocalProducts`
- **Purpose:** Fast catalog lookup, barcode scanning, and pricing during offline checkout.
- **Columns:** `Id` (INT PK), `TenantId` (INT NOT NULL), `Name` (TEXT NOT NULL), `SKU` (TEXT), `BarcodeNumber` (TEXT NOT NULL), `ManufacturerBarcode` (TEXT), `SellingPrice` (REAL NOT NULL), `DefaultPurchaseCost` (REAL NOT NULL), `CategoryId` (INT), `ImageRelativePath` (TEXT), `IsActive` (BOOLEAN NOT NULL), `CatalogVersion` (INT NOT NULL).
- **Constraints:** UNIQUE(`TenantId`, `BarcodeNumber`), UNIQUE(`TenantId`, `Id`).
- **Indexes:** `IX_LocalProducts_Barcode` (`TenantId`, `BarcodeNumber`), `IX_LocalProducts_Name` (`TenantId`, `Name`).

#### 2. `LocalProductVariants`
- **Purpose:** Variant lookup for Beauty/Perfume volume options (50ml, 100ml) and fashion sizes.
- **Columns:** `Id` (INT PK), `TenantId` (INT NOT NULL), `ProductId` (INT NOT NULL), `VariantName` (TEXT NOT NULL), `BarcodeNumber` (TEXT NOT NULL), `SellingPrice` (REAL NOT NULL), `PurchaseCost` (REAL NOT NULL).
- **Constraints:** UNIQUE(`TenantId`, `BarcodeNumber`), FK(`ProductId`) -> `LocalProducts`(`Id`).

#### 3. `LocalCategories`
- **Purpose:** Category hierarchy and quick-filter buttons on the cashier screen.
- **Columns:** `Id` (INT PK), `TenantId` (INT NOT NULL), `Name` (TEXT NOT NULL), `DisplayOrder` (INT NOT NULL).

#### 4. `LocalProductImages`
- **Purpose:** Metadata and local file system paths for cached product thumbnail images.
- **Columns:** `ProductId` (INT PK), `ImageSha256` (TEXT NOT NULL), `LocalFilePath` (TEXT NOT NULL), `FileSizeBytes` (INTEGER NOT NULL), `DownloadedAtUtc` (TEXT NOT NULL).

#### 5. `LocalInventorySnapshots`
- **Purpose:** Projected inventory calculation on the cashier terminal during offline sales.
- **Columns:** `ProductId` (INT PK), `TenantId` (INT NOT NULL), `CloudAuthoritativeQuantity` (INT NOT NULL), `ProjectedQuantity` (INT NOT NULL), `LastUpdatedUtc` (TEXT NOT NULL).
- **Invariant:** `ProjectedQuantity` is decremented on every completed offline sale. May become negative (ADR-009).

#### 6. `LocalCustomers` (subject to pending DEC-18)
- **Purpose:** Minimal customer directory for searching and tagging regular customers on receipts.
- **Columns:** `Id` (INT PK), `TenantId` (INT NOT NULL), `Name` (TEXT NOT NULL), `PhoneNumber` (TEXT NOT NULL).
- **Exclusion:** Credit balances, customer debt limits, and financial balances are explicitly excluded offline (ADR-011).

#### 6a. `LocalInvoiceReturnSnapshots` and `LocalReturnHistory`
- **Purpose:** A return can be committed while disconnected only against cached evidence; these tables preserve the original invoice/line snapshots and the known accepted return quantities used by the local projection.
- **`LocalInvoiceReturnSnapshots` columns:** `OriginalInvoiceId`, `TenantId`, `InvoiceNumber`, `CustomerId`, `CompletedAtUtc`, `SnapshotVersion`, `CachedAtUtc`.
- **`LocalInvoiceReturnLineSnapshots` columns:** `OriginalInvoiceId`, `OriginalInvoiceItemId`, `ProductId`, `ProductNameSnapshot`, `QuantitySold`, `UnitRefundPrice`, `KnownAcceptedReturnedQuantity`.
- **`LocalReturnHistory` columns:** `ReturnOperationId` (PK), `OriginalInvoiceId`, `Status`, `QuantityJson`, `RecordedAtUtc`, `ServerReturnId` (nullable). It includes both locally committed pending returns and server-accepted history; their quantities are included in the terminal-local projection.

#### 6b. `LocalReturns`, `LocalReturnItems`, and `LocalRefunds`
- **Purpose:** Durable, immutable local evidence for every offline return.
- **`LocalReturns` columns:** `ReturnOperationId` (PK UUID), `TenantId`, `DeviceId`, `OriginalInvoiceId`, `CashierUserId`, `CommittedAtUtc`, `Status` (`CompletedOffline`, `Acknowledged`, `ConflictReview`), `FinancialAuditStatus`, `InventoryRestockStatus`, `QuantityValidationStatus`, `ConflictId` (nullable).
- **`LocalReturnItems` columns:** `Id`, `ReturnOperationId`, `OriginalInvoiceItemId`, `ProductId`, `QuantityReturned`, `UnitRefundPriceSnapshot`, `Reason`.
- **`LocalRefunds` columns:** `Id`, `ReturnOperationId`, `Amount`, `Method`, `CustomerDebtSnapshotAmount` (nullable display/audit snapshot only), `RecordedAtUtc`.
- **Constraint:** `ReturnOperationId` is also the `SyncQueue.OperationId` for operation type `SaleReturn`; no completed local return has a queue-less state.

#### 7. `LocalSales`
- **Purpose:** Durable persistence of completed and draft offline sales invoices.
- **Columns:** `OperationId` (TEXT PK - UUID v4), `TenantId` (INT NOT NULL), `DeviceId` (TEXT NOT NULL), `LocalInvoiceId` (TEXT NOT NULL UNIQUE), `CashierUserId` (INT NOT NULL), `CustomerId` (INT), `CreatedAtUtc` (TEXT NOT NULL), `TotalAmount` (REAL NOT NULL), `PaidAmount` (REAL NOT NULL), `RemainingAmount` (REAL NOT NULL), `Status` (TEXT NOT NULL - 'Draft' or 'Completed'), `SyncStatus` (TEXT NOT NULL - 'Pending', 'InFlight', 'Synced', 'Conflict'), `ServerInvoiceId` (INT), `ServerInvoiceNumber` (TEXT).

#### 8. `LocalSaleItems`
- **Purpose:** Line items associated with local sales invoices.
- **Columns:** `Id` (INTEGER PRIMARY KEY AUTOINCREMENT), `OperationId` (TEXT NOT NULL), `ProductId` (INT NOT NULL), `ProductNameSnapshot` (TEXT NOT NULL), `QuantitySold` (INT NOT NULL), `SellingPricePerUnit` (REAL NOT NULL), `UnitPurchaseCost` (REAL NOT NULL - frozen snapshot per ADR-012), `LineTotal` (REAL NOT NULL).
- **Constraints:** FK(`OperationId`) -> `LocalSales`(`OperationId`) ON DELETE CASCADE.

#### 9. `LocalPayments`
- **Purpose:** Tendered payment records for sales (split payments).
- **Columns:** `Id` (INTEGER PRIMARY KEY AUTOINCREMENT), `OperationId` (TEXT NOT NULL), `Amount` (REAL NOT NULL), `PaymentMethod` (TEXT NOT NULL - 'Cash', 'ElectronicWallet'), `PaidAtUtc` (TEXT NOT NULL).
- **Constraints:** FK(`OperationId`) -> `LocalSales`(`OperationId`) ON DELETE CASCADE.

#### 10. `SyncQueue`
- **Purpose:** Durable FIFO queue holding pending operations to transmit to Cloud upon reconnection.
- **Columns:** `OperationId` (TEXT PK), `TenantId` (INT NOT NULL), `DeviceId` (TEXT NOT NULL), `OperationType` (TEXT NOT NULL - 'SaleInvoice', 'DraftSave', 'DraftDelete'), `PayloadJson` (TEXT NOT NULL), `Priority` (INT NOT NULL DEFAULT 10), `EnqueuedAtUtc` (TEXT NOT NULL), `Status` (TEXT NOT NULL - 'Pending', 'InFlight', 'Synced', 'Failed'), `RetryCount` (INT NOT NULL DEFAULT 0), `LastError` (TEXT).
- **Indexes:** `IX_SyncQueue_Pending` (`Status`, `Priority`, `EnqueuedAtUtc`).

#### 11. `SyncConflicts`
- **Purpose:** Audit log of synchronization discrepancies requiring store manager review.
- **Columns:** `Id` (INTEGER PRIMARY KEY AUTOINCREMENT), `OperationId` (TEXT NOT NULL), `ConflictType` (TEXT NOT NULL), `ServerMessage` (TEXT NOT NULL), `RecordedAtUtc` (TEXT NOT NULL), `IsResolved` (BOOLEAN NOT NULL DEFAULT 0).

#### 12. `DeviceInfo`
- **Purpose:** Local singleton caching registered device identity and authorization boundaries.
- **Columns:** `DeviceId` (TEXT PK), `TenantId` (INT NOT NULL), `StoreName` (TEXT NOT NULL), `DeviceName` (TEXT NOT NULL), `RegisteredAtUtc` (TEXT NOT NULL), `OfflineTokenExpiryUtc` (TEXT NOT NULL).

#### 13. `LocalSettings`
- **Purpose:** Cached tenant branding, receipt headers, and auto-lock timeouts.
- **Columns:** `Key` (TEXT PK), `Value` (TEXT NOT NULL), `LastUpdatedUtc` (TEXT NOT NULL).

#### 14. `SyncMetadata`
- **Purpose:** Bookkeeping timestamps, catalog high-water marks, and synchronization locks.
- **Columns:** `Key` (TEXT PK), `Value` (TEXT NOT NULL), `UpdatedAtUtc` (TEXT NOT NULL).

---

## 5. Offline Business Logic Invariants

Every offline operation processed by `PosSystem.DesktopHost` must strictly enforce the following verified Finzone retail rules:

1. **Negative Inventory Allowance (ADR-009):**
   - Offline checkout must **never block** a sale due to insufficient inventory.
   - If `ProjectedQuantity` is 2 and the customer buys 5, the local projected quantity becomes `-3`.
2. **Draft Sales Non-Deduction (Rule 1 & Rule 2):**
   - Saving a sales draft (`SaveDraft`) records the items in `LocalSales` (Status = 'Draft') but does **not** alter `LocalInventorySnapshots` and does not record payments.
   - Resuming or deleting a draft maintains inventory integrity.
3. **Historical Purchase Cost Freezing (ADR-012):**
   - When a sale is completed, the product's `DefaultPurchaseCost` from `LocalProducts` is frozen into `LocalSaleItems.UnitPurchaseCost`. Future price changes never alter historical line cost.
4. **Collision-Resistant Local Invoice Numbering:**
   - Offline invoices are formatted as: `OFF-{DeviceIdShort}-{DailyCounter:D5}` (e.g., `OFF-A7F2-00042`).
   - Upon synchronization, the server assigns an authoritative, sequential `InvoiceNumber` while preserving `LocalInvoiceId` for cashier cross-reference.
5. **Customer Debt & Credit Balance Management (ADR-011):**
   - Customer sales offline may tag an active `CustomerId`, but customer balance adjustments and credit balance updates are strictly prohibited offline and are processed only upon cloud reconciliation per DEC-16 and ADR-011.
6. **Mandatory Personal PIN Session Unlock (ADR-005):**
   - When terminal auto-locks after inactivity, the cashier unlocks using their 4-6 digit personal PIN.
   - The PIN is validated against the salted, DPAPI-cached hash. 5 failed attempts trigger a 15-minute lockout.
7. **Offline return boundary (DEC-16):**
   - In one SQLite `BEGIN IMMEDIATE` transaction: validate against cached invoice/history, insert `LocalReturns`, lines and refunds, append `LocalReturnHistory`, increase `ProjectedQuantity`, and insert the `SaleReturn` outbox row; then commit.
   - If the process fails before commit, WAL rollback leaves no partial return, refund, stock projection, or queue record. On startup, integrity-check the database and recover/retry only committed pending outbox operations.
   - A terminal must warn when cached invoice/history is absent or stale and may not invent a source invoice. It may not claim that its local quantity check excludes concurrent returns on other disconnected terminals.

---

## 6. Implementation Task Breakdown

- **Task 14.1: SQLite Database Scaffolding & Local Schema Versioning:**
  - Create `PosSystem.DesktopHost/Persistence/LocalDbContext.cs` using EF Core SQLite or Dapper.
  - Implement initialization routine executing WAL pragma commands, table creation, and index creation.
- **Task 14.2: Full & Incremental Catalog Synchronization:**
  - Implement `CatalogSyncEngine` consuming `/api/sync/catalog/full` and `/api/sync/catalog/delta`.
  - Process JSON payload in streaming batches of 500 products; execute upserts into `LocalProducts` inside SQLite transactions.
  - Record `CatalogVersion` in `SyncMetadata`.
- **Task 14.3: Local Product Image Cache Manager:**
  - Implement `ImageCacheService`: compare image hashes, download modified images, save to `%LocalAppData%\Finzone\cache\images\`, and clean up unreferenced images.
- **Task 14.4: Local Barcode Lookup & Fast Search:**
  - Implement `ILocalPosService.LookupBarcodeAsync` querying `LocalProducts` and `LocalProductVariants` by barcode with `< 20ms` latency.
  - Implement product search querying by name and category with fuzzy substring matching.
- **Task 14.5: Offline Sales Transaction Processing:**
  - Implement `CompleteOfflineSaleHandler`: begin SQLite transaction, generate `OperationId` (GUID) and `LocalInvoiceId`, insert `LocalSales`, `LocalSaleItems`, `LocalPayments`, decrement `LocalInventorySnapshots`, and enqueue to `SyncQueue`.
  - Implement `SaveOfflineDraftHandler` and `DeleteOfflineDraftHandler`.
- **Task 14.5a: Offline Return Transaction Processing:**
  - Implement the return snapshot cache, local returnable-quantity projection, atomic return/refund/restock/outbox transaction, and startup recovery. Do not implement a disconnected cross-device lock.
- **Task 14.6: Local ESC/POS Thermal Printing Pipeline:**
  - Implement `LocalPrintService` formatting 80mm continuous thermal receipts according to DEC-07 (Store Name, Invoice Number, Date/Time, Items, Quantities, Unit Prices, Line Totals, Total Amount, Footer).
  - Dispatch raw byte stream to Windows default receipt printer via Win32 `winspool.drv`.

### 6.1 Global UI/UX Design System Integration during Offline Cashier Operations
Offline POS cashier workflows must strictly conform to the Global UI/UX Design System standard (`Global-Frontend-UI-UX-Design-System.md`):

1. **Workspace & Navigation Invariants:**
   - Cashier register workspace continues to mount inside `AppShellComponent`.
   - `FloatingSidebarComponent` remains **collapsed (64px)** on desktop to ensure maximum invoice table space.
   - Offline queue badge in operational header displays pending sync count using `AppBadgeComponent` (`rounded-full`, Warning variant).
2. **Offline Return Modal (`LocalReturnModalComponent`):**
   - Reuses `AppModalComponent` (`rounded-3xl` dialog shell, deep charcoal overlay `bg-[#17191C]/60`, focus trap, Escape dismissal).
   - Return items list consumes `AppTableComponent` with original quantity, already returned count, and return quantity inputs.
   - Refund method triggers consume `AppButtonComponent` with full pill geometry (`rounded-full`).
   - Audit disclaimer banner consumes `HighlightCardComponent` (Warning tint surface `#FFFBEB`, text `#92400E`, reminding cashier that offline returns are audited upon synchronization per DEC-16).
3. **Typography & Numeric Standard:**
   - Standard monospace font (`font-mono`) and Western Arabic digits (`0-9`) for all offline invoice identifiers (`OFF-{DeviceId}-{Sequence}`), line totals, quantities, and cash tendered amounts.
4. **Performance & Touch Standards:**
   - Zero GPU blur filters (`backdrop-blur-none`) preserving instant barcode scan reaction.
   - All interactive touch targets maintain >= 44px x 44px boundaries.

```markdown
> ### MANDATORY GLOBAL FRONTEND DESIGN STANDARD
> Before implementing any frontend page, component, workflow, or UI modification, read and follow:
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Design-Tokens.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Component-Catalog.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Layout-and-Navigation.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Responsive-and-Accessibility.md`
>
> Also inspect the existing implemented shared design-system components in `Frontend/src/app/shared/components/` and tokens in `Frontend/src/assets/styles/tokens.scss`.
>
> All frontend work must reuse and comply with the global Finzone visual identity:
> - Outer Sage Green canvas (`#AAB8AF`).
> - Floating off-white application container (`#F3F5F3`, radius 28px).
> - Floating collapsible charcoal navigation sidebar (`#17191C`, collapsed by default on desktop).
> - Electric Lime accent (`#E9FF78`) for primary CTAs and active route indicators.
> - Soft Mint surfaces (`#E9EFEB`) and pure white cards (`#FFFFFF`).
> - Rounded pill action buttons and horizontal pill tabs (`rounded-full`).
> - Minimal outline icons (`@lucide/angular`) with 44px minimum touch targets.
> - Standard Western Arabic digits (`0-9`) for all financial amounts, stock balances, and barcodes.
>
> Do not introduce a separate visual design system, rogue UI libraries, or conflicting component styles.
> If a new UI pattern is required, extend the global design system centrally and document the extension.
```

---

## 7. File Change Matrix

| File Path | Action | Responsible Module | Reason | Risk |
|:---|:---|:---|:---|:---|
| `Backend/src/PosSystem.DesktopHost/Persistence/LocalDbContext.cs` | Create | Desktop Persistence | SQLite connection & schema | Medium |
| `Backend/src/PosSystem.DesktopHost/Persistence/Migrations/InitialLocalSchema.sql` | Create | Desktop Persistence | Raw SQLite DDL script | Low |
| `Backend/src/PosSystem.DesktopHost/Services/CatalogSyncEngine.cs` | Create | Desktop Sync | Catalog download & delta apply | Medium |
| `Backend/src/PosSystem.DesktopHost/Services/ImageCacheService.cs` | Create | Desktop Cache | Thumbnail download & storage | Low |
| `Backend/src/PosSystem.DesktopHost/Services/LocalPosService.cs` | Create | Desktop POS | Offline sales transaction handler | High |
| `Backend/src/PosSystem.DesktopHost/Services/LocalPrintService.cs` | Create | Desktop Printing | Direct ESC/POS thermal printing | Medium |
| `Backend/src/PosSystem.DesktopHost/Controllers/LocalPosController.cs` | Create | Desktop Controller | Localhost API endpoints for Angular UI | Medium |
| `Frontend/src/app/core/services/pos.service.ts` | Modify | Frontend Core | Route requests to LocalPosController when offline | Medium |
| `Frontend/src/app/features/pos/components/local-return-modal.component.ts` | Create | Frontend POS | Offline Return UI | Offline return dialog reusing AppModalComponent and pill design tokens | Low |

---

## 8. Testing Strategy & Verification Plan

1. **Catalog Download & Versioning Test:**
   - Execute initial sync on empty database -> Verify all 1,000+ catalog products, variants, and categories inserted into SQLite.
   - Trigger incremental sync with 5 modified prices and 2 deleted products -> Verify updates apply and deleted products marked inactive.
2. **Offline Sale Transaction Durability Test:**
   - Disconnect network. Complete sale with 3 items and Cash payment.
   - Force-kill process (`taskkill /F /IM PosSystem.DesktopHost.exe`) immediately after completion.
   - Restart desktop host -> Verify sale is present in `LocalSales`, inventory projection reflects deduction, and record is intact in `SyncQueue`.
3. **Negative Stock Allowance Verification:**
   - Product has 0 stock in `LocalInventorySnapshots`.
   - Complete offline sale of 4 units -> Verify transaction succeeds, `ProjectedQuantity` becomes `-4`, receipt prints.
4. **Historical Cost Freezing Verification:**
   - Product DefaultPurchaseCost = $25. Complete offline sale.
   - Sync modified catalog where DefaultPurchaseCost = $30.
   - Verify `LocalSaleItems.UnitPurchaseCost` on completed sale remains $25.
5. **Local Thermal Receipt Print Test:**
   - Verify print output contains exactly the 9 approved fields, correct Arabic text encoding (Windows-1256 / UTF-8 with ESC/POS), and cuts paper properly.

---

## 9. Acceptance Criteria

1. Barcode scanner lookups on local SQLite execute in under 20ms for catalogs up to 50,000 items.
2. Completed sales are persisted in SQLite within an atomic transaction taking under 50ms.
3. Negative inventory balances are permitted without blocking checkout.
4. Local receipt prints cleanly to USB/Network thermal printer without displaying browser print dialogs.
5. Zero data loss verified after abrupt power cut simulation.

---

## 10. Definition of Done & Approval Gate

Phase 14 is complete when:
- Complete SQLite schema is operational in `%LocalAppData%\Finzone\data\finzone_offline.db`.
- Catalog synchronization and local image caching function flawlessly.
- Cashier can conduct full end-to-end sales and print receipts 100% offline.
- Phase 14 Completion Report is reviewed and approved before starting Phase 15.
