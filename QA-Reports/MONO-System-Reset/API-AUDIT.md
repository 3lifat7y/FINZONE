# MONO — Onboarding & Store Industry APIs Audit

**Document:** `API-AUDIT.md`  
**Location:** `QA-Reports/MONO-System-Reset/API-AUDIT.md`  
**Backend Target:** .NET 10 LTS (`PosSystem.Api` / `PosSystem.Application`)  

---

## 1. Existing Onboarding & Industry APIs

| Endpoint | Method | Status | Notes |
| :--- | :---: | :---: | :--- |
| `/api/v1/onboarding/services` | `GET` | **Existing & Working** | Returns available platform services (`POS`, etc.). Anonymous access allowed. |
| `/api/v1/onboarding/industries` | `GET` | **Existing & Working** | Returns the 6 master industries with nested business subtypes, default capabilities, and configurations. Anonymous access allowed. |
| `/api/v1/onboarding/plans` | `GET` | **Existing & Working** | Returns subscription plans (`Starter`, `Professional`, `Enterprise`) and feature catalogs for trial signup. |
| `/api/v1/onboarding/request-otp` | `POST` | **Existing & Working** | Phone verification code request (rate-limited, anti-enumeration). |
| `/api/v1/onboarding/verify-otp` | `POST` | **Existing & Working** | Verifies OTP code and generates verification token. |
| `/api/v1/onboarding/register` | `POST` | **Existing & Working** | Atomic provisioning of user account, tenant store, unique slug, invoice/barcode counters, tenant industry profile, tenant branding, tenant setting, membership with personal 6-digit PIN, terminal session, refresh token, and trial subscription. |

---

## 2. API Gaps Identified & Planned Implementations

### Gap 1: Retrieve Current Store Industry Profile
- **Requirement:** Section 6 specifies: *"Retrieve the current store's industry profile"* and Section 8 specifies: *"The POS must resolve its experience using the authenticated user's current store and its persisted industry profile. If a store has no valid industry configuration, show a clear configuration state instead of silently opening an unrelated POS."*
- **Current State:** The table `TenantIndustryProfiles` exists and is populated during store registration in `TenantProvisioningService`, but there is **no endpoint** exposing this profile for the currently active tenant session.
- **Solution:** Add `GET /api/v1/pos/industry-profile` (or `GET /api/v1/store/industry-profile`):
  - Returns: `TenantId`, `StoreName`, `IndustryCode`, `IndustryNameAr`, `IndustryNameEn`, `SubtypeCode`, `SubtypeNameAr`, `SubtypeNameEn`, `Capabilities` (string array), `CustomConfigurationsJson`, `HasValidProfile: true/false`.
  - Authorized under `Section.Sales` / Authenticated tenant context.
  - If no profile exists for the active tenant, returns an explicit `HasValidProfile: false` descriptor so the client can present a store configuration message instead of defaulting to an unconfigured POS.

### Gap 2: Preventing Accidental Legacy Fallback in Authentication Tokens
- **Requirement:** Section 8 specifies: *"The application must not silently assign every newly created store to the old generic cashier category."*
- **Current State:** `JwtTokenService.cs` contains:
  ```csharp
  else if (Guid.TryParse(_configuration["Tenancy:DefaultTenantId"], out var defaultTenantId))
  {
      claims.Add(new Claim("tenant_id", defaultTenantId.ToString()));
  }
  ```
  If an authenticated user has not selected a tenant or has no stores, it fell back to `11111111-1111-1111-1111-111111111111` ("متجر تجريبي").
- **Solution:** Remove this fallback claim in `JwtTokenService.cs`. The user's token should only contain the `tenant_id` claim if they actually belong to an active tenant.
