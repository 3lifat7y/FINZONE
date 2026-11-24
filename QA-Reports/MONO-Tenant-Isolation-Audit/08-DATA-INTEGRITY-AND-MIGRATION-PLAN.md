# 08-DATA-INTEGRITY-AND-MIGRATION-PLAN.md
## تقرير سلامة البيانات وخطة الترحيل المعماري المستقبلي (Data Integrity & Architectural Migration Plan)

---

### 1. تقييم سلامة البيانات الحالية في `FINZONEDb` (Current Database Status)

تم فحص قاعدة بيانات SQL Server المحلية `FINZONEDb` بشكل مباشر ودقيق:
- **المتاجر المسجلة (Tenants):** يوجد **11 متجراً** مسجلاً وقائماً في النظام ببياناتهم وإعداداتهم.
- **حسابات المستخدمين (AppUsers):** يوجد **9 مستخدمين** مسجلين بكلمات مرورهم المشفرة وتفاصيل ملفاتهم الشخصية.
- **سلامة البيانات المحققة (Data Preservation Guarantee):**
  - **لم يتم حذف أي سجل** على الإطلاق أثناء أعمال التدقيق والإصلاح.
  - **لم يتم تطبيق أي ترحيل هدام (Destructive Migration)**، ولم يتم إسقاط أي عمود أو جدول.
  - كافة التعديلات المطبقة كانت برمجية بحتة على مستوى معالجات التطبيق وخدمات الـ Services وفلاتر الاستعلام والواجهة الأمامية.

---

### 2. خطة الترحيل المعماري للفهرس الفريد لفواتير الشراء (Purchase Invoices Index Migration)

#### أ. التوصيف والأثر:
- حالياً يوجد الفهرس:
  ```sql
  CREATE UNIQUE INDEX [UX_PurchaseInvoices_InvoiceNumber] ON [PurchaseInvoices] ([InvoiceNumber]) WHERE [IsDeleted] = 0;
  ```
- هذا الفهرس يمنع متجرين مختلفين من تسجيل فاتورة شراء تحمل نفس الرقم الخارجي الوارد من مورد.

#### ب. نص الترحيل الموصى به (Non-Destructive Migration Script):
```sql
BEGIN TRANSACTION;

-- 1. إسقاط الفهرس القديم العام
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_PurchaseInvoices_InvoiceNumber' AND object_id = OBJECT_ID('PurchaseInvoices'))
BEGIN
    DROP INDEX [UX_PurchaseInvoices_InvoiceNumber] ON [PurchaseInvoices];
END

-- 2. إنشاء الفهرس المركب الجديد بنطاق المتجر
CREATE UNIQUE INDEX [IX_PurchaseInvoices_TenantId_InvoiceNumber]
ON [PurchaseInvoices] ([TenantId], [InvoiceNumber])
WHERE [IsDeleted] = 0;

COMMIT TRANSACTION;
```

#### ج. ضمان سلامة البيانات الحالية:
- نظراً لأن أرقام الفواتير الحالية فريدة بالفعل على مستوى القاعدة بأكملها، فإن تطبيق هذا الفهرس المركب سينجح بنسبة 100% دون أي تعارض، وسيتيح فوراً استقلالية المتاجر في ترقيم فواتير مشترياتها مستقبلاً.

---

### 3. خطة الترحيل المعماري لبيانات اعتماد المستخدمين الخاصة بالمتاجر (Store-Scoped Credentials Migration)

في حال رغبت إدارة النظام مستقبلاً في فصل كلمات مرور المستخدمين وجعل اسم المستخدم ورقم الهاتف خاصاً بكل متجر على حدة (بحيث يمكن للمتجرين أ و ب إنشاء موظف بنفس رقم الهاتف بكلمتي مرور مختلفتين):

#### أ. التصميم المعماري المقترح:
1. نقل بيانات الاعتماد الحساسة (`PasswordHash`, `NormalizedPhone`) من مستوى `AppUser` العام إلى جدول `TenantMembership` أو جدول وسيط `StoreUserCredential`.
2. تعديل الفهرس الفريد لرقم الهاتف ليصبح مركباً: `(TenantId, NormalizedPhoneNumber)`.
3. تعديل واجهة تسجيل الدخول `POST /api/v1/auth/login` لتقبل إما:
   - `StoreSlug` أو `TenantId` بجانب الهاتف وكلمة المرور (Direct Tenant Login).
   - أو فحص الهاتف أولاً، وإذا وُجد في أكثر من متجر، يتم طلب اختيار المتجر قبل التحقق من كلمة المرور الخاصة بذلك المتجر.

#### ب. استراتيجية الترحيل الآمن للبيانات الحالية (Zero-Downtime Data Migration):
```mermaid
graph TD
    Step1["1. إضافة أعمدة PasswordHash و PhoneNumber إلى TenantMemberships"]
    Step2["2. سكريبت ترحيل آمن: نسخ PasswordHash من AppUser إلى TenantMemberships التابعة له"]
    Step3["3. نشر نسخة كود تدعم القراءة المزدوجة (Dual-Read)"]
    Step4["4. تفعيل التحقق من كلمة مرور العضوية في حال وجودها"]
    Step5["5. تحويل الفهرس الفريد لرقم الهاتف إلى مركب (TenantId, PhoneNumber)"]

    Step1 --> Step2
    Step2 --> Step3
    Step3 --> Step4
    Step4 --> Step5
```

#### ج. سكريبت ترحيل البيانات الحافظ للبيانات (Safe Seed/Backfill Script):
```sql
BEGIN TRANSACTION;

-- تحديث بيانات العضويات بنسخ كلمات المرور الحالية لكل مستخدم في متاجره النشطة
UPDATE tm
SET tm.PasswordHash = u.PasswordHash
FROM [TenantMemberships] tm
INNER JOIN [AppUsers] u ON tm.UserId = u.Id
WHERE tm.PasswordHash IS NULL AND u.PasswordHash IS NOT NULL;

COMMIT TRANSACTION;
```
هذه الخطة تضمن عدم تعطل أي من الـ 9 مستخدمين الحاليين، وتمكنهم من الاستمرار بنفس كلمات مرورهم دون انقطاع.
