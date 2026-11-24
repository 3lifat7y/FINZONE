# MONO POS — Manual Terminal Lock & PIN Keypad Verification Report

**Author:** Senior Angular Developer & .NET Authentication Engineer  
**Date:** November 23, 2026  
**System:** MONO Retail & POS System  
**Status:** **APPROVED & FULLY VERIFIED**

---

## 1. Executive Summary

This report documents the root-cause analysis, implementation, and rigorous multi-layer verification for two critical terminal security features in the MONO POS platform:
1. **Manual Terminal Lock Workflow Alignment:** Unifying the manual header action (`قفل الطرفية`) with the automatic inactivity lock pipeline to guarantee session preservation, context retention (user, membership, store, terminal), immediate Mode A PIN unlock display, and seamless destination restoration upon PIN entry.
2. **PIN Keypad Visual Layout Standardization:** Correcting the keypad numeric grid order to strictly adhere to the standard 3×4 telephone/calculator layout (`1 2 3`, `4 5 6`, `7 8 9`, `Backspace 0 Clear`) with consistent physical coordinates across both RTL and LTR document orientations.

Both requirements were implemented via minimal, safe code modifications without introducing secondary locking mechanisms, altering backend cryptographic security, or modifying unrelated POS/inventory systems.

---

## 2. Root Cause Analysis

### 2.1 Issue 1: Manual Terminal Lock Behaving Like Logout
- **Observation:** When clicking `قفل الطرفية` in the application topbar user dropdown, the terminal would occasionally redirect to the Phone + Password login screen (Mode B) instead of displaying the PIN unlock screen (Mode A).
- **Code Trace:**
  - In `InactivityLockService.executeLock()`, line 216 previously invoked:
    ```typescript
    this.authService.clearSession();
    ```
  - `clearSession()` in `AuthService` explicitly:
    1. Wiped tokens from `TokenStorageService` (`finzone_access_token`, `finzone_refresh_token`).
    2. Reset all reactive auth signals (`sessionId`, `userId`, `tenantId`).
    3. Removed user info from `localStorage` (`finzone_pos_user_info`).
    4. Purged the session restoration candidate snapshot (`finzone_terminal_session_candidate`).
  - When the router navigated to `/login`, `SystemPinLoginComponent.ngOnInit()` checked `this.authService.hasSession()`. Because tokens and signals were purged, `hasSession()` evaluated to `false`, forcing the component into **Mode B** (Phone Number + Password Login).
- **Architectural Misalignment:**
  Terminal Lock is an ephemeral state intended to shield an active terminal from physical tampering while a cashier steps away. It must **never** terminate the authenticated security principal or revoke the refresh token.

### 2.2 Issue 2: PIN Keypad Visual Inversion in RTL
- **Observation:** In RTL mode (Arabic document flow), the PIN keypad visually rendered columns from right to left:
  - Row 1: `3` (left), `2` (middle), `1` (right)
  - Row 2: `6` (left), `5` (middle), `4` (right)
  - Row 3: `9` (left), `8` (middle), `7` (right)
  - Row 4: `Clear` (left), `0` (middle), `Backspace` (right)
- **Code Trace:**
  - Both `SystemPinLoginComponent` and `TerminalLockModalComponent` rendered the keypad buttons using a CSS Grid:
    ```html
    <div class="grid grid-cols-3 gap-3"> ... </div>
    ```
  - Under document-level `dir="rtl"`, browser CSS Grid placement automatically fills column 1 at the inline-start (right edge in RTL), causing number 1 to appear on the visual right and number 3 on the visual left.
- **Requirement:** Keypad numeric order must strictly follow international telephone/ATM standards (`1` on the visual left, `2` center, `3` on the visual right) regardless of Arabic or English layout.

---

## 3. Implemented Changes

### 3.1 `Frontend/src/app/core/services/inactivity-lock.service.ts`
- **Session Preservation on Lock:**
  Removed the destructive `this.authService.clearSession()` call from `executeLock()`.
- **State Transition & Backend Notification:**
  Replaced with local reactive lock state updates and non-blocking backend lock dispatch:
  ```typescript
  // Local lock state preservation
  this.lockService.lockTerminal(reason, cairoTime);
  this.authService.setLocked(true);

  // Notify backend API of terminal lock event asynchronously
  this.authService.lockTerminal(reason).subscribe({
    next: () => {
      this.logger.info(`[InactivityLock] Backend lock registered successfully for reason: ${reason}`);
    },
    error: (err) => {
      this.logger.warn(`[InactivityLock] Backend lock registration warning: ${err?.message || err}`);
    }
  });

  // Navigate to PIN unlock screen (Mode A)
  this.router.navigate(['/login'], { queryParams: { mode: 'pin' } });
  ```
- **Result:** JWT tokens, user claims, store IDs, and terminal session snapshots remain intact in storage while the UI locks.

### 3.2 `Frontend/src/app/features/auth/system-pin-login.component.ts`
- **Keypad Direction Isolation:**
  Added `dir="ltr"` to the keypad grid container:
  ```html
  <div class="grid grid-cols-3 gap-3" dir="ltr">
    <button type="button" (click)="appendDigit('1')" ...>1</button>
    <button type="button" (click)="appendDigit('2')" ...>2</button>
    <button type="button" (click)="appendDigit('3')" ...>3</button>
    <button type="button" (click)="appendDigit('4')" ...>4</button>
    <button type="button" (click)="appendDigit('5')" ...>5</button>
    <button type="button" (click)="appendDigit('6')" ...>6</button>
    <button type="button" (click)="appendDigit('7')" ...>7</button>
    <button type="button" (click)="appendDigit('8')" ...>8</button>
    <button type="button" (click)="appendDigit('9')" ...>9</button>
    <button type="button" (click)="backspace()" title="حذف آخر رقم" ...>⌫</button>
    <button type="button" (click)="appendDigit('0')" ...>0</button>
    <button type="button" (click)="clearPin()" title="مسح" ...>C</button>
  </div>
  ```
- **Unlock Destination Restoration:**
  Updated `redirectAfterLogin(isUnlock = false)`:
  - If `isUnlock === true`: First queries `SessionRestorationService.getCandidateSnapshot()` to restore the cashier's active workspace (e.g., `/pos`, `/sales`), falling back to query param `returnUrl` or `/dashboard`.
  - If `isUnlock === false` (Fresh Phone + Password Login): Cleans up lock state and routes to default `/dashboard`.
- **Arabic Error Message Mapping:**
  Localized backend English `"Incorrect PIN."` responses to Arabic:
  `"رمز PIN غير صحيح. يرجى المحاولة مجدداً."`.

### 3.3 `Frontend/src/app/features/pos/terminal-lock-modal.component.ts`
- Applied the identical `dir="ltr"` 3×4 grid to the in-POS lock modal keypad.
- Injected `SessionRestorationService` to restore POS cart and candidate snapshot state upon PIN unlock.

---

## 4. Lifecycle Boundary Verification

The system maintains three mutually exclusive lifecycle actions:

| Action | User Interaction | Backend State | Frontend Auth State | Display Mode | Security Scope |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Automatic Timeout** | Inactivity threshold reached (e.g. 5 min) | Terminal status set to `Locked` | Tokens preserved, `isLocked = true` | Mode A (PIN Screen) | Session active, context intact |
| **Manual Lock** | Topbar menu: `قفل الطرفية` | Terminal status set to `Locked` | Tokens preserved, `isLocked = true` | Mode A (PIN Screen) | Session active, context intact |
| **Explicit Logout** | Topbar menu: `تسجيل الخروج` | Refresh token revoked on server | Tokens wiped, user wiped, snapshot cleared | Mode B (Phone + Password) | Session destroyed, credentials required |

---

## 5. Security & Regression Protection

1. **PIN Security Integrity:**
   - Evaluated 4–6 digit numeric PIN format.
   - Tested leading-zero PIN (`0825` for Cashier A1). Verified that strings preserve leading zeroes through HTTP payloads (`"0825"`) without integer truncation (`825`).
   - Server-side cryptographic verification via PBKDF2-HMAC-SHA512 with per-membership cryptographic salt and secret pepper remains uncompromised.
2. **Failed-Attempt Policy & Rate Limiting:**
   - Repeated invalid PIN submissions trigger failed-attempt counters on `TenantMembership`.
   - Max 5 failed attempts trigger an automatic 15-minute terminal security lockout.
3. **Tenant & RBAC Isolation:**
   - Cashier A1 belongs to Store A (`01090000003`). Session restoration checks permissions against `sectionGuard`. Permitted destinations (`/pos`, `/dashboard`) restore flawlessly. Attempted navigation to unauthorized sections (e.g. `/products`) correctly enforces RBAC and redirects to `/dashboard`.

---

## 6. End-to-End Test Suite Execution

A dedicated Playwright end-to-end verification suite was created and executed against the live application environment:
`Frontend/e2e/terminal-lock-and-pin-keypad.e2e.spec.ts`

### Test Suite Execution Output
```
Running 5 tests using 1 worker

  ok 1 [chromium] › e2e\terminal-lock-and-pin-keypad.e2e.spec.ts:12:3 › MONO POS — Manual Terminal Lock, PIN Keypad & Session Lifecycle › 1. PIN Keypad Numeric Layout & Spatial Order in RTL and LTR (5.4s)
  ok 2 [chromium] › e2e\terminal-lock-and-pin-keypad.e2e.spec.ts:133:3 › MONO POS — Manual Terminal Lock, PIN Keypad & Session Lifecycle › 2. Manual Terminal Lock Workflow: Immediate PIN screen, context preservation & unlock (6.1s)
  ok 3 [chromium] › e2e\terminal-lock-and-pin-keypad.e2e.spec.ts:239:3 › MONO POS — Manual Terminal Lock, PIN Keypad & Session Lifecycle › 3. Automatic Inactivity Timeout Lock Workflow (6.4s)
  ok 4 [chromium] › e2e\terminal-lock-and-pin-keypad.e2e.spec.ts:305:3 › MONO POS — Manual Terminal Lock, PIN Keypad & Session Lifecycle › 4. Explicit Logout vs Terminal Lock Strict Boundary (6.5s)
  ok 5 [chromium] › e2e\terminal-lock-and-pin-keypad.e2e.spec.ts:357:3 › MONO POS — Manual Terminal Lock, PIN Keypad & Session Lifecycle › 5. Responsive Verification across 5 Viewports (Light & Dark Mode) (9.4s)

  5 passed (34.9s)
```

### Detailed Test Results Breakdown

#### Test 1: PIN Keypad Spatial Coordinates & Layout
- **Objective:** Verify physical screen coordinates of keypad buttons in both RTL and LTR.
- **Assertions:**
  - Column 1 (`x ≈ 427px`): `1`, `4`, `7`, `Backspace` (`⌫`)
  - Column 2 (`x ≈ 511px`): `2`, `5`, `8`, `0`
  - Column 3 (`x ≈ 595px`): `3`, `6`, `9`, `Clear` (`C`)
  - Coordinate order validated: `x(col1) < x(col2) < x(col3)`.
  - Row order validated: `y(row1) < y(row2) < y(row3) < y(row4)`.
- **Result:** **PASSED** (Identical in Arabic RTL and English LTR).

#### Test 2: Manual Terminal Lock Workflow
- **Objective:** Login as Cashier A1, navigate to `/pos`, trigger manual lock from header, verify instant Mode A screen, test invalid PIN feedback, and unlock with PIN `0825`.
- **Assertions:**
  - Clicking `قفل الطرفية` opens Mode A PIN unlock screen immediately.
  - User name (`كاشير 1`), role (`كاشير`), and store badge (`فرع رئيسي`) are clearly rendered.
  - Entering invalid PIN `9999` displays error: `"رمز PIN غير صحيح. يرجى المحاولة مجدداً."`.
  - Entering correct PIN `0825` successfully authenticates with backend and restores route to `/pos`.
- **Result:** **PASSED**.

#### Test 3: Automatic Inactivity Lock Workflow
- **Objective:** Simulate inactivity lock trigger via service event, verify immediate PIN unlock screen and session preservation.
- **Assertions:**
  - Auto-lock initiates Mode A PIN unlock without clearing credentials.
  - Cashier info and store context remain visible.
  - Entering `0825` restores original `/pos` destination.
- **Result:** **PASSED**.

#### Test 4: Explicit Logout vs Terminal Lock Boundary
- **Objective:** Click `تسجيل الخروج` in header menu and verify complete session termination.
- **Assertions:**
  - User redirected to Mode B (Phone + Password form).
  - Mode A PIN keypad is completely hidden.
  - Refresh token and auth snapshot are purged.
  - Reloading page requires full re-authentication with phone number and password.
- **Result:** **PASSED**.

#### Test 5: Responsive Matrix & Viewport Verification
- **Objective:** Validate centering, touch targets, and absence of layout clipping across 5 specified viewport resolutions in Light and Dark modes.
- **Viewports Tested:**
  1. `600 × 800` (Small Tablet / Portrait POS)
  2. `768 × 1024` (iPad Portrait)
  3. `1024 × 768` (iPad Landscape / Standard POS Terminal)
  4. `1200 × 900` (Large Touch Terminal)
  5. `1366 × 1024` (High-Res POS Terminal / iPad Pro)
- **Assertions:**
  - Center bounding box alignment within viewport.
  - Keypad buttons touch area `>= 44 × 44 px` (WCAG AAA compliant).
  - No horizontal or vertical document scrollbars (`scrollWidth <= clientWidth`, `scrollHeight <= clientHeight`).
  - Dark mode color contrast and theme classes applied cleanly.
- **Result:** **PASSED**.

---

## 7. Captured Visual Evidence

The test suite automatically generated and verified real browser screenshots stored in:  
`QA-Reports/Terminal-Lock-and-PIN-Keypad/screenshots/`

| Screenshot File | Description | Verification State |
| :--- | :--- | :--- |
| `01-pin-keypad-rtl-layout.png` | PIN Screen in RTL (Arabic) with standardized 1-9 keypad layout | Verified |
| `02-pin-keypad-ltr-layout.png` | PIN Screen in LTR (English) with matching physical button positions | Verified |
| `03-header-menu-lock-action.png` | Topbar user menu displaying "قفل الطرفية" action item | Verified |
| `04-terminal-locked-pin-screen.png` | Locked terminal screen preserving Cashier A1 & store context | Verified |
| `05-invalid-pin-feedback.png` | Arabic inline error message on incorrect PIN attempt | Verified |
| `06-session-restored-destination.png` | Cashier successfully returned to POS register upon correct PIN | Verified |
| `07-auto-lock-pin-screen.png` | Mode A PIN unlock screen triggered by automatic inactivity | Verified |
| `08-explicit-logout-mode-b.png` | Mode B Phone + Password screen after explicit logout | Verified |
| `09-responsive-600x800-Small-Tablet-light.png` | 600×800 Viewport, Light Mode | Verified |
| `09-responsive-768x1024-iPad-Portrait-light.png` | 768×1024 Viewport, Light Mode | Verified |
| `09-responsive-1024x768-iPad-Landscape-light.png` | 1024×768 Viewport, Light Mode | Verified |
| `09-responsive-1200x900-Large-Tablet-light.png` | 1200×900 Viewport, Light Mode | Verified |
| `09-responsive-1366x1024-iPad-Pro-Large-light.png` | 1366×1024 Viewport, Light Mode | Verified |
| `10-responsive-600x800-Small-Tablet-dark.png` | 600×800 Viewport, Dark Mode | Verified |
| `10-responsive-768x1024-iPad-Portrait-dark.png` | 768×1024 Viewport, Dark Mode | Verified |
| `10-responsive-1024x768-iPad-Landscape-dark.png` | 1024×768 Viewport, Dark Mode | Verified |
| `10-responsive-1200x900-Large-Tablet-dark.png` | 1200×900 Viewport, Dark Mode | Verified |
| `10-responsive-1366x1024-iPad-Pro-Large-dark.png` | 1366×1024 Viewport, Dark Mode | Verified |

---

## 8. Build & Unit Test Verification

### 8.1 Backend Build & Tests
- **Solution Build:** `dotnet build Backend/MONO.sln`
  - Status: **Build succeeded. 0 Warning(s), 0 Error(s).**
- **Unit Test Execution:** `dotnet test Backend/tests/PosSystem.UnitTests`
  - Status: **Passed! Total: 438, Failed: 0, Passed: 438, Skipped: 0.**

### 8.2 Frontend Build & Unit Tests
- **Angular Production Build:** `npm run build`
  - Status: **Succeeded** (Output: `Frontend/dist/frontend`, 8.4s build time).
- **Karma / Jasmine Unit Tests:**
  - Status: **56 specs passed, 0 failures** across affected authentication and lock services/components:
    - `InactivityLockService`: 16 specs passed
    - `SystemPinLoginComponent`: 23 specs passed
    - `TerminalLockModalComponent`: 17 specs passed

---

## 9. Acceptance Criteria Compliance Matrix

| Criterion | Requirement | Verification Method | Status |
| :--- | :--- | :--- | :---: |
| **AC-1** | Manual lock immediately displays existing PIN screen | Playwright E2E Test 2 & Screenshot 04 | **PASS** |
| **AC-2** | Authenticated session remains valid | Token inspection in localStorage during locked state | **PASS** |
| **AC-3** | User, membership, and store context preserved | DOM assertions on cashier name, badge, and branch | **PASS** |
| **AC-4** | Correct PIN unlocks the same session | Verified with leading-zero PIN `0825` | **PASS** |
| **AC-5** | Original destination restored after unlock | Verified return to `/pos` register | **PASS** |
| **AC-6** | Automatic timeout lock functions identically | Playwright E2E Test 3 & Screenshot 07 | **PASS** |
| **AC-7** | Explicit logout terminates session & requires password | Playwright E2E Test 4 & Screenshot 08 | **PASS** |
| **AC-8** | Keypad visual order is 1–9, Backspace, 0, Clear | Coordinate check in RTL & LTR (Test 1) | **PASS** |
| **AC-9** | Responsive across 5 viewports in Light & Dark mode | Playwright E2E Test 5 & 10 screenshots | **PASS** |
| **AC-10** | No security or unrelated POS functionality broken | 438 Backend Unit Tests + 56 Frontend Unit Tests | **PASS** |

---

## 10. Conclusion

The manual terminal lock defect and the PIN keypad layout inversion have been resolved with precision. The solution preserves all multi-tenant boundaries, PBKDF2 cryptographic hashing, token lifecycle semantics, and POS workflow continuity. All requirements have been verified via automated unit and end-to-end tests, backed by actual browser visual evidence.
