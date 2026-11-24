# 02-DATABASE-TENANT-ISOLATION.md
## تدقيق عزل البيانات على مستوى قاعدة البيانات (Database-Level Tenant Isolation Audit)

---

### 1. جرد وتصنيف الكيانات الشامل (Complete Entity Inventory & Classification)

تم تصنيف كافة الكيانات في قاعدة بيانات `FINZONEDb` وفق المستويات المعمارية الخمسة التالية:

```mermaid
graph TD
    subgraph GlobalPlatform ["1. كيانات المنصة العامة (Global Platform)"]
        Tenants["Tenants (المتاجر)"]
        SubscriptionPlans["SubscriptionPlans & PlanFeatures"]
        Industries["Industries & BusinessSubtypes"]
        SystemAuth["SystemAuthSettings"]
        SecurityOutbox["SecurityOutboxMessages"]
    end

    subgraph TenantRoots ["2. كيانات المستأجر الجذرية (Tenant-Owned Roots)"]
        Categories["Categories"]
        Suppliers["Suppliers"]
        Customers["Customers"]
        Products["Products"]
        PurchaseInvoices["PurchaseInvoices"]
        SalesInvoices["SalesInvoices"]
        Returns["Returns"]
        TenantProfiles["TenantIndustryProfile & Branding"]
        TenantCounters["TenantInvoiceCounter & BarcodeCounter"]
    end

    subgraph TenantChildren ["3. الكيانات الفرعية التابعة للمستأجر (Tenant Children)"]
        InvoiceItems["SalesInvoiceItems & PurchaseInvoiceItems"]
        SalePayments["SalePayments & ReturnItems"]
        CustomerAdjustments["CustomerBalanceAdjustments"]
        Barcodes["Barcodes & BarcodeHistories"]
        Inventory["InventoryItems"]
    end

    subgraph IdentityBridge ["4. كيانات الجسر الأمني والهوية (Identity & Session Infrastructure)"]
        AppUsers["AppUsers (المستخدمون)"]
        TenantMemberships["TenantMemberships (العضويات)"]
        TerminalSessions["TerminalSessions (جلسات الأجهزة)"]
        RefreshTokens["RefreshTokens"]
        StoreSwitchOps["StoreSwitchOperations"]
    end

    GlobalPlatform --> TenantRoots
    TenantRoots --> TenantChildren
    IdentityBridge --> TenantRoots
```

---

### 2. تدقيق فلاتر الاستعلام العمومية (EF Core Global Query Filters)

تعتمد البنية الأساسية في `ApplicationDbContext.cs` على مبدأ **الإغلاق عند الفشل (Fail-Closed Pattern)**:
- إذا كانت قيمة `CurrentTenantId == Guid.Empty` (أي لم يتم حل هوية المستأجر بصورة قطعية وصحيحة من التوكن الموثق)، فإن فلاتر الاستعلام تعيد **صفر من السجلات (Zero Rows)** فوراً لكافة الكيانات المعزولة.
- **الكيانات التي تطبق الفلتر العمومي:**
  - `Category`: `!e.IsDeleted && e.TenantId == CurrentTenantId`
  - `Supplier`: `!e.IsDeleted && e.TenantId == CurrentTenantId`
  - `Customer`: `!e.IsDeleted && e.TenantId == CurrentTenantId`
  - `CustomerBalanceAdjustment`: `e.TenantId == CurrentTenantId`
  - `Product`: `!e.IsDeleted && e.TenantId == CurrentTenantId`
  - `Barcode`: `e.TenantId == CurrentTenantId`
  - `BarcodeHistory`: `e.TenantId == CurrentTenantId`
  - `BarcodeReservation`: `e.TenantId == CurrentTenantId`
  - `InventoryItem`: `e.TenantId == CurrentTenantId`
  - `PurchaseInvoice`: `!e.IsDeleted && e.TenantId == CurrentTenantId`
  - `PurchaseInvoiceItem`: `!e.PurchaseInvoice!.IsDeleted && e.TenantId == CurrentTenantId`
  - `SalesInvoice`: `!e.IsDeleted && e.TenantId == CurrentTenantId`
  - `SalesInvoiceItem`: `!e.SalesInvoice!.IsDeleted && e.TenantId == CurrentTenantId`
  - `SalePayment`: `!e.SalesInvoice!.IsDeleted && e.TenantId == CurrentTenantId`
  - `Return`: `!e.IsDeleted && e.TenantId == CurrentTenantId`
  - `ReturnItem`: `!e.Return!.IsDeleted && e.TenantId == CurrentTenantId`
  - `TenantSubscription`: `!e.IsDeleted && e.TenantId == CurrentTenantId`
  - `TenantUsageRecord`: `e.TenantId == CurrentTenantId`
  - `BillingInvoice`: `!e.IsDeleted && e.TenantId == CurrentTenantId`
  - `PaymentTransaction`: `e.TenantId == CurrentTenantId`
  - `TenantIndustryProfile`: `e.TenantId == CurrentTenantId`
  - `TenantBranding`: `e.TenantId == CurrentTenantId`
  - `TenantSetting`: `e.TenantId == CurrentTenantId`
  - **الإضافة المطبقة في هذا التدقيق (DEF-02):**
    `modelBuilder.Entity<TerminalSession>().HasQueryFilter(e => e.TenantId == CurrentTenantId);`

#### تدقيق استخدام `IgnoreQueryFilters()`:
تم فحص كافة المواضع التي تستخدم `IgnoreQueryFilters()` بدقة بالغة للتأكد من عدم وجود تسريب:
1. `TenantProvisioningService`: يُستخدم لقراءة الصناعات العامة والخطط، والتحقق من عدم تكرار كود المتجر (Slug) قبل الإنشاء. (آمن ومبرر).
2. `SqlMaintenanceCleanupService`: خدمة خلفية دورية لحذف الجلسات والتوكنات المنتهية عبر كافة المتاجر بعد مرور 30 يوماً. (آمن ومبرر).
3. `RecoverStoreSwitchCommand`: يُستخدم لاسترجاع الجلسة الهدف بناءً على التجزئة المشفرة للـ `RecoveryChallenge` عندما يفقد العميل التوكن. (آمن ومحمي بـ SHA-256).
4. `RotateRefreshTokenCommand`: استرجاع الجلسة الطرفية التابعة لرمز التحديث المشفر عند تدوير التوكن. (آمن ومحمي بتشفير التوكن).

---

### 3. معترض الحفظ ومنع التعديل العابر (`TenantSaveChangesInterceptor`)

يطبق النظام معترض الحفظ `TenantSaveChangesInterceptor` على كافة الكيانات المنفذة لـ `ITenantEntity`:
1. **في الإضافة (`EntityState.Added`):**
   - يلزم وجود `_tenantContext.IsResolved` وقيمة غير فارغة لـ `TenantId`.
   - إذا تم تقديم الكيان بدون `TenantId`، يتم إسناد `_tenantContext.TenantId` له آلياً.
   - إذا تم تقديم الكيان بـ `TenantId` مختلف عن المتجر النشط، يتم رمي `SecurityException` فوراً لمنع التزييف:
     `"Cross-tenant creation prohibited: entity TenantId does not match resolved tenant context."`
2. **في التعديل أو الحذف (`EntityState.Modified` / `Deleted`):**
   - يتم التحقق من أن الكيان لا يخص متجراً آخر.
   - يُمنع تماماً تعديل خاصية `TenantId` لأي كيان موجود؛ حيث يتم رمي `InvalidOperationException` إذا تم التلاعب بقيمة `TenantId` بعد إنشائه.

---

### 4. فحص الفهارس والقيود الفريدة (Unique Constraints & Indexes)

تم تدقيق الفهارس الفريدة والتأكد من نطاقها:
- **المنتجات:** `IX_Products_TenantId_Name` قيد فريد مركب `(TenantId, Name)` يتيح للمتجر (أ) والمتجر (ب) استخدام نفس اسم المنتج بشكل مستقل.
- **التصنيفات:** `IX_Categories_TenantId_Name` قيد فريد مركب `(TenantId, Name)`.
- **العملاء:** `IX_Customers_TenantId_PhoneNumber` قيد فريد مركب `(TenantId, PhoneNumber)`.
- **الموردون:** `IX_Suppliers_TenantId_PhoneNumber` قيد فريد مركب `(TenantId, PhoneNumber)`.
- **العضويات:** `IX_TenantMemberships_TenantId_UserId` قيد فريد مركب.

#### الملاحظة المعمارية المكتشفة (DEF-05):
- الفهرس `UX_PurchaseInvoices_InvoiceNumber` في جدول `PurchaseInvoices` تم إنشاؤه فريداً على مستوى قاعدة البيانات بالكامل (`builder.HasIndex(p => p.InvoiceNumber).IsUnique()`).
- في العمل التجاري الواقعي، فواتير المشتريات تأتي من موردين خارجيين بأرقام فواتيرهم، وقد يتطابق رقم فاتورة مورد بين متجرين مختلفين.
- **الحل:** تم إدراج خطة ترحيل تحويل هذا الفهرس إلى `(TenantId, InvoiceNumber)` في التقرير رقم 08.
