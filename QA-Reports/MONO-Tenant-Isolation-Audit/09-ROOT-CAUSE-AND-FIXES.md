# 09-ROOT-CAUSE-AND-FIXES.md
## سجل الأسباب الجذرية والإصلاحات البرمجية التفصيلية (Root Causes & Code Remediations)

---

### 1. العيب الأول: ثغرات الـ IDOR في معالجات إدارة المستخدمين (DEF-01)

#### أ. السبب الجذري (Root Cause):
كانت معالجات استعلامات وأوامر المستخدمين في الباك إند تستعلم عن جدول `AppUsers` مباشرة باستخدام المعرف الرقمي `request.Id` الوارد من المتصفح دون ربطه بجدول `TenantMemberships` ودون فحص متجر المشغل الطالب (`_currentUserService.TenantId`).
وبالتالي، كان يمكن لمدير المتجر (أ) إرسال معرف مستخدم في المتجر (ب) لعرض بياناته أو تعديل اسمه أو إعادة تعيين كلمة مروره أو حذفه.

#### ب. الملفات المعدلة والإصلاح:
1. `Backend/src/PosSystem.Application/Features/Users/Queries/GetUserById/GetUserByIdQuery.cs`:
   - تم فحص متجر المشغل، والتأكد من وجود `TenantMembership` نشطة للمستخدم المطلوب في نفس المتجر؛ وفي حال عدم وجودها يتم رمي `EntityNotFoundException(nameof(AppUser), request.Id)` لإرجاع `404 Not Found`.
2. `Backend/src/PosSystem.Application/Features/Users/Commands/UpdateUser/UpdateUserCommand.cs`:
   - تم التحقق من العضوية التابعة لمتجر المشغل ومنع تعديل مستخدمي المتاجر الأخرى.
3. `Backend/src/PosSystem.Application/Features/Users/Commands/ResetUserPassword/ResetUserPasswordCommand.cs`:
   - تم حقن `ICurrentUserService` والتحقق من عضوية المتجر قبل تغيير كلمة المرور.
4. `Backend/src/PosSystem.Application/Features/Users/Commands/ToggleUserStatus/ToggleUserStatusCommand.cs`:
   - أصبح التعطيل والتفعيل مقتصراً على `membership.Deactivate()` و `membership.Activate()` في متجر المشغل فقط. ولا يتم تعطيل حساب `AppUser` العام إلا إذا لم تعد للمستخدم أي عضويات نشطة أخرى في أي متجر.
5. `Backend/src/PosSystem.Application/Features/Users/Commands/DeleteUser/DeleteUserCommand.cs`:
   - حذف عضوية المتجر فقط بدلاً من الحذف المنطقي لكامل حساب المستخدم العام إذا كان له متاجر أخرى.
6. `Backend/src/PosSystem.Application/Features/Users/Commands/UpdateUserSections/UpdateUserSectionsCommand.cs`:
   - التحقق من وجود عضوية فعالة في متجر المشغل قبل تحديث أذونات الأقسام.

---

### 2. العيب الثاني: غياب فلتر الاستعلام العمومي وتدقيق صلاحيات الجلسات الطرفية (DEF-02)

#### أ. السبب الجذري (Root Cause):
كيان `TerminalSession` يمتلك خاصية `TenantId` ومفتاح أجنبي لجدول `Tenants`، ولكنه لم يكن يمتلك فلتر استعلام عمومي في `ApplicationDbContext.cs`.
بالإضافة إلى ذلك، كانت دالة `TerminalSessionService.RevokeSessionAsync` لا تتحقق من أن الجلسة المراد إلغاؤها تتبع نفس متجر المشغل، ولا تتحقق من أن المشغل هو صاحب الجلسة أو مدير المتجر، مما سمح لطلب عابر بإلغاء جلسات أجهزة كاشيرات متاجر أخرى.

#### ب. الملفات المعدلة والإصلاح:
1. `Backend/src/PosSystem.Infrastructure/Persistence/ApplicationDbContext.cs`:
   - إضافة فلتر الاستعلام العمومي:
     ```csharp
     modelBuilder.Entity<TerminalSession>().HasQueryFilter(e => e.TenantId == CurrentTenantId);
     ```
2. `Backend/src/PosSystem.Infrastructure/Services/TerminalSessionService.cs`:
   - حقن `ITenantContext?` وفحص `session.TenantId == _tenantContext.TenantId.Value` في `GetSessionAsync` و `LockSessionAsync` و `UnlockSessionAsync` و `RevokeSessionAsync` و `ValidateSessionAsync`.
   - في `RevokeSessionAsync`: التحقق من أن المشغل إما صاحب الجلسة أو يمتلك دور `TenantOwner` أو `Admin` في نفس المتجر.
3. `Backend/src/PosSystem.Infrastructure/Services/SqlMaintenanceCleanupService.cs`:
   - إضافة `.IgnoreQueryFilters()` أثناء تنظيف الجلسات القديمة التي مضى عليها أكثر من 30 يوماً.
4. `Backend/src/PosSystem.Application/Features/Auth/Commands/RecoverStoreSwitch/RecoverStoreSwitchCommand.cs`:
   - استخدام `.IgnoreQueryFilters()` لاسترجاع جلسة المتجر الهدف المصادق عليها برمز التعافي المشفر.
5. `Backend/src/PosSystem.Application/Features/Auth/Commands/RotateRefreshToken/RotateRefreshTokenCommand.cs`:
   - استخدام `.IgnoreQueryFilters()` والتحقق من مطابقة `session.TenantId == newTokenEntity.TenantId`.

---

### 3. العيب الثالث والرابع: تسرب سلة الكاشير ومسودات المشتريات محلياً (DEF-03 & DEF-04)

#### أ. السبب الجذري (Root Cause):
استخدام مفاتيح استاتيكية غير مقترنة بـ `TenantId` في الـ `localStorage` والـ `sessionStorage`:
- `pos_cart_temp_recovery`
- `finzone_pos_session_snapshot`
- `finzone_purchase_draft_snapshot`
- `finzone_purchase_drafts_multi_v1`
عند قيام مستخدم بملء سلة في المتجر (أ) ثم تبديل المتجر إلى المتجر (ب)، كانت السلة تنتقل تلقائياً وتظهر في المتجر (ب) مع أسعارها وتفاصيلها.

#### ب. الملفات المعدلة والإصلاح:
1. `Frontend/src/app/core/services/session-restoration.service.ts`:
   - ربط المفاتيح بـ `_${tenantId}` ديناميكياً:
     `pos_cart_temp_recovery_${tenantId}`
     `finzone_pos_session_snapshot_${tenantId}`
   - تضمين `tenantId` داخل جسم السلة والتحقق منه قبل استعادتها.
2. `Frontend/src/app/core/services/purchase-draft.service.ts`:
   - ربط مفاتيح مسودات الشراء ومصفوفة المسودات المتعددة بـ `_${tenantId}`.
3. `Frontend/src/app/core/services/auth.service.ts`:
   - مزامنة `TenantStateService` عند تسجيل الدخول وتبديل المتجر.
   - في `applySwitchStoreResult`: مسح السلة المؤقتة والمسودات الخاصة بالمتجر السابق من التخزين المحلي.
   - في `clearSession`: مسح كافة الكاشات المؤقتة لجميع المتاجر عند تسجيل الخروج.
4. `Frontend/src/app/core/services/pos.service.ts`:
   - إضافة دالة `resetTenantState()` لمسح مسودات المبيعات وإعدادات النشاط في الذاكرة.
5. `Frontend/src/app/layout/topbar/store-switcher.component.ts`:
   - تنظيف الحالة المؤقتة وإعادة تحميل الصفحة لقطع أي طلبات شبكية قديمة معلقة.

---

### 4. قائمة الملفات التي تم تعديلها وحفظها في بيئة العمل (Modified Files Inventory)

```
[Backend]
- Backend/src/PosSystem.Domain/Entities/TenantMembership.cs (إضافة دالة RestorePendingPinEnrollment)
- Backend/src/PosSystem.Application/Features/Auth/Commands/Login/LoginCommand.cs
- Backend/src/PosSystem.Application/Features/Users/Queries/GetUserById/GetUserByIdQuery.cs
- Backend/src/PosSystem.Application/Features/Users/Commands/UpdateUser/UpdateUserCommand.cs
- Backend/src/PosSystem.Application/Features/Users/Commands/ResetUserPassword/ResetUserPasswordCommand.cs
- Backend/src/PosSystem.Application/Features/Users/Commands/ToggleUserStatus/ToggleUserStatusCommand.cs
- Backend/src/PosSystem.Application/Features/Users/Commands/DeleteUser/DeleteUserCommand.cs
- Backend/src/PosSystem.Application/Features/Users/Commands/UpdateUserSections/UpdateUserSectionsCommand.cs
- Backend/src/PosSystem.Infrastructure/Persistence/ApplicationDbContext.cs
- Backend/src/PosSystem.Infrastructure/Services/TerminalSessionService.cs
- Backend/src/PosSystem.Infrastructure/Services/SqlMaintenanceCleanupService.cs
- Backend/src/PosSystem.Application/Features/Auth/Commands/RecoverStoreSwitch/RecoverStoreSwitchCommand.cs
- Backend/src/PosSystem.Application/Features/Auth/Commands/RotateRefreshToken/RotateRefreshTokenCommand.cs
- Backend/tests/PosSystem.IntegrationTests/CrossTenantIsolationSecurityTests.cs (ملف اختبارات جديد)
- Backend/tests/PosSystem.UnitTests/Phase04/TerminalSessionLifecycleAndFencingTests.cs
- Backend/tests/PosSystem.UnitTests/Services/SecurityOutboxAndMaintenanceTests.cs

[Frontend]
- Frontend/src/app/core/services/session-restoration.service.ts
- Frontend/src/app/core/services/purchase-draft.service.ts
- Frontend/src/app/core/services/auth.service.ts
- Frontend/src/app/core/services/pos.service.ts
- Frontend/src/app/layout/topbar/store-switcher.component.ts
```
جميع التعديلات تم اختبارها والتحقق منها بنجاح تام وبدون أي كسر في الاختبارات السابقة.
