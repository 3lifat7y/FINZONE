# Personal 6-Digit PIN System Security & Architectural Audit Report

**Audit Date:** 2026-11-22  
**Target System:** .NET 10 LTS Backend + Angular 19 Frontend  
**Auditor:** Senior .NET Architect, Angular Architect & Security QA  
**Status:** **PARTIAL / REQUIRES FIXES**

---

## 1. Executive Summary

This audit evaluates the end-to-end design, cryptographic posture, storage safety, and runtime operational mechanics of the **Personal Six-Digit PIN System** in MONO.

The personal PIN is architected to belong strictly to a user's store-scoped membership (`TenantMembership`). It serves as an ultra-fast screen unlock credential for active cashier terminals without re-entering complex phone and password credentials, while never weakening account-level authentication.

The cryptographic design is best-in-class, utilizing **PBKDF2-HMAC-SHA512 with 220,000 iterations**, a 128-bit cryptographically secure random salt, and an external versioned pepper.

However, the audit identified **two significant frontend-to-backend contract defects**:
1. `AuthService.unlockTerminal(pin)` omits `sessionId` from the HTTP request body, causing the terminal unlock modal to fail with HTTP 400.
2. There is no user interface in account settings to change or enroll a personal PIN post-onboarding, and `AuthService.enrollPin` omits `membershipId`.

---

## 2. Detailed Technical & Cryptographic Audit

### 2.1 Cryptographic Parameters & Hashing (Status: PASS)
- **Algorithm:** PBKDF2-HMAC-SHA512
- **Key Derivation Iterations:** 220,000 iterations
- **Salt Generation:** 16 bytes (128-bit) using `RandomNumberGenerator.GetBytes(16)`
- **Derived Key Length:** 32 bytes (256-bit derived key)
- **Pepper Architecture:**
  - HMAC-SHA512 pre-hash applying an external secret key (`FINZONE_PIN_PEPPER_CURRENT` / `Authentication:PinPepper:Current`).
  - Stored pepper version: `v1`.
  - In production, missing pepper causes fail-closed `503 Service Unavailable` (`PepperProviderUnavailableException`).
- **Timing Attack Mitigation:**
  - `CryptographicOperations.FixedTimeEquals()` performs constant-time byte array comparison.
  - `ExecuteDummyVerification()` runs 1,000 dummy iterations on invalid inputs to eliminate timing enumeration side channels.
- **Finding:** **PASS**. Outstanding cryptographic implementation.

---

### 2.2 Input Normalization & Anti-Pattern Rules (Status: PASS)
- **Digit Normalization:**
  Converts Eastern Arabic numerals (`٠-٩`) and Persian / Arabic-Indic numerals (`۰-۹`) to standard ASCII decimal digits (`0-9`).
- **Length Constraint:**
  Must be **strictly 6 decimal digits**. Leading zeros (e.g., `048291`) are fully preserved and supported.
- **Enforced Anti-Patterns:**
  1. **All Identical Digits:** `000000`, `111111`, `999999` are rejected (`WEAK_PIN_REPEATING_DIGITS`).
  2. **Sequential Digits:** `123456`, `654321`, `012345`, `543210` are rejected (`WEAK_PIN_SEQUENTIAL`).
  3. **Repeating Pairs / Triplets:** `121212`, `123123` are rejected (`WEAK_PIN_REPEATING_PATTERN`).
- **Verification Evidence:**
  Live API testing confirmed that entering `123456` was rejected with `HTTP 400 Bad Request` and message `"PIN cannot be an ascending or descending numerical sequence."`.
- **Finding:** **PASS**.

---

### 2.3 Relational Membership Scoping (Status: PASS)
- **Data Entity:** `TenantMembership`
- **Schema Columns:**
  - `PinHash` (nvarchar(256), nullable)
  - `PinSalt` (nvarchar(64), nullable)
  - `HashAlgorithm` (nvarchar(32), default "SHA512")
  - `Iterations` (int, default 220000)
  - `PepperVersion` (nvarchar(16), default "v1")
  - `FailedPinAttempts` (int, default 0)
  - `LockoutEndUtc` (datetime2, nullable)
  - `IsActive` (bit, false until enrolled)
  - `TokenVersion` (int, increments on PIN enrollment)
- **Plaintext Storage Check:** Confirmed in SQL Server: NO plaintext PINs exist. Only base64-encoded PBKDF2 hashes and salts are persisted.
- **Isolation:** A user with memberships in Store A and Store B possesses two independent `TenantMembership` records, each with its own salt, hash, and failed attempt counter.
- **Finding:** **PASS**.

---

### 2.4 Terminal Lockout & Rate Limiting Policy (Status: PASS)
- **Lockout Policy:**
  - Tracked in `TenantMembership.FailedPinAttempts`.
  - Max failed attempts: **5 attempts**.
  - Lockout duration: **15 minutes** (`LockoutEndUtc = utcNow.AddMinutes(15)`).
  - Calling `IsLockedOut()` blocks verification and throws `MEMBERSHIP_LOCKED_OUT`.
- **UI Lockout Representation:**
  - `TerminalLockModalComponent` displays an amber lockout countdown banner:
    `"تم قفل حسابك لمدة 15 دقيقة لتكرار المحاولات الخاطئة. يمكن لزميل آخر تسجيل الدخول."`
- **Finding:** **PASS**.

---

### 2.5 Runtime Contract Defect — Terminal Unlock (Status: FAIL - HIGH SEVERITY)
- **Root Cause:**
  - Backend controller `AuthController.cs` line 141 expects:
    ```csharp
    public record UnlockTerminalRequest(Guid SessionId, string Pin);
    ```
  - Validation requires non-empty `SessionId`.
  - Frontend `AuthService.ts` line 179 sends:
    ```typescript
    return this.http.post<void>(url, { pin }); // Missing SessionId!
    ```
  - Result: Calling `unlockTerminal` from Angular produces `400 Bad Request: "معرف الجلسة مطلوب لإلغاء القفل."`.
- **Evidence:** Tested live and verified.
- **Remediation Plan:**
  1. In `Frontend/src/app/core/services/auth.service.ts`, update `unlockTerminal`:
     ```typescript
     unlockTerminal(pin: string): Observable<void> {
       const url = `${environment.apiBaseUrl}/auth/unlock-terminal`;
       const sessionId = this.sessionId();
       return this.http.post<void>(url, { sessionId, pin }).pipe(...);
     }
     ```
  2. In `Backend/src/PosSystem.Application/Features/Auth/Commands/UnlockTerminal/UnlockTerminalCommand.cs`:
     Allow `SessionId` to fallback to `_currentUserService.SessionId` if omitted.

---

### 2.6 Runtime Gap — Post-Onboarding PIN Change UI (Status: FAIL - MEDIUM SEVERITY)
- **Root Cause:**
  - Users can set a PIN during onboarding (Step 7).
  - However, after onboarding, there is no interface in Angular Account Settings to view membership PIN status or change the personal PIN.
  - Route `/settings/pin` redirects to `/settings`.
  - `Frontend/src/app/core/services/auth.service.ts` line 192 sends `{ pin, confirmPin }` without `membershipId`, causing `400 Bad Request` if invoked.
  - Backend lacks a `ChangePersonalPinCommand` that requires verifying the `CurrentPin` before replacing it with a `NewPin`.
- **Remediation Plan:**
  1. Add `ChangePersonalPinCommand(string CurrentPin, string NewPin, string ConfirmNewPin)`.
  2. Build a dedicated "Personal PIN Management" card in `UserProfileEditComponent` or a dedicated `/settings/pin` screen.

---

## 3. Findings & Recommendations Matrix

| Feature | Design Target | Current State | Status | Priority |
| :--- | :--- | :--- | :--- | :--- |
| **PBKDF2-SHA512 Hashing** | 220,000 iterations, salt, pepper | Fully implemented | **PASS** | Complete |
| **Plaintext Security** | Zero plaintext storage | Hashes only in DB | **PASS** | Complete |
| **Leading Zeros** | Preserve leading zeros | Full string support | **PASS** | Complete |
| **Anti-Patterns** | Reject sequential/repeating | Enforced on API & Web | **PASS** | Complete |
| **5-Attempt Lockout** | 15-minute lock on 5 fails | Enforced with countdown | **PASS** | Complete |
| **Onboarding Enrollment** | Enrolled in Step 7 | Fully functional | **PASS** | Complete |
| **Terminal Unlock API** | Unlocks active session | Contract mismatch (`sessionId`) | **FAIL** | **P0 (Fix First)** |
| **Post-Onboarding Change** | Change in Settings | Missing UI & endpoint | **FAIL** | **P1 (Next)** |
