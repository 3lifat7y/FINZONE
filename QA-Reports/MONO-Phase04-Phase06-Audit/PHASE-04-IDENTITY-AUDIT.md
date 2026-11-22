# Phase 04 — Identity & Authorization Architecture Audit Report

**Audit Date:** 2026-11-22  
**Target System:** .NET 10 LTS Backend + Angular 19 Frontend  
**Auditor:** Senior .NET Architect, Angular Architect & Security QA  
**Status:** **PARTIAL / REQUIRES FIXES**

---

## 1. Executive Summary

Phase 04 establishes the cryptographic and architectural foundation for individual operator identity, store-scoped memberships (`TenantMembership`), personal 6-digit PIN fencing, physical terminal session locking, and multi-store switching.

While the backend domain entities, database schema, cryptographic hashing (PBKDF2-HMAC-SHA512 with 220,000 iterations), and tenant resolution middleware are implemented to high enterprise standards, the audit uncovered **critical integration gaps and contract mismatches** between the Angular frontend and .NET backend that prevent seamless operation in production without corrections.

---

## 2. Audit Findings by Capability

### 2.1 Account Authentication & Identity (Status: PASS)
- **Requirement:** Authentication based on individual Egyptian mobile phone number and cryptographically hashed password.
- **Backend Implementation:**
  - Entity: `Backend/src/PosSystem.Domain/Entities/AppUser.cs`
  - Normalization: `AppUser.NormalizePhoneNumber()` cleans prefixes (`+20`, `0020`, `20`) to 11-digit `01xxxxxxxxx`.
  - Password Hashing: `Backend/src/PosSystem.Infrastructure/Services/PasswordHasher.cs` uses PBKDF2-SHA256 with 100,000 iterations, 128-bit salt, and constant-time `FixedTimeEquals`.
  - Authentication Endpoint: `POST /api/v1/auth/login` accepts `phoneNumber` and `password`. Standalone legacy PIN login (`POST /api/v1/auth/pin-login`) returns `410 Gone` per ADR-005.
- **Frontend Implementation:**
  - `Frontend/src/app/features/auth/system-pin-login.component.ts`: Viewport-centered card with phone (11-digit validation) and password inputs, rate-limiting (HTTP 429) cooldown countdown, and dark/light mode toggle.
- **Finding:** **PASS**. Cleanly implemented and verified against live API.

---

### 2.2 TenantMembership Architecture (Status: PASS)
- **Requirement:** Scoped membership binding a user (`AppUser`) to a specific store (`Tenant`) with independent roles, permissions, token versions, and PIN credentials.
- **Backend Implementation:**
  - Entity: `Backend/src/PosSystem.Domain/Entities/TenantMembership.cs`
  - Relationship: Foreign keys to `AppUsers.Id` and `Tenants.Id`. Composite uniqueness enforced in database configuration.
  - Role scoping: Stores `TenantOwner`, `Manager`, `Cashier`. Role changes increment `TokenVersion`.
  - Multi-store support: A user can hold multiple `TenantMembership` records across different tenants.
- **Verification Evidence:**
  - Verified User ID 6 holding Store 1 (`5fd81d5d-3f5b-4da5-a36b-cb0011d35b38`) and User ID 7 holding Store 1 and Store 2 simultaneously with independent memberships.
- **Finding:** **PASS**. Correct relational and domain aggregate boundary.

---

### 2.3 Terminal Session & Anti-Spoofing Middleware (Status: PASS)
- **Requirement:** Fast terminal validation, monotonic event fencing, and protection against tenant header spoofing.
- **Backend Implementation:**
  - `TenantResolutionMiddleware.cs`: Inspects authoritative JWT claim `tenant_id`. If client supplies header `X-Tenant-ID` that contradicts JWT `tenant_id`, request is immediately terminated with `403 Forbidden` (`TENANT_SPOOFING_REJECTED`).
  - `TerminalSessionMiddleware.cs`: Returns `423 Locked` (`TERMINAL_LOCKED`) when terminal session is locked, exempting only `/auth/unlock-terminal`, `/auth/revoke-session`, and `/auth/me`.
- **Verification Evidence:**
  - Supplying spoofed `X-Tenant-ID` header returned `HTTP 403 Forbidden`.
  - Calling protected endpoints during terminal lock returned `HTTP 423 Locked`.
- **Finding:** **PASS**. High-assurance security perimeter.

---

### 2.4 Personal 6-Digit PIN Cryptography (Status: PASS)
- **Requirement:** PBKDF2-HMAC-SHA512, 220,000 iterations, 128-bit salt, versioned pepper, constant-time verification, anti-pattern rejection.
- **Implementation:**
  - `Backend/src/PosSystem.Infrastructure/Services/PersonalPinService.cs`:
    - Normalization: Converts Eastern Arabic (٠-٩) and Persian (۰-۹) to standard ASCII 0-9.
    - Anti-patterns: Rejects identical repeating digits (`111111`), sequential sequences (`123456`, `654321`, `012345`), and repeating pairs/triplets.
    - Constant-time verification: `CryptographicOperations.FixedTimeEquals`.
    - Dummy verification: `ExecuteDummyVerification()` executed on bad inputs to defeat timing side-channel attacks.
    - Pepper fallback: Uses environment-injected pepper with fail-closed 503 behavior in production.
- **Finding:** **PASS**. Cryptographic requirements strictly satisfied.

---

### 2.5 Terminal Lock & PIN Unlock Contract Mismatch (Status: FAIL - CRITICAL)
- **Requirement:** Cashier can lock the terminal and unlock it using their 6-digit personal PIN.
- **Current Defect:**
  - **Backend Contract:** `POST /api/v1/auth/unlock-terminal` expects `UnlockTerminalRequest`:
    ```csharp
    public record UnlockTerminalRequest(Guid SessionId, string Pin);
    ```
    Validation rule: `RuleFor(x => x.SessionId).NotEmpty()`
  - **Frontend Implementation:** `Frontend/src/app/core/services/auth.service.ts` line 179:
    ```typescript
    unlockTerminal(pin: string): Observable<void> {
      const url = `${environment.apiBaseUrl}/auth/unlock-terminal`;
      return this.http.post<void>(url, { pin }).pipe(...);
    }
    ```
  - **Empirical Evidence:**
    When `TerminalLockModalComponent` invokes `auth.unlockTerminal(pin)`, the payload `{ pin }` lacks `sessionId`. The backend rejects the call with `400 Bad Request`:
    ```json
    {"errors":{"SessionId":["معرف الجلسة مطلوب لإلغاء القفل."]}}
    ```
- **Severity:** **HIGH / BLOCKING**
- **Recommended Fix:**
  - Update `AuthService.unlockTerminal(pin)` to pass `{ sessionId: this.sessionId(), pin }`.
  - Alternatively, in `UnlockTerminalCommandHandler.cs`, extract `SessionId` from the authenticated user's JWT `session_id` claim if `request.SessionId == Guid.Empty`.

---

### 2.6 Personal PIN Setup & Change Post-Onboarding (Status: FAIL)
- **Requirement:** Authenticated user can set or change their 6-digit personal PIN in settings.
- **Current Defect:**
  1. **Missing Membership ID in Frontend:** `AuthService.enrollPin(pin, confirmPin)` calls `POST /api/v1/auth/enroll-pin` sending `{ pin, confirmPin }`. Backend `EnrollPersonalPinRequest` requires `(Guid MembershipId, string Pin)`. Backend rejects with `400 Bad Request: "معرف العضوية مطلوب."`.
  2. **No UI in Settings:** `settings.routes.ts` redirects `/settings/pin` to `''`. There is no component for personal PIN management in settings. The existing `change-system-pin.component.ts` manages the legacy shared system PIN (`SystemAuthSettings`).
  3. **No Verify-Old-PIN Endpoint:** Backend has no `ChangePersonalPinCommand` that verifies the old PIN before updating to a new PIN.
- **Severity:** **HIGH**
- **Recommended Fix:**
  - Create `ChangePersonalPinCommand(string CurrentPin, string NewPin, string ConfirmNewPin)`.
  - Wire a new modern PIN management card in `UserProfileEditComponent` or dedicated `/settings/pin` route.

---

### 2.7 Store Switching Protocol Contract Mismatch (Status: FAIL)
- **Requirement:** Operator can switch between authorized stores using the store switcher.
- **Current Defect:**
  - **Backend Contract:** `POST /api/v1/auth/switch-store` expects:
    ```csharp
    public record SwitchStoreRequest(Guid OperationId, Guid TargetTenantId, string RecoveryChallenge, string? DeviceId = null);
    ```
    Validation rule: `RuleFor(x => x.RecoveryChallenge).NotEmpty()`
  - **Frontend Implementation:** `Frontend/src/app/core/services/auth.service.ts` line 134:
    ```typescript
    const req: SwitchStoreRequest = {
      targetTenantId,
      operationId,
      challenge: challenge || operationId // Property named 'challenge' instead of 'recoveryChallenge'
    };
    ```
  - **Empirical Evidence:**
    Calling `authService.switchStore` sends JSON `{ targetTenantId, operationId, challenge }`. Backend model binder fails to bind `RecoveryChallenge`, returning `400 Bad Request`:
    ```json
    {"errors":{"RecoveryChallenge":["The RecoveryChallenge field is required."]}}
    ```
- **Severity:** **HIGH / BLOCKING**
- **Recommended Fix:**
  - In `Frontend/src/app/core/services/auth.service.ts`, change `challenge` property name to `recoveryChallenge`.
  - In Backend `SwitchStoreRequest`, add `[JsonPropertyName("challenge")]` attribute or accept both names.

---

## 3. Summary Assessment Matrix

| Area | Component | Status | Severity | Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **Authentication** | `AppUser`, `PasswordHasher`, `LoginCommand` | **PASS** | None | Verified with Egyptian phones and PBKDF2-SHA256 |
| **Membership** | `TenantMembership`, Roles, TokenVersion | **PASS** | None | Independent multi-store memberships verified |
| **Anti-Spoofing** | `TenantResolutionMiddleware` | **PASS** | None | HTTP 403 Forbidden on spoofed `X-Tenant-ID` |
| **Terminal Lock** | `TerminalSessionMiddleware` | **PASS** | None | HTTP 423 Locked verified on protected routes |
| **PIN Cryptography**| `PersonalPinService` | **PASS** | None | PBKDF2-HMAC-SHA512 (220k iters), anti-pattern rejection |
| **Terminal Unlock** | `AuthService.unlockTerminal` | **FAIL** | High | Missing `sessionId` in payload; returns HTTP 400 |
| **PIN Management** | Settings / Profile PIN Change | **FAIL** | High | No UI in settings; missing `membershipId` in payload |
| **Store Switch** | `AuthService.switchStore` | **FAIL** | High | Property mismatch (`challenge` vs `recoveryChallenge`) |

**Overall Phase 04 Verdict:** **REQUIRES FIXES** (3 specific contract mismatches to resolve).
