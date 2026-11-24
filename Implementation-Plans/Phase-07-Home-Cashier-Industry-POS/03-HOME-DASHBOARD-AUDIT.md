# MONO – Phase 07 Pre-Implementation Audit
# Document 03: Home & Operational Dashboard Audit

**Document ID:** MONO-P07-AUDIT-03  
**Audit Date:** 2026-11-22  
**Target Component:** `Frontend/src/app/features/dashboard/dashboard-overview.component.ts` & `Backend/src/PosSystem.Api/Controllers/DashboardController.cs`  
**Classification:** Operational Dashboard Forensic Audit  

---

## 1. Existing Dashboard Architecture

The operational dashboard serves as the primary operational hub and post-authentication landing view in MONO POS.

```mermaid
graph TD
    User([Authenticated Operator])
    Guard{Section.Dashboard Guard}
    DashComp[DashboardOverviewComponent]
    DashSvc[DashboardService]
    
    subgraph Backend_APIs[Backend REST APIs]
        SummaryApi["GET /api/v1/dashboard/daily-summary<br/>(Policy: Section.Dashboard)"]
        TodayInvoicesApi["GET /api/v1/pos/invoices/today<br/>(Policy: Section.Sales)"]
        DraftsApi["GET /api/v1/pos/drafts<br/>(Policy: Section.Sales)"]
        InventoryApi["GET /api/v1/inventory<br/>(Policy: Section.Inventory)"]
    end

    User -->|Route /dashboard| Guard
    Guard -->|Authorized| DashComp
    DashComp --> DashSvc
    DashSvc --> SummaryApi
    DashSvc --> TodayInvoicesApi
    DashSvc --> DraftsApi
    DashSvc --> InventoryApi
```

### File References
- **Frontend Route:** [app.routes.ts](file:///d:/Projects/Finzone/Frontend/src/app/app.routes.ts#L45-L49):
  ```typescript
  {
    path: 'dashboard',
    loadComponent: () => import('./features/dashboard/dashboard-overview.component').then((m) => m.DashboardOverviewComponent),
    canActivate: [sectionGuard('Dashboard')],
  }
  ```
- **Primary Component:** [dashboard-overview.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/dashboard/dashboard-overview.component.ts) (836 lines, Standalone, ChangeDetection: Default).
- **Client Service:** [dashboard.service.ts](file:///d:/Projects/Finzone/Frontend/src/app/core/services/dashboard.service.ts) (154 lines).
- **Backend Controller:** [DashboardController.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Api/Controllers/DashboardController.cs#L11-L24) (24 lines).
- **Backend Query:** [GetDailySummaryQuery.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Pos/Queries/GetDailySummary/GetDailySummaryQuery.cs) (81 lines).

---

## 2. Summary Metrics Cards & Cairo Day Bounding

### 2.1 The 5 Primary Metrics + 1 Conditional Card
The operational dashboard renders a 6-card responsive grid:

| Card Number | Metric Name | Data Binding | Domain Source / Logic | Currency / Format |
| :---: | :--- | :--- | :--- | :---: |
| **Card 1** | إجمالي مبيعات اليوم (Total Sales Today) | `summary()?.totalSalesAmount` | Sum of `TotalAmount` for completed sales today | `1.2-2` ج.م (EGP) |
| **Card 2** | المقبوضات النقدية (Cash Tenders) | `summary()?.cashPaymentsTotal` | Sum of `SalePayment` where `PaymentMethod == 'Cash'` | `1.2-2` ج.م (EGP) |
| **Card 3** | المحافظ الإلكترونية (Electronic Wallets)| `summary()?.electronicWalletPaymentsTotal` | Sum of `SalePayment` where `PaymentMethod == 'ElectronicWallet'` | `1.2-2` ج.م (EGP) |
| **Card 4** | المتبقي الآجل اليوم (Remaining Credit) | `summary()?.totalRemainingAmount`| Sum of `RemainingAmount` for unpaid/partially paid sales | `1.2-2` ج.م (EGP) |
| **Card 5** | عدد فواتير اليوم (Invoices Count) | `summary()?.totalInvoicesCount` | Count of completed sales invoices today | Integer (فاتورة) |
| **Card 6** | المسودات المعلقة (Active Drafts) | `activeDraftsCount()` | Count of open drafts; **Visible only if user has `Section.Sales`** | Integer (مسودة) |

### 2.2 Cairo Local Calendar Bounding (DEC-12)
All daily metrics are strictly bounded by Cairo calendar midnight to midnight (`Africa/Cairo` / `Egypt Standard Time`):
- Implemented in [GetDailySummaryQuery.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Pos/Queries/GetDailySummary/GetDailySummaryQuery.cs#L27-L34):
  ```csharp
  var cairoZone = GetSimpleReceiptQueryHandler.GetCairoTimeZone();
  var cairoNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, cairoZone);
  var cairoStartOfDay = cairoNow.Date;
  var cairoEndOfDay = cairoStartOfDay.AddDays(1);
  var utcStart = TimeZoneInfo.ConvertTimeToUtc(cairoStartOfDay, cairoZone);
  var utcEnd = TimeZoneInfo.ConvertTimeToUtc(cairoEndOfDay, cairoZone);
  ```
- Ensures accurate synchronization regardless of server UTC time shifts or day transitions.

---

## 3. Detailed Audit Findings & Gaps

### 3.1 Profit Statistics: ZERO Dashboard Support (CRITICAL GAP)
- **Current Behavior:** The operational dashboard contains **no profit cards, profit percentages, or cost margin summaries**.
- **Backend Evidence:** [GetDailySummaryQuery.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Pos/Queries/GetDailySummary/GetDailySummaryQuery.cs#L72-L79) constructs `DailySalesSummaryDto`:
  ```csharp
  return new DailySalesSummaryDto(
      cairoStartOfDay.ToString("yyyy-MM-dd"),
      totalSales,
      totalPaid,
      totalRemaining,
      invoiceCount,
      cashTotal,
      walletTotal);
  ```
- **Context:** Profit is only computed in `SalesController` (`GET /api/v1/sales` and `GET /api/v1/sales/report`).
- **Phase 07 Requirement:** Store Administrators and Owners require visibility into today's gross profit on the dashboard. However, **cashiers must never see store profit or cost margins**. This requires role-scoped aggregation in Phase 07.

---

### 3.2 Store Information & Cashier Context (MISSING)
- **Current Header:**
  - Displays static title: `لوحة العمليات اليومية` (Daily Operations Dashboard).
  - Displays pill: `توقيت القاهرة (DEC-12)`.
  - Subtitle: `ملخص مبيعات ونشاط المتجر لهذا اليوم`.
- **Missing Information:**
  - Active Store Name (e.g., "سوبرماركت النصر - فرع المعادي").
  - Current store business activity / industry subtype (e.g., "سوبرماركت وهايبر ماركت").
  - Active cashier full name and active terminal session ID.
- **Impact:** In multi-store deployments, operators cannot immediately confirm which store's dashboard they are inspecting without looking at the topbar dropdown.

---

### 3.3 Low Stock Alerts: Performance Defect (DEFECTIVE IMPLEMENTATION)
- **Current Implementation:** In [dashboard.service.ts](file:///d:/Projects/Finzone/Frontend/src/app/core/services/dashboard.service.ts#L105-L126), the dashboard loads the **entire physical stock catalog** of the store via `GET /api/v1/inventory`, and filters it on the client:
  ```typescript
  const lowStock: LowStockAlertItemDto[] = inventory
    .filter((item) => item.availableQuantity <= 5)
    .sort((a, b) => a.availableQuantity - b.availableQuantity);
  ```
- **Technical Risk:** If a merchant has 10,000 products, the dashboard downloads several megabytes of JSON every 30 seconds just to find the 5 items below threshold!
- **Phase 07 Requirement:** Introduce a dedicated, indexed backend endpoint:
  ```
  GET /api/v1/dashboard/low-stock?threshold=5&limit=10
  ```

---

### 3.4 Live Completed Invoices Feed & Instant Printing
- **Implementation:** [dashboard-overview.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/dashboard/dashboard-overview.component.ts#L306-L400) renders a full-width responsive table of today's completed sales.
- **Search Filtering:** Live client-side search by invoice number or customer name.
- **Instant Actions:**
  1. Clickable invoice number navigating to `/sales/:id`.
  2. Copy invoice button (`<app-copy-invoice-button>`).
  3. Reprint receipt button opening `<app-simple-receipt-modal>` (Decision 07 compliant).

---

## 4. Multi-Role & Sales Visibility Enforcement

### 4.1 Permission Scoping Matrix

| Role / Permission | Access to `/dashboard` | Sales Summary Data Visible | Today's Invoices Feed Visible | Active Drafts Card Visible |
| :--- | :---: | :---: | :---: | :---: |
| **TenantOwner** | Yes | All store sales | All store completed invoices | Yes |
| **StoreManager (AllSales)**| Yes | All store sales | All store completed invoices | Yes |
| **Cashier (OwnSalesOnly)** | Yes | **Own completed sales only** | **Own completed invoices only** | Yes (Own drafts) |
| **StockClerk (Inventory Only)**| Yes | Store sales (if Dashboard perm) | Hidden (403 avoided via client guard) | Hidden |
| **No Dashboard Permission** | Blocked (`403` / Redirect) | N/A | N/A | N/A |

### 4.2 Backend Enforcement Evidence
In [GetDailySummaryQuery.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Pos/Queries/GetDailySummary/GetDailySummaryQuery.cs#L42-L56), sales visibility is strictly enforced by the backend before returning data:
```csharp
invoicesQuery = await _salesVisibilityService.ApplySalesFilterAsync(invoicesQuery, cancellationToken);
// If OwnSalesOnly, paymentsQuery filters strictly by invoiceIds belonging to the user
```
This guarantees that even if a cashier calls `GET /api/v1/dashboard/daily-summary` directly, they receive metrics calculated **strictly from their own sales**.

---

## 5. Navigation & Landing Workflow Verification

The audit verified whether the system adheres to intended navigation rules:

1. **Full Login (`SystemPinLoginComponent`):**
   - [system-pin-login.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/auth/system-pin-login.component.ts#L418-L440): Routes to `/dashboard` if `hasSection('Dashboard')` is true. If false, falls back to `/pos` or `/products`. **Does not auto-launch POS**.
2. **Terminal PIN Unlock (`TerminalLockModalComponent`):**
   - [terminal-lock-modal.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/pos/terminal-lock-modal.component.ts#L304-L308): Upon valid PIN verification, restores the operator to `/dashboard` (or accessible section). **Does not force POS**.
3. **Explicit POS Launch:**
   - Operators launch POS explicitly by clicking the "عملية بيع سريعة" (Quick Sale) button or pressing global hotkey `F2`, navigating to `/pos?newSale=true`.
4. **Unauthorized Route Protection:**
   - [section.guard.ts](file:///d:/Projects/Finzone/Frontend/src/app/core/guards/section.guard.ts) blocks navigation to any section the operator is not assigned to.
