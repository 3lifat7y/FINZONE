# الخطة التنفيذية الشاملة لتخصيص النظام بالكامل للأنشطة الستة (4 مراحل)
## Full-System Multi-Industry Expansion — Master Index

**المرجع الأساسي:** `Multi-Industry-Full-System-Gap-Report.md`  
**تاريخ الإعداد:** 2026-11-24  

تُقسم خطة تحويل النظام بأكمله (خارج POS وداخلها، في الواجهة وقاعدة البيانات) إلى **4 مراحل رئيسية**، تتضمن كل منها **مرحلة فرعية عامة (`x.0`)** ثم **6 مراحل فرعية مخصصة لكل نشاط (`x.1` إلى `x.6`)**:

| المرحلة | النطاق والأولوية | رابط الخطة التفصيلية |
| :---: | :--- | :--- |
| **المرحلة 1** | **الأساس الموحد، تنظيف نصوص النشاط القديم، والقائمة الجانبية الديناميكية** *(أولوية فورية)* | [PHASE-01-TERMINOLOGY-AND-DYNAMIC-SIDEBAR-PLAN.md](file:///d:/Projects/Finzone/Implementation-Plans/Multi-Industry/Full-System-Expansion/PHASE-01-TERMINOLOGY-AND-DYNAMIC-SIDEBAR-PLAN.md) |
| **المرحلة 2** | **تخصيص نماذج إضافة وتعديل وتفاصيل المنتج والباركود حسب كل نشاط** | [PHASE-02-DYNAMIC-PRODUCT-CATALOG-AND-ATTRIBUTES-PLAN.md](file:///d:/Projects/Finzone/Implementation-Plans/Multi-Industry/Full-System-Expansion/PHASE-02-DYNAMIC-PRODUCT-CATALOG-AND-ATTRIBUTES-PLAN.md) |
| **المرحلة 3** | **ربط شاشة نقطة البيع (POS) بالكتالوج الحقيقي وإزالة البيانات التجريبية** | [PHASE-03-POS-REAL-DB-INTEGRATION-PLAN.md](file:///d:/Projects/Finzone/Implementation-Plans/Multi-Industry/Full-System-Expansion/PHASE-03-POS-REAL-DB-INTEGRATION-PLAN.md) |
| **المرحلة 4** | **التوسع الهيكلي في قاعدة البيانات (المخزون، المشتريات، المرتجعات، والعملاء)** | [PHASE-04-BACKEND-DOMAIN-INVENTORY-PURCHASES-RETURNS-PLAN.md](file:///d:/Projects/Finzone/Implementation-Plans/Multi-Industry/Full-System-Expansion/PHASE-04-BACKEND-DOMAIN-INVENTORY-PURCHASES-RETURNS-PLAN.md) |

---

### ترتيب التنفيذ المعتمد
1. **تُنفذ المرحلة 1 أولاً** (لا تلمس قاعدة البيانات، سريعة التنفيذ، وتحل مظهر النظام ومسمياته والقائمة الجانبية فوراً).
2. **تُنفذ المرحلة 2 ثانياً** لتجهيز إدخال بيانات كل نشاط من شاشة إضافة المنتج وتخزينها في `AttributesJson`.
3. **تُنفذ المرحلة 3 ثالثاً** لربط واجهات POS الحالية مباشرةً بما أُدخل في المرحلة 2.
4. **تُنفذ المرحلة 4 رابعاً** لترسيخ جداول المخزون والمشتريات والمرتجعات التخصصية (`ProductVariant`, `InventoryBatch`, `InventorySerialUnit`, `RestaurantTable`, `KitchenOrderTicket`) في SQL Server.
