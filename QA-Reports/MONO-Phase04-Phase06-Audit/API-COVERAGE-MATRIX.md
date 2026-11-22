# API Coverage & Contract Audit Matrix

**Audit Date:** 2026-11-22  
**Target System:** .NET 10 LTS Web API + Angular 19 Client  
**Auditor:** Senior .NET Architect, Angular Architect & Security QA  

---

## 1. Master API Coverage Matrix

| Feature | Method & Route | Authentication | Authorization | Tenant Isolation | Backend Status | Frontend Integration Status | Notes / Discrepancies |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Merchant Login** | `POST /api/v1/auth/login` | AllowAnonymous | Rate limited (`AuthRateLimit`) | Public | **PASS** | **PASS** | Validates phone/password, returns `LoginResponseDto`. |
| **Legacy PIN Login** | `POST /api/v1/auth/pin-login` | AllowAnonymous | None | Public | **PASS (410)**| **PASS** | Returns `410 Gone` per ADR-005. |
| **Token Refresh** | `POST /api/v1/auth/refresh-token` | AllowAnonymous | None | Isolated by session | **PASS** | **PASS** | Single-use rotation with replay detection. |
| **Current User Info** | `GET /api/v1/auth/me` | Authorize | Authenticated User | User scoped | **PASS** | **PASS** | Returns `UserProfileDto`. Note: lacks `membershipId`. |
| **Profile Update** | `PUT /api/v1/auth/profile` | Authorize | Authenticated User | User scoped | **PASS** | **PASS** | Updates name, phone, optional password. |
| **Password Change** | `POST /api/v1/auth/change-password` | Authorize | Authenticated User | User scoped | **PASS** | **PASS** | Requires current password validation. |
| **Store Switch** | `POST /api/v1/auth/switch-store` | Authorize | Active Member in Target | Authoritative Switch | **PASS** | **FAIL (Payload Mismatch)** | Frontend sends `challenge`; backend expects `recoveryChallenge`. |
| **Switch Recovery** | `POST /api/v1/auth/switch-store/recover` | AllowAnonymous | Challenge Hash Match | Scoped to Op | **PASS** | **FAIL (Payload Mismatch)** | Frontend sends `challenge`; backend expects `recoveryChallenge`. |
| **Terminal Lock** | `POST /api/v1/auth/lock-terminal` | Authorize | Authenticated Session | Scoped to Session | **PASS** | **FAIL (Payload Mismatch)** | Frontend sends `{ reason }`; backend expects `{ sessionId }`. |
| **Terminal Unlock** | `POST /api/v1/auth/unlock-terminal` | Authorize | Session Owner + PIN | Scoped to Membership| **PASS** | **FAIL (Payload Mismatch)** | Frontend sends `{ pin }`; backend expects `{ sessionId, pin }`. |
| **Session Revocation** | `POST /api/v1/auth/revoke-session` | Authorize | Session Owner / Admin | Scoped to Session | **PASS** | **NOT INTEGRATED** | Backend exists; no direct button in UI. |
| **PIN Enrollment** | `POST /api/v1/auth/enroll-pin` | Authorize | Member / TenantOwner | Scoped to Membership| **PASS** | **FAIL (Missing MemberId)** | Frontend sends `{ pin, confirmPin }`; backend expects `{ membershipId, pin }`. |
| **Personal PIN Change**| *MISSING ENDPOINT* | — | — | — | **MISSING** | **MISSING** | No dedicated endpoint to verify old PIN & update personal PIN. |
| **Shared PIN Change** | `PUT /api/v1/settings/pin` | Authorize | Policy: `Section.Settings` | Global System | **PASS** | **PASS (Legacy)** | Updates legacy shared system PIN (`SystemAuthSettings`). |
| **Services Catalog** | `GET /api/v1/onboarding/services` | AllowAnonymous | None | Platform Catalog | **PASS** | **PASS** | Returns active services (POS). |
| **Industry Catalog** | `GET /api/v1/onboarding/industries` | AllowAnonymous | None | Platform Catalog | **PASS** | **PASS** | Returns 6 industries with subtypes & capabilities. |
| **Plans Catalog** | `GET /api/v1/onboarding/plans` | AllowAnonymous | None | Platform Catalog | **PASS** | **PASS** | Returns Starter, Professional, Enterprise plans. |
| **Store Registration** | `POST /api/v1/onboarding/register` | AllowAnonymous | Anti-hijacking check | Atomic Tenant Creation | **PASS** | **PASS** | Provisions account, store, membership, trial, PIN. |
| **POS Industry Profile**| `GET /api/v1/pos/industry-profile` | Authorize | Policy: `Section.Sales` | `X-Tenant-ID` / JWT | **PASS** | **PASS** | Returns `StoreIndustryProfileDto`. |
| **POS Profile Alias** | `GET /api/v1/pos/profile` | Authorize | Policy: `Section.Sales` | `X-Tenant-ID` / JWT | **PASS** | **PASS** | Alias endpoint for industry profile. |
| **Users Management** | `GET /api/v1/users` | Authorize | Policy: `Users.Manage` | Query filtered | **PASS** | **PASS** | Lists store operators. |
| **User Creation** | `POST /api/v1/users` | Authorize | Policy: `Users.Manage` | Isolated to Tenant | **PASS** | **PASS** | Creates membership in `PendingPinEnrollment`. |
| **User Deletion** | `DELETE /api/v1/users/{id}` | Authorize | Policy: `Users.Manage` | Isolated to Tenant | **PASS** | **PASS** | Deactivates membership. |
| **User Status Toggle**| `PATCH /api/v1/users/{id}/toggle-status` | Authorize | Policy: `Users.Manage` | Isolated to Tenant | **PASS** | **PASS** | Activates / suspends membership. |
| **Password Reset** | `POST /api/v1/users/{id}/reset-password` | Authorize | Policy: `Users.Manage` | Isolated to Tenant | **PASS** | **PASS** | Store owner resets cashier password. |
| **Section Assignment**| `PUT /api/v1/users/{id}/sections` | Authorize | Policy: `Users.Manage` | Isolated to Tenant | **PASS** | **PASS** | Assigns granular sidebar sections. |

---

## 2. API Discrepancy & Contract Break Analysis

### Discrepancy 1: `POST /api/v1/auth/unlock-terminal`
- **Backend Definition:**
  ```csharp
  public record UnlockTerminalRequest(Guid SessionId, string Pin);
  // Validator requires: SessionId != Guid.Empty && Pin != null (6 digits)
  ```
- **Frontend Invocation:**
  ```typescript
  // auth.service.ts
  unlockTerminal(pin: string): Observable<void> {
    return this.http.post<void>(url, { pin }); // Missing SessionId
  }
  ```
- **Error Returned:** `HTTP 400 Bad Request` — `{"errors":{"SessionId":["معرف الجلسة مطلوب لإلغاء القفل."]}}`

### Discrepancy 2: `POST /api/v1/auth/lock-terminal`
- **Backend Definition:**
  ```csharp
  public record LockTerminalRequest(Guid SessionId);
  // Validator requires: SessionId != Guid.Empty
  ```
- **Frontend Invocation:**
  ```typescript
  // auth.service.ts
  lockTerminal(reason = 'Manual'): Observable<void> {
    return this.http.post<void>(url, { reason }); // Missing SessionId
  }
  ```
- **Error Returned:** `HTTP 400 Bad Request` — `{"errors":{"SessionId":["معرف الجلسة مطلوب لقفل نقطة البيع."]}}`

### Discrepancy 3: `POST /api/v1/auth/switch-store`
- **Backend Definition:**
  ```csharp
  public record SwitchStoreRequest(Guid OperationId, Guid TargetTenantId, string RecoveryChallenge, string? DeviceId = null);
  // Validator requires: RecoveryChallenge.NotEmpty()
  ```
- **Frontend Invocation:**
  ```typescript
  // auth.service.ts
  const req: SwitchStoreRequest = { targetTenantId, operationId, challenge: challenge || operationId };
  // Key name is 'challenge', not 'recoveryChallenge'
  ```
- **Error Returned:** `HTTP 400 Bad Request` — `{"errors":{"RecoveryChallenge":["The RecoveryChallenge field is required."]}}`

### Discrepancy 4: `POST /api/v1/auth/enroll-pin`
- **Backend Definition:**
  ```csharp
  public record EnrollPersonalPinRequest(Guid MembershipId, string Pin);
  // Validator requires: MembershipId != Guid.Empty
  ```
- **Frontend Invocation:**
  ```typescript
  // auth.service.ts
  enrollPin(pin: string, confirmPin: string): Observable<void> {
    return this.http.post<void>(url, { pin, confirmPin }); // Missing MembershipId
  }
  ```
- **Error Returned:** `HTTP 400 Bad Request` — `{"errors":{"MembershipId":["معرف العضوية مطلوب."]}}`

---

## 3. Recommended Contract Harmonization

To resolve all contract mismatches cleanly and maintain backward compatibility:
1. **Frontend Updates in `auth.service.ts`:**
   - `unlockTerminal(pin)`: Pass `{ sessionId: this.sessionId(), pin }`.
   - `lockTerminal()`: Pass `{ sessionId: this.sessionId() }`.
   - `switchStore(targetTenantId)`: Pass `{ targetTenantId, operationId, recoveryChallenge: challenge || operationId }`.
2. **Backend Defensive Fallbacks:**
   - In `UnlockTerminalCommandHandler.cs`: If `request.SessionId == Guid.Empty`, resolve `sessionId` from `_currentUserService.SessionId`.
   - In `LockTerminalCommandHandler.cs`: If `request.SessionId == Guid.Empty`, resolve `sessionId` from `_currentUserService.SessionId`.
   - In `EnrollPersonalPinCommandHandler.cs`: If `request.MembershipId == Guid.Empty`, resolve `membershipId` from `_context.TenantMemberships.FirstOrDefaultAsync(m => m.UserId == userId && m.TenantId == tenantId)`.
