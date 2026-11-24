# MONO – Phase 07 Pre-Implementation Audit
# Document 05: Industry-Specific POS Experiences & Capabilities Audit

**Document ID:** MONO-P07-AUDIT-05  
**Audit Date:** 2026-11-22  
**Target Entities:** `Industry`, `BusinessSubtype`, `TenantIndustryProfile`  
**Classification:** Industry Architecture & Capability-Driven POS Audit  

---

## 1. Core Architectural Mandate

> [!IMPORTANT]
> **One Shared Core POS with Industry Capabilities:**
> Phase 07 mandates **One Unified POS Register** that adapts its behavior, data capture, and cashier interactions based on dynamic, backend-driven industry capabilities. The system strictly rejects duplicating separate POS applications for each industry.

```mermaid
graph TD
    StoreProfile["Active Store TenantIndustryProfile<br/>(IndustryCode, SubtypeCode, CapabilitiesJson)"]
    
    subgraph Shared_Core_POS["Shared Core POS Engine (Preserved)"]
        CartEngine["Shopping Cart & Duplicate Aggregator"]
        CheckoutEngine["Atomic Checkout & Stock Deduction"]
        PrintEngine["80mm Thermal Receipt Engine"]
    end
    
    subgraph Dynamic_Capability_Slots["Dynamic Capability UI Slots"]
        ScaleSlot["Slot: Weight Scale / Decimal Input<br/>(Supermarket & Roastery)"]
        VariantSlot["Slot: Size & Color Matrix<br/>(Fashion & Apparel)"]
        PrescriptionSlot["Slot: Prescription & Batch Note<br/>(Pharmacy)"]
        SerialSlot["Slot: Serial / IMEI Capture<br/>(Electronics)"]
        TableSlot["Slot: Table / Order Mode Selector<br/>(Restaurant & Cafe)"]
    end

    StoreProfile --> Dynamic_Capability_Slots
    Dynamic_Capability_Slots --> Shared_Core_POS
```

---

## 2. Existing Industry Catalog Inventory

All 6 active industries and 13 business activity subtypes currently seeded in [ApplicationDbContextInitializer.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Persistence/ApplicationDbContextInitializer.cs#L483-L706) are audited below:

### Industry 1: `RETAIL_FOOD` (تجارة المواد الغذائية والتموينية)
- **English Name:** Food & Beverage Retail
- **Icon:** `shopping-cart` | **Display Order:** 1

| Subtype Code | Arabic Name | English Name | Enabled Capabilities JSON | Default Config JSON |
| :--- | :--- | :--- | :--- | :--- |
| `FOOD_SUPERMARKET` | سوبرماركت وهايبر ماركت | Supermarket & Hypermarket | `["ExpiryTracking", "WeightScale", "BarcodeScanning", "BatchTracking"]` | `{"defaultUnit": "Piece", "allowDecimalQuantity": true, "enableWeightBarcode": true}` |
| `FOOD_GROCERY` | بقالة وتموينات | Grocery & Mini Market | `["BarcodeScanning", "QuickCheckout"]` | `{"defaultUnit": "Piece", "allowDecimalQuantity": false}` |
| `FOOD_ROASTERY` | محمصة ومكسرات وعطارة | Roastery & Nuts | `["WeightScale", "BarcodeScanning"]` | `{"defaultUnit": "Kg", "allowDecimalQuantity": true}` |

---

### Industry 2: `RETAIL_FASHION` (تجارة الأزياء والملابس)
- **English Name:** Fashion & Apparel
- **Icon:** `shirt` | **Display Order:** 2

| Subtype Code | Arabic Name | English Name | Enabled Capabilities JSON | Default Config JSON |
| :--- | :--- | :--- | :--- | :--- |
| `FASHION_CLOTHING` | ملابس وأزياء | Clothing & Apparel | `["ProductVariants", "BarcodeScanning", "SizeColorMatrix"]` | `{"defaultUnit": "Piece", "enableVariants": true}` |
| `FASHION_FOOTWEAR` | أحذية وحقائب جلدية | Footwear & Bags | `["ProductVariants", "BarcodeScanning"]` | `{"defaultUnit": "Pair", "enableVariants": true}` |
| `FASHION_PERFUMES` | عطور ومستحضرات تجميل | Perfumes & Scents | `["BarcodeScanning", "ExpiryTracking"]` | `{"defaultUnit": "Piece"}` |

---

### Industry 3: `HEALTHCARE_PHARMACY` (الصيدليات والمستلزمات الطبية)
- **English Name:** Healthcare & Pharmacy
- **Icon:** `pill` | **Display Order:** 3

| Subtype Code | Arabic Name | English Name | Enabled Capabilities JSON | Default Config JSON |
| :--- | :--- | :--- | :--- | :--- |
| `HEALTH_PHARMACY` | صيدلية مجتمعية | Community Pharmacy | `["ExpiryTracking", "BatchTracking", "BarcodeScanning", "PrescriptionReference"]` | `{"defaultUnit": "Box", "requireExpiryOnSale": true}` |
| `HEALTH_SUPPLIES` | مستلزمات وأجهزة طبية | Medical Supplies | `["BarcodeScanning", "BatchTracking", "WarrantyTracking"]` | `{"defaultUnit": "Piece"}` |

---

### Industry 4: `ELECTRONICS` (الأجهزة والإلكترونيات)
- **English Name:** Electronics & Appliances
- **Icon:** `smartphone` | **Display Order:** 4

| Subtype Code | Arabic Name | English Name | Enabled Capabilities JSON | Default Config JSON |
| :--- | :--- | :--- | :--- | :--- |
| `ELEC_PHONES` | هواتف ذكية وإكسسوارات | Mobile Phones & Accessories | `["SerialNumberTracking", "WarrantyTracking", "BarcodeScanning"]` | `{"defaultUnit": "Piece", "enableSerialTracking": true}` |
| `ELEC_HOME` | أجهزة منزلية وإلكترونيات | Home Appliances | `["SerialNumberTracking", "WarrantyTracking", "DeliveryNotes"]` | `{"defaultUnit": "Piece"}` |

---

### Industry 5: `RESTAURANT_CAFE` (المطاعم والمقاهي)
- **English Name:** Restaurants & Cafes
- **Icon:** `utensils` | **Display Order:** 5

| Subtype Code | Arabic Name | English Name | Enabled Capabilities JSON | Default Config JSON |
| :--- | :--- | :--- | :--- | :--- |
| `REST_CAFE` | مقهى وكافيه | Cafe & Coffee Shop | `["KitchenOrders", "TableManagement", "QuickCheckout"]` | `{"defaultUnit": "Cup", "enableKitchenDisplay": true}` |
| `REST_CASUAL` | مطعم وجبات سريعة | Fast Food & Casual Dining | `["KitchenOrders", "TableManagement", "DeliveryOrders"]` | `{"defaultUnit": "Meal", "enableKitchenDisplay": true}` |

---

### Industry 6: `GENERAL_RETAIL` (تجارة التجزئة العامة)
- **English Name:** General Retail
- **Icon:** `store` | **Display Order:** 6

| Subtype Code | Arabic Name | English Name | Enabled Capabilities JSON | Default Config JSON |
| :--- | :--- | :--- | :--- | :--- |
| `RETAIL_GENERAL` | متجر منوعات وتجزئة عامة | General Merchandise & Variety | `["BarcodeScanning", "QuickCheckout"]` | `{"defaultUnit": "Piece"}` |

---

## 3. Capability Gap & Feasibility Analysis

### 3.1 The "Decimal Quantity" Architecture Gap
- **Configured Intent:** `FOOD_SUPERMARKET` and `FOOD_ROASTERY` explicitly configure `"allowDecimalQuantity": true` and `"defaultUnit": "Kg"`.
- **Domain Constraint:** In [SalesInvoiceItem.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/SalesInvoiceItem.cs#L16), the quantity is strictly an integer:
  ```csharp
  public int QuantitySold { get; private set; }
  ```
  And in [PosDTOs.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Pos/DTOs/PosDTOs.cs#L3):
  ```csharp
  public record DraftItemInput(int ProductId, int QuantitySold);
  ```
- **Physical Impact:** If a cashier attempts to sell `1.25 kg` of coffee or `0.850 kg` of cheese, the API rejects the request or casts the value to `1`, causing commercial losses.
- **Architectural Remedy:** Migrate `QuantitySold` from `int` to `decimal(18,3)` in the domain, DTOs, and database tables (`SalesInvoiceItems` and `InventoryItems`).

---

### 3.2 Detailed Capability Evaluation Matrix

| Capability Flag | Target Industries | Existing Implementation | Missing Requirements | Feasibility & Decision Status |
| :--- | :--- | :--- | :--- | :---: |
| `BarcodeScanning` | All 6 Industries | Complete (Hardware + Camera) | None (Working perfectly) | **Complete** |
| `QuickCheckout` | Food, Cafe, Retail | Complete (F9 Checkout) | Fast tender shortcut keys | **Ready (Phase 07.2)** |
| `WeightScale` | Supermarket, Roastery | Badge & pill only | Decimal quantity + Weight barcode parser (Prefix 28/21/99) | **Approved (DEC-07-02 - Phase 07.3/4)** |
| `ProductVariants` / `SizeColorMatrix` | Fashion, Apparel | Badge & pill only | Flexible attributes on items | **Approved via AttributesJson (DEC-07-06 - Phase 07.3/4)** |
| `ExpiryTracking` / `PrescriptionNotes` | Pharmacy, Food | Badge & pill only | Clinical/doctor note capture | **Approved via AttributesJson (DEC-07-06 - Phase 07.3/4)** |
| `SerialNumberTracking` / `WarrantyTracking`| Electronics | Badge & pill only | Serial number capture prompt | **Approved via AttributesJson (DEC-07-06 - Phase 07.3/4)** |
| `OrderTypes` (Dine-in / Takeaway / Delivery)| Restaurant & Cafe | Badge & pill only | Order type toggle + receipt print | **Approved in Scope (DEC-07-08 - Phase 07.4)** |
| `KitchenOrders` / `TableManagement` | Restaurant & Cafe | Badge & pill only | Visual table layout + live KDS screen | **Deferred to Dedicated Future Phase (DEC-07-08)** |

---

## 4. Architectural Separation: Confirmed vs. Proposed vs. Integrated Decisions

### 4.1 Confirmed Existing Behavior (Verified in Code)
- Dynamic profile loading via `GET /api/v1/pos/industry-profile`.
- Active store industry badge and capability indicators in POS header.
- Dynamic price lookup placeholder reflecting the active industry subtype.
- Unconfigured store warning banner if a tenant lacks a profile.

### 4.2 Proposed Improvements (Safe for Phase 07)
- **Decimal Quantity Migration:** Transition `QuantitySold` to `decimal(18,3)` to unlock weighed merchandise for supermarkets and roasteries.
- **Embedded Weight Barcode Parsing:** Built-in scanner parser decomposing standard retail scale barcodes (`28AAAAAWWWWWX` or `21AAAAACCCCCX`) into Product Code + Weight/Price.
- **Capability-Driven UI Slot Component:** Angular slot architecture conditionally rendering input helpers without modifying the shared core cart engine.

### 4.3 Approved Product Owner Decisions (Integrated into Phase 07)
- **DEC-07-02 (Decimal Quantities):** APPROVED. Migrate `QuantitySold`, `AvailableQuantity`, `Quantity`, and `QuantityReturned` to `decimal(18,3)` across all database, domain, application, and frontend layers.
- **DEC-07-06 (Flexible Industry Attributes):** APPROVED. Implement `AttributesJson` (capped at 2,048 chars) separating mutable Product Master catalog definitions from frozen, immutable Sales Invoice Line historical snapshots.
- **DEC-07-08 (Restaurant Scope):** APPROVED WITH DEFERRED FEATURES. Scoped to Cashier Order Type selection (`DineIn`, `Takeaway`, `Delivery`) stored in `SalesInvoices.OrderType` and printed on thermal receipts. Interactive table floor plans and Kitchen Display Systems (KDS) are explicitly deferred to a future dedicated phase.
