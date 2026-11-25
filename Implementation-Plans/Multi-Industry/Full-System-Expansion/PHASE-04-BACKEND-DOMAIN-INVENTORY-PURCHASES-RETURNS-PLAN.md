# خطة تنفيذ المرحلة الرابعة: التوسع الهيكلي في قاعدة البيانات (المخزون، المشتريات، المرتجعات، والعملاء)
## Phase 04 Execution Plan — Backend Domain Entities, Inventory, Purchases & Returns Specialization

**المرجع:** `Multi-Industry-Full-System-Gap-Report.md`  
**الاعتمادية:** استكمال المرحلة الثانية والثالثة بحيث تصبح البيانات التخصصية مدارة بالكامل على مستوى المخزون، التوريد، والمرتجعات في قاعدة البيانات (SQL Server + EF Core).  
**الهدف الرئيسي:** تجاوز الاكتفاء بحقل `AttributesJson` العام عبر إضافة كيانات وجداول متخصصة مضبوطة لكل نشاط تدعم الرصيد لكل مقاس/لون، التشغيلات وتواريخ الصلاحية (FEFO)، تتبع السيريالات الفردية، طاولات وطلبات المطبخ، وقواعد المرتجعات والاستبدال المخصصة.

---

## 1. المرحلة الفرعية العامة (Sub-Phase 4.0 — البنية المعمارية والأمان والهجرات)

1. **مبادئ التصميم (`PosSystem.Domain` & `PosSystem.Infrastructure`):**
   * كل كيان جديد يلتزم بـ `ITenantEntity` و`Global Query Filters` لعزل المستأجرين التام (Multi-Tenancy).
   * لا أي تأثير سلبي على المتاجر التي لا تستخدم ميزات نشاط معين؛ الجداول الإضافية تُنشأ وتُستخدم فقط لـ `IndustryCode` المعني.
   * الحفاظ على ثوابت النظام المالية (`Zero Sales Tax 0%`، الذرية في خصم المخزون، ومنع المخزون السالب عند إلغاء المشتريات `DEC-06`).
2. **تكييف شاشات الـ Frontend المشتركة:**
   * تحديث [inventory-list.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/inventory/inventory-list.component.ts) و`product-stock-details.component.ts` لعرض أعمدة وتفاصيل حسب النشاط (تشغيلات/مقاسات/سيريالات).
   * تحديث [purchase-create-edit-draft.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/purchases/purchase-create-edit-draft.component.ts) لإدخال بيانات التوريد التخصصية عند الاستلام.
   * تحديث [returns-workflow.component.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/returns/returns-workflow.component.ts) لتطبيق سياسات الإرجاع والاستبدال الخاصة بكل نشاط.

---

## 2. المراحل الفرعية التخصصية حسب النشاط (Industry-Specific Sub-Phases)

### المرحلة الفرعية 4.1: 🍔 المطاعم والكافيهات (`RESTAURANT_CAFE`)
* **ما يُضاف في Backend (`Domain` & `EF Core`):**
  * كيان **`RestaurantTable`** (`Name/Number`, `Zone`, `Capacity`, `Status: Available/Occupied/Reserved`, `ActiveDraftId`).
  * كيان **`KitchenOrderTicket`** (`OrderNumber`, `SalesInvoiceId`, `Station`, `Status: Pending/Preparing/Ready/Served`, `CreatedAtUtc`, `ItemsSnapshotJson`).
* **التعديلات في المشتريات والمخزون:**
  * التوريد والمخزون يتركزان على **الخامات والمشروبات الجاهزة**، مع دعم صلاحية الخامات.
  * في `CompleteSaleCommand`: عدم رفض بيع الوجبات المركبة غير الموردة مسبقاً (استثناء `MenuDish`).
* **التعديلات في المرتجعات (`/returns`) والشاشات:**
  * إضافة شاشة **إدارة الصالة والطاولات** + شاشة **المطبخ الحية (KDS)** في الـ Frontend.
  * في `ProcessSaleReturnCommand` و`ReturnsWorkflowComponent`: عند إرجاع وجبة مطبوخة، تُسجل كإلغاء مالي / **هالك مطبخ (`Waste`)** ولا يُعاد رصيدها للمخزون القابل للبيع.

### المرحلة الفرعية 4.2: 🛒 السوبرماركت والمحامص (`RETAIL_FOOD`)
* **ما يُضاف في Backend:**
  * كيان **`InventoryBatch`** (`ProductId`, `BatchNumber`, `ExpiryDate`, `RemainingQuantity`, `PurchaseInvoiceId`).
  * كيان **`PromotionRule`** لدعم عروض الباقات (`Multi-Buy`: اشترِ X بسعر Y، أو خصم كمية).
* **التعديلات في المشتريات والمخزون:**
  * في `PurchaseCreateEditDraftComponent` و`ConfirmPurchaseReceivingCommand`: إضافة حقل `ExpiryDate` (و`BatchNumber` اختياري) للأصناف المعلمة "تتطلب صلاحية".
  * عند البيع: تطبيق خصم **FEFO** (الخصم من الدفعة الأقرب لانتهاء الصلاحية أولاً).
  * إضافة صفحة/تبويب **تنبيهات قُرب انتهاء الصلاحية**.

### المرحلة الفرعية 4.3: 👔 الملابس والأزياء (`RETAIL_FASHION`)
* **ما يُضاف في Backend:**
  * كيان **`ProductVariant`** (`ProductId`, `Size`, `Color`, `ColorHex`, `VariantSku`, `PriceOverride`, `BarcodeId`).
  * إضافة `ProductVariantId` (Nullable) على `InventoryItem`, `PurchaseInvoiceItem`, `SalesInvoiceItem`, و`ReturnItem`.
* **التعديلات في المشتريات والمخزون:**
  * في `InventoryListComponent`: عرض شجري (الموديل الأب ← أرصدة كل مقاس ولون) ومنع الكسور العشرية.
  * في `PurchaseCreateEditDraftComponent`: مصفوفة توريد سريعة لتوزيع الكميات على مقاسات وألوان الموديل دفعة واحدة.
* **التعديلات في المرتجعات (`/returns`):**
  * إضافة ميزة **الاستبدال المباشر (Exchange)**: إرجاع قطعة بمقاس/لون وخصم البديل في نفس العملية مع حساب فرق السعر (إن وجد).
  * التحقق الآلي من **مهلة 14 يوماً** من `CompletedAtUtc` للفاتورة الأصلية وإظهار تنبيه عند التجاوز.

### المرحلة الفرعية 4.4: 💊 الصيدليات والطبية (`HEALTHCARE_PHARMACY`)
* **ما يُضاف في Backend:**
  * استخدام كيان **`InventoryBatch`** مع فرض **`BatchNumber` و`ExpiryDate` إلزاميين** على كل حركة توريد دواء.
  * إضافة حقول طبية اختيارية لكيان **`Customer`**: `Allergies`, `ChronicConditions`, `InsuranceProvider`, `DiscountRate`.
* **التعديلات في البيع والمخزون والمرتجعات:**
  * في `CompleteSaleCommand`: **حظر صارم على مستوى الخادم** يمنع إتمام بيع أي تشغيلة تاريخ صلاحيتها <= تاريخ اليوم (Cairo Timezone).
  * في `InventoryListComponent`: شاشة متابعة متقدمة للنواقص والتشغيلات القريبة من الانتهاء (`< 90` يوم).
  * في `ReturnsWorkflowComponent`: تحذير وإغلاق الإرجاع التلقائي للأصناف المعلمة "سلسلة تبريد / حقن" إلا بصلاحية مدير.

### المرحلة الفرعية 4.5: 📱 الإلكترونيات والأجهزة (`ELECTRONICS`)
* **ما يُضاف في Backend:**
  * كيان **`InventorySerialUnit`** (`ProductId`, `SerialNumber`, `Imei`, `Status: InStock/Sold/Returned/Defective`, `PurchaseInvoiceId`, `SalesInvoiceId`, `CustomerId`, `WarrantyStartUtc`, `WarrantyExpiryUtc`).
* **التعديلات في المشتريات والمخزون:**
  * في `PurchaseCreateEditDraftComponent` و`ConfirmPurchaseReceivingCommand`: عند توريد كمية `N` من جهاز يتطلب سيريال، يُلزم المستلم بمسح `N` سيريال لتوليد `N` سجل في `InventorySerialUnit`.
  * في `CompleteSaleCommand`: التحقق من أن السيريال المباع حالته `InStock` وتحديثه إلى `Sold` مع حساب تواريخ الضمان وربطه بالعميل.
* **التعديلات في العملاء والمرتجعات والاستعلام:**
  * إنشاء شاشة **استعلام الضمان والصيانة بالسيريال** (`/electronics/warranty`).
  * في `ProcessSaleReturnCommand` و`/returns`: اشتراط مسح **نفس السيريال المباع** في الفاتورة، وتحديد حالته بعد الإرجاع (`سليم يعود للمخزن InStock` أم `معيب للصيانة Defective`).

### المرحلة الفرعية 4.6: 📚 التجزئة العامة والمكتبات (`GENERAL_RETAIL`)
* **التعديلات في Backend والعمليات:**
  * إضافة دعم علم `IsService` في `Product` بحيث يتخطى `CompleteSaleCommand` خصم المخزون أو إنشاء `InventoryItem` للخدمات (التصوير، الطباعة، التغليف).
  * استبعاد الأصناف الخدمية (`IsService = true`) من تقارير النواقص وتنبيهات المخزون السالب في `/inventory` و`/dashboard`.
  * حفظ `UnitRate` والسعر المفتوح الفعلي داخل `SalesInvoiceItem` مع تسجيل لقطة السعر التاريخية بدقة.

---

## 3. معايير قبول المرحلة الرابعة (Acceptance Criteria)
1. تطبيق EF Core Migration بنجاح مع صفر تأثير سلبي على البيانات القائمة أو قواعد `Multi-Tenancy` و`Zero Tax`.
2. نجاح دورة حياة كاملة (إضافة منتج ← توريد بمشتريات ← جرد مخزون ← بيع POS ← مرتجع/استبدال) لكل نشاط من الستة ببياناته الحقيقية المميزة.
3. اجتياز اختبارات الـ Backend (`dotnet test` — Unit + Integration) واختبارات الـ Frontend (`ng test`) بنسبة 100%.
