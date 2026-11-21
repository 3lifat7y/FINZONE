# Finzone — Phase 05 Authorization & Entitlements Matrix
## 5-Step Capability Evaluation, Feature Taxonomy, Tier Allocation, and Manual Payment RBAC Matrix

**Document:** `Phase-05-Authorization-and-Entitlements-Matrix.md`  
**Location:** `Implementation-Plans/Phase-05-Authorization-and-Entitlements-Matrix.md`  
**Phase:** Phase 05 — Subscription & Entitlements  
**Status:** ARCHITECTURE PLAN READY — PAYMENT ARCHITECTURE UPDATED — PENDING OWNER APPROVAL  
**Date:** November 21, 2026  
**Architect:** Senior .NET 10 Solution Architect & Security Specialist  
**Governing Standard:** 5-Step Capability Resolution Pipeline (ADR-015 / DEC-P05-02)

---

## 1. Executive Summary & Core Invariant

Feature and operational access in Finzone is governed strictly by the **5-Step Capability Resolution Pipeline**:

$$\text{Access Granted} \iff \text{Industry Support} \land \text{Subscription Entitlement} \land \text{Tenant Setting} \land \text{User Permission} \land \text{Quota Available}$$

If any gate fails, execution aborts immediately at that specific layer with a deterministic HTTP status code:
- **Gate 1 (Industry):** `403 Forbidden` (`FEATURE_NOT_SUPPORTED_BY_INDUSTRY`)
- **Gate 2 (Plan):** `403 Forbidden` (`FEATURE_REQUIRES_PLAN_UPGRADE`)
- **Gate 3 (Setting):** `400 Bad Request` (`FEATURE_DISABLED_IN_STORE_SETTINGS`)
- **Gate 4 (RBAC Permission):** `403 Forbidden` (`PERMISSION_DENIED`)
- **Gate 5 (Quota):** `429 Too Many Requests` (`USAGE_QUOTA_EXCEEDED`)

---

## 2. Canonical Feature Code Catalog & Taxonomy

| Capability Domain | Feature Code | Display Name (Arabic) | Description |
|:---|:---|:---|:---|
| **POS Core** | `pos.sales_checkout` | نقطة البيع والتحصيل | High-speed barcode scanning, cart management, and invoice checkout. |
| | `pos.barcode_scanning` | قراءة الباركود | Hardware and camera barcode recognition. |
| | `pos.draft_sales` | تعليق واسترجاع الفواتير | Holding and resuming customer sales drafts. |
| | `pos.returns` | استرجاع المبيعات | Processing customer returns and credit debt settlement (ADR-013). |
| | `pos.discounts` | الخصومات اليدوية | Applying line-item or invoice-level percentage/value discounts. |
| | `pos.credit_sales` | البيع الآجل وحسابات العملاء | Selling on credit with automated customer ledger accrual (ADR-011). |
| **Catalog & Stock** | `product.standard` | المنتجات القياسية | Standard single-barcode products with fixed unit pricing. |
| | `product.variants` | متغيرات المنتجات | Matrix variants (size, color, fragrance volume) with distinct SKUs. |
| | `inventory.batches` | تتبع التشغيلات (Batches) | Lot and batch tracking for wholesale, manufacturing, or healthcare. |
| | `inventory.expiry` | تواريخ الصلاحية والتنبيهات | Tracking expiration dates with FIFO alerts and liquidation flags. |
| | `inventory.cycle_counts` | الجرد الدوري والتسوية | Physical inventory stocktakes and balance adjustments. |
| | `purchase.cancellation` | إلغاء فواتير الشراء | Restricting received purchase cancellation strictly to `TenantOwner` (ADR-010). |
| **Industry Extensions** | `beauty.fragrance_profiles`| ملفات العطور والتجميل | Fragrance notes (top, heart, base) and concentration profiles. |
| | `sales.table_management`| إدارة طاولات المطاعم | Floor plan layouts, table reservations, and split checks. |
| | `sales.kitchen_orders` | تذاكر شاشة المطبخ (KDS) | Dispatching item preparation tickets to kitchen printers/displays. |
| | `hardware.digital_scales`| موازين الباركود الإلكترونية | Weighted product barcodes (EAN-13 variable weight parsing). |
| **Reports & BI** | `reports.daily_sales` | تقرير المبيعات اليومي | Daily register closure and cashier shift reconciliation. |
| | `reports.profit_and_loss` | الأرباح والخسائر | Gross and net profit margin analysis using frozen historical costs (ADR-012). |
| | `reports.inventory_val` | تقييم المخزون المالي | Current asset valuation by purchase cost and retail price. |
| **External AI** | `ai.invoice_ocr` | مسح فواتير الموردين بالذكاء الاصطناعي | Consuming external OCR for paper supplier invoices with human review (ADR-007, ADR-017). |
| | `ai.forecasting` | التنبؤ الذكي بالطلب ونفاد المخزون | Predictive stockout alerts and seasonal demand forecasting. |

---

## 3. Subscription Tier Allocation Matrix (Draft Proposed Plans)

| Feature Code | Starter Plan (Draft) | Professional Plan (Draft) | Enterprise Plan (Draft) |
|:---|:---:|:---:|:---:|
| `pos.sales_checkout` | **INCLUDED** | **INCLUDED** | **INCLUDED** |
| `pos.barcode_scanning` | **INCLUDED** | **INCLUDED** | **INCLUDED** |
| `pos.draft_sales` | **INCLUDED** | **INCLUDED** | **INCLUDED** |
| `pos.returns` | **INCLUDED** | **INCLUDED** | **INCLUDED** |
| `product.standard` | **INCLUDED** | **INCLUDED** | **INCLUDED** |
| `reports.daily_sales` | **INCLUDED** | **INCLUDED** | **INCLUDED** |
| `inventory.cycle_counts` | **INCLUDED** | **INCLUDED** | **INCLUDED** |
| `pos.discounts` | Max 10% | Max 25% | Configurable / Unlimited |
| `pos.credit_sales` | DENIED | **INCLUDED** | **INCLUDED** |
| `product.variants` | DENIED | **INCLUDED** | **INCLUDED** |
| `inventory.batches` | DENIED | **INCLUDED** | **INCLUDED** |
| `inventory.expiry` | DENIED | **INCLUDED** | **INCLUDED** |
| `reports.profit_and_loss` | DENIED | **INCLUDED** | **INCLUDED** |
| `reports.inventory_val` | DENIED | **INCLUDED** | **INCLUDED** |
| `ai.invoice_ocr` | DENIED | **INCLUDED (50/mo)** | **INCLUDED (250/mo)** |
| `ai.forecasting` | DENIED | DENIED | **INCLUDED** |
| `sales.table_management`| DENIED | DENIED | **INCLUDED** |
| `sales.kitchen_orders` | DENIED | DENIED | **INCLUDED** |
| `hardware.digital_scales`| DENIED | **INCLUDED** | **INCLUDED** |
| **Active Products Quota**| **500 Products** | **2,500 Products** | **10,000 Products** |
| **Active Staff Headcount** | **2 Users** | **5 Users** | **15 Users** |
| **Monthly AI Scans** | **0 Scans** | **50 Scans** | **250 Scans** |
| **Commercial Status** | **Draft / Inactive** | **Draft / Inactive** | **Draft / Inactive** |

---

## 4. Billing & Payment RBAC Authorization Matrix

| Action / Capability | Permission Key | Platform SuperAdmin | `TenantOwner` | `StoreManager` | `Cashier` | `StockClerk` |
|:---|:---|:---:|:---:|:---:|:---:|:---:|
| **Platform Commercial Administration** | | | | | | |
| Manage global subscription plans | `platform.plans.manage` | **ALLOW** | DENY | DENY | DENY | DENY |
| Activate/Deactivate commercial plans | `platform.plans.activate` | **ALLOW** | DENY | DENY | DENY | DENY |
| Configure Vodafone/InstaPay details | `platform.payments.config` | **ALLOW** | DENY | DENY | DENY | DENY |
| View pending manual payment reviews | `platform.payments.review` | **ALLOW** | DENY | DENY | DENY | DENY |
| Approve/Reject manual payment proofs | `platform.payments.audit` | **ALLOW** | DENY | DENY | DENY | DENY |
| **Tenant Subscription & Payments** | | | | | | |
| View store subscription & quotas | `subscription.view` | DENY* | **ALLOW** | **ALLOW** | Read-Only | Read-Only |
| Initiate plan change / upgrade | `subscription.change_plan` | DENY* | **ALLOW** | DENY | DENY | DENY |
| Cancel recurring subscription | `subscription.cancel` | DENY* | **ALLOW** | DENY | DENY | DENY |
| View store billing invoices | `billing.view_invoices` | DENY* | **ALLOW** | DENY | DENY | DENY |
| Initiate Vodafone / InstaPay payment | `payments.initiate` | DENY* | **ALLOW** | DENY | DENY | DENY |
| Submit transfer proof & receipt screenshot | `payments.submit_proof` | DENY* | **ALLOW** | DENY | DENY | DENY |
| Track payment review status | `payments.view_status` | DENY* | **ALLOW** | DENY | DENY | DENY |

*(Note: `DENY*` indicates Platform SuperAdmin has no implicit access to tenant operational billing without explicit administrative tenant impersonation)*

---

## 5. Comprehensive 4-Way Capability Evaluation Matrix

| Feature Code | Target Industry Profile | Required Plan | Store Setting Toggle | Authorized Roles | Enforced Quota Metric |
|:---|:---|:---|:---|:---|:---|
| `pos.sales_checkout` | All Industries | Starter+ | Always ON | `TenantOwner`, `StoreManager`, `Cashier` | **Exempt (No Quota)** |
| `pos.credit_sales` | All Industries | Professional+ | `EnableCreditSales` | `TenantOwner`, `StoreManager` (Cashier restricted to lookup) | **Exempt (No Quota)** |
| `product.standard` | All Industries | Starter+ | Always ON | `TenantOwner`, `StoreManager` | `ActiveProducts` |
| `product.variants` | Retail, Fashion, Beauty | Professional+ | `EnableVariants` | `TenantOwner`, `StoreManager` | `ActiveProducts` |
| `inventory.batches` | Pharmacy, Food, Supermarket| Professional+ | `EnableBatches` | `TenantOwner`, `StoreManager`, `StockClerk` | **Exempt (No Quota)** |
| `inventory.expiry` | Pharmacy, Food, Supermarket| Professional+ | `EnableExpiryTracking`| `TenantOwner`, `StoreManager`, `StockClerk` | **Exempt (No Quota)** |
| `purchase.cancellation`| All Industries | Starter+ | N/A (Core Invariant)| `TenantOwner` Strictly (ADR-010) | **Exempt (No Quota)** |
| `beauty.fragrance_profiles`| Beauty Retail (Perfumes) | Professional+ | `EnableFragranceProfiles`| `TenantOwner`, `StoreManager` | **Exempt (No Quota)** |
| `sales.table_management`| Restaurant / Cafe | Enterprise | `EnableTableManagement`| `TenantOwner`, `StoreManager`, `Cashier` | **Exempt (No Quota)** |
| `sales.kitchen_orders` | Restaurant / Cafe | Enterprise | `EnableKitchenOrders`| `TenantOwner`, `StoreManager`, `Cashier` | **Exempt (No Quota)** |
| `hardware.digital_scales`| Supermarket, Fresh Food | Professional+ | `EnableBarcodeScales` | `TenantOwner`, `StoreManager`, `Cashier` | **Exempt (No Quota)** |
| `ai.invoice_ocr` | All Industries | Professional+ | `EnableAiInvoiceOcr` | `TenantOwner`, `StoreManager`, `StockClerk` | `MonthlyAiScans` |
| `ai.forecasting` | All Industries | Enterprise | `EnableDemandForecast`| `TenantOwner`, `StoreManager` | **Exempt (Plan Included)** |
| `reports.profit_and_loss`| All Industries | Professional+ | Always ON | `TenantOwner`, `StoreManager` (Cashier/StockClerk DENIED) | **Exempt (No Quota)** |
