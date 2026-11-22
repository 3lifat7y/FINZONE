# MONO — Industry Onboarding Architecture Audit

**Document:** `INDUSTRY-ONBOARDING-AUDIT.md`  
**Location:** `QA-Reports/MONO-System-Reset/INDUSTRY-ONBOARDING-AUDIT.md`  
**Component:** Backend & Frontend Multi-Industry Store Architecture  

---

## 1. Industry & Business Subtype Catalog Audit

The system currently has a fully relational, database-backed industry and business activity catalog seeded via EF Core migrations and `ApplicationDbContextInitializer.cs`.

### 1.1 Supported Industries in Database (`Industries` table)

| ID / Code | Name (English) | Name (Arabic) | Icon | Display Order | Status |
| :--- | :--- | :--- | :--- | :---: | :---: |
| `RETAIL_FOOD` | Food & Beverage Retail | تجارة المواد الغذائية والتموينية | `shopping-cart` | 1 | Active |
| `RETAIL_FASHION` | Fashion & Apparel | تجارة الأزياء والملابس | `shirt` | 2 | Active |
| `HEALTHCARE_PHARMACY` | Healthcare & Pharmacy | الصيدليات والمستلزمات الطبية | `pill` | 3 | Active |
| `ELECTRONICS` | Electronics & Appliances | الأجهزة والإلكترونيات | `smartphone` | 4 | Active |
| `RESTAURANT_CAFE` | Restaurants & Cafes | المطاعم والمقاهي | `utensils` | 5 | Active |
| `GENERAL_RETAIL` | General Retail | تجارة التجزئة العامة | `store` | 6 | Active |

### 1.2 Supported Business Subtypes (`BusinessSubtypes` table)

Each industry maps to specific business subtypes with pre-configured capabilities:

| Subtype Code | Parent Industry | Name (Arabic) | Default Capabilities |
| :--- | :--- | :--- | :--- |
| `FOOD_SUPERMARKET` | `RETAIL_FOOD` | سوبرماركت وهايبر ماركت | `["BarcodeScanning", "ExpiryTracking", "WeightScale", "QuickCheckout"]` |
| `FOOD_GROCERY` | `RETAIL_FOOD` | بقالة وتموينات | `["BarcodeScanning", "QuickCheckout", "ExpiryTracking"]` |
| `FOOD_ROASTERY` | `RETAIL_FOOD` | محمصة ومكسرات وعطارة | `["WeightScale", "BarcodeScanning", "QuickCheckout"]` |
| `FASHION_CLOTHING` | `RETAIL_FASHION` | ملابس وأزياء | `["ProductVariants", "SizeColorMatrix", "BarcodeScanning"]` |
| `FASHION_FOOTWEAR` | `RETAIL_FASHION` | أحذية وحقائب جلدية | `["ProductVariants", "SizeColorMatrix", "BarcodeScanning"]` |
| `FASHION_PERFUMES` | `RETAIL_FASHION` | عطور ومستحضرات تجميل | `["BarcodeScanning", "BatchTracking", "ProductVariants"]` |
| `HEALTH_PHARMACY` | `HEALTHCARE_PHARMACY` | صيدلية مجتمعية | `["BarcodeScanning", "ExpiryTracking", "BatchTracking", "PrescriptionReference"]` |
| `HEALTH_SUPPLIES` | `HEALTHCARE_PHARMACY` | مستلزمات وأجهزة طبية | `["BarcodeScanning", "WarrantyTracking", "SerialNumberTracking"]` |
| `ELEC_PHONES` | `ELECTRONICS` | هواتف ذكية وإكسسوارات | `["BarcodeScanning", "SerialNumberTracking", "WarrantyTracking"]` |
| `ELEC_HOME` | `ELECTRONICS` | أجهزة منزلية وإلكترونيات | `["BarcodeScanning", "SerialNumberTracking", "WarrantyTracking", "DeliveryNotes"]` |
| `REST_CAFE` | `RESTAURANT_CAFE` | مقهى وكافيه | `["TableManagement", "KitchenOrders", "QuickCheckout"]` |
| `REST_CASUAL` | `RESTAURANT_CAFE` | مطعم وجبات سريعة | `["KitchenOrders", "QuickCheckout", "DeliveryOrders"]` |
| `RETAIL_GENERAL` | `GENERAL_RETAIL` | متجر منوعات وتجزئة عامة | `["BarcodeScanning", "QuickCheckout"]` |

---

## 2. Onboarding Wizard Architecture (Frontend)

The frontend registration wizard is implemented in `Frontend/src/app/features/onboarding/onboarding-wizard.component.ts`.

It features a 7-step guided workflow:
1. **Step 1: Service Selection** (`POS` active, others upcoming)
2. **Step 2: Business Industry Selection** (dynamically loaded from `GET /api/v1/onboarding/industries`)
3. **Step 3: Business Subtype & Capability Configuration** (dynamically loaded based on selected industry)
4. **Step 4: Subscription Plan Selection** (`Starter`, `Professional`, `Enterprise` with 14-day free trial)
5. **Step 5: Merchant Account Details** (Full Name, Egyptian Mobile Number, Password)
6. **Step 6: Store Details** (Store Name, Currency, Timezone, Receipt Header/Footer)
7. **Step 7: Security & Review** (6-Digit Personal PIN setup with weak PIN detection: repeating or sequential digits disallowed)

### Verification of PIN Compliance
- PIN belongs strictly to `TenantMembership` (`PinHash`, `PinSalt`, `Iterations`, `PepperVersion`).
- Exactly 6 digits enforced via regex `^[0-9]{6}$`.
- Hashed server-side using PBKDF2 with SHA-512 and 220,000 iterations.
- Never stored in plaintext.
- Used to unlock authenticated cashier terminal sessions.
