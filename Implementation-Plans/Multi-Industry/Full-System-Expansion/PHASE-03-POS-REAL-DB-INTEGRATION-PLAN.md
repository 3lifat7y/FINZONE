# خطة تنفيذ المرحلة الثالثة: ربط شاشة نقطة البيع بالكتالوج الحقيقي وإزالة البيانات التجريبية
## Phase 03 Execution Plan — Real Database Catalog Integration in POS Register

**المرجع:** `Multi-Industry-Full-System-Gap-Report.md`  
**الاعتمادية:** تعتمد على مخرجات المرحلة الثانية (توفر منتجات متكاملة البيانات والـ `AttributesJson` داخل قاعدة البيانات).  
**الهدف الرئيسي:** استبدال جميع المصفوفات التجريبية الثابتة (`Mock Catalogs`) داخل مكونات الـ POS الستة ببيانات حقيقية قادمة من API المتجر الفعلي، وتفعيل الوظائف التي كانت معروضة شكلياً فقط (مثل مضاعف الكمية `*Qty` والبدائل الحقيقية ومخزون المقاسات الفعلي).

---

## 1. المرحلة الفرعية العامة (Sub-Phase 3.0 — طبقة جلب كتالوج نقطة البيع)

### أ) Backend Query موحّد ومخصص لسرعة الـ POS
1. إنشاء `GetPosCatalogQuery` في `PosSystem.Application/Features/Pos/Queries/GetPosCatalog/` وإتاحة Endpoint `GET /api/v1/pos/catalog` في `PosController.cs`:
   * يرجع التصنيفات والمنتجات الفعالة للـ `TenantId` الحالي، مرفقة بـ `BarcodeNumber`, `SellingPrice`, `AvailableStock`, و`AttributesJson` (مع دعم Caching خفيف في الواجهة).
   * يرجع معها أي إعدادات ترويجية أو تشغيلات نشطة لازمة لقرارات البيع اللحظية دون استعلامات متعددة.

### ب) Frontend POS Catalog Service & Cleanup
1. إضافة `getPosCatalog()` داخل `PosService` (`Frontend/src/app/core/services/pos.service.ts`) وتمرير البيانات الحقيقية من `PosCashierRegisterComponent` إلى المكونات التخصصية الفرعية كـ `input()`.
2. إبقاء تصميم شاشة الـ POS النظيف الذي تم إنجازه (القوائم القابلة للفتح والإغلاق، خطوط الأصناف الواضحة، وحصر النشاط في حساب المتجر فقط).

---

## 2. المراحل الفرعية التخصصية حسب النشاط (Industry-Specific Sub-Phases)

### المرحلة الفرعية 3.1: 🍔 المطاعم والكافيهات (`RESTAURANT_CAFE`)
* **التعديلات في [restaurant-touch-grid.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/pos/components/restaurant-touch-grid.component.ts):**
  * **إزالة:** مصفوفة `restaurantCatalog` و`categories` الثابتة.
  * **إضافة / تعديل:**
    * استقبال التصنيفات والوجبات الحقيقية من قاعدة بيانات المتجر (المعلمة كأصناف منيو).
    * قراءة `availableSizes`, `availableAddOns`, و`icon` ديناميكياً من `AttributesJson` لكل وجبة مضافة من المرحلة الثانية.
    * ربط حالة الطاولات مع المسودات المفتوحة (`OrderType = 'DineIn'`) في السيرفر بحيث يرى الكاشير الطاولات المشغولة حالياً ويستطيع استئناف حساب أي طاولة بنقرة واحدة.

### المرحلة الفرعية 3.2: 🛒 السوبرماركت والمحامص (`RETAIL_FOOD`)
* **التعديلات في [retail-food-toolbar.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/pos/components/retail-food-toolbar.component.ts):**
  * **إزالة:** مصفوفات `quickKeys` و`scaleProducts` الثابتة.
  * **إضافة / تعديل:**
    * ملء شريط المنفرقات السريعة من المنتجات الحقيقية التي تحوي `isQuickKey = true` في `AttributesJson`.
    * ملء قائمة أصناف الميزان من المنتجات الحقيقية المعلمة `isWeighed = true` مع كود الـ `PLU` وسعر الكيلو الحقيقي من DB.
    * ربط محرك `Multi-Buy` بجدول/قواعد العروض النشطة للمتجر وتطبيق الخصم آلياً في الفاتورة.

### المرحلة الفرعية 3.3: 👔 الملابس والأزياء (`RETAIL_FASHION`)
* **التعديلات في [fashion-variant-modal.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/pos/components/fashion-variant-modal.component.ts) و `pos-cashier-register.component.ts`:**
  * **إزالة:** الموديل التجريبي الثابت `id: 9301` (`تيشيرت بولو قطن فاخر`).
  * **إضافة / تعديل:**
    * عند اختيار موديل أو مسح باركود موديل عام: جلب متغيراته الحقيقية وأرصدة المخزون لكل (مقاس × لون) من قاعدة البيانات.
    * عند مسح باركود فرعي لقطعة محددة مباشرةً: إضافتها فوراً للسلة بمواصفات مقاسها ولونها دون فتح النافذة.
    * تقييد حقول الكمية في سلة الأزياء إلى أعداد صحيحة (`step="1"`).

### المرحلة الفرعية 3.4: 💊 الصيدليات والطبية (`HEALTHCARE_PHARMACY`)
* **التعديلات في [pharmacy-tools.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/pos/components/pharmacy-tools.component.ts):**
  * **إزالة:** مصفوفات `commonMedicines` و`substitutesCatalog` الثابتة.
  * **إضافة / تعديل:**
    * عند إضافة أو مسح أي دواء: قراءة `stripsPerBox` من `AttributesJson` لعرض أزرار التجزئة (`علبة / شريط / قرص`) مباشرة في سطر السلة نفسه لأي دواء وليس لـ 4 أصناف ثابتة فقط.
    * ربط زر "بحث البدائل" باستعلام حقيقي يبحث في منتجات الصيدلية التي تحمل نفس `activeIngredient`.
    * ربط مانع انتهاء الصلاحية (`Expiry Hard Blocker`) بتواريخ `ExpiryDate` الفعلية للتشغيلة الممسوحة أو المباعة.

### المرحلة الفرعية 3.5: 📱 الإلكترونيات والأجهزة (`ELECTRONICS`)
* **التعديلات في [electronics-tools.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/pos/components/electronics-tools.component.ts) و `pos-cashier-register.component.ts`:**
  * **إزالة:** مصفوفة `commonDevices` الثابتة.
  * **إضافة / تعديل:**
    * عند مسح باركود أي جهاز مسجل في قاعدة البيانات وله `requiresSerial = true` في `AttributesJson`: فتح نافذة إدخال السيريال/IMEI تلقائياً وإلزامياً مع قراءة `warrantyMonths` من بيانات المنتج نفسه.
    * منع إتمام البيع من الواجهة والسيرفر إذا كان أي صنف يتطلب سيريال ولم يُسجّل سيرياله.

### المرحلة الفرعية 3.6: 📚 المكتبات والتجزئة العامة (`GENERAL_RETAIL`)
* **التعديلات في [general-retail-services.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/pos/components/general-retail-services.component.ts) و `ProductSearchComponent`:**
  * **إزالة:** مصفوفة `servicesList` الثابتة.
  * **إضافة / تعديل:**
    * جلب قائمة الخدمات السريعة من المنتجات الحقيقية المعلمة `IsService = true`.
    * **تفعيل برمجي حقيقي لمضاعف الكميات `*Qty`:** دعم كتابة `*10` ثم Enter/مسح باركود في مربع البحث لإضافة `10` وحدات فوراً.
    * دعم نافذة سريعة لإدخال السعر عند اختيار صنف `AllowOpenPrice = true`.

---

## 3. معايير قبول المرحلة الثالثة (Acceptance Criteria)
1. خلو مكونات الـ POS الستة من أي بيانات أصناف تجريبية ثابتة (`Mock Arrays`).
2. إضافة منتج جديد من `/products/create` (وجبة، دواء، جهاز بسيريال، موديل بأسماء مقاسات، أو خدمة مكتبية) يجعله يظهر ويعمل فوراً بكامل خصائصه داخل `/pos`.
3. عمل اختصار `*Qty` فعلياً بالكيبورد في التجزئة العامة، وعمل تجزئة الأشرطة لأي دواء مضاف حديثاً، وفتح نافذة السيريال تلقائياً عند مسح أي جهاز يتطلب سيريال.
