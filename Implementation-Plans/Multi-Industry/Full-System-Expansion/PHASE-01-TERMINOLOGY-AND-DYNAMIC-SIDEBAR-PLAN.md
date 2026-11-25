# خطة تنفيذ المرحلة الأولى: الأساس الموحد، تنظيف النصوص، والقائمة الجانبية الديناميكية
## Phase 01 Execution Plan — Unified Terminology, Industry Context & Dynamic Sidebar

**المرجع:** `Multi-Industry-Full-System-Gap-Report.md`  
**الهدف الرئيسي:** تحرير النظام بالكامل من قوالب ونصوص النشاط القديم ("العطور")، وتوفير سياق موحد لنشاط المتجر (`IndustryContext`) على مستوى التطبيق بالكامل بحيث تتغير القائمة الجانبية، العناوين، والمسارات المتاحة تلقائياً حسب نشاط الحساب المسجل.

---

## 1. المرحلة الفرعية العامة (Sub-Phase 1.0 — تعديلات مشتركة لكل الأنشطة)

### أ) تعميم سياق نشاط المتجر (`IndustryContextService`) على مستوى التطبيق
1. **تطوير/ربط الخدمة المشتركة:**
   * تحميل `getStoreIndustryProfile()` عند تهيئة `AppShellComponent` (`Frontend/src/app/layout/shell/app-shell.component.ts`) أو عبر `PosService.industryProfile` signal بمجرد تسجيل الدخول وتغيير المتجر (Store Switching).
   * التأكد من مسح وإعادة تحميل `industryProfile` تلقائياً عند التبديل بين المتاجر أو تسجيل الخروج.
   * توفير خصائص مشتقة (`computed` helpers) موحدة:
     * `industryCode`, `industryNameAr`
     * مسميات ديناميكية: `itemSingularLabel` (صنف / وجبة / موديل / دواء / جهاز)، `itemPluralLabel` (الأصناف / الوجبات / الموديلات / الأدوية / الأجهزة).

### ب) تنظيف شامل لنصوص "العطور / العطر" المتبقية في النظام
تعديل المسميات الثابتة في الملفات الفعلية التالية لاستبدال كلمة "عطر/عطور" بمسميات عامة أو ديناميكية مرتبطة بـ `industryCode`:
1. `Frontend/src/app/features/products/products-list.component.ts`
2. `Frontend/src/app/features/products/product-create.component.ts`
3. `Frontend/src/app/features/products/product-edit.component.ts`
4. `Frontend/src/app/features/categories/categories-list.component.ts` & `category-create-edit-modal.component.ts`
5. `Frontend/src/app/features/inventory/inventory-list.component.ts` & `product-stock-details.component.ts`
6. `Frontend/src/app/features/purchases/purchase-create-edit-draft.component.ts` & `purchase-cancel-modal.component.ts`
7. `Frontend/src/app/features/returns/returns-workflow.component.ts`
8. `Frontend/src/app/features/suppliers/suppliers-list.component.ts` & `supplier-create-edit-modal.component.ts`
9. `Frontend/src/app/features/pos/pos-cashier-register.component.ts` (رسائل الخطأ مثل `لم يتم العثور على أي عطر يطابق`).
10. `Frontend/src/app/features/users/user-create.component.ts`, `user-edit.component.ts`, `user-permissions.component.ts`.
11. `Frontend/src/app/shared/components/camera-barcode-scanner/camera-barcode-scanner-modal.component.ts`.

### ج) هيكلة القائمة الجانبية الديناميكية (`SidebarComponent`) وحماية المسارات (`Guards`)
1. تحديث `Frontend/src/app/layout/sidebar/sidebar.component.ts`:
   * إضافة خاصيتين اختياريتين على `NavItem`: `allowedIndustries?: string[]` و `dynamicLabel?: (code: string) => string`.
   * تحديث `visibleSections` computed signal ليفلتر الروابط حسب **صلاحيات المستخدم (`sectionGuard`) + نشاط الحساب (`allowedIndustries`)** معاً.
2. إنشاء `industryGuard(['RESTAURANT_CAFE'])` في `Frontend/src/app/core/guards/` لمنع فتح روابط تخصصية لنشاط آخر عبر الـ URL مباشرة.

---

## 2. المراحل الفرعية التخصصية حسب النشاط (Industry-Specific Sub-Phases)

### المرحلة الفرعية 1.1: 🍔 المطاعم والكافيهات (`RESTAURANT_CAFE`)
* **ما يُضاف في القائمة الجانبية:**
  * قسم/رابط **الصالات والطاولات** (`/restaurant/tables`)
  * رابط **شاشة المطبخ (KDS)** (`/restaurant/kds`)
  * رابط **مجموعات الإضافات (Modifiers)** (`/restaurant/modifiers`)
* **تعديل المسميات الظاهرة:**
  * `دليل المنتجات` ← **"قائمة الطعام والمنيو"**
  * `التصنيفات` ← **"أقسام المنيو"**
* **ما يُحذف / يُخفى:**
  * إخفاء خيارات الباركود الجماعي غير المطلوبة للمطاعم من الإجراءات السريعة.

### المرحلة الفرعية 1.2: 🛒 السوبرماركت والمحامص (`RETAIL_FOOD`)
* **ما يُضاف في القائمة الجانبية:**
  * رابط **العروض والباقات الترويجية** (`/promotions`)
  * رابط **تنبيهات الصلاحية** (`/inventory/expiry-alerts`)
  * رابط **أكواد الميزان (PLU)** (`/products/scale-plu`)
* **تعديل المسميات الظاهرة:**
  * `دليل المنتجات` ← **"دليل الأصناف والمواد الغذائية"**
* **ما يُحذف / يُخفى:** إخفاء أي روابط مطعم أو صيانة أو مقاسات.

### المرحلة الفرعية 1.3: 👔 الملابس والأزياء (`RETAIL_FASHION`)
* **ما يُضاف في القائمة الجانبية:**
  * رابط **المقاسات والألوان والمواسم** (`/fashion/attributes`)
* **تعديل المسميات الظاهرة:**
  * `دليل المنتجات` ← **"دليل الموديلات والأزياء"**
  * `المرتجعات` ← **"المرتجعات والاستبدال (14 يوماً)"**
* **ما يُحذف / يُخفى:** إخفاء تنبيهات الصلاحية والموازين.

### المرحلة الفرعية 1.4: 💊 الصيدليات والمستلزمات الطبية (`HEALTHCARE_PHARMACY`)
* **ما يُضاف في القائمة الجانبية:**
  * رابط **التشغيلات والصلاحية (Batch & Expiry)** (`/inventory/batches`) مع شارة عدد الأدوية قريبة الانتهاء.
  * رابط **دليل البدائل والمادة الفعالة** (`/pharmacy/substitutes`)
* **تعديل المسميات الظاهرة:**
  * `دليل المنتجات` ← **"دليل الأدوية والمستحضرات"**
  * `التصنيفات` ← **"الأقسام الدوائية"**
* **ما يُحذف / يُخفى:** إخفاء روابط العروض الجماعية للأغذية، المقاسات، السيريال، والمطبخ.

### المرحلة الفرعية 1.5: 📱 الإلكترونيات والأجهزة (`ELECTRONICS`)
* **ما يُضاف في القائمة الجانبية:**
  * رابط **سجل السيريال والـ IMEI** (`/inventory/serials`)
  * رابط **الضمان واستعلام الصيانة** (`/electronics/warranty`)
* **تعديل المسميات الظاهرة:**
  * `دليل المنتجات` ← **"دليل الأجهزة والمنتجات"**
* **ما يُحذف / يُخفى:** إخفاء أي روابط مرتبطة بالصلاحية أو الوزن أو المطبخ.

### المرحلة الفرعية 1.6: 📚 المكتبات والتجزئة العامة (`GENERAL_RETAIL`)
* **ما يُضاف في القائمة الجانبية:**
  * رابط **إدارة الخدمات السريعة (التصوير والتغليف)** (`/products/services`)
* **تعديل المسميات الظاهرة:**
  * `دليل المنتجات` ← **"دليل السلع والخدمات"**
* **ما يُحذف / يُخفى:** إبقاء القائمة في أبسط صورة قياسية بدون أي روابط طبية أو مطاعم أو صيانة.

---

## 3. معايير قبول المرحلة الأولى (Acceptance Criteria)
1. البحث عن `عطر` أو `العطور` في جميع ملفات التطبيق الفعلية (عدا بيانات الـ seed الاختبارية إن وُجدت) يعطي `0` نتائج.
2. تسجيل الدخول بحساب مطعم يظهر قائمة المطعم في `SidebarComponent` ولا يظهر روابط الصيدلية أو الإلكترونيات أو الأزياء؛ والعكس صحيح لكل نشاط.
3. نجاح جميع اختبارات Angular Unit Tests للـ Sidebar والمنتجات والمخزون وبناء الإنتاج بـ `0` أخطاء.
