# MONO – Phase 07 Pre-Implementation Audit
# Document 02: Previous Phase Dependency Review (Phase 04 & Phase 06)

**Document ID:** MONO-P07-AUDIT-02  
**Audit Date:** 2026-11-22  
**Target Domains:** Phase 04 (Identity & Authorization) and Phase 06 (Registration & Multi-Industry Onboarding)  
**Classification:** Dependency Verification & Technical Risk Analysis  

---

## 1. Executive Dependency Verdict

Prior to beginning Phase 07, an exhaustive audit was performed on all underlying capabilities and dependencies established in **Phase 04 (Identity & Access Architecture)** and **Phase 06 (Self-Service Registration & Onboarding)**.

### Verdict Summary
1. **Core Cryptography, Tokens & Security:** **VERIFIED SECURE (HIGH ASSURANCE)**.
2. **API Contract Discrepancies (Earlier Audit):** **100% RESOLVED IN CODE**.
3. **PIN Policy Harmonization:** **CONFIRMED & HARMONIZED AS 4 TO 6 DECIMAL DIGITS**.
4. **CRITICAL DATABASE SCHEMA BLOCKER:** **DEFECTIVE SCHEMA DRIFT DETECTED IN `FINZONEDb`**.

---

## 2. Phase 04 – Identity & Authorization Audit

### 2.1 Account Authentication & Role Governance
- **Implementation Status:** Fully operational and verified.
- **Evidence:** [AuthController.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Api/Controllers/AuthController.cs#L28-L50) exposes `POST /api/v1/auth/login`. Callers authenticate using Egyptian mobile phone format (`01xxxxxxxxx`) and bcrypt-hashed passwords.
- **Role Scoping:** Roles are segregated into platform roles ([PlatformRoles.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Constants/PlatformRoles.cs) — `SuperAdmin`) and store membership roles ([StoreRoles.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Constants/StoreRoles.cs) — `TenantOwner`, `StoreManager`, `Cashier`, `StockClerk`).

### 2.2 Terminal Session Lifecycle & Token Fencing
- **Session Provisioning:** Successful login provisions a `TerminalSession` entity linked to `(TenantId, UserId, TenantMembershipId, DeviceId)` with an initial `Status: Active`.
- **Token Generation:** [JwtTokenService.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Services/JwtTokenService.cs) issues JWTs containing claims `tenant_id`, `membership_id`, `session_id`, `sub`, and coarse permissions `section`.
- **Session Locking:** Inactivity or explicit operator lock triggers `POST /api/v1/auth/lock-terminal`. The session is transitioned to `Locked`, invalidating access to non-auth APIs via `TerminalSessionMiddleware`.
- **Session Persistence:** `TokenStorageService` and `SessionRestorationService` persist token and session IDs across page reloads and PWA restarts.

### 2.3 Verification of Earlier API Contract Defects
The audit verified whether defects reported in earlier reviews were resolved:

| Earlier Reported Defect | Location | Code Evidence of Resolution | Current Status |
| :--- | :--- | :--- | :---: |
| `unlockTerminal` omitted `sessionId` | `Frontend/src/app/core/services/auth.service.ts:188` | `const req: UnlockTerminalRequest = { sessionId: sessionId \|\| '', pin };` | **RESOLVED (PASS)** |
| `lockTerminal` omitted `sessionId` | `Frontend/src/app/core/services/auth.service.ts:174` | `const req: LockTerminalRequest = { sessionId: sessionId \|\| '' };` | **RESOLVED (PASS)** |
| `switchStore` payload mismatch | `Frontend/src/app/core/services/auth.service.ts:141` | `recoveryChallenge: recoveryChallenge \|\| operationId` (replaces legacy `challenge`) | **RESOLVED (PASS)** |
| `enrollPin` omitted `membershipId` | `Frontend/src/app/core/services/auth.service.ts:206` | `const req: EnrollPersonalPinRequest = { membershipId: resolvedMembershipId \|\| '', pin };` | **RESOLVED (PASS)** |
| Missing Post-Onboarding PIN UI | `Frontend/src/app/features/settings/user-profile-edit.component.ts` | Complete PIN change card with current, new, and confirm PIN fields calling `changePin()`. | **RESOLVED (PASS)** |

---

### 2.4 CRITICAL DEPENDENCY BLOCKER: `SalesVisibilityScope` Schema Drift

#### Forensic Evidence:
In commit `5440f9e` (authored 2026-11-22 23:15), the per-user sales visibility scope was added to the C# domain model and persistence configurations:

1. **Entity Definition:** [TenantMembership.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/TenantMembership.cs#L17):
   ```csharp
   public string SalesVisibilityScope { get; private set; } = Domain.Constants.SalesVisibilityScope.OwnSalesOnly;
   ```
2. **EF Core Configuration:** [TenantMembershipConfiguration.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Persistence/Configurations/TenantMembershipConfiguration.cs#L34-L37):
   ```csharp
   builder.Property(m => m.SalesVisibilityScope)
       .HasMaxLength(50)
       .HasDefaultValue(PosSystem.Domain.Constants.SalesVisibilityScope.OwnSalesOnly)
       .IsRequired();
   ```
3. **Database Migration Inspection:**
   The migrations directory `Backend/src/PosSystem.Infrastructure/Persistence/Migrations` contains 24 migrations. The last migration is `20261121223218_AddPhase06RegistrationAndOnboarding.cs`. **NO MIGRATION EXISTS FOR `SalesVisibilityScope`**.
4. **Model Snapshot Inspection:**
   `ApplicationDbContextModelSnapshot.cs` does NOT contain any reference to `SalesVisibilityScope`.
5. **Physical Database Inspection:**
   A safe diagnostic query executed against `localhost / FINZONEDb`:
   ```sql
   SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'TenantMemberships'
   ```
   **Output:** Exactly 21 columns returned. Column `SalesVisibilityScope` **DOES NOT EXIST**.

#### Impact Analysis:
- `PosSystem.UnitTests` passes 100% because unit tests utilize EF Core In-Memory database, which creates schema in-memory dynamically from entity configurations without executing migrations.
- **Runtime Failure in Real SQL Server:** When the ASP.NET Core API executes any EF Core query involving `TenantMemberships` (e.g. login, token refresh, user management, or store switching), EF Core generates `SELECT [t].[Id], ... [t].[SalesVisibilityScope] FROM [TenantMemberships] AS [t]`. SQL Server will reject this query with:
  ```
  Microsoft.Data.SqlClient.SqlException: Invalid column name 'SalesVisibilityScope'.
  ```

#### Recommended Resolution (Prerequisite 07.0):
Before initiating Phase 07, an EF Core migration must be generated and applied:
```powershell
dotnet ef migrations add AddSalesVisibilityScopeToTenantMembership --project Backend/src/PosSystem.Infrastructure --startup-project Backend/src/PosSystem.Api
dotnet ef database update --project Backend/src/PosSystem.Infrastructure --startup-project Backend/src/PosSystem.Api
```

---

## 3. Phase 06 – Registration & Onboarding Audit

### 3.1 7-Step Onboarding Wizard
- **Component:** [OnboardingWizardComponent.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/onboarding/onboarding-wizard.component.ts) (950+ lines).
- **Step Breakdown:**
  1. Service Plan Selection (`Free Trial`, `Basic`, `Pro`).
  2. Industry Category Selection (`RETAIL_FOOD`, `RETAIL_FASHION`, `HEALTHCARE_PHARMACY`, etc.).
  3. Business Activity Subtype Selection (e.g., `FOOD_SUPERMARKET`, `FASHION_CLOTHING`, etc.).
  4. Store Identity & Egyptian City/Timezone Configuration.
  5. Account Credentials (Egyptian Mobile `01xxxxxxxxx` + Password).
  6. Plan & Subscription Confirmation.
  7. Mandatory Cashier PIN Enrollment (4 to 6 digits).
- **Execution Service:** [TenantProvisioningService.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Services/TenantProvisioningService.cs). Executes inside an atomic SQL transaction (`BeginTransactionAsync`), guaranteeing zero orphaned records upon failure.

---

### 3.2 True PIN Policy Verification: 4 to 6 Digits

#### Documented Misconception vs. Verified Implementation
Earlier planning documentation occasionally mentioned a "Mandatory 6-digit PIN". Forensic code inspection across all backend validators and frontend forms confirms that the authoritative system policy is **4 to 6 decimal digits**:

1. **Cryptographic Validation Engine:** [PersonalPinService.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Services/PersonalPinService.cs#L68-L72):
   ```csharp
   // Must be between 4 and 6 decimal digits
   if (normalized.Length < 4 || normalized.Length > 6)
   {
       throw new BusinessRuleValidationException("INVALID_PIN_LENGTH", "PIN must be between 4 and 6 decimal digits.");
   }
   ```
2. **Onboarding Command Validator:** [RegisterTenantCommandValidator.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Onboarding/Commands/RegisterTenant/RegisterTenantCommandValidator.cs#L53-L56):
   ```csharp
   RuleFor(x => x.PersonalPin)
       .NotEmpty().WithMessage("رمز PIN الشخصي مطلوب.")
       .Length(4, 6).WithMessage("رمز PIN الشخصي يجب أن يتكون من 4 إلى 6 أرقام.")
       .Matches(@"^\d{4,6}$").WithMessage("رمز PIN يجب أن يحتوي على أرقام فقط.");
   ```
3. **PIN Change Command Validator:** [ChangePersonalPinCommand.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Auth/Commands/ChangePersonalPin/ChangePersonalPinCommand.cs#L22-L42):
   ```csharp
   RuleFor(x => x.NewPin)
       .NotEmpty().WithMessage("رمز PIN الجديد مطلوب.")
       .Must(pin => {
           var trimmed = pin.Trim();
           return trimmed.Length >= 4 && trimmed.Length <= 6 && trimmed.All(char.IsDigit);
       }).WithMessage("يجب أن يتكون رمز PIN الجديد من 4 إلى 6 أرقام تماماً وبدون مسافات.");
   ```
4. **Terminal Unlock Command Validator:** [UnlockTerminalCommand.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Auth/Commands/UnlockTerminal/UnlockTerminalCommand.cs#L22):
   ```csharp
   if (trimmed.Length < 4 || trimmed.Length > 6) return false;
   ```
5. **Frontend Onboarding Form Validation:** [OnboardingWizardComponent.ts](file:///d:/Projects/Finzone/Frontend/src/app/features/onboarding/onboarding-wizard.component.ts#L472-L840):
   ```typescript
   // Form title and validation
   // "تعيين رمز PIN الشخصي للكاشير (4 إلى 6 أرقام)"
   /^\d{4,6}$/.test(pin) && /^\d{4,6}$/.test(confirm) && pin === confirm
   ```

**Authoritative Conclusion:** The PIN policy is universally implemented and enforced as **4 to 6 decimal digits**. Any documentation asserting a rigid 6-digit-only requirement is outdated and superseded by this audit.

---

### 3.3 Dynamic Industry Catalog & Multi-Store Provisioning
- **Dynamic Catalog:** `GET /api/v1/onboarding/industries` serves 6 industries and 13 subtypes directly from the database. The frontend contains zero hardcoded industry lists.
- **Multi-Store Provisioning:** Existing authenticated merchants can provision additional stores by calling `POST /api/v1/onboarding/register` with their bearer token. [TenantProvisioningService.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Services/TenantProvisioningService.cs) resets the tenant context via `_tenantContext.SetUnresolved()` and links the newly provisioned tenant to the authenticated user's ID, assigning them the role `StoreRoles.TenantOwner`.

---

## 4. Unresolved Dependency Summary & Action Items

| Dependency Item | Root Cause | Impact on Phase 07 | Required Remediation Step |
| :--- | :--- | :--- | :--- |
| **`SalesVisibilityScope` missing in SQL Server** | Entity modified without `dotnet ef migrations add` | Application crashes upon querying `TenantMemberships` in SQL Server | Create and apply migration `AddSalesVisibilityScopeToTenantMembership` before Phase 07. |
| **Outdated documentation references to 6-digit PIN** | Documentation lag from Phase 04 | Confusion during test specification writing | Update test plans and specs to assert 4-to-6 digit boundaries. |
| **Client-side inventory filtering on Dashboard** | Missing dedicated low-stock API | Unnecessary network transfer of entire catalog | Implement `GET /api/v1/dashboard/low-stock` in Phase 07.1. |
