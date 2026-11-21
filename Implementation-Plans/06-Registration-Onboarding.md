# Phase 06 — Registration and Onboarding

**Document:** `06-Registration-Onboarding.md`  
**Location:** `Implementation-Plans/06-Registration-Onboarding.md`  
**Status:** Approved Implementation Plan  
**Phase Sequence:** Phase 06 of 16  
**Phase Classification:** Full-Stack (Backend API & Provisioning + Frontend Onboarding Wizard)  
**Prerequisites:** Phase 05 Subscription & Entitlements Approved  
**Global Frontend Dependency:** Mandatory adherence to `Global-Frontend-UI-UX-Design-System.md` and shared component library  
**Core Architectural Requirement:** Fully Transactional Multi-Step Provisioning with Rollback; Zero Legacy Customer Data Seeding  

---

## 1. Phase Overview

### 1.1 Objective
Design and implement the complete self-service registration and onboarding engine that allows any prospective merchant to create an independent store, select their business industry and subtype, configure store identity and branding, setup their mandatory personal PIN, select a subscription tier, and atomically initialize an isolated multi-tenant environment ready for immediate POS operation.

### 1.2 Current Project Status
- The existing system has no self-registration or onboarding workflow.
- Stores can only be created via manual database seeds (`ApplicationDbContextInitializer`).
- Initial setup assumes a single generic retail store.

### 1.3 Expected Outcome
- End-to-end 20-step registration workflow implemented across Backend and Angular Frontend.
- Fully atomic transactional provisioning service (`ITenantProvisioningService`) guaranteeing zero orphaned records upon failure.
- Selected Industry Profile and Subtype configured (e.g., Food Retail -> Supermarket, Beauty Retail -> Perfumes).
- Mandatory individual personal PIN configured for the new `TenantOwner` membership.
- New store starts with a clean slate (zero legacy customer data, zero grandfathered accounts).
- Immediate redirection to the initialized POS dashboard with tenant-scoped authentication tokens.

---

## 2. Current State Audit

### 2.1 Backend Existing State
- **Database Seeding:** `ApplicationDbContextInitializer.cs` seeds a default admin user with phone `01000000000` and default retail settings.
- **APIs:** No endpoint exists for public registration or industry activity selection.

### 2.2 Frontend Existing State
- `Frontend/src/app/features/auth/login/` only provides login controls; no "Register New Store" link or multi-step wizard exists.

---

## 3. Scope

### 3.1 Included Work
1. Implement 20-step onboarding workflow across API and UI:
   - Personal credentials collection (Name, Phone, Password).
   - Phone verification mechanism (SMS/OTP abstraction).
   - Platform service selection (Default: POS).
   - Industry Hierarchy Selection (Main Industry -> Business Type -> Subtype).
   - Industry Capability resolution display.
   - Subscription plan selection (with trial initialization).
   - Store Profile & Branding (Name, Phone, Currency, Timezone, Logo).
   - Mandatory Personal PIN configuration for owner membership.
2. Build `TenantProvisioningService` in `PosSystem.Application/Modules/Tenancy/`:
   - Wraps database creation in an explicit `IDbContextTransaction`.
   - Creates `Tenant`, creates or links `AppUser`, creates `TenantMembership` (`TenantOwner`), sets up `TenantBranding`, initializes `TenantInvoiceCounters` & `TenantBarcodeCounters`, configures `TenantSubscription`.
   - Complete rollback on any failure.
3. Build Multi-Step Angular Onboarding Wizard in `Frontend/src/app/features/onboarding/`.
4. Issue tenant-scoped JWT upon onboarding completion.

### 3.2 Excluded Work
- Legacy data import from old customer databases (Younes data).
- Production payment processing integrations (trial period activated initially).

### 3.3 Dependencies & Prerequisites
- Phase 03 Multi-tenancy database structures.
- Phase 04 Identity & PIN architecture.
- Phase 05 Subscription entities.

---

## 4. Architecture Design & 20-Step Provisioning Workflow

### 4.1 Sequence Diagram: Atomic Provisioning Pipeline

```mermaid
sequenceDiagram
    autonumber
    actor Merchant as Business Owner
    participant Wizard as Angular Onboarding Wizard
    participant API as OnboardingController
    participant Prov as TenantProvisioningService
    participant DB as SQL Server (Transaction)

    Merchant->>Wizard: Fill 6-Step Registration Wizard
    Note over Merchant,Wizard: Credentials, Industry, Plan, Store Info, Mandatory PIN
    Wizard->>API: POST /api/onboarding/register (Payload)
    API->>Prov: ExecuteProvisioningAsync(command)
    Prov->>DB: BeginTransactionAsync()
    
    rect rgb(240, 248, 255)
        Note over Prov,DB: Atomic Transaction Block
        Prov->>DB: 1. Create Tenant Record
        Prov->>DB: 2. Create/Link AppUser (Phone/Pass)
        Prov->>DB: 3. Create TenantMembership (Role: TenantOwner, PinHash)
        Prov->>DB: 4. Initialize Industry Profile & Settings
        Prov->>DB: 5. Initialize TenantSubscription (Trial)
        Prov->>DB: 6. Seed TenantInvoiceCounters (100000)
        Prov->>DB: 7. Seed TenantBarcodeCounters (100000)
        Prov->>DB: 8. Create TenantBranding & Store Settings
    end

    alt Success
        Prov->>DB: CommitTransactionAsync()
        Prov-->>API: ProvisioningResult { TenantId, AuthTokens }
        API-->>Wizard: HTTP 201 Created + JWT
        Wizard-->>Merchant: Redirect to Store Dashboard
    else Any Step Fails
        Prov->>DB: RollbackTransactionAsync()
        Prov-->>API: Throw ProvisioningFailedException
        API-->>Wizard: HTTP 400/500 (Detailed Error)
        Wizard-->>Merchant: Show error, zero partial records saved
    end
```

### 4.2 Clean Slate Guarantee
- Under no circumstances will legacy customer data (products, sales, suppliers, customers) be copied into a newly registered store.
- Each store starts with empty product and invoice tables, initializing its internal barcode sequence at exactly `100001`.

---

## 5. Database Design

### 5.1 Industry Profiles Entity Specification
```sql
CREATE TABLE TenantIndustryProfiles (
    Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    TenantId UNIQUEIDENTIFIER NOT NULL UNIQUE,
    IndustryCode NVARCHAR(50) NOT NULL,    -- e.g. "FOOD_RETAIL", "BEAUTY_RETAIL"
    BusinessTypeCode NVARCHAR(50) NOT NULL,-- e.g. "SUPERMARKET", "PERFUMES"
    BusinessSubtype NVARCHAR(50) NOT NULL, -- e.g. "GROCERY", "COSMETICS"
    ConfiguredCapabilitiesJson NVARCHAR(MAX) NULL,
    CreatedAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    CONSTRAINT FK_TenantIndustryProfiles_Tenants FOREIGN KEY (TenantId) REFERENCES Tenants(Id) ON DELETE CASCADE
);
```

---

## 6. Backend Implementation

### 6.1 `RegisterTenantCommand` & Handler
- Located in `src/PosSystem.Application/Features/Onboarding/Commands/RegisterTenantCommand.cs`:
  - Validates phone format, password strength, and PIN length (4-6 digits).
  - Validates industry selection against approved Industry Catalog.
  - Executes `ITenantProvisioningService.ProvisionStoreAsync`.

### 6.2 Transactional Provisioning Service
- Enforces ACID isolation level `ReadCommitted`.
- In case of duplicate phone number:
  - If user exists, links user to new tenant as owner (multi-store owner).
  - Verifies user password before creating membership.

### 6.3 API Endpoints (`OnboardingController.cs`)
- `GET /api/onboarding/industries`: Returns Industry Catalog, business types, and subtypes.
- `GET /api/onboarding/plans`: Returns available subscription plans.
- `POST /api/onboarding/check-phone`: Checks if phone is already registered.
- `POST /api/onboarding/register`: Complete atomic registration and store creation.

---

## 7. Frontend Implementation

### 7.1 Multi-Step Onboarding Wizard
Create `Frontend/src/app/features/onboarding/onboarding-wizard.component.ts`:
- **Step 1: Account Setup:** Full Name, Phone Number, Password.
- **Step 2: Business Activity:** Visual industry cards (Supermarket, Butcher, Perfumes, Clothing, Pharmacy, Electronics, Restaurant, General Retail).
- **Step 3: Business Subtype:** Subtype selector with displayed capabilities.
- **Step 4: Subscription Plan:** Plan comparison table (Starter, Pro, Enterprise).
- **Step 5: Store Details & Branding:** Store Name, Currency (EGP, USD, SAR), Timezone, Logo upload.
- **Step 6: Personal Cashier PIN:** Mandatory 4-6 digit PIN entry with confirmation.
- **Step 7: Launching:** Animated setup loader polling provisioning completion.

### 7.2 Global UI/UX Design System Integration & Shared Component Mapping
The onboarding wizard is public/pre-login, but must strictly conform to the Finzone Global UI/UX Design System standard (`Global-Frontend-UI-UX-Design-System.md`):

1. **Canvas & Shell Containment:**
   - Outer Canvas: Deep Sage Green (`--color-outer-sage: #AAB8AF` / `bg-outer-sage`).
   - Floating Card: Centered floating card with 28px border radius (`rounded-3xl` / `--radius-container`), off-white surface (`--color-main-canvas: #F3F5F3`), and subtle elevation (`shadow-floating`).
2. **Action Buttons & Form Controls:**
   - Primary Calls to Action: `AppButtonComponent` with full pill geometry (`rounded-full`), Electric Lime accent (`--color-lime-accent: #E9FF78`), dark charcoal text (`text-[#111315]`), font-bold, minimum 44px touch height (`h-11 px-6`).
   - Secondary / Back Buttons: `AppButtonComponent` Neutral / Mint variant (`bg-surface-secondary text-text-primary rounded-full`).
   - Form Inputs: `AppInputComponent` with 12px-14px corner radius (`rounded-xl`), 44px minimum height, inline validation error text, and clear focus ring (`ring-2 ring-accent-lime/20`).
3. **Card Displays & Navigation:**
   - Industry Selection Cards: Responsive grid (`ResponsiveGridComponent`) using `rounded-2xl` cards (`#FFFFFF` in light mode), outline iconography (`@lucide/angular`), and selected indicator with Lime border (`border-[#E9FF78]`).
   - Plan Comparison Cards: Reusable `PricingCardComponent` with pill badge and highlight card patterns.
   - Wizard Progress Indicator: Horizontal pill step indicator (`rounded-full bg-surface-secondary p-1`).
4. **Bilingual & Numeric Formatting:**
   - RTL First: Native Arabic right-to-left layout with clean LTR mirroring.
   - Strict Western Digits: All step numbers, phone prefixes, plan prices, and PIN inputs must use Western Arabic digits (`0-9`).
5. **No Independent Design Systems:** Zero custom hex colors, zero third-party UI libraries (Bootstrap, Material, PrimeNG).

```markdown
> ### MANDATORY GLOBAL FRONTEND DESIGN STANDARD
> Before implementing any frontend page, component, workflow, or UI modification, read and follow:
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Design-Tokens.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Component-Catalog.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Layout-and-Navigation.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Responsive-and-Accessibility.md`
>
> Also inspect the existing implemented shared design-system components in `Frontend/src/app/shared/components/` and tokens in `Frontend/src/assets/styles/tokens.scss`.
>
> All frontend work must reuse and comply with the global Finzone visual identity:
> - Outer Sage Green canvas (`#AAB8AF`).
> - Floating off-white application container (`#F3F5F3`, radius 28px).
> - Floating collapsible charcoal navigation sidebar (`#17191C`, collapsed by default on desktop).
> - Electric Lime accent (`#E9FF78`) for primary CTAs and active route indicators.
> - Soft Mint surfaces (`#E9EFEB`) and pure white cards (`#FFFFFF`).
> - Rounded pill action buttons and horizontal pill tabs (`rounded-full`).
> - Minimal outline icons (`@lucide/angular`) with 44px minimum touch targets.
> - Standard Western Arabic digits (`0-9`) for all financial amounts, stock balances, and barcodes.
>
> Do not introduce a separate visual design system, rogue UI libraries, or conflicting component styles.
> If a new UI pattern is required, extend the global design system centrally and document the extension.
```

---

## 8. Industry Impact

- **Dynamic Catalog Initialization:** Based on selected industry, the onboarding pipeline saves the approved profile in `TenantIndustryProfiles`.
- Initial settings reflect industry defaults (e.g., Butcher sets weight unit to Kg; Pharmacy flags expiry alerts).

---

## 9. File Change Matrix

| File Path | Action | Responsible Module | Reason | Expected Changes | Risk |
|:---|:---|:---|:---|:---|:---|
| `Backend/src/PosSystem.Domain/Entities/TenantIndustryProfile.cs` | Create | Tenancy | Domain model | Holds tenant selected industry & subtype | Low |
| `Backend/src/PosSystem.Application/Features/Onboarding/Commands/RegisterTenantCommand.cs` | Create | Tenancy / Onboarding | Command | Onboarding payload and validation | Medium |
| `Backend/src/PosSystem.Infrastructure/Services/TenantProvisioningService.cs` | Create | Tenancy / Infra | Transactional Service | Atomic provisioning of tenant and all dependencies | High |
| `Backend/src/PosSystem.Api/Controllers/OnboardingController.cs` | Create | Api | Controller | Public registration and catalog endpoints | Low |
| `Frontend/src/app/features/onboarding/onboarding-wizard.component.ts` | Create | Frontend Feature | UI Wizard | 6-step reactive registration form | Medium |
| `Frontend/src/app/features/onboarding/onboarding.routes.ts` | Create | Frontend Feature | Routing | Onboarding route definitions | Low |
| `Frontend/src/app/features/auth/login/login.component.html` | Modify | Frontend Auth | UI update | Adds "Create New Store" call-to-action button | Low |

---

## 10. Implementation Task Breakdown

- **Task 06.1:** Create `TenantIndustryProfile` entity and EF Core mapping.
- **Task 06.2:** Implement `TenantProvisioningService` with transactional rollback.
- **Task 06.3:** Implement `RegisterTenantCommand` with FluentValidation rules.
- **Task 06.4:** Create `OnboardingController` with public endpoints.
- **Task 06.5:** Build Angular 6-step Onboarding Wizard adhering strictly to the Global UI/UX Design System (Sage background, floating card container, full pill `AppButtonComponent`, `AppInputComponent`, and design tokens).
- **Task 06.6:** Connect frontend wizard to registration API with loading states.
- **Task 06.7:** Write integration tests simulating successful onboarding and transaction rollback on simulated step failure.

---

## 11. Testing Strategy

1. **Successful Store Creation Test:**
   - Execute registration payload with new phone, Fashion Retail industry, and Pro plan.
   - Assert `Tenant`, `TenantMembership` (Role: TenantOwner), `TenantIndustryProfile`, `TenantSubscription`, and counters exist in database.
   - Verify JWT returned authenticates successfully.
2. **Transactional Rollback on Failure Test:**
   - Inject intentional database exception on step 6 (e.g., counter insertion failure).
   - Assert entire transaction rolls back: zero records in `Tenants`, zero records in `TenantMemberships`.
3. **Mandatory PIN Validation Test:**
   - Submit registration with empty PIN -> Assert FluentValidation error 400.
4. **Existing User New Store Link Test:**
   - Register Store 2 using phone number of user already owning Store 1.
   - Assert single `AppUser` record exists with two distinct `TenantMemberships`.

---

## 12. Acceptance Criteria

1. Prospective merchant can complete onboarding from the frontend without administrative assistance.
2. Store provisioning is 100% transactional; partial registrations are impossible.
3. Industry profile and subtype are stored accurately.
4. Mandatory PIN is set up during registration; owner cannot access store without it.
5. New stores start with 0 products, 0 sales, and barcode sequence starting at 100001.
6. Legacy customer data is never copied to newly registered stores.

---

## 13. Risks and Mitigations

| Risk | Severity | Mitigation Strategy |
|:---|:---|:---|
| Zombie records from broken provisioning | Critical | Wrap entire provisioning process in an explicit `IDbContextTransaction` with try/catch rollback. |
| Duplicate store slug collision | Medium | Implement automatic slug normalization with unique numerical suffix generation. |
| Unverified spam store registration | Medium | Integrate rate limiting on public registration endpoint and phone verification. |

---

## 14. Documentation Requirements

- 20-Step Provisioning Technical Specification.
- Industry Catalog Selection Mapping Matrix.
- Provisioning Rollback & Failure Recovery Guide.

---

## 15. Phase Closure Report & Definition of Done

Phase 06 is complete when:
- Public onboarding endpoint and Angular wizard are fully functional.
- Atomic rollback is validated through negative integration tests.
- New tenants can successfully register, sign in, and land on their dedicated store dashboard.
- Phase 06 Verification Report is signed off before proceeding to Phase 07.
