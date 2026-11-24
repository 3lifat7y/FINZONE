# 01-IDENTITY-AND-CREDENTIAL-ISOLATION.md
## تدقيق الهوية والمصادقة وعزل بيانات الاعتماد (Identity & Credential Isolation Audit)

---

### 1. تدقيق البنية الحالية للهوية (Current Identity Architecture)

يعتمد نظام MONO / FINZONE في نسخته الحالية على نموذج هوية هجين (Hybrid Identity Architecture):
1. **كيان المستخدم العام (`AppUser`):**
   - يمثل الحساب الرقمي للشخص الطبيعي.
   - الخصائص: `Id` (int), `Username` (string), `PhoneNumber` (string), `FullName` (string), `PasswordHash` (string), `Role` (string: "Admin" / "User"), `IsActive` (bool).
   - الفهرس الفريد: `UX_AppUsers_PhoneNumber` فريد بشكل مطلق على مستوى قاعدة البيانات (`IsUnique = true` مع استثناء المحذوفين `!IsDeleted`).
   - كلمة المرور: مشفرة باستخدام PBKDF2 مع Salt ومخزنة في `AppUser.PasswordHash`.

2. **كيان عضوية المتجر (`TenantMembership`):**
   - يربط المستخدم (`AppUser`) بمتجر محدد (`Tenant`).
   - الخصائص: `Id` (Guid), `TenantId` (Guid), `UserId` (int), `Role` (string: "TenantOwner", "StoreManager", "Cashier", "StockClerk"), `Status` (string: "Active", "PendingPinEnrollment", "Deactivated", "Suspended"), `SalesVisibilityScope` (string: "OwnSalesOnly", "AllSales"), `TokenVersion` (int).
   - رمز الـ PIN للكاشير: مشفر ومحمي داخل العضوية نفسها (`PinHash`, `PinSalt`, `PepperVersion`, `Iterations`).
   - الفهرس الفريد: `IX_TenantMemberships_TenantId_UserId` مركب وفريد لكل متجر ومستخدم.

3. **كيان الجلسة الطرفية (`TerminalSession`):**
   - يمثل الجلسة المسجلة لجهاز نقطة البيع أو المتصفح.
   - مرتبط بـ `TenantId`, `UserId`, `TenantMembershipId`, `DeviceId`, `SessionVersion`.

---

### 2. تدقيق آلية المصادقة وتبديل المتاجر (Authentication & Store Switching Flow)

#### أ. تسجيل الدخول الأولي (Initial Login):
- يستقبل `POST /api/v1/auth/login` رقم الهاتف وكلمة المرور.
- يتم التحقق من وجود المستخدم وصحة كلمة المرور.
- يتم استعلام عضويات المتاجر التابعة للمستخدم (`TenantMemberships`).
- في حال وجود عضوية نشطة، يتم إنشاء `TerminalSession` وإصدار JWT يحمل Claims رسمية:
  - `sub`: معرف المستخدم `UserId`.
  - `tenant_id`: معرف المتجر النشط.
  - `membership_id`: معرف العضوية في هذا المتجر.
  - `session_id`: معرف الجلسة الطرفية.
  - `role`: الدور الخاص بالمتجر من جدول العضوية (وليس دور النظام العام).

#### ب. تبديل المتجر (Store Switching):
- يتم استدعاء `POST /api/v1/auth/switch-store` مع `targetTenantId`.
- يتحقق المعالج من وجود عضوية نشطة للمستخدم في المتجر الهدف (`targetMembership.IsActive`).
- يتم إنهاء الجلسة القديمة في المتجر المصدر وترميز جلسة جديدة في المتجر الهدف.
- يتم إصدار توكن جديد يحتوي على `tenant_id` الجديد و `membership_id` الجديد.
- **النتيجة الأمنية:** التوكن الجديد يصبح مقيداً تماماً بالمتجر الهدف، وترفض أي محاولة لاستخدام التوكن القديم فوراً.

---

### 3. الثغرات المكتشفة في إدارة المستخدمين وتمت معالجتها (Fixed IDOR Defects)

قبل هذا التدقيق، كانت واجهات إدارة المستخدمين (`/api/v1/users`) تحتوي على ثغرة IDOR خطيرة:
- استعلام تفاصيل المستخدم `GetUserByIdQuery`: كان يسترجع المستخدم بالـ `Id` مباشرة دون التحقق من وجود عضوية له في متجر الطالب.
- تعديل المستخدم `UpdateUserCommand`: كان يسمح لمدير المتجر (أ) بتعديل اسم ودور مستخدم ينتمي حصراً للمتجر (ب).
- إعادة ضبط كلمة المرور `ResetUserPasswordCommand`: كان يمكن لمدير المتجر (أ) إعادة تعيين كلمة مرور مستخدم المتجر (ب).
- تعطيل وتفعيل المستخدم `ToggleUserStatusCommand`: كان يعطل حساب المستخدم العام مما يخرجه من متاجره الأخرى دون مبرر.
- حذف المستخدم `DeleteUserCommand`: كان يقوم بالحذف المنطقي لـ `AppUser` كاملاً.

#### الإصلاح المطبق (Remediation Applied):
1. تم تقييد كافة معالجات إدارة المستخدمين بالتحقق الإلزامي من وجود `TenantMembership` صريحة في متجر المشغل الطالب (`_currentUserService.TenantId`).
2. في حال عدم وجود عضوية للمستخدم المستهدف في متجر الطالب، يتم رمي `EntityNotFoundException` فوراً، مما يعيد كود `404 Not Found` ويمنع تسريب حتى وجود المستخدم في النظام (Preventing User Enumeration).
3. عمليات التعطيل والتفعيل والحذف أصبحت مقيدة بنطاق عضوية المتجر (`TenantMembership`)، بحيث يؤدي التعطيل في متجر إلى حرمان المستخدم من ذلك المتجر فقط، مع استمرار عمله في متاجره الأخرى إن وجدت.

---

### 4. التقييم المعماري المقارن (Global Identity vs Store-Scoped Credentials)

#### النموذج الحالي (Global AppUser + Store Memberships):
- **المزايا:**
  - يتيح للمالك أو المدير التنقل بين فروعه (Store A, Store B) بحساب واحد وكلمة مرور موحدة دون الحاجة لإنشاء حسابات متعددة لنفس الشخص.
  - يدعم تجربة المستخدم السلسة عبر الـ `StoreSwitcherComponent`.
  - يخصص صلاحيات مستقلة، ودوراً مستقلاً، ورمز PIN مستقلاً لكل متجر عبر جدول `TenantMembership`.
- **المخاطر إذا لم يتم ضبطه برمجياً:**
  - إذا تم إعطاء كاشير في متجر صلاحيات عبر `CreateUserCommand`، فإن كلمة مروره مرتبطة بـ `AppUser`. إذا أضافه متجر آخر لاحقاً، فإن تغيير كلمة المرور في أحدهما يؤثر على الآخر إن لم تكن إدارة كلمات المرور معزولة.

#### النموذج البديل (Store-Scoped Credentials Architecture):
- **المفهوم:**
  - جعل بيانات الاعتماد (اسم المستخدم، الهاتف، كلمة المرور) معزولة تماماً لكل متجر (`UX_Users_TenantId_PhoneNumber`).
  - المستخدم "أحمد" في المتجر (أ) هو كيان منفصل تماماً عن "أحمد" في المتجر (ب)، بكلمتي مرور مستقلتين.
- **التوصية وقرار التدقيق:**
  - النموذج الحالي محصن ومؤمن بالكامل بعد معالجة ثغرات الـ IDOR في معالجات المستخدمين، لأن صلاحيات المتجر وجلساته ورمز الـ PIN معزولة في `TenantMembership`.
  - إذا قررت إدارة النظام الانتقال إلى نموذج بيانات الاعتماد المعزولة بالكامل لكل متجر (Store-Scoped Passwords)، تم إعداد استراتيجية الترحيل الكاملة في التقرير رقم 08 لحفظ بيانات الـ 9 مستخدمين الحاليين دون أي فقدان أو انقطاع في الخدمة.
