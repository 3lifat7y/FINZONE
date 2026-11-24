# MONO – Phase 07 Pre-Implementation Audit
# Document 11: Test Strategy & Verification Plan

**Document ID:** MONO-P07-AUDIT-11  
**Audit Date:** 2026-11-22  
**Scope:** Phase 07 Quality Assurance, Test Automation & Regression Defense  
**Classification:** Strategic Test Plan  

---

## 1. Test Architecture & Automated Test Baseline

The MONO test pyramid comprises three automated tiers:

```
Test Pyramid Distribution:
├── Tier 1: Backend Unit Tests (PosSystem.UnitTests)
│   └── 431 Tests — 100% Passing (Domain entities, MediatR handlers, PIN crypto, Sales visibility)
├── Tier 2: Integration Tests (PosSystem.IntegrationTests)
│   └── WebApplicationFactory in-memory API tests (Tenant middleware, POS lifecycle, Onboarding)
├── Tier 3: SQL Server Tests (PosSystem.SqlServerTests)
│   └── Real Microsoft SQL Server concurrency, row-level locking, and raw SQL isolation tests
└── Tier 4: Frontend Component & E2E Tests (Karma + Playwright)
    └── Jasmine component specs + Playwright responsive E2E tests
```

### Baseline Execution Evidence
- Command: `dotnet test Backend/tests/PosSystem.UnitTests/PosSystem.UnitTests.csproj --no-build`
- **Result:** `Passed! - Failed: 0, Passed: 431, Skipped: 0, Total: 431, Duration: 9 s`

---

## 2. Phase 07 Specific Test Suites

### 2.1 Suite 1: Authentication, PIN Unlock & Navigation
- **TC-AUTH-01:** Full Phone + Password login verifies active membership, provisions `TerminalSession`, and routes to `/dashboard`.
- **TC-AUTH-02:** Terminal auto-lock transitions session to `Locked`; calling non-auth APIs returns `423 Locked`.
- **TC-AUTH-03:** Valid 4-to-6 digit personal PIN unlocks terminal and restores operator to `/dashboard`.
- **TC-AUTH-04:** Invalid PIN increments `FailedPinAttempts`. After 5 failed attempts, enforces 15-minute lockout.
- **TC-AUTH-05:** Verify PIN change via `ChangePersonalPinCommand` rejects weak sequences (`1234`, `1111`, `1212`) and Eastern Arabic numerals are normalized to ASCII.

---

### 2.2 Suite 2: Multi-Role Dashboard & Sales Visibility Scoping
- **TC-DASH-01:** Store Owner (`TenantOwner`) calls `GET /api/v1/dashboard/daily-summary` and receives total store sales, cash, wallet, credit, invoice count, and gross profit.
- **TC-DASH-02:** Cashier with `SalesVisibilityScope.OwnSalesOnly` calls `GET /api/v1/dashboard/daily-summary` and receives metrics computed strictly from invoices where `CashierUserId == currentUserId`. Profit field is omitted.
- **TC-DASH-03:** Operator without `Section.Sales` permission accesses `/dashboard`; dashboard loads summary metrics but omits completed invoices feed and active drafts without throwing 403 errors.
- **TC-DASH-04:** Dedicated `GET /api/v1/dashboard/low-stock?threshold=5` returns top low-stock items in <50ms without loading full inventory catalog.

---

### 2.3 Suite 3: Core POS Checkout, Stock Invariants & Receipts
- **TC-POS-01:** Draft saving via `POST /api/v1/pos/drafts` stores items without mutating physical inventory.
- **TC-POS-02:** Duplicate line items in cart are aggregated before stock deduction (`GroupBy ProductId`).
- **TC-POS-03:** Completing checkout via `CompleteSaleCommand` deducts stock atomically via raw SQL with `TenantId` predicate.
- **TC-POS-04 (Negative Stock):** Completing sale of an item with 0 available stock succeeds, transitioning stock to `-1` without blocking the cashier.
- **TC-POS-05 (Credit Sale):** Completing sale with `TotalAmount > PaidAmount` updates customer's outstanding balance atomically.
- **TC-POS-06 (Overpayment Guard):** Attempting to tender payments exceeding `TotalAmount` throws `OVERPAYMENT_NOT_ALLOWED`.
- **TC-POS-07 (Purchase Cost Freeze):** At completion time, `UnitPurchaseCost` is permanently frozen on `SalesInvoiceItems`. Subsequent product cost modifications do not change historical invoice profits.

---

### 2.4 Suite 4: Protected Thermal Receipt Printing
- **TC-PRINT-01:** `PrintManagerService` measures natural receipt height in millimeters, injecting top-level `@page { size: 80mm ${heightMm}mm; margin: 0; }` into document head.
- **TC-PRINT-02:** Thermal receipt adheres strictly to the 9 approved fields of Decision 07. Cashier phone, customer address, and tax breakdowns are omitted.
- **TC-PRINT-03:** After print dialog dismissal (`onafterprint`), print styles are completely purged, preventing page dimensions from leaking into subsequent print jobs or standard views.
- **TC-PRINT-04:** Continuous roll test: Verify receipt contains 5mm bottom breathing margin with zero trailing blank paper.

---

### 2.5 Suite 5: Multi-Store & Industry Context Switching
- **TC-STORE-01:** Operator switches from Store A (Supermarket) to Store B (Fashion) via `store-switcher.component.ts`.
- **TC-STORE-02:** `SwitchActiveStoreCommand` revokes Store A terminal session, verifies membership in Store B, and issues new JWT with Store B `tenant_id`.
- **TC-STORE-03:** POS register reloads, fetching `GET /api/v1/pos/industry-profile` for Store B. Badge switches to "تجارة الأزياء والملابس", product catalog updates, and any open cart from Store A is cleared.
- **TC-STORE-04:** Attempting to spoof `X-Tenant-ID` header of Store A while using Store B token triggers `403 Forbidden` (`TENANT_SPOOFING_REJECTED`).

---

### 2.6 Suite 6: Decimal Quantities & Scale Barcode Parsing
- **TC-SCALE-01:** In a Supermarket/Roastery store, cashier inputs quantity `1.250` for item with price `100.00 EGP`. Cart computes line total `125.00 EGP`.
- **TC-SCALE-02:** Checkout completes; `InventoryItems.AvailableQuantity` is deducted by `1.250`.
- **TC-SCALE-03:** Hardware scanner scans retail scale barcode `201234500750C`. Parser decomposes into Product Code `12345` and Weight `0.750 kg`, automatically inserting line item with quantity `0.750`.
- **TC-SCALE-04:** Integer products (e.g., canned goods, piece items) continue to sell with whole integer quantities (`1.000`, `2.000`) without rounding anomalies.

---

### 2.7 Suite 7: UI/UX, Theming & Responsiveness
- **TC-UI-01:** All Phase 07 views render correctly in Light Mode (`#F3F5F3` surface) and Dark Mode (`#111315` surface).
- **TC-UI-02:** Desktop sidebar in collapsed mode (64px) renders compact 28x28px MONO brand mark.
- **TC-UI-03:** Micro-interactions (hover, drawer slide, active button press) transition smoothly with 150ms ease.
- **TC-UI-04:** Responsive layout verification: Full-width table switches to compact cards on mobile viewports (<640px).

---

### 2.8 Suite 8: Flexible Industry Attributes & Restaurant Order Types
- **TC-ATTR-01 (Product Master Attributes):** Save and update `Product.AttributesJson` with size/color options (e.g. `{"sizes":["M","L"],"colors":["Blue","Black"]}`); verify JSON structure is validated and schema adheres to max 2,048 chars.
- **TC-ATTR-02 (Invoice Line Historical Snapshot):** Checkout completed with apparel item having `AttributesJson: {"size":"L","color":"Blue"}`; verify invoice item stores frozen snapshot. Subsequent edit to Product Master attributes does NOT alter the completed invoice item snapshot.
- **TC-ATTR-03 (Pharmacy Notes):** Complete prescription item sale capturing `AttributesJson: {"physician":"Dr. Mohamed","rxNumber":"RX-99182"}`; verify thermal receipt renders note line correctly under product name.
- **TC-REST-01 (Restaurant Order Types):** Select `Takeaway` on POS cart; verify `CompleteSaleCommand` persists `OrderType = "Takeaway"` on `SalesInvoices`.
- **TC-REST-02 (Order Type on Receipt):** Print 80mm thermal receipt; verify order type banner ("نوع الطلب: صالة" / "تيك أواي" / "دليفري") is printed clearly at the top of the receipt.
- **TC-REST-03 (Delivery Notes):** Select `Delivery` and enter delivery customer phone and address into `Notes`; verify notes are stored and printed on the ticket.
- **TC-REST-04 (Scope Boundary Guard):** Attempt to invoke table selection or kitchen display routes; verify system does not expose interactive table layout or KDS UI in Phase 07 (deferred per DEC-07-08).

---

## 3. Test Execution Matrix

| Test Suite | Execution Tool | Target Environment | Automated / Manual | Pass Criteria |
| :--- | :--- | :--- | :---: | :--- |
| **Backend Unit Tests** | `dotnet test` | `PosSystem.UnitTests` (In-Memory) | Automated | 100% Pass (431+ tests) |
| **Database Concurrency**| `dotnet test` | `PosSystem.SqlServerTests` (Local SQL) | Automated | Zero deadlocks under 10 concurrent sales |
| **API Integration** | WebApplicationFactory | Isolated Test Server | Automated | 100% Pass |
| **Frontend Specs** | Karma / Jasmine | ChromeHeadless | Automated | Zero spec failures |
| **80mm Receipt Print** | Chrome Print Preview | Thermal 80mm Roll Emulation | Manual / Visual | No trailing blank paper; exact 9 fields |
| **Scale Barcode Parsing**| Unit + UI Spec | Frontend Angular Test | Automated | Correct weight and product code extracted |
| **Attributes Snapshot** | Backend Unit + Integration| `PosSystem.UnitTests` | Automated | Immutability of completed line snapshots |
| **Restaurant Order Types**| Frontend Spec + API Test | Unit / Integration | Automated | OrderType persistence & receipt rendering |
