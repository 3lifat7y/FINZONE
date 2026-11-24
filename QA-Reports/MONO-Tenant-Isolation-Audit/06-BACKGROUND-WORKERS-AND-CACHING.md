# 06-BACKGROUND-WORKERS-AND-CACHING.md
## تدقيق مهام الخلفية، صندوق الصادر الأمني، والتخزين المؤقت الموزع (Background Workers & Caching Audit)

---

### 1. معالج صندوق الصادر الأمني (`SecurityOutboxProcessor`)

يعمل `SecurityOutboxProcessor` كخدمة خلفية مستمرة (`BackgroundService`) تضمن الاتساق النهائي الفوري بين قاعدة البيانات الأساسية وشبكة التخزين المؤقت الموزعة (Redis Distributed Cache):
1. **تسجيل الأحداث الأمنية (Transactional Outbox):**
   - عند حدوث أي انتقال في حالة الجلسة الطرفية (قفل الشاشة `SessionLocked`، إلغاء القفل `SessionUnlocked`، أو إنهاء الجلسة `SessionRevoked`)، يتم تسجيل رسالة في جدول `SecurityOutboxMessages` داخل نفس المعاملة المصرفية (Database Transaction).
2. **معالجة الرسائل وبث الإبطال (Message Dispatching & Cache Fencing):**
   - يقوم المعالج بقراءة الدفعات المعلقة وتحديث مفاتيح الكاش الموزعة فوراً:
     - `session:{sessionId}:revoked` -> يتم ضبط القيمة `true` مع فترة حياة (TTL) مدتها 16 دقيقة (960 ثانية).
     - `session:{sessionId}:locked` -> يتم ضبط القيمة `true` مع فترة حياة 30 دقيقة.
3. **عزل الرسائل:**
   - معرف الجلسة `SessionId` هو GUID فريد عالمياً (Globally Unique Identifier)، مما يمنع حدوث أي تداخل في مفاتيح الكاش بين المتاجر.

---

### 2. خدمة الصيانة والتنظيف الدورية (`SqlMaintenanceCleanupService`)

تتولى هذه الخدمة تنظيف المخلفات الأمنية القديمة المنتهية الصلاحية بشكل دوري عبر دفعات صغيرة (Batch Processing) لتفادي قفل الجداول (Table Locking):
1. **عناصر التنظيف:**
   - توكنات التحديث المنتهية أو الملغاة (`RefreshTokens`).
   - إيصالات عمليات تبديل المتاجر المكتملة أو منتهية الصلاحية (`StoreSwitchOperations`).
   - الجلسات الطرفية الملغاة والمغلقة منذ أكثر من 30 يوماً (`TerminalSessions`).
2. **آلية العبور الآمن لفلاتر المستأجرين (Safe Cross-Tenant Cleanup):**
   - بصفتها مهمة إدارية عامة للنظام ككل، تستخدم الخدمة `.IgnoreQueryFilters()` أثناء الاستعلام عن الجلسات المنتهية القديمة:
     ```csharp
     var terminatedSessions = await _dbContext.TerminalSessions
         .IgnoreQueryFilters()
         .Where(s => !s.IsActive && s.TerminatedAtUtc.HasValue && s.TerminatedAtUtc.Value < sessionCutoff)
         .Take(batchSize)
         .ToListAsync(cancellationToken);
     ```
   - تم التحقق من سلامة الخدمة وموثوقيتها عبر اختبارات `SecurityOutboxAndMaintenanceTests` (نجاح 4 من أصل 4).

---

### 3. تدقيق التخزين المؤقت الموزع (Redis & In-Memory Distributed Caching)

#### أ. التحقق السريع ثنائي المراحل للجلسات (Two-Phase Session Validation):
1. **المرحلة الأولى (Fast-Path Negative Cache Check):**
   - في كل طلب وارد عبر `TerminalSessionMiddleware`، يتم فحص الكاش السريع بحثاً عن علامات الإلغاء أو القفل:
     - إذا وُجد `session:{id}:revoked == true` -> يتم رفض الطلب فوراً دون استهلاك استعلام قاعدة بيانات.
     - إذا وُجد `session:{id}:locked == true` -> يتم إرجاع كود `423 Locked` فوراً.
2. **المرحلة الثانية (Authoritative Primary SQL & Tenant Check):**
   - بعد اجتياز فحص الكاش السلبي، يتم فحص الجلسة في قاعدة البيانات للتأكد من مطابقة إصدار التوكن `TokenVersion` وإصدار الجلسة `SessionVersion`.
   - **التحصين المضاف في هذا التدقيق:**
     تم إلزام التحقق من أن الجلسة تتبع المتجر النشط في التوكن:
     ```csharp
     if (_tenantContext?.IsResolved == true && _tenantContext.TenantId.HasValue && _tenantContext.TenantId.Value != Guid.Empty)
     {
         if (session.TenantId != _tenantContext.TenantId.Value)
             return false;
     }
     ```
     هذا يمنع استخدام توكن متجر للوصول عبر جلسة مسجلة لمتجر آخر حتى لو كانت مفاتيح الكاش نشطة.

#### ب. كاش المنتجات والبيانات التجارية:
- لا توجد أي كاشات عمومية غير معزولة للمنتجات أو الأسعار أو العملاء على مستوى الخادم.
- كافة استعلامات القراءة تمر بطبقة EF Core المزودة بفلاتر الاستعلام العمومية المعزولة بـ `CurrentTenantId`.
