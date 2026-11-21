# Phase 08 — Existing POS Integration and Industry Workflows

**Document:** `08-POS-Integration-Industry-Workflows.md`  
**Location:** `Implementation-Plans/08-POS-Integration-Industry-Workflows.md`  
**Status:** Approved Implementation Plan  
**Phase Sequence:** Phase 08 of 16  
**Phase Classification:** Full-Stack (Backend POS Core Multi-Tenancy & Rules + Frontend Cashier Register & Extensions)  
**Prerequisites:** Phase 07 Store Branding & Settings Approved  
**Global Frontend Dependency:** Mandatory adherence to `Global-Frontend-UI-UX-Design-System.md`, collapsed sidebar standard, and cashier ergonomics preservation  
**Architectural Invariant:** 100% POS Business Logic Preservation Certified via POS Regression Testing; Target: Zero Retail Regressions  

---

## 1. Phase Overview

### 1.1 Objective
Seamlessly integrate the complete existing POS application engine into the multi-tenant architecture while certifying 100% preservation of all approved retail business rules and operational workflows. Concurrently, activate the **Hybrid POS Architecture**, introducing modular industry capabilities, product profiles, and specialized extension workflows without destabilizing the shared retail core or duplicating the Angular checkout interface.

### 1.2 Current Project Status
- The existing POS core is single-tenant but functionally mature (415 passing automated backend tests and 30 Playwright E2E suites).
- POS services, commands, queries, and repositories currently operate without tenant context filters.
- Cashier UI in `Frontend/src/app/features/pos/` is optimized for high-speed barcode checkout, physical scanner keystroke bursts, thermal printing, and draft sales.

### 1.3 Expected Outcome
- 100% preservation of all 10 mandatory POS business rules certified through complete regression test execution.
- All POS services, MediatR handlers, and repositories enforce the authenticated `TenantContext`.
- Hybrid POS Architecture operational: Shared POS Core + Industry Profiles + Industry Capabilities + Specialized Extensions.
- Priority Industry Groups integrated (Group 1: Generic Retail Foundation and Group 2: Beauty Retail / Perfumes) with product profile extensions.
- The existing Angular POS cashier experience remains 100% preserved and fully operational with dynamic multi-tenant branding.

---

## 2. Current State Audit & Business Rules Verification

### 2.1 Backend Existing State
The audit of `PosSystem.Application/Features/` and `PosSystem.Domain/Entities/` confirms the following implementation locations for POS business logic:
- **Sales & Drafts:** `Features/Sales/Commands/CreateSalesInvoiceCommand.cs` and `Features/Pos/Commands/SaveDraftSaleCommand.cs`.
- **Inventory & Receiving:** `Features/Purchases/Commands/ReceivePurchaseInvoiceCommand.cs` and `Features/Inventory/Services/InventoryService.cs`.
- **Purchase Cancellation:** `Features/Purchases/Commands/CancelPurchaseInvoiceCommand.cs`.
- **Customer Ledger:** `Features/Customers/Commands/AdjustCustomerBalanceCommand.cs`.
- **Barcode Sequences:** `Features/Barcodes/Services/BarcodeGeneratorService.cs`.
- **Returns Processing:** `Features/Returns/Commands/ProcessReturnCommand.cs`.

### 2.2 Frontend Existing State
- High-speed cashier interface: `Frontend/src/app/features/pos/pos.component.ts`.
- Barcode listeners: `camera-barcode-scanner.component.ts` and physical keyboard burst listeners.
- Receipt formatting: `thermal-printer.service.ts` (ESC/POS 80mm driver).

---

## 3. Scope

### 3.1 Included Work
1. **Multi-Tenancy Integration Across All 13 POS Areas:**
   - Sales, Sales Drafts, Products, Inventory, Purchases, Customers, Suppliers, Categories, Barcodes, Reports, Returns, Cashier Register, Thermal Printing.
2. **Certification of 10 Mandatory POS Business Rules:**
   - Rule 1: Drafts do not deduct stock/record payments; completed sales deduct full quantity; negative inventory allowed.
   - Rule 2: Full Sales Draft lifecycle (Create, Save, Reopen, Continue, Edit, Delete, Cancel).
   - Rule 3: Inventory record created only upon first confirmed purchase receiving.
   - Rule 4: Purchase invoice number is globally unique; cancellation reversed; cancellation blocked if reversal causes negative stock; Admin-only cancellation.
   - Rule 5: Customer `OutstandingBalance` automatically accrues credit invoice balances and reduces upon payment per revised ADR-011, while preserving independent manual adjustments.
   - Rule 6: Historical purchase cost permanently frozen in `SalesInvoiceItem.UnitPurchaseCost`.
   - Rule 7: Partial and full returns; refund priority pays down customer debt before cash refund.
   - Rule 8: Internal Code 128 barcodes start at 100001 per store, permanent reservation; separate manufacturer barcodes.
   - Rule 9: 100% tenant-scoped reports.
   - Rule 10: Existing Angular POS interface preserved.
3. **Hybrid POS Architecture Scaffolding:**
   - `IIndustryWorkflowRegistry` and `ICapabilityResolver`.
   - Group 1: Generic Retail Foundation (Standard Products, Barcodes, Units, Bundles).
   - Group 2: Beauty Retail / Perfumes (Volume, Fragrance Profile, Variants, Internal Barcodes).
4. **Product Profile Architecture:**
   - Standard Product Profile & Variant Product Profile.
5. **Testing & Certification:**
   - Complete POS Regression Test Suite execution targeting zero retail regressions.

### 3.2 Excluded Work
- Implementing all 12 proposed industry groups in a single release (staged rollout: Groups 1 & 2 in this phase; remaining groups in subsequent releases).
- Redesigning the Angular POS UI layout.

### 3.3 Dependencies & Prerequisites
- Phase 03 Multi-tenant database schema & Phase 07 dynamic tenant branding.

---

## 4. Architecture Design & Hybrid POS Structure

### 4.1 Hybrid POS Architecture Layers

```mermaid
graph TD
    subgraph Layer5["Layer 5: Industry User Experience"]
        SharedPOS["Shared POS Cashier Interface"]
        SpecializedPanels["Specialized Panels (Variant Selector, Scale Input)"]
    end

    subgraph Layer4["Layer 4: Industry Extensions"]
        ExtRegistry["Industry Workflow Registry"]
        BeautyExt["Beauty / Perfumes Extension"]
        FashionExt["Fashion Extension"]
    end

    subgraph Layer3["Layer 3: Industry Capabilities"]
        CapResolver["Capability Resolver (Industry Support + Subscription + Tenant Setting)"]
        CapVariants["product.variants"]
        CapWeighted["product.weighted"]
        CapBatches["inventory.batches"]
    end

    subgraph Layer2["Layer 2: Industry Catalog"]
        Catalog["Industry Catalog (Food, Beauty, Fashion, Healthcare, Tech, Food Service)"]
        Profiles["Industry Profiles & Subtypes"]
    end

    subgraph Layer1["Layer 1: Shared POS Core"]
        CoreSales["Sales & Drafts Engine"]
        CoreInv["Inventory & Receiving Engine"]
        CoreBarcodes["Barcode Engine (100001 Sequence)"]
        CorePurchases["Purchases & Cancellation Guard"]
    end

    Layer5 --> Layer4
    Layer4 --> Layer3
    Layer3 --> Layer2
    Layer4 --> Layer1
```

---

## 5. Mandatory Business Rules Enforcement Specification

### 5.1 Rule 4: Purchase Cancellation Negative Stock Guard
When an administrator requests cancellation of a received purchase invoice:
```csharp
public async Task<Result> Handle(CancelPurchaseInvoiceCommand request, CancellationToken ct)
{
    // 1. Verify user has Admin role
    if (!_currentUserService.IsInRole(RoleConstants.Admin) && !_currentUserService.IsInRole(RoleConstants.TenantOwner))
        throw new ForbiddenAccessException("Only administrators can cancel received purchase invoices.");

    var invoice = await _dbContext.PurchaseInvoices
        .Include(x => x.Items)
        .FirstOrDefaultAsync(x => x.Id == request.InvoiceId && x.TenantId == _tenantContext.TenantId, ct);

    if (invoice.Status != PurchaseInvoiceStatus.Received)
        throw new InvalidOperationException("Only received purchase invoices can be cancelled.");

    // 2. Validate that stock reversal will not make any item's stock negative
    foreach (var item in invoice.Items)
    {
        var inventory = await _dbContext.InventoryItems
            .FirstOrDefaultAsync(x => x.ProductId == item.ProductId && x.TenantId == _tenantContext.TenantId, ct);

        if (inventory != null && (inventory.Quantity - item.Quantity) < 0)
        {
            return Result.Failure($"Cannot cancel purchase invoice: Reversing {item.Quantity} units for product '{item.ProductId}' would drive inventory negative ({inventory.Quantity - item.Quantity}).");
        }
    }

    // 3. Deduct received stock and update status
    foreach (var item in invoice.Items)
    {
        var inventory = await _dbContext.InventoryItems.FirstAsync(x => x.ProductId == item.ProductId && x.TenantId == _tenantContext.TenantId, ct);
        inventory.Quantity -= item.Quantity;
    }

    invoice.Status = PurchaseInvoiceStatus.Cancelled;
    await _dbContext.SaveChangesAsync(ct);
    return Result.Success();
}
```

### 5.2 Rule 6: Historical Purchase Cost Freeze
```csharp
// When completing a sales invoice:
foreach (var cartItem in request.Items)
{
    var product = await _dbContext.Products.FirstAsync(p => p.Id == cartItem.ProductId && p.TenantId == _tenantContext.TenantId, ct);
    
    var invoiceItem = new SalesInvoiceItem
    {
        TenantId = _tenantContext.TenantId.Value,
        ProductId = product.Id,
        Quantity = cartItem.Quantity,
        UnitPrice = cartItem.UnitPrice,
        UnitPurchaseCost = product.PurchaseCost, // Permanently frozen historical cost snapshot
        Total = cartItem.Quantity * cartItem.UnitPrice
    };
    invoice.Items.Add(invoiceItem);
}
```

### 5.3 Rule 8: Barcode Sequence Isolation
- Code 128 internal barcodes are assigned via `TenantBarcodeCounters` starting at `100001`.
- Numbers are permanently reserved in `BarcodeReservations` and never recycled or reassigned even if a product is soft-deleted.

---

## 6. Backend Implementation

### 6.1 Industry Extension Architecture
- `src/PosSystem.Application/Modules/POS/Industry/`:
  - `Abstractions/IIndustryExtension.cs`
  - `Abstractions/IIndustryWorkflowRegistry.cs`
  - `Implementations/GenericRetailExtension.cs`
  - `Implementations/BeautyRetailExtension.cs`
- Entity Extensions:
  - `ProductVariant.cs` (`Id`, `TenantId`, `ProductId`, `SKU`, `Barcode`, `VariantName`, `SellingPrice`, `PurchaseCost`).
  - `VariantInventoryItem.cs` (`Id`, `TenantId`, `ProductVariantId`, `Quantity`).

---

## 7. Frontend Implementation

### 7.1 Existing Cashier Interface Preservation
- In `Frontend/src/app/features/pos/pos.component.ts`:
  - 100% of existing keyboard shortcuts (`F2` Fast Cash, `F3` Customer, `F4` Discount, `F7` Lock Screen, `F9` Drafts) are preserved.
  - Barcode scanner event listener latency remains under 50ms.
- **Dynamic Extension Injection:**
  - When active store has `product.variants` capability enabled, clicking a product with variants opens the `VariantSelectorModalComponent` rather than immediately adding to cart.

### 7.2 Desktop Host & Offline Compatibility Architecture
To guarantee that the exact same Angular POS frontend is 100% reusable within the Windows Desktop application (WPF + WebView2 in Phase 13) without creating a separate POS codebase:
1. **Transport Abstraction in `PosService`:**
   - The Angular `PosService` (`Frontend/src/app/core/services/pos.service.ts`) communicates via standard HTTP REST endpoints (`/api/pos/drafts`, `/api/pos/complete-sale`, `/api/barcodes/lookup`).
   - In Cloud Web mode, requests resolve to the central cloud API (`https://api.finzone.com`).
   - In Desktop mode, WebView2 routes these identical requests to the local .NET 10 runtime (`http://127.0.0.1:<LocalPort>`) or virtual host bridge, keeping frontend TypeScript logic 100% identical.
2. **Offline-Safe POS State Machine:**
   - The cashier register state machine (cart items, active draft, fast barcode entry, split tender calculations) remains purely client-side in Angular signals and component state.
   - Offline status and sync indicators (designed in Phase 13/14) bind directly to application shell state without altering cashier checkout workflows.
3. **Receipt and Peripheral Abstraction:**
   - `ThermalPrinterService` and `PrintManagerService` maintain standard ESC/POS 80mm layout generation (strictly the 9 approved fields). In Desktop mode, print payloads can be handled either via WebView2 printing or intercepted by the local .NET runtime for direct raw Windows spooler printing.
4. **Preservation of 10 Mandatory POS Rules in Both Online and Offline Contexts:**
   - Every rule (negative stock sales, draft non-deduction, historical cost freezing, code 128 sequences, customer balance decoupling) must be enforced identically by the local offline engine as on the central cloud backend. Zero divergence is tolerated.

### 7.3 Global UI/UX Design System Integration & Cashier Ergonomics
The POS cashier interface must strictly adhere to the Global UI/UX Design System standard (`Global-Frontend-UI-UX-Design-System.md`):

1. **Floating Application Shell & Collapsed Sidebar:**
   - The POS register workspace mounts inside `AppShellComponent`.
   - On desktop viewports (`>= 1024px`), the `FloatingSidebarComponent` is **collapsed by default (64px)** to maximize horizontal screen real estate for the cart and product grid.
   - Expanding the sidebar occurs on-demand via toggle button or shortcut (`Ctrl + \`), floating smoothly over the content without shifting layout or causing dropped keystrokes.
2. **Category & Product Navigation:**
   - Sub-category navigation uses `PillTabsComponent` with horizontal scroll support and smooth active pill indicators (`rounded-full`).
   - Product browsing grid consumes `ResponsiveGridComponent` with high-contrast cards, thumbnail images, product name, and monospace price tag.
3. **Modal Dialogs & Drawers:**
   - Variant Selection: `VariantSelectorModalComponent` wraps `AppModalComponent` (`rounded-3xl`, deep charcoal overlay `bg-[#17191C]/60`, focus trap, Escape key close).
   - Active Drafts Drawer: Reuses `DrawerComponent` sliding smoothly from trailing edge (`F7`/`F9`), listing suspended tickets with time elapsed and total.
   - Settlement / Split Payment Modal: Reuses `AppModalComponent` with large monospace balance remaining and full pill payment triggers (`AppButtonComponent`).
4. **Ergonomics & Performance Invariants:**
   - **Zero GPU Blur Filters:** In accordance with the design system, `backdrop-blur-*` filters are completely omitted to ensure 60fps responsiveness on low-power all-in-one touch POS terminals.
   - **Strict Western Digits:** All item prices, line totals, barcode sequences, cash tender inputs, and change balances must display standard Western Arabic numerals (`0-9`).
   - **Full Pill Buttons:** All action buttons (`F2` Complete Sale, `F4` Discount, `F9` Drafts) use `rounded-full` geometry with Electric Lime (`#E9FF78`) for primary completion.
   - **Keyboard & Scanner Focus Integrity:** Barcode scanner keystroke burst listeners and function key shortcuts remain 100% active and uninhibited by design system components.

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

## 8. Industry Impact & Prioritized Groups

### 8.1 Group 1: Generic Retail Foundation (Standard Retail)
- Products, Barcodes, Categories, Standard Inventory, Thermal Receipts.
- Status: Fully supported by Shared Core.

### 8.2 Group 2: Beauty Retail (Perfumes & Cosmetics)
- Supports Fragrance Profiles, Bottle Volumes (50ml, 100ml), and product variants with distinct internal barcodes.
- Supplier remains purchasing reference; Brand is a product attribute.

---

## 9. File Change Matrix

| File Path | Action | Responsible Module | Reason | Expected Changes | Risk |
|:---|:---|:---|:---|:---|:---|
| `Backend/src/PosSystem.Domain/Entities/ProductVariant.cs` | Create | POS / Industry | Domain entity | Holds product variants for Fashion/Beauty | Medium |
| `Backend/src/PosSystem.Application/Features/Sales/Commands/CreateSalesInvoiceCommand.cs` | Modify | POS Core | Multi-tenancy | Scopes sale to TenantId, freezes UnitPurchaseCost | High |
| `Backend/src/PosSystem.Application/Features/Purchases/Commands/CancelPurchaseInvoiceCommand.cs` | Modify | POS Core | Invariant guard | Enforces Admin role and negative stock check | High |
| `Backend/src/PosSystem.Application/Features/Barcodes/Services/BarcodeGeneratorService.cs` | Modify | POS Core | Multi-tenancy | Scopes sequence to TenantBarcodeCounter (100001) | High |
| `Backend/src/PosSystem.Infrastructure/Services/InventoryService.cs` | Modify | POS Core | Concurrency & Tenant | Updates raw SQL to include TenantId parameter | High |
| `Frontend/src/app/features/pos/pos.component.ts` | Modify | Frontend POS | Integration | Connects dynamic tenant branding and variant modal | Medium |
| `Frontend/src/app/features/pos/components/variant-selector-modal.component.ts` | Create | Frontend POS | Specialized UI | Variant selection reusing AppModalComponent and pill design tokens | Low |

---

## 10. Implementation Task Breakdown

- **Task 08.1:** Audit all POS MediatR commands and queries ensuring `_tenantContext.TenantId` is enforced.
- **Task 08.2:** Implement Rule 4 Purchase Cancellation Negative Stock Guard in `CancelPurchaseInvoiceCommandHandler`.
- **Task 08.3:** Implement Rule 6 Historical Purchase Cost Freezing in `CreateSalesInvoiceCommandHandler`.
- **Task 08.4:** Refactor Barcode Generator to use tenant counter starting at `100001`.
- **Task 08.5:** Implement `ProductVariant` entity and Beauty Retail extension.
- **Task 08.6:** Integrate Variant Selector modal into Angular POS cashier page conforming to `AppModalComponent` and Global UI/UX pill button styling.
- **Task 08.7:** Execute full POS regression suite and Playwright E2E tests.

---

## 11. Testing Strategy

1. **POS Regression Suite (415 Tests):** Execute complete test suite verifying zero regressions across existing functionality.
2. **Negative Stock Sales Test:**
   - Product has 0 stock -> Complete sales invoice with quantity 3 -> Assert sale succeeds, inventory becomes -3.
3. **Purchase Cancellation Guard Test:**
   - Receive purchase of 10 units (stock = 10).
   - Sell 5 units (stock = 5).
   - Attempt cancelling purchase invoice (reversing 10 would cause stock to be -5) -> Assert cancellation is rejected with descriptive error.
4. **Historical Cost Freeze Test:**
   - Complete sale of Product at PurchaseCost = $10.
   - Update Product PurchaseCost to $15.
   - Query original sales invoice item -> Assert `UnitPurchaseCost` remains $10.
5. **Customer Credit Balance Integration Test (ADR-011):**
   - Complete credit sale for Customer -> Assert Customer `OutstandingBalance` increases by invoice `RemainingAmount`.
   - Tender invoice payment -> Assert Customer `OutstandingBalance` decreases by payment amount.
   - Execute manual adjustment -> Assert balance updates independently.

---

## 12. Acceptance Criteria

1. Target achieved: Zero retail regressions verified through the complete POS regression test suite.
2. All 10 approved POS business rules pass automated verification.
3. Completed sales allow negative stock without blocking cashiers.
4. Purchase cancellation is rejected if inventory reversal drives stock negative.
5. Historical costs remain permanently frozen on sales invoice lines.
6. Internal barcodes allocate monotonically starting at 100001 per store.
7. Existing cashier UI workflows remain fast, intuitive, and unbroken.

---

## 13. Risks and Mitigations

| Risk | Severity | Mitigation Strategy |
|:---|:---|:---|
| Performance regression during peak checkout | High | Keep all cashier checkout queries lightweight; avoid loading heavy navigation graphs. |
| Negative stock calculation drift | Medium | Enforce atomic updates using SQL Server `UPDLOCK, ROWLOCK` in inventory operations. |

---

## 14. Documentation Requirements

- POS Business Logic Invariants Specification.
- Hybrid POS Architecture Developer Guide.
- POS Regression Test Evidence Report.

---

## 15. Phase Closure Report & Definition of Done

Phase 08 is complete when:
- All 13 POS operational areas are fully tenant-isolated.
- All 10 mandatory POS rules are certified via passing tests.
- Generic and Beauty retail extensions are operational.
- Playwright E2E checkout workflows pass cleanly.
- Phase 08 Certification Report is reviewed and approved.
