# MONO — Legacy POS Analysis & Multi-Industry Resolution

**Document:** `LEGACY-POS-ANALYSIS.md`  
**Location:** `QA-Reports/MONO-System-Reset/LEGACY-POS-ANALYSIS.md`  
**Subject:** Elimination of Hardcoded Legacy Defaults & Implementation of Industry-Driven POS Experience  

---

## 1. Identified Legacy Artifacts & Defaults

1. **Auto-Seeding of Demo Store on Application Startup:**
   - In `Backend/src/PosSystem.Infrastructure/Persistence/ApplicationDbContextInitializer.cs` (lines 116-147 and 242-276), whenever `!_environment.IsProduction()`, the backend automatically seeded:
     - Tenant ID: `11111111-1111-1111-1111-111111111111` ("متجر تجريبي", slug: `demo-store`)
     - Default Tenant Barcode Counter (100000)
     - Default Tenant Invoice Counter (100000)
     - Default Store Owner Membership for admin
   - **Impact:** Any database wipe was immediately undone upon backend startup by auto-recreating the demo store and linking the admin to it.

2. **Hardcoded Configuration Fallbacks:**
   - In `Backend/src/PosSystem.Api/appsettings.Development.json`:
     ```json
     "Tenancy": {
       "DefaultTenantId": "11111111-1111-1111-1111-111111111111"
     }
     ```
   - In `Backend/src/PosSystem.Infrastructure/Services/JwtTokenService.cs`:
     Silently assigned `tenant_id = 11111111-1111-1111-1111-111111111111` if no tenant was specified.

3. **POS Industry Agnosticism (Legacy Generic Cashier):**
   - In `Frontend/src/app/features/pos/pos-cashier-register.component.ts`:
     - The POS was unaware of the store's industry.
     - There was no check for whether the store has an industry profile.
     - All stores received the exact same generic cashier layout with no industry indicators, no capability badges, and no industry-specific workflow adaptations.

---

## 2. Multi-Industry POS Resolution Architecture

Per Section 5 & 8:
> *"Do not build separate duplicated POS applications for every industry. Use a shared Core POS with industry-specific profiles, capabilities, and UI experiences."*
> *"The POS must resolve its experience using the authenticated user's current store and its persisted industry profile. If a store has no valid industry configuration, show a clear configuration state instead of silently opening an unrelated POS."*

### Resolution Strategy:
1. When entering `/pos`, the POS component calls `GET /api/v1/pos/industry-profile`.
2. **If `HasValidProfile == true`:**
   - The POS displays the store's active industry badge (e.g. `تجارة الأزياء والملابس`, `المطاعم والمقاهي`, `تجارة المواد الغذائية والتموينية`) and active subtype.
   - Active capability badges are surfaced (e.g. `إدارة المقاسات والألوان` for fashion, `تتبع تواريخ الصلاحية` for food/pharmacy, `طاولات وصالة / KDS` for restaurants, `الضمان والسيريال` for electronics).
   - Core POS features (barcode scan, line items, cart, customer selection, draft persistence, cash/wallet payment, receipt modal) remain functional for all industries.
3. **If `HasValidProfile == false` (Unconfigured / Legacy Store):**
   - The POS displays a clear, dedicated banner/state: *"هذا المتجر غير مكتمل التهيئة المهنية. يرجى استكمال إعدادات القطاع التجاري أو إنشاء متجر جديد عبر معالج التهيئة."* with a direct CTA button to configure or register a store, rather than silently pretending to be an arbitrary retail store.
