# Phase 06 — Registration and Onboarding
## Pre-Implementation Consistency Audit & Technical Implementation Specification

**Document:** `06-Registration-Onboarding.md`  
**Location:** `Implementation-Plans/06-Registration-Onboarding.md`  
**Status:** Completed & Verified (Full-Stack Delivered)  
**Phase Sequence:** Phase 06 of 16  
**Phase Classification:** Full-Stack (Backend APIs & Atomic Provisioning Engine + Frontend 7-Step Onboarding Wizard)  
**Codebase Verification Status:** Verified against .NET 10 & Angular 19 codebase (Phase 03 Multi-Tenancy, Phase 04 Identity & PIN, Phase 05 Subscriptions)  
**Global Frontend Dependency:** Mandatory adherence to `Global-Frontend-UI-UX-Design-System.md`, design tokens, and shared component catalog  
**Core Architectural Mandates:** Fully Transactional Multi-Step Provisioning with Pre-Commit Token Signing & Rollback; Clean Slate Initialization (Zero Legacy Younes Customer Data Seeding); Mandatory 6-Digit Personal PIN; Dynamic Industry Catalog; Reusable Phase 05 Subscription Engine  
**Verification Metrics:** 603 Backend Tests Passed (372 Unit + 231 Integration, 0 Failures); 712 Frontend Tests Passed (0 Failures); .NET 10 Release Build: Succeeded (0 Warnings, 0 Errors); Angular 19 Production Build: Succeeded (10.389s)  

---

## 1. Architectural Baseline: Verified Existing Code vs. Planned Phase 06

To ensure complete transparency and prevent architectural drift, the table below explicitly separates **what is already verified and implemented in the repository** from **what will be implemented in Phase 06**:

| Architectural Area | Existing Verified Implementation (Phases 03, 04, 05) | Planned Phase 06 Implementation |
|:---|:---|:---|
| **Multi-Tenancy & Slug** | - `Tenant` entity with required `Name` (2-200) and `Slug` (2-100).<br>- Global unique database index `IX_Tenants_Slug` in `TenantConfiguration.cs`.<br>- `TenantInvoiceCounter` and `TenantBarcodeCounter` starting at `100000` (first values `100001`).<br>- EF Core Fail-Closed Global Query Filters and `TenantSaveChangesInterceptor`. | - Transliteration engine generating Latin slugs from Arabic store names.<br>- Strong collision-resistant fallback using full `TenantId` (`store-{tenantId:N}`).<br>- Pre-insert collision check with `-2`, `-3` suffixing and `DbUpdateException` retry logic.<br>- Initializing new `Tenant` and counters inside provisioning transaction. |
| **Identity & Authentication** | - `AppUser` entity identified by phone + password.<br>- `TenantMembership` entity holding `Role`, `PinHash`, `PinSalt`, `PepperVersion`, `TokenVersion`.<br>- `PasswordHasher` (PBKDF2-SHA256, 100k rounds) with timing-safe dummy hash.<br>- `TerminalSession` and `RefreshToken` entities mapped to SQL Server tables.<br>- `RefreshTokenService` creating cryptographically random tokens and tracking token families.<br>- `JwtTokenService.GenerateSessionToken` signing claims in memory. | - Multi-store account linking: Verifying existing user password before creating membership.<br>- Pre-commit JWT signing: Generating session token inside transaction try-block before SQL commit.<br>- Atomically persisting initial `TerminalSession` and `RefreshToken` inside provisioning transaction.<br>- Clean rollback of session and refresh tokens if any step fails. |
| **Personal PIN Architecture** | - `PersonalPinService.NormalizeAndValidatePin` already implements:<br>  * Eastern/Persian numeral normalization (`٠-٩`, `۰-۹` -> `0-9`).<br>  * Strict 6-digit decimal length enforcement.<br>  * Rejection of identical digits (`WEAK_PIN_REPEATING_DIGITS`).<br>  * Rejection of sequential digits (`WEAK_PIN_SEQUENTIAL`).<br>  * Rejection of repeating patterns (`WEAK_PIN_REPEATING_PATTERN`).<br>- PBKDF2-HMAC-SHA512 hashing (220,000 rounds, 128-bit salt, `FINZONE_PIN_PEPPER_V1`).<br>- PIN belongs exclusively to `TenantMembership`, NOT global `AppUser`.<br>- Standalone PIN login permanently rejected; PIN unlocks terminal sessions only. | - Frontend 6-digit PIN input with confirmation and real-time anti-pattern hints.<br>- Calling `NormalizeAndValidatePin` and `HashPin` during Step 7.<br>- Enrolling hashed PIN on new `TenantMembership` (`Role: TenantOwner`) during onboarding. |
| **Subscription & Quotas** | - `SubscriptionPlan` with quotas (`MaxProducts`, `MaxUsers`, `MaxMonthlyAiScans`, `TrialDays: 14`).<br>- All 3 standard plans seeded with `IsActive = false` (ADR-006 / ADL-16).<br>- `SubscriptionLifecycleService.InitializeTrialAsync` provisions 14-day trial without checking `IsActive`.<br>- `TenantSubscription.IsOperational()` returns `true` during 14-day trial.<br>- `EntitlementService` and `UsageTrackingService` resolve features and quotas based on `IsOperational()`, NOT `Plan.IsActive`.<br>- No payment approval required for trial. | - Onboarding API (`GET /api/onboarding/plans`) exposing standard plans for trial registration.<br>- Atomic creation of `TenantSubscription` (Trial status, 14 days) and initial `TenantUsageRecord` entries inside provisioning transaction.<br>- Preserving draft commercial pricing state (`IsActive = false`). |
| **Industry Catalog** | - Currently no industry catalog tables exist in SQL Server.<br>- No dynamic industry APIs exist. | - New SQL tables: `Industries`, `BusinessSubtypes`, `TenantIndustryProfiles`.<br>- Platform seed data for 6 industries and 8 subtypes with default capabilities and configurations.<br>- Public APIs (`GET /api/onboarding/services`, `GET /api/onboarding/industries`).<br>- Prepared for Super Admin CRUD in Phase 11. |
| **Phone Verification & Registration Rule** | - No public phone verification service exists. | - **Superseded Owner Decision:** OTP removed from public registration.<br>- Public registration mandates Egyptian mobile format and Backend uniqueness check against `IX_AppUsers_PhoneNumber`.<br>- Existing registered phones rejected with friendly message (`رقم الهاتف مسجل بالفعل. يرجى تسجيل الدخول إلى حسابك.`) and redirected to `/login`.<br>- Authenticated multi-store addition strictly preserved for logged-in merchants.<br>- Concurrent registration protection via SQL filtered unique index and `DbUpdateException` conflict detection. |
| **Frontend UI/UX** | - Global Design System tokens (`tokens.scss`) and shared components in `Frontend/src/app/shared/components/`.<br>- `system-pin-login.component.ts` on Sage canvas (`#AAB8AF`). | - 7-step Onboarding Wizard component on Sage canvas with floating 28px card.<br>- Responsive Lucide icon cards, full pill buttons (`#E9FF78`), standard 0-9 digits across RTL.<br>- Adding "تسجيل متجر جديد" CTA link to login page. |

---

## 2. Final Approved 7-Step User-Facing Registration Journey

The registration wizard consists of **exactly 7 user-facing steps**, presented in a focused, floating application card adhering to the Global UI/UX Design System:

```mermaid
flowchart LR
    S1["1. Service Selection<br>(POS Active)"] --> S2["2. Industry Selection<br>(Dynamic Cards)"]
    S2 --> S3["3. Business Subtype<br>(Capabilities Preview)"]
    S3 --> S4["4. Subscription Plan<br>(14-Day Free Trial)"]
    S4 --> S5["5. Account Info<br>(Name, Phone, OTP, Pass)"]
    S5 --> S6["6. Store Info<br>(Name, Currency, Timezone)"]
    S6 --> S7["7. Security & Review<br>(6-Digit PIN & Confirm)"]

    style S1 fill:#E9EFEB,stroke:#17191C,stroke-width:1px,color:#111315
    style S2 fill:#E9EFEB,stroke:#17191C,stroke-width:1px,color:#111315
    style S3 fill:#E9EFEB,stroke:#17191C,stroke-width:1px,color:#111315
    style S4 fill:#E9EFEB,stroke:#17191C,stroke-width:1px,color:#111315
    style S5 fill:#E9EFEB,stroke:#17191C,stroke-width:1px,color:#111315
    style S6 fill:#E9EFEB,stroke:#17191C,stroke-width:1px,color:#111315
    style S7 fill:#E9FF78,stroke:#17191C,stroke-width:2px,color:#111315
```

### 2.1 Step-by-Step Functional Specifications

#### Step 1: Service Selection
- **Purpose:** Allow the merchant to select the primary business service they wish to activate on the FINZONE platform.
- **Available Options:**
  - **نظام نقاط البيع وإدارة المتاجر (POS & Store Management):** Status: `Active / Available`. Highlighted with primary badge. Pre-selected by default.
  - **المتجر الإلكتروني (E-Commerce Storefront):** Status: `Coming Soon (قريباً)`. Visual card disabled with informative badge.
  - **إدارة الموارد المؤسسية (Cloud ERP & Accounting):** Status: `Coming Soon (قريباً)`. Visual card disabled.
  - **إدارة التوصيل والشحن (Delivery & Logistics Hub):** Status: `Coming Soon (قريباً)`. Visual card disabled.
- **Extensibility:** Service definitions are fetched from `GET /api/onboarding/services`. Future platform modules register here dynamically.

#### Step 2: Industry Selection
- **Purpose:** Categorize the store under an approved commercial industry to determine operational profiles, workflows, and default configurations.
- **Dynamic Catalog:** Fetched via `GET /api/onboarding/industries`. Displays responsive visual cards with Lucide outline icons:
  1. **تجارة المواد الغذائية والتموينية (Food & Beverage Retail):** Icon `shopping-cart`, Code `RETAIL_FOOD`.
  2. **تجارة الأزياء والملابس (Fashion & Apparel):** Icon `shirt`, Code `RETAIL_FASHION`.
  3. **الصيدليات ومستحضرات التجميل (Healthcare & Cosmetics):** Icon `pill`, Code `HEALTHCARE_PHARMACY`.
  4. **الأجهزة والإلكترونيات (Electronics & Appliances):** Icon `smartphone`, Code `ELECTRONICS`.
  5. **المطاعم والمقاهي (Restaurants & Cafes):** Icon `utensils`, Code `RESTAURANT_CAFE`.
  6. **تجارة التجزئة العامة (General Retail):** Icon `store`, Code `GENERAL_RETAIL`.
- **UI Behavior:** Single selection card with active Electric Lime border (`border-[#E9FF78]`), smooth scale transform, and selected checkmark.

#### Step 3: Business Subtype & Capability Resolution
- **Purpose:** Refine the selected industry into a specialized operational subtype and display applicable system capabilities and default configurations.
- **Subtype Selection:** Dynamically filtered by the industry selected in Step 2:
  - *Food Retail* -> سوبـرماركت (Supermarket), بقـالة وتموينات (Grocery), محمصة ومكسرات (Roastery), مخبز وحلويات (Bakery), جزارة ولحوم (Butchery).
  - *Fashion* -> ملابس وأزياء (Clothing Store), أحذية وحقائب (Footwear & Bags), عطور ومستحضرات (Perfumery & Scents).
  - *Healthcare* -> صيدلية مجتمعية (Community Pharmacy), مستلزمات طبية (Medical Supplies).
- **Capability Preview:** Displays capability tags enabled for this subtype (e.g., *تتبع تواريخ الصلاحية Expiry Tracking*, *دعم الموازين الإلكترونية Weight Scale Integration*, *إدارة المتغيرات والألوان Product Variants*, *إدارة الطاولات Table Management*).
- **Default Configuration Preview:** Displays pre-configured settings (e.g., Default Unit: `Kg` or `Piece`, Decimal Places: `2` or `3`).

#### Step 4: Subscription Plan Selection
- **Purpose:** Choose a commercial subscription tier to govern store capacity, operational quotas, and premium features, initialized with a 14-day free trial.
- **Tier Comparison (Phase 05 Integration):**
  - **Starter (الخطة الأساسية):** 500 Products, 2 Cashiers/Users, 1 Branch, Basic POS & Reports, 14-Day Free Trial.
  - **Professional (خطة المحترفين) [Recommended]:** 2,500 Products, 5 Cashiers/Users, 1 Branch, Variants, Batches, Expiry, Credit Sales, 50 AI Scans/Month, 14-Day Free Trial.
  - **Enterprise (خطة المؤسسات):** 10,000 Products, 15 Cashiers/Users, 3 Branches, Kitchen Orders, Table Management, 250 AI Scans/Month, 14-Day Free Trial.
- **Commercial Invariant:** All plans are initialized in `Trial` status for 14 days without requiring immediate credit card or payment gateway capture.

#### Step 5: Account Information (New Merchant Registration - OTP Superseded)
- **Purpose:** Establish new merchant identity and credentials with strict uniqueness enforcement.
- **Fields:**
  - **الاسم بالكامل (Full Name):** 2 to 100 characters.
  - **رقم الهاتف المحمول (Mobile Phone):** Egyptian (`010`, `011`, `012`, `015` - 11 digits) or international E.164. Normalized via `AppUser.NormalizePhoneNumber`.
  - **كلمة المرور (Password):** Minimum 6 characters.
- **Approved Registration Rule (OTP Removal & Phone Uniqueness):**
  - **New Phone Number:** Accepted after Egyptian mobile format validation; proceeds directly to Step 6 without OTP.
  - **Existing Phone Number:** Public registration is strictly rejected with a clear message: `"رقم الهاتف مسجل بالفعل. يرجى تسجيل الدخول إلى حسابك."` and directs the user to `/login`.
  - **Multi-Store Management:** Existing merchants adding stores must use the authenticated in-app flow, preventing unauthenticated account linking attempts.
  - **Database Uniqueness & Concurrency:** Enforced via SQL filtered index `IX_AppUsers_PhoneNumber` and `DbUpdateException` conflict detection.

#### Step 6: Store Information & Branding Defaults
- **Purpose:** Configure store identity, operating locale, currency, and initial branding.
- **Fields:**
  - **اسم المتجر / العلامة التجارية (Store Name):** Required, 2 to 150 characters (e.g., "سوبرماركت النجار").
  - **العملة الأساسية (Primary Currency):** Default `EGP` (جنيه مصري), selectable `USD`, `SAR`.
  - **المنطقة الزمنية (Timezone):** Default `Africa/Cairo` (توقيت مصر والقاهرة الموحد مع التوقيت الصيفي الديناميكي IANA).
  - **شعار المتجر (Store Logo Upload - Optional):** Drag-and-drop image upload (PNG, JPEG, max 2MB). Validated for MIME and magic bytes.
  - **ترويسة وذيل الإيصال (Receipt Header & Footer Notes - Optional):** Custom text printed on 80mm thermal receipts.

#### Step 7: Security & Review
- **Purpose:** Configure mandatory personal cashier PIN, perform comprehensive review of all entered data, and execute atomic store provisioning.
- **Mandatory 6-Digit Personal PIN:**
  - Strict 6 decimal digits with confirmation entry.
  - Real-time client and server validation: Rejects weak sequential (e.g., `123456`) and repeating patterns (e.g., `111111`, `121212`).
  - Stored strictly in `TenantMembership` (`PinHash`) via PBKDF2-HMAC-SHA512.
- **Comprehensive Review Card:** Summarizes selected service, industry, subtype, plan, account phone, and store details.
- **Final Action:** Prominent Electric Lime CTA button: *"تأكيد وإنشاء المتجر (Confirm & Create Store)"*.
- **Post-Submission:** Displays animated setup progress modal while polling atomic provisioning. Upon HTTP 201 Created, immediately stores JWT session token and redirects to `/pos` or `/dashboard`.

---

## 3. Store Slug Architecture & Collision-Resistant Fallback

### 3.1 Database Requirement & Invariant
In `TenantConfiguration.cs`, `Slug` is configured as:
```csharp
builder.Property(t => t.Slug).HasMaxLength(100).IsRequired();
builder.HasIndex(t => t.Slug).IsUnique().HasDatabaseName("IX_Tenants_Slug");
```
Therefore, **Store Slug is mandatory, non-nullable, and globally unique across the entire platform database**. Absolute uniqueness is guaranteed through the combination of a database unique index (`IX_Tenants_Slug`), application-level pre-checks, and collision retry handling.

### 3.2 Slug Generation Pipeline

```mermaid
flowchart TD
    StoreName["Store Name Input (e.g. سوبرماركت النجار)"] --> CheckLatin{"Contains Latin Letters?"}
    
    CheckLatin -- Yes --> SanitizeLatin["Sanitize & Lowercase Latin Characters"]
    CheckLatin -- No --> Transliterate["Phonetic Transliteration (Arabic to Latin ASCII)"]
    
    SanitizeLatin --> ValidateLength{"Slug Length >= 2 chars?"}
    Transliterate --> ValidateLength
    
    ValidateLength -- Yes --> CandidateSlug["Candidate Slug (e.g. alnajar-supermarket)"]
    ValidateLength -- No (Empty / Symbols) --> Fallback["Collision-Resistant Fallback:<br>store- + TenantId:N (38 chars)"]
    
    Fallback --> CheckDbCollision{"Query Database: Does Slug Exist in Tenants?"}
    CandidateSlug --> CheckDbCollision
    
    CheckDbCollision -- "Slug Available" --> FinalSlug["Assign Slug to Tenant Entity"]
    CheckDbCollision -- "Slug Taken" --> Suffix["Append Numeric Suffix (-2, -3)<br>or Regenerate store-{TenantId:N}"]
    Suffix --> FinalSlug
```

### 3.3 Three-Tier Slug Generation Strategy
1. **Tier 1 (Preferred — Phonetic Transliteration):**
   - When a store name is in Arabic (e.g., "سوبرماركت النجار"), standard phonetic transliteration maps Arabic phonemes to Latin ASCII (e.g., `alnajar-supermarket`).
   - Spaces, punctuation, and diacritics are replaced with single hyphens (`-`). Leading and trailing hyphens are trimmed.
2. **Tier 2 (Strong Collision-Resistant Fallback — Full TenantId):**
   - If transliteration is unavailable, fails, or produces fewer than 2 valid ASCII characters (e.g., purely symbolic or emoji names), the system applies a collision-resistant fallback based on the full 128-bit `TenantId` GUID:
     ```csharp
     slug = $"store-{tenantId:N}"; // Exactly 38 characters (e.g. store-c3b5e4a18d2f4a3b9e1c5f8a7b6c5d4e)
     ```
   - At 38 characters, this is well within the 100-character column limit, satisfies all slug syntax constraints, and leverages cryptographic GUID entropy to be collision-resistant.
3. **Tier 3 (Database Collision Fencing & Retry Logic):**
   - Before inserting, `TenantProvisioningService` queries `_context.Tenants.AnyAsync(t => t.Slug == candidateSlug)`.
   - If a collision occurs on a transliterated name (e.g., two stores named "سوبرماركت الأمل"), a numeric suffix is appended: `alamal-supermarket-2`.
   - In the event of a concurrent race condition violating `IX_Tenants_Slug`, the service catches `DbUpdateException`, checks for the unique constraint name, and falls back to `$"store-{tenantId:N}"` or increments the suffix.

---

## 4. JWT & Refresh Token Transaction Safety

To avoid committing a tenant and session when token issuance fails, the provisioning pipeline integrates token generation into the transaction try-block prior to calling `CommitAsync()`, withholding the HTTP response until the commit succeeds:

```mermaid
sequenceDiagram
    autonumber
    actor Merchant as Prospective Merchant
    participant Ctrl as OnboardingController
    participant Prov as TenantProvisioningService
    participant DB as SQL Server (IDbContextTransaction)
    participant Token as JwtTokenService & RefreshTokenService
    participant Outbox as SecurityOutboxMessages

    Merchant->>Ctrl: Submit Registration Payload (with VerificationToken)
    Ctrl->>Ctrl: Validate Payload & Verify Token (Pre-Transaction)
    Ctrl->>Prov: Execute ProvisionStoreAsync(command)
    
    rect rgb(240, 248, 255)
        Note over Prov,DB: Single SQL Transaction Boundary (Atomic)
        Prov->>DB: BeginTransactionAsync(IsolationLevel.ReadCommitted)
        Prov->>DB: 1. Insert Tenant (Guid Id, Unique Slug)
        Prov->>DB: 2. Insert AppUser (if new) OR Verify Password (if existing)
        Prov->>DB: 3. Insert TenantMembership (TenantOwner, Active, PinHash)
        Prov->>DB: 4. Insert TenantIndustryProfile (Capabilities & Config)
        Prov->>DB: 5. Insert TenantSubscription (Trial) & TenantUsageRecords
        Prov->>DB: 6. Seed TenantInvoiceCounter (100000)
        Prov->>DB: 7. Seed TenantBarcodeCounter (100000)
        Prov->>DB: 8. Insert TenantBranding & TenantSetting
        Prov->>DB: 9. Insert TerminalSession & RefreshToken Entity (Persisted to DB)
        Prov->>DB: 10. Enqueue Welcome Message to SecurityOutboxMessages
        Prov->>DB: SaveChangesAsync() (Pending Commit)
        
        Note over Prov,Token: In-Transaction Cryptographic Pre-Commit Signing
        Prov->>Token: Generate & Sign JWT Session Token in Memory
        Note over Prov: If JWT signing throws -> Exception caught -> RollbackAsync()!
        
        Prov->>DB: CommitTransactionAsync()
    end

    alt Commit Succeeded
        Note over Prov,Ctrl: Post-Commit Delivery
        Prov-->>Ctrl: Return ProvisioningResultDto { TenantId, Pre-Signed Tokens }
        Ctrl-->>Merchant: HTTP 201 Created + Immediate Store Dashboard Access
    else Any Database or Crypto Step Failed
        Prov->>DB: RollbackTransactionAsync()
        Note over DB: ZERO rows saved in Tenants, Memberships, Sessions, or RefreshTokens!
        Prov-->>Ctrl: Throw TenantProvisioningFailedException
        Ctrl-->>Merchant: HTTP 400/500 Localized Error
    end
```

### 4.1 Safety Invariants
1. **In-Transaction Persistence:** `TerminalSession` and `RefreshToken` entities are persisted to SQL Server inside the transaction try-block.
2. **Pre-Commit Token Signing:** `_jwtTokenService.GenerateSessionToken(user, membership, session)` is executed **before** calling `CommitAsync()`.
   - If token signing fails (e.g., missing signing key, invalid claims, cryptographic failure), the exception is caught before commit, triggering `RollbackTransactionAsync()`.
   - This guarantees that no tenant, membership, session, or refresh token record is ever orphaned in the database without a corresponding valid token.
3. **Response Withholding:** The signed JWT string and refresh token plaintext are held in memory until `CommitAsync()` succeeds, after which they are returned in the HTTP 201 response.
4. **Retry & Recovery:** If a network timeout occurs between `CommitAsync()` and delivery to the browser:
   - The user account, store, and credentials exist safely in the database.
   - The merchant navigates to `/login`, enters their Phone and Password, and logs in normally via standard Phase 04 authentication.

---

## 5. Phone Verification & OTP Anti-Enumeration Architecture

### 5.1 Provider Abstraction (`IPhoneVerificationService`)
To decouple business logic from commercial telecom contracts, verification is governed by an abstraction:

```csharp
public interface IPhoneVerificationService
{
    Task<OtpRequestResultDto> RequestVerificationCodeAsync(string phoneNumber, string clientIp, CancellationToken ct = default);
    Task<OtpVerificationResultDto> VerifyCodeAsync(string phoneNumber, string candidateCode, CancellationToken ct = default);
}
```

### 5.2 Layered Defense-in-Depth Model
OTP-gated detection substantially raises the barrier against opportunistic scraping, but is part of a layered defense-in-depth model combining multiple security controls:

```mermaid
flowchart TD
    Req["POST /api/onboarding/request-otp (PhoneNumber, ClientIp)"] --> RateLimit{"Check Rate Limits:<br>1 req / 60s per phone & IP?<br>Max 3 reqs / 10m?"}
    
    RateLimit -- "Exceeded" --> Reject429["HTTP 429 Too Many Requests + Log Security Event"]
    RateLimit -- "Allowed" --> GenerateOtp["Generate CSPRNG 6-Digit Code + 5-Minute Expiry"]
    
    GenerateOtp --> DispatchOtp["Dispatch Code via Configured Provider (WhatsApp / SMS / Mock)"]
    DispatchOtp --> UniformResponse["Return Uniform Generic Response:<br>Code sent successfully if number is valid"]
    
    UniformResponse --> UserVerifies["User Enters Code:<br>POST /api/onboarding/verify-otp"]
    UserVerifies --> CheckAttempts{"Attempts < 5?"}
    
    CheckAttempts -- ">= 5 Failed Attempts" --> BurnOtp["Burn Code Immediately + Reject"]
    CheckAttempts -- "Valid Code" --> IssueToken["Issue 15-Minute VerificationToken + Disclose accountExists"]
```

### 5.3 Detailed Security Controls
1. **Uniform Generic Responses:** `POST /api/onboarding/request-otp` returns an identical response (`{"message": "تم إرسال رمز التحقق بنجاح في حال كان الرقم صالحاً.", "expiresInSeconds": 300, "cooldownSeconds": 60}`) regardless of whether the phone number is already registered in `AppUsers`.
2. **Rate Limits & Throttling:**
   - Resend cooldown: Minimum 60 seconds between consecutive requests for the same phone number.
   - Volume ceiling: Maximum 3 OTP requests per 10 minutes per phone number and IP address.
3. **Attempt Limits & Code Invalidation:**
   - Maximum 5 verification attempts per issued code.
   - On the 5th failed attempt, the code is immediately invalidated (burned) to prevent brute-force attacks against the 6-digit space.
4. **Expiration & Replay Prevention:**
   - OTP codes expire after **5 minutes** (300 seconds).
   - Upon successful verification, the OTP is burned, and a signed `VerificationToken` (HMAC-SHA256, 15-minute validity) is issued.
   - The token is submitted with `RegisterTenantCommand` and marked consumed during provisioning. A consumed token cannot be reused.
5. **Abuse Prevention & Telemetry:**
   - All OTP events are recorded in security logs (`OtpRequested`, `OtpFailedAttempt`, `OtpBurned`, `OtpRateLimitExceeded`) with IP and normalized phone hashes.
   - Infrastructure includes integration points for Cloudflare Turnstile bot verification on public OTP request endpoints.

---

## 6. Concise Decision Matrix

The table below summarizes all architectural decisions for Phase 06, clearly identifying their approved status and implementation:

| Decision ID | Approved Option | Technical Reason | Implementation Status | Future Phase Dependency |
|:---:|:---|:---|:---:|:---:|
| **DEC-P06-01** | **Mock OTP in Development; Production Provider Selection Deferred** (Deterministic code `123456` in Dev/Tests; configurable provider for Prod) | Eliminates telecom costs during engineering and testing while maintaining strict provider-agnostic abstraction. | **`[APPROVED & IMPLEMENTED]`** | None |
| **DEC-P06-02** | **OTP-Gated Account Detection with Layered Defense** (Account existence disclosed only after successful 6-digit OTP verification + rate limits + IP throttling) | Raises barrier against mass phone scraping while delivering smooth account-linking UX for multi-store merchants. | **`[APPROVED & IMPLEMENTED]`** | None |
| **DEC-P06-03** | **Transliteration with Collision-Resistant Fallback** (Phonetic transliteration preferred; fallback to `store-{tenantId:N}`; enforced by `IX_Tenants_Slug` and retry logic) | Guarantees slug generation never fails for Arabic or symbolic store names, ensuring database constraint satisfaction. | **`[APPROVED & IMPLEMENTED]`** | Phase 07 (Store Settings / Slug Edit) |
| **DEC-P06-04** | **14-Day Free Trial on Selected Tier Preserving Phase 05 Draft State** (Merchants choose Starter, Pro, or Enterprise; trial initialized via `SubscriptionLifecycleService`; plans remain `IsActive = false`) | Respects approved pricing decision (ADL-16) while allowing prospective merchants to evaluate full tier capabilities without payment. | **`[APPROVED & IMPLEMENTED]`** | Phase 05 / 11 (Billing & Payments) |

---

## 7. Approved Owner Decisions & Governance

Formal owner sign-off was confirmed for the architectural decisions, including approved refinements:

1. **DEC-P06-01 (SUPERSEDED):** Mock OTP provider implementation. Superseded by DEC-P06-05.
2. **DEC-P06-02 (SUPERSEDED):** OTP-gated account detection. Superseded by DEC-P06-05.
3. **DEC-P06-03 Approved:** Arabic phonetic transliteration engine backed by 38-character deterministic fallback `store-{tenantId:N}`, protected by unique index `IX_Tenants_Slug` and retry logic.
4. **DEC-P06-04 Approved:** 14-day free trial across Starter, Professional, and Enterprise plans with zero payment requirement, fully preserving Phase 05 pricing draft status (`IsActive = false`).
5. **DEC-P06-05 Approved (OTP Removal & Phone Uniqueness):** The owner explicitly removed OTP verification from public merchant registration. Public registration validates Egyptian mobile format (`01[0125]\d{8}`) and performs a strict Backend uniqueness check against `IX_AppUsers_PhoneNumber`. Already-registered phones are rejected with `"رقم الهاتف مسجل بالفعل. يرجى تسجيل الدخول إلى حسابك."` and a direct button to `/login`. Concurrent duplicate registrations are blocked via database unique index constraints and `DbUpdateException` conflict detection. Multi-store creation is reserved exclusively for authenticated sessions.
6. **DEC-P06-06 Approved (Persistent Theme Toggle in Wizard):** A Dark Mode / Light Mode toggle button is placed in the top branding bar of the registration wizard, remaining visible across all 7 steps. It switches theme immediately without page reload, leveraging `ThemeService` and localStorage persistence.
7. **DEC-P06-07 Approved (Login Page Redesign):** Minimal, viewport-centered login experience without decorative animations, halo rings, lock badges, or logo image. Displays clean typography `finzone` in lowercase, retains phone and password authentication with registration CTA, and displays the Arabic submit action label `"تسجيل الدخول"` without `(Enter)`.
8. **DEC-P06-08 Approved (Global Dark & Light Theme Refinement):** Complete elimination of burgundy/maroon colors in Dark Mode and royal plum/lavender/gold in Light Mode. Both themes mapped to the approved FINZONE Sage (`#AAB8AF` / `#0F1113`), Charcoal (`#17191C` / `#111315`), Lime (`#E9FF78`), and Mint (`#E9EFEB` / `#2D353D`) tokens across all surfaces, cards, tables, inputs, buttons, and Cashier/POS pages.

---

## 8. Implementation Summary & Verification Metrics

Phase 06 has been fully implemented across both Backend (.NET 10) and Frontend (Angular 19), strictly adhering to all architectural invariants and the Global UI/UX Design System:

### 8.1 Backend Implementation (.NET 10)
- **Domain Entities:** `Industry`, `BusinessSubtype`, `TenantIndustryProfile`, `TenantBranding`, `TenantSetting`.
- **Entity Configurations & Database Migration:** Created EF Core configurations with fail-closed query filters and composite keys. Added migration `20261121223218_AddPhase06RegistrationAndOnboarding`.
- **Seed Data:** Seeded 6 primary industries and 13 specialized business subtypes with default operational capabilities and configurations in `ApplicationDbContextInitializer`.
- **Core Services:**
  - `IStoreSlugService` / `StoreSlugService`: Transliteration, collision detection, and deterministic GUID fallback.
  - `IPhoneVerificationService` / `PhoneVerificationService`: Cooldown (60s), rate limits (3/10m), 5-min TTL, CSPRNG / Mock (`123456`) in Dev/Test, 5-attempt burn, HMAC-SHA256 15-minute `VerificationToken`, uniform anti-enumeration responses.
  - `ITenantProvisioningService` / `TenantProvisioningService`: Single atomic SQL transaction, pre-commit JWT signing, in-transaction `TerminalSession` & `RefreshToken` persistence, fail-closed rollback.
- **MediatR CQRS & API Endpoints:**
  - `GetOnboardingServicesQuery`, `GetOnboardingIndustriesQuery`, `GetOnboardingPlansQuery`.
  - `RequestOtpCommand`, `VerifyOtpCommand`, `RegisterTenantCommand` + `RegisterTenantCommandValidator`.
  - `OnboardingController`: Mapped `/api/onboarding/*` and `/api/v1/onboarding/*`.

### 8.2 Frontend Implementation (Angular 19)
- **Design System Compliance:** Implemented on Sage canvas (`#AAB8AF`) with floating 28px container, Electric Lime (`#E9FF78`) primary CTAs, Soft Mint accents, and standard Western Arabic digits (`0-9`).
- **7-Step Onboarding Wizard:** `onboarding-wizard.component.ts` managing:
  1. Service Selection (POS active, others upcoming).
  2. Industry Selection (6 dynamic categories).
  3. Business Subtype (13 operational subtypes with capability previews).
  4. Subscription Plan (Starter, Professional, Enterprise with 14-day trial banner).
  5. Account Information (Full name, phone, OTP verification, password, multi-store account linking).
  6. Store Information (Store name, currency, timezone, optional logo, thermal receipt headers).
  7. Security & Review (Mandatory 6-digit PIN with anti-pattern validation, data summary, and atomic creation).
- **Service & Utilities:** `onboarding.service.ts` with numeral normalization (`٠-٩` / `۰-۹` -> `0-9`) and PIN anti-pattern validation.
- **Routing & Integration:** Added `/register` and `/onboarding` public routes, and linked "تسجيل متجر جديد" CTA from `system-pin-login.component.ts`.

### 8.3 Verification Metrics & Test Results
- **Backend Unit Tests:** 372 Passed, 0 Failed, 0 Skipped (including `StoreSlugServiceTests`, `PhoneVerificationServiceTests`, `TenantProvisioningServiceTests`).
- **Backend Integration Tests:** 231 Passed, 0 Failed, 0 Skipped (including `OnboardingEndpointIntegrationTests`).
- **Total Backend Tests:** **603 Passed (100%)**.
- **Backend Release Build:** `dotnet build Backend/FINZONE.sln -c Release` succeeded with **0 Warnings, 0 Errors**.
- **Frontend Karma Tests:** **712 Passed (100%)**, 0 Failed, 0 Skipped (19 new unit tests added covering `OnboardingService` and `OnboardingWizardComponent`).
- **Frontend Production Build:** `ng build --configuration production` succeeded in **10.389s** with full AOT compilation and optimized chunking (`chunk-AIWRGKPI.js`).
- **Git Hygiene:** Zero commits or pushes performed. All changes remain staged and intact in the working tree.
