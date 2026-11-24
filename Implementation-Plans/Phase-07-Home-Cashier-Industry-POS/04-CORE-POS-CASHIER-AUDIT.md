# MONO – Phase 07 Pre-Implementation Audit
# Document 04: Core POS & Cashier Experience Audit

**Document ID:** MONO-P07-AUDIT-04  
**Audit Date:** 2026-11-22  
**Target Module:** `Frontend/src/app/features/pos/` & `Backend/src/PosSystem.Application/Features/Pos/`  
**Classification:** Core POS Engine Forensic Audit & Preservation Mandate  

---

## 1. Core POS Architecture & Preservation Mandate

The Core POS Register represents the central revenue engine of the MONO system. It embodies proven operational retail invariants refined across multiple iterations.

> [!IMPORTANT]
> **Strict Preservation Rule for Phase 07:**
> Phase 07 must preserve 100% of the proven cashier workflows, business rules, transaction boundaries, and the universal continuous-roll thermal printing engine. Under no circumstances may Phase 07 replace the Core POS or destabilize its existing transactional integrity.

```mermaid
graph LR
    subgraph Cashier_Workspace["Cashier POS Workspace (Angular 19)"]
        BarcodeScanner["Barcode Scanning / Buffer Wedge"]
        ProductLookup["Product Search & Catalog"]
        CartSignal["Reactive Shopping Cart Signal"]
        DraftManager["Draft Persistence Drawer"]
        CheckoutDrawer["Payment Drawer (Cash / Wallet / Credit)"]
    end

    subgraph Backend_Pipeline[".NET 10 Transaction Pipeline"]
        CompleteSale["CompleteSaleCommand (MediatR)"]
        DuplicateAgg["Duplicate Line Aggregator"]
        AtomicDeduct["DeductStockAtomicAsync (Raw SQL)"]
        FreezeCost["Historical Purchase Cost Freezing"]
        CustomerAdjust["Customer Balance Adjustment"]
        ReceiptEngine["GetSimpleReceiptQuery (Decision 07)"]
    end

    CartSignal --> CompleteSale
    CompleteSale --> DuplicateAgg
    DuplicateAgg --> AtomicDeduct
    CompleteSale --> FreezeCost
    CompleteSale --> CustomerAdjust
    CompleteSale --> ReceiptEngine
```

---

## 2. Cashier Experience & Workflow Audit

### 2.1 Workspace Structure & Layout
- **Component:** [pos-cashier-register.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/pos/pos-cashier-register.component.ts) (1,300+ lines).
- **Layout Paradigm:** Full-height split workspace tailored for rapid touch and keyboard operation:
  - **Right Panel (Cart & Totals):** Itemized line items list, quantity counters, line totals, customer selector, running subtotal, and large primary action button ("إتمام البيع - F9").
  - **Left Panel (Product Input & Catalog):** Quick search bar, barcode scanner input, industry profile badge, capabilities strip, category pills, and product grid.
  - **Header Controls:** Terminal Lock button, Active Drafts button (with badge counter), Store Industry Badge, and Cashier identity indicator.

### 2.2 Product Search & Barcode Scanning
- **Hardware Wedge Scanning:** Component listens to global `keydown` events, buffering rapid keystrokes (<50ms between keys) terminating with `Enter`, instantly adding the matched product to the cart without focusing an input.
- **Camera Scanning:** Integrated via `@zxing/browser` in `<app-product-search>`, allowing mobile/tablet devices to scan barcodes via rear camera.
- **Product Search:** Real-time debounced typeahead searching product name or barcode.

### 2.3 Cart Operations & Quantity Adjustments
- **Duplicate Line Aggregation:** If a product is scanned or selected multiple times, the cart automatically increments the quantity of the existing line rather than creating duplicate lines.
- **Controls:** Fast `+` and `-` buttons, direct numeric entry, and a trash-can delete button per line.

### 2.4 Pricing, Discounts & Taxes (GAP ANALYSIS)
- **Line Total Formula:** `LineTotal = QuantitySold * SellingPricePerUnit`.
- **Taxes:** **NO TAX CALCULATION MECHANISM EXISTS**. Sales invoices and items have no VAT or tax percentage fields. The system operates on tax-inclusive gross amounts.
- **Discounts:** **NO FORMAL DISCOUNT MECHANISM EXISTS**. The current checkout pipeline does not support line-item percentage discounts or invoice-level promotional discounts.

### 2.5 Draft Invoices Lifecycle (DEC-04)
- **Creation / Update:** Unfinished transactions can be saved as a Draft via `POST /api/v1/pos/drafts` or `PUT /api/v1/pos/drafts/{id}`.
- **Stock Invariant:** Saving a draft **DOES NOT touch physical inventory** and does not record revenue.
- **Drawer Access:** Active drafts are monitored in [active-drafts-drawer.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/pos/active-drafts-drawer.component.ts), allowing single-click reopening.
- **Deletion:** Discarding a draft invokes `DELETE /api/v1/pos/drafts/{id}` without any inventory reversal.

### 2.6 Multi-Tender Payment Processing
- **Supported Payment Tenders:** Cash (`Cash`) and Electronic Wallets (`ElectronicWallet` - InstaPay, Vodafone Cash) defined in [PaymentMethod.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Constants/PaymentMethod.cs).
- **Split Tenders:** Checkout supports split payments (e.g., 500 EGP cash + 300 EGP electronic wallet).
- **Credit Sales (On Account):** If `TotalAmount > PaidAmount`, the sale is categorized as `PartiallyPaid` or `Unpaid`. If a customer is linked, the remaining amount is automatically debited to the customer's balance.
- **Overpayment Guard:** [CompleteSaleCommandValidator.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Pos/Commands/CompleteSale/CompleteSaleCommand.cs#L80-L84) strictly rejects any payment sum exceeding the invoice total (`OVERPAYMENT_NOT_ALLOWED`).

---

## 3. Business Invariants & Transaction Boundaries

The checkout transaction logic in [CompleteSaleCommandHandler.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Pos/Commands/CompleteSale/CompleteSaleCommand.cs#L52-L150) enforces strict enterprise rules:

### 3.1 Transaction Boundary (`BeginTransactionAsync`)
Checkout executes inside an atomic database transaction:
```csharp
await using var transaction = await _context.BeginTransactionAsync(cancellationToken);
try {
    // 1. Validation & Duplicate line aggregation
    // 2. Atomic stock deduction
    // 3. Freeze historical purchase cost
    // 4. Transition status to Completed
    // 5. Record initial payments
    // 6. Adjust customer balance
    await _context.SaveChangesAsync(cancellationToken);
    await transaction.CommitAsync(cancellationToken);
} catch {
    await transaction.RollbackAsync(cancellationToken);
    throw;
}
```

### 3.2 Duplicate Line Aggregation Pipeline (DEC-04 & DEC-05)
Before touching stock, all invoice items are grouped by product ID to prevent deadlocks:
```csharp
var stockDeductions = invoice.Items
    .GroupBy(i => i.ProductId)
    .Select(g => new StockDeductionItem(g.Key, g.Sum(x => x.QuantitySold)))
    .ToList();
await _inventoryService.DeductStockAtomicAsync(stockDeductions, cancellationToken);
```

### 3.3 Negative Inventory Support (Core Retail Invariant)
- **Principle:** In high-speed retail (supermarket, roastery, pharmacy), a cashier must **never be blocked from completing a sale** because an inventory count was delayed or stock is unrecorded.
- **Backend Evidence:** [InventoryService.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Services/InventoryService.cs#L81-L93) uses an atomic SQL `UPDATE` that allows `AvailableQuantity` to become negative:
  ```sql
  UPDATE InventoryItems 
  SET AvailableQuantity = AvailableQuantity - {Quantity}, LastUpdatedUtc = {now} 
  WHERE ProductId = {ProductId} AND TenantId = {TenantId}
  ```
- If no inventory record exists for the product, it atomically inserts a new `InventoryItem` with negative quantity.

### 3.4 Historical Purchase Cost Freezing (Profit Integrity)
At completion time, `UnitPurchaseCost` is frozen on every line item using the product's `DefaultPurchasePrice` at that instant. Subsequent changes to product costs do not alter historical invoice profits.

### 3.5 Customer Outstanding Balance Adjustment
If the invoice is completed with an outstanding balance (`RemainingAmount > 0`) and has an assigned customer:
```csharp
customer?.AdjustBalance(invoice.RemainingAmount);
```
Customer balance updates are atomically bundled into the checkout transaction.

---

## 4. Protected Printing System Architecture

> [!CAUTION]
> **PROTECTED FUNCTIONALITY:**
> The current thermal receipt printing implementation is battle-tested, solves browser-specific rendering bugs, and must be preserved without regression.

### 4.1 Universal CSS `@page` Thermal Printing Subsystem
- **Services:**
  - [PrintManagerService.ts](file:///d:/Projects/Finzone/Frontend/src/app/core/services/print-manager.service.ts) (276 lines).
  - [ThermalPrinterService.ts](file:///d:/Projects/Finzone/Frontend/src/app/core/services/thermal-printer.service.ts) (130 lines).
- **Core Problems Solved:**
  1. **Chromium `@page` Compliance:** Dynamically injects clean top-level `@page { size: 80mm ${heightMm}mm; margin: 0; }` into `document.head` without invalid `!important` flags.
  2. **80mm Continuous Roll Height Calculation:** [PrintManagerService.ts](file:///d:/Projects/Finzone/Frontend/src/app/core/services/print-manager.service.ts#L45-L100) measures the exact natural millimeter height of the rendered receipt off-screen, adding a 5mm breathing margin to eliminate trailing blank paper on thermal roll cutters.
  3. **Screen Style Isolation:** Listens to `window.onafterprint` and `matchMedia('print')` to cleanly purge print styles immediately after print dialog dismissal, preventing layout contamination in normal UI.

### 4.2 Decision 07 Simple Receipt Compliance
- **Component:** [simple-receipt-modal.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/pos/simple-receipt-modal.component.ts).
- **DTO:** [SimpleSalesReceiptDto](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Pos/DTOs/PosDTOs.cs#L61-L68).
- **Strict 9-Field Specification:**
  1. `StoreName` (اسم المتجر)
  2. `InvoiceNumber` (رقم الفاتورة)
  3. `DateTimeLocal` (التاريخ والوقت بتوقيت القاهرة)
  4. `Items[].ProductName` (اسم الصنف)
  5. `Items[].Quantity` (الكمية)
  6. `Items[].UnitSellingPrice` (سعر الوحدة)
  7. `TotalAmount` (الإجمالي المطلوب)
  8. `PaidAmount` (المدفوع)
  9. `RemainingAmount` (المتبقي الآجل)
- All other details (cashier phone, customer address, payment breakdown) are deliberately omitted per Decision 07 to produce an ultra-compact receipt for 80mm thermal rolls.

---

## 5. Components & Services Preservation Checklist

The following components and services must remain completely protected during Phase 07:

- [x] [PrintManagerService.ts](file:///d:/Projects/Finzone/Frontend/src/app/core/services/print-manager.service.ts) (Zero modifications to roll measurement logic).
- [x] [ThermalPrinterService.ts](file:///d:/Projects/Finzone/Frontend/src/app/core/services/thermal-printer.service.ts) (Zero modifications to thermal print pipeline).
- [x] [simple-receipt-modal.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/pos/simple-receipt-modal.component.ts) (Preserve 9 approved receipt fields).
- [x] [CompleteSaleCommand.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Pos/Commands/CompleteSale/CompleteSaleCommand.cs) (Preserve duplicate line aggregation, atomic SQL deduction, and transaction boundaries).
- [x] [InventoryService.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Services/InventoryService.cs) (Preserve negative inventory support and SQL tenant predicates).
- [x] [SaveSalesDraftCommand.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Pos/Commands/SaveSalesDraft/SaveSalesDraftCommand.cs) (Preserve stock-neutral draft persistence).
