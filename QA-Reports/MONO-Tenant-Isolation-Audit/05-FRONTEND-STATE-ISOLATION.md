# 05-FRONTEND-STATE-ISOLATION.md
## تدقيق الواجهة الأمامية وإدارة الحالة والتخزين المحلي (Frontend State & Storage Isolation Audit)

---

### 1. تدقيق التخزين في المتصفح (Browser Storage Audit: LocalStorage & SessionStorage)

تم فحص كافة المفاتيح المستخدمة في المتصفح لضمان عدم وجود أي تسريب بيانات بين المتاجر:

```
+------------------------------------+------------------------------------+--------------------------+---------------------+
| المفتاح القديم (Before Audit)       | المفتاح الجديد المعزول (After Fix) | نوع التخزين              | الغرض والاستخدام     |
+------------------------------------+------------------------------------+--------------------------+---------------------+
| pos_cart_temp_recovery             | pos_cart_temp_recovery_{tenantId}  | sessionStorage & local   | سلة الكاشير المؤقتة |
| finzone_pos_session_snapshot       | finzone_pos_session_snapshot_{tid} | sessionStorage & local   | مسار ومسودة البيع   |
| finzone_purchase_draft_snapshot    | finzone_purchase_draft_snap_{tid}  | sessionStorage & local   | مسودة فاتورة الشراء |
| finzone_purchase_drafts_multi_v1   | finzone_purchase_multi_{tid}       | sessionStorage & local   | مسودات شراء متعددة  |
| finzone_pos_user_info              | finzone_pos_user_info (محدث)       | sessionStorage & local   | بيانات الجلسة النشطة|
+------------------------------------+------------------------------------+--------------------------+---------------------+
```

---

### 2. تدقيق خدمات الحالة التفاعلية (Angular Signals & State Services)

#### أ. خدمة `AuthService`:
- تحتفظ بالإشارات الأساسية: `token()`, `tenantId()`, `sessionId()`, `availableStores()`, `isLocked()`.
- تم ربطها بـ `TenantStateService` بحيث يتم تحديث `tenantState.setTenant(tenantId)` فور تسجيل الدخول أو تبديل المتجر، وتفريغه عند تسجيل الخروج.
- عند استدعاء `clearSession()`، يتم تنفيذ حلقة تنظيف شاملة تحذف كافة السلات المؤقتة ومسودات الفواتير لجميع المتاجر من `localStorage` و `sessionStorage`.

#### ب. خدمة `TenantStateService`:
- خدمة خفيفة ومستقلة تحتفظ بـ `currentTenantId` و `currentTenantSlug` و `isResolved`.
- تُستخدم من قِبل الـ Interceptor والخدمات الأخرى للاستعلام عن المتجر الفعال.

#### ج. معترض الاتصال `tenantInterceptor`:
- يلتزم بالقاعدة الأمنية الصارمة: **التوكن هو المصدر الموثوق للمستأجر**.
- بالنسبة للطلبات المصادقة، لا يضيف هيدر `X-Tenant-ID` اعتباطياً لتجنب إثارة اعتراضات التزييف (Anti-Spoofing).
- يضيف الهيدر حصراً للطلبات غير المصادقة التي تتطلب نطاق متجر في الذاكرة (مثل استعلام المتجر العام).

#### د. خدمة `PosService`:
- تحتوي على الإشارات: `activeDrafts()`, `activeDraftsCount()`, `industryProfile()`.
- تم تزويدها بدالة `resetTenantState()` لمسح هذه الإشارات فورياً عند الانتقال من متجر لآخر لمنع عرض أي مسودة مبيعات للمتجر القديم.

---

### 3. تدقيق تبديل المتاجر (`StoreSwitcherComponent`)

عند اختيار متجر جديد من القائمة المنسدلة:
1. يتحقق المكون من أن المتجر المختار ليس هو المتجر النشط حالياً لتجنب إعادة التحميل غير المبررة.
2. يستدعي `authService.switchStore(targetTenantId)` الذي ينفذ قفل التوزيع على السيرفر (Distributed Lock) لمنع التنازع.
3. عند نجاح الرد:
   - يتم مسح كاشات السلة المؤقتة والمسودات الخاصة بالمتجر السابق من التخزين المحلي.
   - يتم تحديث إشارات الهوية والتوكن وعضوية المتجر الجديد.
   - يتم استدعاء `reloadPage()` لإعادة تحميل الصفحة بالكامل، مما يقطع أي اتصالات أو طلبات سابقة معلقة (Cancelling in-flight requests) ويمنع استجابات المتجر القديم البطيئة من الكتابة فوق حالة المتجر الجديد (Race Conditions Prevention).

---

### 4. الواجهة كعرض فقط وليس كحد أمني (UI Gating vs Server Authorization)

- إخفاء أو إظهار أزرار الواجهة وقوائم الأقسام (`assignedSections`) مصمم لتقديم تجربة مستخدم واضحة وسلسة (UX Convenience).
- لا يعتمد النظام إطلاقاً على إخفاء الأزرار كحاجز أمني؛ فالسيرفر يتحقق بشكل مستقل ومزدوج من صلاحية العضوية ونطاق المستأجر في كل استدعاء API، مما يمنع حتى لو قام مستخدم خبير بالتلاعب في DOM أو إرسال طلبات برمجية مباشرة عبر أدوات المطورين (DevTools / Postman).
