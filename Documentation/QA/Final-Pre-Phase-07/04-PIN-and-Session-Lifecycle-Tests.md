# MONO POS — PIN & Terminal Session Lifecycle Test Results

**Document:** `04-PIN-and-Session-Lifecycle-Tests.md`  
**Location:** `QA-Reports/Final-Pre-Phase-07/04-PIN-and-Session-Lifecycle-Tests.md`  
**Date:** 2026-11-23  
**Audit Scope:** Personal PIN Security Rules, Terminal Locking/Unlocking, Token Rotation, and Session Invariants  

---

## 1. Architectural Distinction: Terminal Lock vs Explicit Logout

MONO POS implements a dual-lifecycle session architecture:
1. **Terminal Lock (`LockTerminalCommand`):**
   - Retains the authenticated session in the database (`TerminalSession.IsLocked = true`).
   - Client presents Mode A PIN unlock interface (operator initials, avatar, name, store name, 4 dot pills, 52px numeric touch keypad).
   - Unlocking requires only the operator's personal PIN (`UnlockTerminalCommand`).
   - Session tokens remain valid.
2. **Explicit Logout (`RevokeSessionCommand`):**
   - Terminates and revokes the `TerminalSession` in the database.
   - Clears client local/session tokens.
   - Subsequent access requires full Phone + Password authentication (Mode B).
   - An expired or revoked session **cannot** be unlocked with PIN alone.

---

## 2. Personal PIN Complexity & Security Matrix

Source of truth: [PersonalPinService.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Services/PersonalPinService.cs#L29-L100)

Testing conducted against `/api/v1/auth/enroll-pin` and `/api/v1/auth/change-pin`:

| Test ID | PIN Tested | Scenario / Anti-Pattern | Expected HTTP & Error Code | Actual Result | Status |
| :---: | :---: | :--- | :--- | :--- | :---: |
| **PIN-01** | `12` | Too short (< 4 decimal digits) | 400 Bad Request (`INVALID_PIN_LENGTH`) | **HTTP 400 Rejected** | **PASS** |
| **PIN-02** | `1234567` | Too long (> 6 decimal digits) | 400 Bad Request (`INVALID_PIN_LENGTH`) | **HTTP 400 Rejected** | **PASS** |
| **PIN-03** | `abcd` | Non-numeric characters | 400 Bad Request (`INVALID_PIN_CHARACTERS`) | **HTTP 400 Rejected** | **PASS** |
| **PIN-04** | `1111` | All identical repeating digits | 400 Bad Request (`WEAK_PIN_REPEATING_DIGITS`) | **HTTP 400 Rejected** | **PASS** |
| **PIN-05** | `1234` | Ascending sequential sequence | 400 Bad Request (`WEAK_PIN_SEQUENTIAL`) | **HTTP 400 Rejected** | **PASS** |
| **PIN-06** | `4321` | Descending sequential sequence | 400 Bad Request (`WEAK_PIN_SEQUENTIAL`) | **HTTP 400 Rejected** | **PASS** |
| **PIN-07** | `1212` | Repeating pattern sequence | 400 Bad Request (`WEAK_PIN_REPEATING_PATTERN`) | **HTTP 400 Rejected** | **PASS** |
| **PIN-08** | `0825` | Valid PIN with leading zero | 200 OK | **HTTP 200 Enrolled** | **PASS** |
| **PIN-09** | `٠٨٢٥` | Eastern Arabic numerals (normalized) | 200 OK | **HTTP 200 Normalized & Enrolled** | **PASS** |

---

## 3. Terminal Locking, Unlocking, and Session Verification

Execution on live Cashier A1 terminal (`01090000003`):

```powershell
# Initial State
GET /api/v1/auth/terminal-status -> isLocked: false (PASS)

# Lock Terminal
POST /api/v1/auth/lock-terminal -> 204 NoContent
GET /api/v1/auth/terminal-status -> isLocked: true (PASS)

# Attempt Unlock with Wrong PIN ("0999")
POST /api/v1/auth/unlock-terminal {"pin":"0999"} -> 400 Bad Request (PASS)
GET /api/v1/auth/terminal-status -> isLocked: true (PASS)

# Unlock with Correct PIN ("0825")
POST /api/v1/auth/unlock-terminal {"pin":"0825"} -> 204 NoContent
GET /api/v1/auth/terminal-status -> isLocked: false (PASS)
```

---

## 4. Single-Use Refresh Token Rotation & Replay Protection

MONO POS implements single-use refresh token rotation with cryptographic replay protection.

```powershell
# 1. Normal Refresh Token Rotation
POST /api/v1/auth/refresh-token {"refreshToken":"<active-token>"}
Response -> HTTP 200 OK (New AccessToken + New RefreshToken issued) (PASS)

# 2. Replay Attack with Old Refresh Token
POST /api/v1/auth/refresh-token {"refreshToken":"<consumed-old-token>"}
Response -> HTTP 401 Unauthorized (Automatic Replay Detection Triggered) (PASS)
```

---

## 5. Explicit Session Revocation

```powershell
POST /api/v1/auth/revoke-session {"sessionId":"d07e7c56-...","reason":"Cashier ended shift"}
Response -> HTTP 204 NoContent (PASS)

# Subsequent terminal-status check confirms session is terminated
GET /api/v1/auth/terminal-status -> SessionTerminated / HTTP 401 (PASS)
```

Terminal lock and session lifecycle behave in 100% accordance with approved security specifications.
