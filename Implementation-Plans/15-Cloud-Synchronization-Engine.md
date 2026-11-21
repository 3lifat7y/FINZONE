# Phase 15 — Cloud Synchronization Engine

**Document:** `15-Cloud-Synchronization-Engine.md`  
**Location:** `Implementation-Plans/15-Cloud-Synchronization-Engine.md`  
**Status:** Proposed Implementation Plan  
**Phase Sequence:** Phase 15 of 16  
**Phase Classification:** Full-Stack (Backend Cloud Idempotency & Batch Sync + Desktop Sync Worker + Frontend Sync UI Telemetry)  
**Prerequisites:** Phase 14 (Offline POS Engine) Approved and Verified  
**Global Frontend Dependency:** Mandatory adherence to `Global-Frontend-UI-UX-Design-System.md`, topbar sync telemetry, and conflict review drawer  
**Execution Objective:** Implement Resilient Background Sync Worker, Cloud Idempotent Processing Protocol (`OperationId`), Multi-Device Inventory Reconciliation, and Conflict Management Strategy  

---

## 1. Phase Overview

### 1.1 Objective
Implement the bi-directional, resilient cloud synchronization engine connecting Finzone Desktop terminals with the central Finzone Cloud SaaS platform. Transport is **At-Least-Once Delivery**: a durable client outbox retries until a terminal outcome is durably acknowledged. The server applies **idempotent processing** keyed by `OperationId`, so retries return the original outcome rather than creating a duplicate. The engine never silently drops a committed sale or return.

### 1.2 Current State Findings & Gap Analysis
- **Current State:** Cloud API (`PosSystem.Api`) currently assumes real-time, synchronous HTTP requests from browsers with immediate database commits.
- **Audit Findings:**
  1. *No Idempotency Storage:* If a network drop occurs during checkout response transmission, a client retry could generate a duplicate sales invoice.
  2. *No Device Scoping:* Cloud commands extract `TenantId` and `UserId` from JWT, but do not record `DeviceId` or validate whether the physical terminal has been revoked.
  3. *No Delta Synchronization:* The cloud has no change-tracking mechanism (`RowVersion` / `CatalogVersion`) to return only products modified since a specific timestamp.
- **Gaps Identified:**
  1. Absence of cloud idempotency engine (`TenantProcessedOperations` table) to prevent duplicate transactions.
  2. Absence of dedicated synchronization endpoints (`POST /api/sync/operations/batch`, `GET /api/sync/catalog/delta`).
  3. Absence of background sync worker with exponential backoff and jitter on the desktop client.
  4. Absence of conflict taxonomy and resolution runbooks for edge cases (price changed while offline, product deactivated, subscription expired).

### 1.3 Expected Outcome
- Cloud idempotency infrastructure deployed on SQL Server via `TenantProcessedOperations` table with unique constraint on `(TenantId, OperationId)`.
- Resilient client background sync worker executing non-blocking, asynchronous synchronization in controlled chronological order.
- Multi-device offline sales support: multiple terminals can sell the same item concurrently without internet; cloud accumulates inventory deductions sequentially.
- Comprehensive conflict management engine logging all discrepancies in `SyncConflicts` and `TenantSyncAuditLogs`.
- Zero duplicate invoices and zero lost sales certified across simulated network dropouts.

---

## 2. Architecture & Synchronization Protocol

```mermaid
sequenceDiagram
    autonumber
    participant Worker as Desktop Sync Worker (Background)
    participant LocalQueue as SQLite SyncQueue
    participant CloudApi as Finzone Cloud Sync API
    participant CloudIdemp as Cloud Idempotency Engine
    participant CloudDb as SQL Server Database

    Note over Worker,CloudDb: Network Connection Restored
    Worker->>LocalQueue: SELECT * FROM SyncQueue WHERE Status='Pending' ORDER BY EnqueuedAtUtc ASC LIMIT 20;
    LocalQueue-->>Worker: Batch of 20 Operations (Invoices, Drafts)
    
    Worker->>CloudApi: POST /api/sync/operations/batch (Batch Payload + Bearer Token + DeviceId)
    
    rect rgb(240, 248, 255)
        Note over CloudApi,CloudDb: Cloud Transaction Boundary (Per Operation)
        CloudApi->>CloudIdemp: Check (TenantId, OperationId) in TenantProcessedOperations
        
        alt Already Processed (Duplicate Retry)
            CloudIdemp-->>CloudApi: Return Cached ResponsePayloadJson (Idempotent Hit)
        else Fresh Operation (First Time)
            CloudApi->>CloudDb: BEGIN TRANSACTION;
            CloudApi->>CloudDb: Validate TenantId, DeviceId, and Cashier Membership;
            CloudApi->>CloudDb: Apply Sales Invoice & Items;
            CloudApi->>CloudDb: Apply Atomic Stock Deduction (Allowing Negative Stock);
            CloudApi->>CloudDb: Record Initial Payments (Cash / Wallet);
            CloudApi->>CloudDb: INSERT INTO TenantProcessedOperations (OperationId, ...);
            CloudApi->>CloudDb: COMMIT TRANSACTION;
            CloudDb-->>CloudApi: Generated ServerInvoiceNumber & ID
        end
    end

    CloudApi-->>Worker: HTTP 200 OK (BatchSyncResultDto with Server Identifiers)
    Worker->>LocalQueue: UPDATE SyncQueue SET Status='Synced' WHERE OperationId IN (...);
    Worker->>LocalQueue: UPDATE LocalSales SET ServerInvoiceNumber=..., SyncStatus='Synced';
    
    Note over Worker,CloudApi: Incremental Catalog Pull
    Worker->>CloudApi: GET /api/sync/catalog/delta?sinceVersion=142
    CloudApi-->>Worker: DeltaCatalogDto (Updated Products, Price Changes)
    Worker->>LocalQueue: Apply Deltas to LocalProducts in SQLite;
```

---

## 3. Scope

### 3.1 Included Work
1. **Cloud Idempotency Architecture (`TenantProcessedOperations`):**
   - Design and deploy `TenantProcessedOperations` entity and table in SQL Server.
   - Enforce database-level UNIQUE constraint on `(TenantId, OperationId)`.
   - Store original response DTOs as JSON snapshots to return identical responses on retry.
2. **Cloud Batch Synchronization APIs:**
   - Implement `POST /api/sync/operations/batch` processing up to 50 operations per request inside individual transactional savepoints.
   - Implement `GET /api/sync/catalog/full` for initial device onboarding.
   - Implement `GET /api/sync/catalog/delta?sinceVersion={version}` utilizing SQL Server `RowVersion` / `CatalogVersion`.
3. **Desktop Background Synchronization Worker:**
   - Background worker hosted inside the local .NET runtime (`PosSystem.DesktopHost`).
   - Polls `SyncQueue` whenever network telemetry indicates online state.
   - Controlled chronological ordering (FIFO) preserving business operation dependencies (e.g., Draft creation before Draft completion).
   - Exponential backoff with random jitter (2s, 4s, 8s, 16s, up to 60s max) upon HTTP 5xx or connection drops.
   - Non-blocking execution: Cashier UI remains fast and completely responsive while sync runs in background.
4. **Multi-Device Synchronization & Inventory Reconciliation:**
   - Multiple terminals operating offline for the same tenant.
   - Server processes operations in arrival sequence, applying cumulative stock deductions to `InventoryItems` per ADR-009.
   - Negative inventory balances are permitted; no sales are rejected due to low stock.
5. **Comprehensive Conflict Handling Engine:**
   - Standardized conflict taxonomy for all 11 specified offline edge cases.
   - Durable audit logging in `SyncConflicts` (desktop) and `TenantSyncAuditLogs` (cloud).

### 3.2 Excluded Work
- Real-time peer-to-peer communication between offline desktop terminals (architectural decision: terminals sync exclusively through central cloud).
- Two-way sync of customer debt adjustments (debt changes are strictly prohibited offline per DEC-18).
- Resolving inventory stock counts on the client (the Cloud SQL Server database remains the sole authoritative source of truth for global inventory).

---

## 4. Idempotency & Database Schema

### 4.1 Cloud Idempotency Table (`TenantProcessedOperations`)
In `PosSystem.Domain/Entities/TenantProcessedOperation.cs` and deployed on SQL Server:

```csharp
public class TenantProcessedOperation : AuditableEntity, IMustHaveTenant
{
    public long Id { get; private set; }
    public int TenantId { get; set; }
    public Guid OperationId { get; private set; } // Stable client-generated UUID
    public Guid DeviceId { get; private set; } // Physical terminal that performed operation
    public string OperationType { get; private set; } = string.Empty; // 'SaleInvoice', 'DraftSave', etc.
    public int? ServerRecordId { get; private set; } // Created SalesInvoice.Id
    public string? ServerInvoiceNumber { get; private set; } // Assigned sequential invoice number
    public string ResponsePayloadJson { get; private set; } = string.Empty; // Serialized result DTO
    public DateTime ProcessedAtUtc { get; private set; }
    public int ProcessedByUserId { get; private set; }
}
```

#### SQL Server DDL & Indexes:
```sql
CREATE TABLE TenantProcessedOperations (
    Id BIGINT IDENTITY(1,1) NOT NULL,
    TenantId INT NOT NULL,
    OperationId UNIQUEIDENTIFIER NOT NULL,
    DeviceId UNIQUEIDENTIFIER NOT NULL,
    OperationType NVARCHAR(50) NOT NULL,
    ServerRecordId INT NULL,
    ServerInvoiceNumber NVARCHAR(50) NULL,
    ResponsePayloadJson NVARCHAR(MAX) NOT NULL,
    ProcessedAtUtc DATETIME2 NOT NULL,
    ProcessedByUserId INT NOT NULL,
    CreatedAtUtc DATETIME2 NOT NULL,
    CreatedByUserId INT NULL,
    LastModifiedAtUtc DATETIME2 NULL,
    LastModifiedByUserId INT NULL,
    CONSTRAINT PK_TenantProcessedOperations PRIMARY KEY CLUSTERED (Id),
    CONSTRAINT UQ_TenantProcessedOperations_Tenant_Operation UNIQUE NONCLUSTERED (TenantId, OperationId)
);

CREATE NONCLUSTERED INDEX IX_TenantProcessedOperations_Device ON TenantProcessedOperations (TenantId, DeviceId, ProcessedAtUtc);
```

---

## 5. Conflict Resolution Matrix & Edge Cases

The synchronization engine enforces deterministic resolution policies for all edge cases without ever silently deleting or losing data:

| # | Conflict Scenario | Root Cause | Cloud Action | Desktop Action | Financial / Business Impact |
|:---|:---|:---|:---|:---|:---|
| **C-01** | **Product updated on Cloud while Desktop offline** | Store manager changed product name or category online. | Accept sale using frozen historical snapshot (`ProductNameSnapshot`, `SellingPricePerUnit`). | Update `LocalProducts` on next delta pull. | Zero financial discrepancy. Line snapshots preserve transaction integrity. |
| **C-02** | **Product deactivated / deleted on Cloud** | Manager discontinued item while offline cashier sold remaining shelf stock. | **Accept sale.** Deduct stock. Log `Warning: Sold Discontinued Product`. | Remove/inactivate product in `LocalProducts` on next delta pull. | Business rule preserved: Customer paid and walked out with item; sale is valid. |
| **C-03** | **Price changed on Cloud while Desktop offline** | Item price raised from $50 to $60 online; offline cashier sold at cached $50. | **Accept sale at the offline tendered price ($50).** | Update `LocalProducts` selling price to $60 for future sales. | Store honors shelf price charged to customer. Margin discrepancy logged in audit log. |
| **C-04** | **Multiple devices sell same stock offline** | Device A sells 3 units, Device B sells 4 units; cloud stock was 5. | **Accept both sales sequentially.** Total deducted = 7 units. Cloud stock becomes `-2` per ADR-009. | Update `LocalInventorySnapshots` on both devices during delta pull. | 100% compliant with negative stock allowance (ADR-009). Low-stock alert generated. |
| **C-05** | **Cashier membership revoked while offline** | Employee terminated, but terminal was disconnected. | If sale completed within valid offline session window (DEC-13), **accept sale** to preserve customer audit; reject future requests. | Invalidate local cached credentials; force logout of revoked cashier immediately. | Financial transaction preserved; terminal locked against unauthorized use. |
| **C-06** | **Tenant suspended while offline (DEC-15)** | Account suspended for billing/legal reasons. | Reject batch with `HTTP 403 TENANT_SUSPENDED`. | Freeze `SyncQueue` in durable state; switch local POS to read-only; never delete local sales. | Preserves legal audit trail; halts further unauthorized operations. |
| **C-07** | **Subscription expired while offline (DEC-14)** | Expiration occurred during offline period. | Accept sales if within 3-day grace period; otherwise return `HTTP 402 PAYMENT_REQUIRED`. | Prompt store owner to renew subscription to resume sync. Sales remain queued. | Zero sales lost; enforces commercial monetization. |
| **C-08** | **Server validation error (corrupt payload)** | Malformed JSON or negative quantity in payload. | Reject individual operation with `HTTP 422 Unprocessable Entity` and error description. | Move operation to `SyncConflicts` table; mark `Failed`; continue syncing remaining queue items. | Unaffected transactions process normally; broken transaction quarantined for admin review. |
| **C-09** | **Network loss during response upload** | Cloud committed sale, but network dropped before client received HTTP 200. | On retry with same `OperationId`, Cloud returns existing record from `TenantProcessedOperations`. | Desktop receives original server invoice number; marks local sale `Synced`. | **At-least-once delivery with idempotent processing.** Zero duplicate invoices or stock deductions. |
| **C-10** | **Duplicate operation submission** | Two sync worker threads accidentally submit same operation. | Unique constraint on `(TenantId, OperationId)` catches race condition; returns original record. | Handled gracefully. | Zero duplicate records. |
| **C-11** | **Local disk exhaustion / DB corruption** | Hardware failure on cashier PC. | Cloud holds authoritative state up to last successful sync. | Desktop runs automated SQLite integrity check on startup; if corrupted, recovers from WAL or triggers cloud resync. | Recovery runbook guides store owner; un-synced paper receipts reconciled manually if drive fails. |
| **C-12** | **Concurrent offline returns exceed remaining quantity** | Multiple disconnected terminals returned items against the same invoice line exceeding original sold count. | **Retain committed operation.** Acknowledge delivery; persist financial audit record; set quantity validation to `Exceeded`; restock only authoritative quantity (excess held pending review); open `ConflictCaseId`. | Terminal retains local return record, updates status to `ConflictReview`. No committed local record is deleted. | Financial refund audit preserved; inventory and over-return discrepancy quarantined for administrative review. |

---

## 6. Offline Return Reconciliation (DEC-16)

1. The server locks/serializes the authoritative original-invoice line(s), reads accepted returned quantities, and evaluates each submitted return against `quantity sold - accepted returned quantity`.
2. It always persists an idempotent operation record and immutable financial-audit entry for a committed local return. A replay returns that same recorded outcome.
3. If concurrent device returns exceed the authoritative remaining quantity, the server marks **return-quantity validation** as `Exceeded` and creates a conflict case. It must not silently discard the local operation.
4. **Financial audit acceptance** means the committed local refund/cash evidence is retained and attributed; it does not itself approve stock movement.
5. **Inventory restocking acceptance** is an independent posting decision. Only the quantity accepted by the authoritative return-validation policy is automatically restocked; disputed excess remains `PendingAdministrativeReview` and is never treated as silently restocked.
6. **Conflict resolution** is an authorized administrative action that records the disposition (for example, accept an exception, correct a source-invoice reference, or reverse/adjust through a traceable compensating transaction). It never overwrites the original committed local return or its audit history.

The batch response therefore carries distinct fields: `DeliveryAcknowledged`, `FinancialAuditStatus`, `ReturnQuantityValidationStatus`, `InventoryRestockStatus`, and `ConflictCaseId`. Client outbox rows move to a terminal acknowledged/conflict state only after this response is durably recorded locally; neither state permits deletion of the original local operation.

## 7. API Contracts

### 7.1 Batch Synchronization Endpoint
- **Route:** `POST /api/sync/operations/batch`
- **Headers:** `Authorization: Bearer {token}`, `X-Device-Id: {Guid}`, `Content-Type: application/json`

#### Request Payload (`BatchSyncRequestDto`):
```json
{
  "deviceId": "b4e2c8a1-9f3d-4b8c-8e12-3a5f7d9e1b2c",
  "clientTimestampUtc": "2026-11-20T18:45:00Z",
  "operations": [
    {
      "operationId": "e1f7a2b9-6c3d-4e8f-9a1b-2c3d4e5f6a7b",
      "operationType": "SaleInvoice",
      "localInvoiceId": "OFF-B4E2-00015",
      "createdAtUtc": "2026-11-20T18:30:12Z",
      "cashierUserId": 4,
      "customerId": null,
      "totalAmount": 150.00,
      "paidAmount": 150.00,
      "remainingAmount": 0.00,
      "items": [
        {
          "productId": 102,
          "productNameSnapshot": "Sauvage Perfume 100ml",
          "quantitySold": 1,
          "sellingPricePerUnit": 150.00,
          "unitPurchaseCost": 90.00,
          "lineTotal": 150.00
        }
      ],
      "payments": [
        {
          "amount": 150.00,
          "paymentMethod": "Cash",
          "paidAtUtc": "2026-11-20T18:30:15Z"
        }
      ]
    }
  ]
}
```

#### Response Payload (`BatchSyncResponseDto`):
```json
{
  "processedAtUtc": "2026-11-20T18:45:02Z",
  "results": [
    {
      "operationId": "e1f7a2b9-6c3d-4e8f-9a1b-2c3d4e5f6a7b",
      "status": "Success",
      "isIdempotentReplay": false,
      "serverInvoiceId": 8042,
      "serverInvoiceNumber": "INV-20261120-0042",
      "errorMessage": null
    }
  ]
}
```

---

## 8. Implementation Task Breakdown

- **Task 15.1: Cloud Idempotency Infrastructure:**
  - Create `TenantProcessedOperation` entity and EF Core configuration in `PosSystem.Domain` and `PosSystem.Infrastructure`.
  - Add EF Core migration for `TenantProcessedOperations` table and unique constraint.
- **Task 15.2: Cloud Batch Sync Controller & Handlers:**
  - Implement `SyncController` in `PosSystem.Api/Controllers/SyncController.cs`.
  - Implement `ProcessBatchSyncCommand` with MediatR pipeline validating `DeviceId`, handling idempotency lookup, and executing sales inside isolated savepoints.
- **Task 15.3: Incremental Catalog Delta Endpoint:**
  - Implement `GET /api/sync/catalog/delta` querying products, variants, and categories where `LastModifiedAtUtc > @since` or `CatalogVersion > @version`.
- **Task 15.4: Desktop Background Synchronization Worker:**
  - Create `BackgroundSyncWorker` inheriting from .NET `BackgroundService` in `PosSystem.DesktopHost`.
  - Implement FIFO queue reader, batch dispatcher, retry backoff with jitter, and local database status updater.
- **Task 15.5: Multi-Device Conflict & Reconciliation Logic:**
  - Ensure cloud stock deduction uses atomic cumulative queries (`UPDATE InventoryItems SET AvailableQuantity = AvailableQuantity - @Qty WHERE ProductId = @Pid`).
  - Unit test concurrent submissions from 5 distinct `DeviceId` values.
- **Task 15.6: Angular Sync UI Telemetry Component:**
  - Update top header in Angular POS to show sync badge ("Synced", "Syncing 3 items...", "Sync Failed - Retry").
  - Provide cashier manual "Sync Now" button (`F8`).

### 8.1 Global UI/UX Design System Integration for Sync Telemetry
The synchronization telemetry UI must strictly conform to the Global UI/UX Design System standard (`Global-Frontend-UI-UX-Design-System.md`):

1. **Header Sync Badge Component (`sync-indicator.component.ts`):**
   - Positioned in the operational header bar of `AppShellComponent`.
   - Uses `AppBadgeComponent` with full pill geometry (`rounded-full px-3 py-1 text-xs font-bold`):
     - *Fully Synchronized:* Success pill badge (`bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]`, green dot `#10B981`, label "متزامن").
     - *Sync In-Progress:* Info pill badge (`bg-[#EFF6FF] text-[#1E40AF] border border-[#BFDBFE]`, blue dot `#3B82F6 animate-pulse`, label "جاري المزامنة...").
     - *Sync Conflict / Interrupted:* Danger/Warning pill badge (`bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]`, red dot `#EF4444`, label "تنبيه مزامنة").
   - Attached to floating `TooltipDirective` detailing last sync timestamp and pending operation count.
2. **Manual Sync Action Button:**
   - Pill button consuming `AppButtonComponent` Neutral/Mint variant (`bg-surface-secondary text-text-primary rounded-full px-3 py-1 text-xs font-semibold hover:bg-surface-hover`).
   - Bound to keyboard shortcut `F8` with visual keyboard keycap badge.
3. **Sync Conflict Review Drawer:**
   - Slide-out drawer consuming `DrawerComponent` sliding from trailing edge (right in RTL).
   - Lists conflicting transactions with `HighlightCardComponent`, explanation text, and options to review or acknowledge.
4. **Numeric Typography Standard:**
   - Standard monospace font (`font-mono`) and Western Arabic digits (`0-9`) for all batch counts, retry numbers, and sync timestamps.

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

## 9. File Change Matrix

| File Path | Action | Responsible Module | Reason | Risk |
|:---|:---|:---|:---|:---|
| `Backend/src/PosSystem.Domain/Entities/TenantProcessedOperation.cs` | Create | Domain Tenancy | Cloud idempotency entity | High |
| `Backend/src/PosSystem.Infrastructure/Persistence/Configurations/TenantProcessedOperationConfiguration.cs` | Create | Infrastructure | EF Core unique constraints | High |
| `Backend/src/PosSystem.Api/Controllers/SyncController.cs` | Create | Cloud API | Batch sync & delta endpoints | High |
| `Backend/src/PosSystem.Application/Features/Sync/Commands/ProcessBatchSyncCommand.cs` | Create | Application Sync | Idempotent transaction processor | High |
| `Backend/src/PosSystem.Application/Features/Sync/Queries/GetCatalogDeltaQuery.cs` | Create | Application Sync | Delta changes query | Medium |
| `Backend/src/PosSystem.DesktopHost/Workers/BackgroundSyncWorker.cs` | Create | Desktop Host | Client sync background loop | Medium |
| `Backend/src/PosSystem.DesktopHost/Services/SyncQueueDispatcher.cs` | Create | Desktop Host | HTTP dispatcher & retry handler | Medium |
| `Frontend/src/app/layout/topbar/sync-indicator.component.ts` | Create | Frontend Layout | Visual sync progress & error badges consuming AppBadgeComponent, AppButtonComponent, and tokens | Low |

---

## 10. Testing Strategy & Verification Plan

1. **At-Least-Once Delivery / Server-Side Idempotency Test:**
   - Submit batch containing `OperationId = OP-100`. Assert HTTP 200 returned, `ServerInvoiceNumber = INV-01`.
   - Submit exact same batch again with `OperationId = OP-100`. Assert HTTP 200 returned with `isIdempotentReplay = true`, returning identical `ServerInvoiceNumber = INV-01`.
   - Verify SQL Server `SalesInvoices` row count increased by exactly 1, and stock deducted only once.
2. **Network Dropout During Commit Test:**
   - Simulate client disconnection immediately after server database commit.
   - Client restarts and resubmits operation from `SyncQueue`.
   - Verify client successfully receives previous server response and marks local sale as `Synced`.
3. **Multi-Device Concurrent Sales Test:**
   - Seed Cloud stock for Product 50 at 10 units.
   - Device A sells 8 units offline. Device B sells 7 units offline.
   - Sync Device A, then Device B.
   - Assert both sales succeed; Cloud stock becomes `10 - 8 - 7 = -5` per ADR-009.
4. **Price Divergence Reconciliation Test:**
   - Cloud price updated to $75. Device was offline and completed sale at $60.
   - Sync device. Assert invoice recorded in Cloud at $60 (the price paid by customer); delta sync updates local product to $75 for future checkouts.
5. **Partial Batch Failure Test:**
   - Submit batch of 3 invoices: 2 valid, 1 invalid (e.g. invalid non-existent product ID).
   - Assert server commits the 2 valid invoices and returns individual error for the 3rd.
   - Assert client marks the 2 as `Synced` and routes the 3rd to `SyncConflicts`.

---

## 11. Acceptance Criteria

1. Cloud API processes batch sync requests within 50ms per operation under normal load.
2. At-least-once delivery verified with server-side idempotent processing: zero duplicate invoices, returns, or inventory postings on retries.
3. Multiple offline devices can sell the same product concurrently with full sequential inventory reconciliation.
4. Background sync worker operates smoothly without blocking the cashier UI thread or dropping scanner keystrokes.
5. All failed operations are safely quarantined in `SyncConflicts` without being dropped or lost.

---

## 12. Definition of Done & Approval Gate

Phase 15 is complete when:
- Cloud idempotency table and batch sync endpoints are deployed and covered by automated integration tests.
- Desktop background sync worker reliably synchronizes queued sales and downloads catalog deltas.
- Multi-device reconciliation and all 11 conflict scenarios are proven through automated tests.
- Phase 15 Completion Report is reviewed and approved before starting Phase 16.
