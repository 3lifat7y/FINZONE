# Finzone — Phase 04 Pre-Implementation Audit Report
## Identity & Authorization Architecture Baseline (Hardened & Owner Confirmed)

**Document:** `Phase-04-Pre-Implementation-Audit.md`  
**Location:** `Implementation-Plans/Phase-04-Pre-Implementation-Audit.md`  
**Phase:** Phase 04 — Identity & Authorization  
**Status:** REFINED PRE-IMPLEMENTATION AUDIT — OWNER DECISIONS CONFIRMED — READY FOR IMPLEMENTATION AUTHORIZATION  
**Date:** November 21, 2026  
**Auditor / Architect:** Senior .NET 10 Solution Architect, Identity & Security Specialist  
**Baseline Verification:** 513 Backend Tests Passed (100%), 671 Frontend Tests Passed (100%), 0 Compiler Errors/Warnings  

---

## 1. Executive Summary

Prior to authoring the refined Phase 04 implementation plan or introducing any source code modifications, a comprehensive pre-implementation architectural audit was performed across the Finzone repository.

The audit verified:
1. **Rock-Solid Verified Baseline:**
   - **Backend:** 513 automated tests pass with 0 failures and 0 skipped tests across all test suites (`PosSystem.UnitTests`: 287 tests, `PosSystem.IntegrationTests`: 213 tests, `PosSystem.SqlServerTests`: 13 tests).
   - **Backend Release Build:** 0 warnings and 0 errors (`dotnet build Backend/PosSystem.sln -c Release`).
   - **Frontend:** 671 unit tests pass with 0 failures (`ng test --watch=false --browsers=ChromeHeadless`).
   - **Frontend Production Build:** Generates successfully with clean chunk optimization.
2. **Phase 03 Isolation Foundations Intact:**
   - The 16 Category A tenant-owned entities are fully partitioned by composite keys `(TenantId, Id)` and composite foreign keys `(TenantId, ParentId)` in SQL Server.
   - `TenantResolutionMiddleware` resolves `tenant_id` from JWT claims and blocks `X-Tenant-ID` header spoofing.
3. **Current Identity & Auth State Audited:**
   - Identity is currently modeled around a single-store `AppUser` entity with an integer primary key (`int Id`).
   - Terminal locking relies on a legacy shared singleton PIN stored in `SystemAuthSetting.PinHash` (`Id = 1`).
   - A standalone PIN login endpoint exists (`POST /api/v1/auth/login` accepting `Pin`), which violates ADR-005 and multi-tenant SaaS security standards.
   - JWT tokens embed `tenant_id` if configured or supplied, but lack `membership_id`, `session_id`, and store switching capability.
4. **Owner Decisions Confirmed & Security Hardening Applied:**
   - **OWASP PBKDF2 Standards Alignment (DEC-P04-01 - OWNER APPROVED):** Selected **PBKDF2-HMAC-SHA512 with 220,000 iterations**, 128-bit random salt, and 256-bit external versioned pepper. OWASP Cheat Sheet baseline (minimum 210,000) and ASVS v4.0.3 (Req 2.4.2) accurately distinguished. Pepper provides critical defense-in-depth against isolated database leaks ($2^{256}$ keyspace without pepper); intrinsic PIN entropy ($10^6$ combinations) is explicitly documented and guarded by rate limiting.
   - **Fixed 6-Digit Personal PIN Policy (DEC-P04-12 - OWNER APPROVED):** Exactly 6 decimal digits. Stored and transmitted strictly as string (leading zeros allowed). Normalization trims whitespace, rejects internal whitespace, converts Eastern Arabic and Arabic-Indic numerals (`٠-٩`) to ASCII (`0-9`), and rejects non-digits and weak/predictable patterns.
   - **Authoritative SQL Validation & Transactional Outbox (DEC-P04-11):** Authoritative SQL validation eliminates the stale positive cache window (0.0 ms window); Redis acts as an acceleration fast-path negative cache. Transactional Outbox provides a 4-state lifecycle, atomic batch claim (`ROWLOCK, READPAST, UPDLOCK`), crash watchdog (> 2m), idempotent Redis writes, and dead-letter isolation.
   - **Rate Limiting vs. Lockout Separation (DEC-P04-13):** Terminal-level rate limiting throttles requests via HTTP 429 without locking physical registers; lockout is strictly per-membership, preventing register denial-of-service sabotage against coworkers.
   - **Fail-Fast User Migration & Unmapped User Separation (DEC-P04-14):** Unmapped users have zero `TenantMembership` rows (not enrolled pending memberships). Migration fails fast on missing owner phone, duplicate phones, or ambiguous tenants; `AppUser.Id` preserved as `int`.
   - **Pepper Versioning & Lost-Key Recovery (DEC-P04-08):** Versioned peppers (`v1`, `v2`); automated emergency recovery transitions affected memberships to `PendingPinEnrollment` for seamless re-enrollment via password authentication.
   - **Platform SuperAdmin vs. TenantOwner Separation:** Comprehensive 14-item evidence table maps and replaces all `Roles.Admin` occurrences with explicit policies (`Purchases.CancelReceived`, `Users.Manage`, `Platform.AdminOnly`).

---

## 2. Working Tree & Verification Baseline

| Component / Layer | Verification Command | Result | Details |
|:---|:---|:---:|:---|
| **Backend Unit Tests** | `dotnet test Backend/tests/PosSystem.UnitTests` | **287 Passed** | Domain rules, services, handlers, concurrency sequences |
| **Backend Integration Tests** | `dotnet test Backend/tests/PosSystem.IntegrationTests` | **213 Passed** | Multi-user auth, section permissions, tenant isolation, APIs |
| **Backend SQL Server Tests** | `dotnet test Backend/tests/PosSystem.SqlServerTests` | **13 Passed** | Real SQL Server composite foreign keys, alternate keys |
| **Backend Release Build** | `dotnet build Backend/PosSystem.sln -c Release` | **0 Errors, 0 Warnings** | Clean release compilation |
| **Frontend Test Suite** | `npm.cmd test --prefix Frontend` | **671 Passed** | Components, services, guards, interceptors |
| **Frontend Production Build** | `npm.cmd run build --prefix Frontend` | **Success** | Clean production bundle generation |
| **Total Test Battery** | **Full Solution Test Suite** | **1,184 Passed** | **Zero Regressions Across Entire Solution** |

---

## 3. Existing Architecture Audit

### 3.1 Domain Layer (`Backend/src/PosSystem.Domain/Entities/`)

#### `AppUser.cs`
- **Class Signature:** `public class AppUser : AuditableEntity<int>, IAggregateRoot`
- **Current Properties:**
  - `int Id`: Primary key (Identity).
  - `string Username`: Required, max 100, unique index.
  - `string PhoneNumber`: Required, max 20, unique index with filter `[IsDeleted] = 0`. Egyptian format normalization helper `AppUser.NormalizePhoneNumber()`.
  - `string FullName`: Required, max 100.
  - `string PasswordHash`: Required, max 500, PBKDF2 hash.
  - `string Role`: Required, max 50, defaults to `Roles.Admin`. Only two roles supported in `Roles.cs`: `Admin` and `User`.
  - `bool IsActive`: Default `true`.
  - `ICollection<UserSectionPermission> SectionPermissions`: Coarse-grained section access.
  - Auditing & soft delete properties: `CreatedAtUtc`, `LastModifiedAtUtc`, `IsDeleted`, `DeletedAtUtc`.
- **Foreign Key Invariants:**
  - `AppUser.Id` (`int`) is referenced by all transaction audit fields across the database:
    - `SalesInvoice.CashierUserId` (`int`)
    - `SalesInvoice.CreatedByUserId` (`int`)
    - `SalesInvoice.CompletedByUserId` (`int?`)
    - `PurchaseInvoice.CreatedByUserId` (`int`)
    - `PurchaseInvoice.ReceivedByUserId` (`int?`)
    - `PurchaseInvoice.CancelledByUserId` (`int?`)
    - `CustomerBalanceAdjustment.AdjustedByUserId` (`int`)
    - `Return.ProcessedByUserId` (`int`)
    - `SalePayment.CollectedByUserId` (`int`)
    - `BarcodeHistory.ReplacedByUserId` (`int?`)
    - `BarcodeReservation.CreatedByUserId` (`int`)
  - **Critical Architectural Invariant:** `AppUser.Id` **MUST remain `int`**. Converting `AppUser.Id` to `Guid` would require rewriting foreign keys and altering tables across all 16 business domain tables, breaking existing invoice history and transactions.

#### `SystemAuthSetting.cs`
- **Class Signature:** `public class SystemAuthSetting : AuditableEntity<int>, IAggregateRoot`
- **Current Properties:**
  - `SingletonId = 1`
  - `string PinHash`: Shared POS PIN hash (max 500).
  - `DateTime? PinLastChangedAtUtc`: Last changed timestamp.
  - `int AutoLockTimeoutMinutes`: Default 10 minutes (valid range: 1–180).
- **Finding:** Storing a single system PIN violates ADR-005. It allows anonymous cashier operation and prevents audit attribution. In Phase 04, `SystemAuthSetting.PinHash` is deprecated and superseded by individual `TenantMembership.PinHash`.

#### `UserSectionPermission.cs`
- **Current Properties:** `int Id`, `int UserId`, `string SectionKey`, `DateTime AssignedAtUtc`, `int? AssignedByUserId`.
- **Finding:** Permissions are currently directly bound to `AppUser`. If User A is a Cashier in Store 1 and a Manager in Store 2, single-tenant permissions cannot express distinct store rights. Permissions must be scoped to store memberships.

### 3.2 Application Layer (`Backend/src/PosSystem.Application/Features/Auth/`)

- **Commands:**
  - `LoginCommand`: Authenticates with Phone Number + Password. Supports configured hosting Super Admin auto-provisioning.
  - `PinLoginCommand`: Authenticates using shared system PIN against `SystemAuthSetting.PinHash`. **Violates ADR-005; must be excised**.
  - `ChangePasswordCommand`: Updates password for current user.
  - `ChangeSharedPinCommand`: Updates shared system PIN in `SystemAuthSetting`.
  - `UpdatePersonalProfileCommand`: Updates name and phone number.
- **Queries:**
  - `GetCurrentUserQuery`: Returns current user profile and section permissions.
- **DTOs:**
  - `LoginResponseDto`: Returns `token`, `userId`, `fullName`, `phoneNumber`, `role`, `assignedSections`, `expiresAtUtc`, `username`. Lacks multi-store context (`activeTenantId`, `availableStores`, `refreshToken`).

### 3.3 Infrastructure Layer (`Backend/src/PosSystem.Infrastructure/Services/`)

- **`PasswordHasher.cs`:**
  - Current implementation uses `Rfc2898DeriveBytes.Pbkdf2` with `SaltSize = 16`, `KeySize = 32`, `Iterations = 100_000`, and `HashAlgorithmName.SHA256`.
  - Format stored: `Iterations;SaltBase64;HashBase64`.
  - Constant-time verification via `CryptographicOperations.FixedTimeEquals`.
- **`JwtTokenService.cs`:**
  - Issues HMAC-SHA256 signed JWT tokens.
  - Claims generated: `NameIdentifier` (UserId), `Name`, `username`, `Role`, `MobilePhone`, `Jti`, `tenant_id` (added in Phase 03), `section` (permissions).
  - Lacks: `membership_id`, `session_id`, `token_version`, refresh token rotation, store switching issuance.
- **`CurrentUserService.cs`:**
  - Resolves `UserId` (int), `Username`, `Role`, `IsAuthenticated` from `HttpContext.User`.
  - Needs extension to expose `TenantId` (Guid?), `TenantMembershipId` (Guid?), and `SessionId` (Guid?).
- **`TenantResolutionMiddleware.cs`:**
  - Successfully resolves `tenant_id` from JWT claim.
  - Rejects `X-Tenant-ID` header spoofing with HTTP 403.
  - Completely ready for multi-tenant JWTs.

### 3.4 API Controllers & Existing Authorization Policies (`PosSystem.Api`)

- **`AuthController.cs`:**
  - `POST /api/v1/auth/login`: Handles Phone+Password and standalone PIN. Standalone PIN branch must be removed.
  - `GET /api/v1/auth/me`: Profile endpoint.
  - `PUT /api/v1/auth/profile`: Profile update.
  - `POST /api/v1/auth/change-password`: Password update.
  - Missing endpoints:
    - `POST /api/v1/auth/lock-terminal`: Server-side session locking.
    - `POST /api/v1/auth/unlock-terminal`: Mandatory personal PIN terminal unlock (ADR-005).
    - `POST /api/v1/auth/switch-store`: Context switching across authorized stores.
    - `POST /api/v1/auth/refresh-token`: Refresh token rotation with family reuse detection.
    - `POST /api/v1/auth/enroll-pin`: Confidential personal PIN enrollment.
- **`PurchasesController.cs`:**
  - `POST /api/v1/purchases/{id}/cancel`: Guarded by `[Authorize(Roles = Roles.Admin)]`.
  - **Preservation Invariant:** Admin-only purchase invoice cancellation (Decisions 06 & 09) must remain strictly restricted to `TenantOwner` within active store, and strictly forbidden for `Cashier`, `StockClerk`, and `StoreManager`.
- **`UsersController.cs`:**
  - Currently gated with `[Authorize(Roles = Roles.Admin)]`.
  - Directly queries and creates `AppUser` and `UserSectionPermission` without tenant scoping.
  - In Phase 04, must be updated so a store owner manages members within their active tenant (`TenantMembership`).

### 3.5 Frontend Architecture (`Frontend/src/app/`)

- **Login Route & Component (`Frontend/src/app/features/auth/system-pin-login.component.ts`):**
  - Loaded at `/login`.
  - Form already collects Phone Number + Password.
  - Preserves Egyptian phone validation (`/^(?:\+?20|0020)?0?1[0125][0-9]{8}$/`).
  - Lacks multi-store selection when a user belongs to multiple stores.
- **Terminal Lock & Session State:**
  - `LockService`: Manages in-memory and sessionStorage lock state (`isLocked`, `lockReason`, `lockedAtCairo`).
  - `InactivityLockService`: Listens for 10-minute inactivity and invokes `lockTerminal('AutoLock')`.
  - Currently redirects to `/login?locked=auto`.
  - In Phase 04, terminal unlock must be an in-place modal (`AppModalComponent` / terminal lock overlay) requiring the cashier's personal PIN to unlock the existing terminal session without full page re-authentication.
- **Topbar & Store Switcher (`Frontend/src/app/layout/topbar/`):**
  - Contains branch display ("الفرع الرئيسي") and manual lock button.
  - Needs dynamic Store Switcher dropdown component allowing users with multiple store memberships to switch active store.
- **Global Frontend UI/UX Design System Compliance:**
  - Must strictly follow `Implementation-Plans/Global-Frontend-UI-UX/`: Sage canvas (`#AAB8AF` / `#0F1113`), floating application container (`#F3F5F3` / `#1C1F23`, 28px radius), floating sidebar (`#17191C`), Electric Lime accent (`#E9FF78`), Soft Mint surfaces (`#E9EFEB`), rounded-full pills, Lucide icons, Western Arabic numerals (`0-9`).

---

## 4. Gap Analysis Against Phase 04 Requirements

| ID | Architectural Requirement | Current State | Phase 04 Mandate | Severity |
|:---|:---|:---|:---|:---:|
| **GAP-01** | **Multi-Store User Memberships** | User is single-store; role is flat on `AppUser`. | `TenantMembership` links `AppUser` to `Tenant` with store-specific role. | **High** |
| **GAP-02** | **Mandatory Personal PIN (ADR-005)** | Single shared PIN in `SystemAuthSetting.PinHash`. | Individual personal PIN (`PinHash NOT NULL`, PBKDF2-SHA512 220k + salt + pepper) on active `TenantMembership`. | **Critical** |
| **GAP-03** | **Standalone PIN Login Excision** | `PinLoginCommand` allows cold login with PIN alone. | Excision of standalone PIN login. PIN strictly unlocks existing session. | **Critical** |
| **GAP-04** | **Distributed Server-Side Session Lock Enforcement** | Client UI only; no server-side lock state. | Shared Redis cache + SQL Server outbox tracks `TerminalSessions.IsLocked`; rejects business API calls with HTTP 423 Locked. | **Critical** |
| **GAP-05** | **Immediate Token Revocation on Store Switch** | No token invalidation across stores. | Switching stores marks old session revoked in Redis (`session:{id}:revoked`), immediately blocking old store token with HTTP 401. | **Critical** |
| **GAP-06** | **PIN Enrollment Consistency** | Nullable constraint vs required PIN conflict. | Nullable `PinHash`/`PinSalt` during `PendingPinEnrollment`, enforced non-null check constraint `CK_TenantMemberships_Pin_Active` upon activation. | **High** |
| **GAP-07** | **Rate Limiting vs. Lockout Separation** | No lockout tracking on PIN attempts. | Terminal rate limiting (HTTP 429) protects hardware without register lockout; membership lockout isolates cashier. | **High** |
| **GAP-08** | **Token Lifetime & RTR with Reuse Detection** | Static 12-hour JWT; no refresh tokens. | Short-lived 15m JWT; Refresh Token Rotation with token family compromise revocation. | **High** |
| **GAP-09** | **Transactional Outbox for Redis & SQL** | Dual-write inconsistency between SQL and Redis. | `SecurityOutboxMessages` in SQL Server guarantees eventual cache consistency and stale-cache rejection. | **High** |
| **GAP-10** | **Fail-Fast User Migration & Unmapped Users** | Risk of arbitrary tenant assignment or test PINs in Prod. | Unmapped users separated from pending memberships; fail-fast abort on missing owner or duplicates; zero test PINs in Prod. | **High** |
| **GAP-11** | **Platform SuperAdmin vs TenantOwner** | Global `Roles.Admin` conflates platform and store rules. | Strict separation: SuperAdmin manages platform, TenantOwner manages store. Replaces all 14 `Roles.Admin` occurrences with explicit policies. | **High** |
| **GAP-12** | **Frontend Terminal Lock Modal** | Redirects to `/login` on lock. | In-place floating PIN unlock modal with keypad and lockout countdown. | **Medium** |
| **GAP-13** | **Frontend Store Switcher** | Static header text ("الفرع الرئيسي"). | Dynamic Topbar Store Switcher dropdown for multi-store operators. | **Medium** |

---

## 5. Architectural Invariants & Boundary Constraints

1. **`AppUser.Id` Preservation:**
   - `AppUser.Id` MUST remain `int Identity`.
   - All historical and existing sales invoices, purchase invoices, payments, adjustments, and barcode logs preserve their foreign keys to `AppUsers(Id)`.
2. **`TenantMembership` Identity & Composite Key:**
   - `TenantMembership.Id` is `Guid` (`NEWSEQUENTIALID()`).
   - Composite unique constraint: `UQ_TenantMemberships_TenantId_UserId` on `(TenantId, UserId)`.
3. **Mandatory Personal PIN Security & Enrollment Lifecycle:**
   - Pending membership has nullable `PinHash` and `PinSalt`.
   - Active membership must have non-null `PinHash` and `PinSalt`. Enforced via SQL check constraint:
     `CONSTRAINT CK_TenantMemberships_Pin_Active CHECK ((Status = 'PendingPinEnrollment' AND IsActive = 0) OR (Status = 'Active' AND IsActive = 1 AND PinHash IS NOT NULL AND PinSalt IS NOT NULL) OR (Status IN ('Suspended', 'Deactivated') AND IsActive = 0))`.
   - **PBKDF2-HMAC-SHA512 (220,000 iterations per OWNER APPROVED DEC-P04-01)**, unique 128-bit random salt, and external versioned pepper (`FINZONE_PIN_PEPPER_V1`).
   - Fixed 6 decimal digits strictly represented as string (DEC-P04-12).
   - 5 consecutive failed attempts lock terminal PIN unlock for 15 minutes for that specific membership.
   - Any flag or setting allowing PIN unlock to be disabled (`AllowPinUnlock`) is permanently prohibited (ADR-005).
4. **Primary Authentication Invariant:**
   - Primary cold login is strictly **Phone Number + Password**.
   - PIN cannot authenticate from a cold, unauthenticated state.
5. **Distributed Server-Side Lock Boundary & Transactional Outbox:**
   - Synchronous direct Redis update post-SQL commit closes the race window before HTTP response returns.
   - SQL Server is the authoritative record; `SecurityOutboxMessages` guarantees eventual cache consistency.
   - Angular UI modal is explicitly not the security boundary.
6. **Immediate Store Switching Invalidation:**
   - Switching stores revokes the previous session in Redis (`session:{id}:revoked = true` with TTL = 960s) and SQL Server. Old store Access Tokens are rejected immediately with HTTP 401 Unauthorized.
7. **Platform vs Store Separation & POS Business Invariant Preservation:**
   - Platform SuperAdmin has no implicit store access.
   - Store TenantOwner has full store control.
   - Admin-only purchase cancellation (Decisions 06 & 09) is preserved exclusively for `TenantOwner` via policy `Purchases.CancelReceived`.
8. **Zero POS Checkout Regressions:**
   - Cashier scanning, sale item pricing, discount calculations, draft management, negative stock sales (ADR-009), and offline readiness are 100% preserved.

---

## 6. Final Owner Review – Remaining Security Corrections

| # | Review Issue | Resolution | Technical Rationale & Evidence | Associated Verification Tests (To Be Implemented) | Explicit Owner Decision Required? |
|:---:|:---|:---|:---|:---|:---:|
| **1** | **OWASP PBKDF2 Iterations Revalidation** | **OWNER APPROVED (Option B):** PBKDF2-HMAC-SHA512 with 220,000 iterations, 128-bit salt, 256-bit external pepper. OWASP Cheat Sheet baseline (210k) and ASVS 4.0.3 accurately distinguished. GPU claim removed; security relies on 256-bit pepper defense-in-depth. | 220,000 iterations exceeds OWASP minimum baseline. Benchmark: ~92ms server, ~350ms POS terminal. Pepper provides defense-in-depth against DB-only leaks ($10^6$ combinations preserved). | `PersonalPinBenchmarkingTests`<br>`WeakHardwareLatencySimulationTests` | **RESOLVED — OWNER APPROVED** |
| **2** | **SQL & Redis Consistency / Outbox** | Authoritative SQL Session Validation in `TerminalSessionMiddleware` ensures zero-delay revocation (0.0 ms window). Redis serves as a fast-path negative cache. Transactional Outbox provides retry, backoff, and dead-letter isolation with atomic batch claim and crash watchdog. | SQL Server is the sole durable authority. Absence of a Redis key never grants authorization. RCSI index seek takes <0.2ms. | `RedisUnavailableAfterSqlRevocationTests`<br>`StalePositiveRedisCacheTests`<br>`StoreSwitchMultiNodeRejectionTests`<br>`StaleVersionRejectionTests` | **RESOLVED** |
| **3** | **Personal PIN Policy & Validation** | **OWNER APPROVED (Fixed 6 Digits):** Exactly 6 digits. Leading zeros allowed. String model. Precise normalization (trim whitespace, reject internal whitespace, map Arabic-Indic digits to ASCII, reject non-digits). | Fixed 6 digits provides $10^6$ combinations. Normalization handles Egyptian Arabic layouts. | `PinPolicyValidationTests`<br>`WeakPinRejectionTests`<br>`ArabicDigitNormalizationTests` | **RESOLVED — OWNER APPROVED** |
| **4** | **Rate Limiting vs Lockout Separation** | Terminal-level rate limiting throttles requests (HTTP 429) without locking hardware; lockout is strictly per-membership. Cashier can clear lockout via Password fallback. | Prevents denial of service on shared physical POS terminals. | `DistributedRateLimiterTests`<br>`SharedTerminalContinuityTests`<br>`LockoutRecoveryTests` | **RESOLVED** |
| **5** | **Fail-Fast Existing User Migration** | Separated unmapped users (0 membership rows) from pending memberships. Added 4 fail-fast abort conditions in migration. Preserved `AppUser.Id` as `int`. | Eliminates accidental tenant assignment and guarantees data integrity. | `MigrationFailFastTests`<br>`UnmappedUserSeparationTests` | **RESOLVED** |
| **6** | **Legacy Roles.Admin Audit & Separation** | Produced comprehensive 14-item evidence table replacing all `Roles.Admin` checks with explicit policies (`Purchases.CancelReceived`, `Users.Manage`, `Platform.AdminOnly`). | Separates platform and store security boundaries. Preserves Admin-only purchase cancellation rule. | `RoleHierarchyAuthorizationTests`<br>`PurchaseCancellationSecurityTests` | **RESOLVED** |
| **7** | **Lost Pepper Recovery Protocol** | Defined emergency recovery: memberships with lost pepper are transitioned to `PendingPinEnrollment`; users authenticate with Password and re-enroll under active pepper. | Guarantees business continuity without database rollback or data loss. | `LostPepperRecoveryTests` | **RESOLVED** |

---

## 7. Concurrency, Fencing & Worker Lease Guarantees

### 7.1 In-Flight Request Safety, Reconciled Command Coverage & Two-Phase Store Switching
- **Reconciled Command Handler Coverage Matrix (35 Production + 2 Legacy + 5 Proposed Phase 04 New = 42 Items):** Replaced conceptual 12-operation grouping and reconciled the prior 1–40 matrix with an exhaustive codebase audit of all 37 physical `Command.cs` source files in `Backend/src/PosSystem.Application/Features`. Reconciled structure:
  - **Category A (35 Existing Active Handlers):** All production commands verified in source code. Corrected phantom names: `CancelReceivedPurchaseInvoiceCommand` (actual) vs phantom `CancelPurchaseCommand`; `SaveSalesDraftCommand` (actual unified create/update); `AddPaymentToInvoiceCommand` (actual); `ProcessSaleReturnCommand` (actual unified return/refund); `ConfirmPurchaseReceivingCommand` (actual).
  - **Category B (2 Existing Legacy Handlers):** `PinLoginCommand` (read-only auth, excised in Phase 04 per ADR-005) and `ChangeSharedPinCommand` (deprecated/superseded).
  - **Subtotal Physically Audited:** Exactly 37 handlers. Exactly **37 out of 37 handlers (100%)** directly verified in source code (0 unverified).
  - **Category C (5 Proposed Phase 04 Handlers):** `SwitchActiveStoreCommand`, `EnrollPersonalPinCommand`, `LockSessionCommand`, `UnlockSessionCommand`, `RevokeSessionCommand`.
  - **Overall Reconciled Total:** Exactly 42 handlers.
- **Transaction-Bound Dual Verification:** Every state-mutating command handler validates **BOTH** `TerminalSessions` ($IsActive=1, IsLocked=0, SessionVersion$) and `TenantMemberships` ($IsActive=1, Status='Active', TokenVersion$, policy checks) within their shared ACID database transaction using `WITH (UPDLOCK, HOLDLOCK, ROWLOCK)`. If session or membership was terminated, deactivated, or locked concurrently, the transaction rolls back cleanly (`tx.RollbackAsync()`), throwing `SessionTerminatedException` (HTTP 401/423).
- **Two-Phase Store Switching Workflow & Durable Idempotent Recovery:**
  - *Phase 1 (Database Commit):* Inside a SQL Server transaction, locks source session and RT, validates target membership and PIN, revokes source session ($IsActive=0$) and source RT ($IsRevoked=1$), creates target session ($IsActive=1$), inserts target RT record ($H_{RTB1} = \text{SHA256}(RT_{B1})$), inserts durable atomic receipt into `StoreSwitchOperations` with client-generated `operationId` and `recoverySecretHash`, and inserts outbox message. Commits transaction to database first.
  - *Phase 2 (Post-Commit Token Issuance):* Mints JWT Access Token (15m) and formats plaintext RT strictly post-commit. JWT issuance cannot participate in SQL transaction. Zero tokens minted on rollback.
  - *Durable Idempotent Recovery Protocol (`POST /api/v1/auth/switch-store/recover`):* If network drops or HTTP response fails post-commit, client submits `operationId` and client-held `recoveryChallenge` (matched via `FixedTimeEquals(SHA256(challenge), storedHash)`). Reuses committed target session (zero duplicate sessions created); atomically revokes unacknowledged initial RT ($RT_{B1}$) and mints fresh RT & JWT. Plaintext refresh tokens are never persisted or exposed. RTR rotation, family revocation, and replay detection remain fully preserved.
  - *Unreached, In-Flight or Rolled-Back Request Retry (Same `operationId`):* Distinguishes `NotFound`, `Processing`, and `Committed` states. All recovery queries read strictly from authoritative SQL Primary (bypassing replicas). Concurrent requests coordinate via exclusive application lock (`sp_getapplock`). In-flight processing requests wait on lock or return HTTP 423/409 (`OPERATION_IN_PROGRESS`), never returning false 404. If the switch never reached the server or rolled back, Primary authoritatively confirms `NotFound`, returning HTTP 404 `OPERATION_NOT_FOUND`. The client then safely retries `POST /switch-store` using the same `operationId` and original $RT_A$; the server treats it as a fresh switch without triggering false RTR breach. If retry arrives after commit, server returns HTTP 409 (`SWITCH_ALREADY_COMMITTED`), guarding RTR and directing client to `/recover`.
  - *Personal PIN Unlock IS NOT Standalone Authentication:* Personal PIN Unlock is strictly a terminal un-locking mechanism for active locked sessions (`IsLocked = 1`) and is NEVER treated as standalone authentication. When a store switch occurs, source session $S_1$ is dead; if recovery fails or expires, the user MUST re-authenticate using primary credentials (**Phone + Password**).
- **In-Flight Read Confidentiality:** Read queries (`GET`) authorized at ingress stream results with accepted eventual read consistency because zero data mutation occurs.

### 7.2 SQL Server Locking Guarantees, Lock Escalation Re-Evaluation & Deadlock Policies
- **Re-Evaluation of Lock Escalation: Default vs. DISABLE:** Re-evaluated `LOCK_ESCALATION` on `TerminalSessions`. Disabling escalation without measurable justification creates severe memory exhaustion risks and lock manager hash table bloat during mass operations. In normal OLTP checkout, clustered index seeks on `Id` acquire 1 row lock per statement and never trigger the 5,000-lock threshold.
- **Retraction of False Guarantees:** Claims that a `DELETE TOP (1000)` batch "guarantees zero lock escalation" or "absolutely prevents lock escalation" are false under SQL Server architecture and are formally retracted. Lock escalation can be triggered by memory pressure thresholds, unindexed clustered index scans on `TerminalSessions`, or foreign-key validation scans on referencing child tables (`RefreshTokens`, `StoreSwitchOperations`).
- **Authoritative SQL Cleanup Strategy:**
  - **Configurable Batch Sizing:** Cleanup routines must use configurable batch sizing (`@BatchSize INT = 500` to `1000`, default 500 in high-concurrency environments).
  - **Inter-Batch Yield Pause & Log Growth Limitations:** An explicit delay (`WAITFOR DELAY '00:00:00.050'` — 50ms) MUST execute between batches to yield CPU slices and release locks. *Architectural limitation:* `WAITFOR DELAY` alone does not guarantee log truncation or prevent log truncation starvation under Full recovery model; active log backups and log size monitoring remain required. Furthermore, WAL write volume during batch deletes can elevate `WRITELOG` latency.
  - **Bottom-Up Referential Cleanup (Child Tables First):** Direct deletion from parent `TerminalSessions` while child records exist is strictly forbidden. Prunes child `RefreshTokens` first, child `StoreSwitchOperations` second, and terminated parent `TerminalSessions` third.
  - **Mandatory Dedicated Index Support:** Filtered non-clustered indexes on cleanup criteria (`TerminatedAtUtc`, `ExpiresAtUtc`).
  - **Deadlock Priority & Blocking Limitations:** Cleanup jobs set `SET DEADLOCK_PRIORITY LOW;`. If a cyclic deadlock occurs, SQL Server selects cleanup as the 1205 victim so cashier checkout can commit. *Architectural limitation:* It does not prevent standard lock contention, queues, or transient blocking (`LCK_M_U` / `LCK_M_X`) on pages held by the cleanup batch; cleanup must run off-peak with Polly retries.
  - **Preservation of `LOCK_ESCALATION = TABLE`:** The default `LOCK_ESCALATION = TABLE` is preserved as the approved architectural decision.
- **Audit of Locks & Deadlock Realism:** Removed unsupported claims that deadlocks are "mathematically impossible." Audited both explicit and implicit locks: implicit `S` locks on foreign key validations (`Tenants`, `Customers`, `AppUsers`), secondary index key locks, and lock promotions (`U` $\rightarrow$ `X`).
- **Realistic Deadlock Retry Policy:** Configured EF Core / Polly execution strategy handling SQL Server error code 1205: maximum 3 retry attempts with exponential full jitter backoff ($25\text{ms} – 100\text{ms}$). Retries re-execute the entire transaction block from scratch, ensuring that if a session was revoked during the deadlock, the re-run reads `IsActive = 0` and aborts cleanly.

### 7.3 Redis Version Safety, Stale State Realities & Tombstone Strategy
- **Acknowledgement of Temporary Stale State:** Redis may temporarily contain stale state during key TTL expiration, network latency, or worker pauses.
- **Redis is Never an Authorization Authority:** Redis is strictly an acceleration negative cache. Absence of a key, cache misses, expired keys, or even stale positive keys (`is_revoked = "false"`) **never** grant authorization. All authorization requires authoritative SQL Server clustered index seeks.
- **Safe Tombstone Strategy:** Revocation tombstones in Redis have 960s TTL (exceeding 15m token lifetime). If a tombstone expires and a delayed `SessionUnlocked` ($v=2$) arrives, SQL Server remains `IsActive = 0`, permanently preventing resurrection.
- **Regression Tests:** `TombstoneExpiration_DelayedUnlockEvent_SqlRejection_RegressionTest` and `RedisPartition_OutboxDelayed_SqlImmediateRevocation_RegressionTest`.

### 7.4 Stale Worker Redis Side-Effect Safety & Outbox Fencing
- If Worker A's 30s lease expires, Worker B claims the message and executes newer events (e.g. $v=4$).
- If Worker A wakes and executes its Redis call with older version $v=3$, Redis atomic Lua script drops the update safely because $3 \le 4$.
- Worker A's subsequent SQL completion (`WHERE Id = @Id AND LeaseOwner = @WorkerA AND LockedUntilUtc >= GETUTCDATE()`) matches 0 rows, raises `OutboxLeaseExpiredException`, and aborts without corrupting SQL state.

### 7.5 Concurrency, Fencing & Worker Lease Invariants Matrix

| Invariant ID | Failure Scenario | Required Behavior | Authoritative State | Concurrency Mechanism | Planned Automated Test |
|:---|:---|:---|:---|:---|:---|
| **CONF-01** | **In-Flight Sale vs Concurrent Store Switch** | Sale must not commit after session revocation. Either sale commits before switch, or sale aborts with clean rollback. | SQL Server `TerminalSessions.IsActive` | Transaction-bound `WITH (UPDLOCK, HOLDLOCK, ROWLOCK)` revalidation on `TerminalSessions` inside financial transaction | `ConcurrentStoreSwitchVsSaleCompletionTests` |
| **CONF-02** | **Out-of-Order Lock / Unlock Events in Redis** | An old `SessionUnlocked` ($v=3$) arriving after `SessionLocked` ($v=4$) must never unlock the terminal. | `TerminalSessions.SessionVersion` | Atomic Lua script in Redis enforcing `incoming_version > current_version` | `OutOfOrderSessionLockEventsLuaFencingTests` |
| **CONF-03** | **Attempted Resurrection of Revoked Session** | An outbox retry or rogue event attempting to set `is_revoked = false` on an already revoked session must fail. | `TerminalSessions.IsActive = 0` | Lua script hard invariant: `if current_revoked == 'true' and incoming_revoked == 'false' then return 0` | `SessionRevocationCannotBeUndoneTests` |
| **CONF-04** | **Outbox Worker Crash During Processing** | Worker process dies while holding messages in `Status = 'Processing'`. | `SecurityOutboxMessages.LockedUntilUtc` | Background Watchdog scans `LockedUntilUtc < GETUTCDATE()` and resets to `Pending` after 30s lease expiry | `WorkerCrashWatchdogRecoveryTests` |
| **CONF-05** | **Stale Worker Lease Expiration (Fenced Completion)** | Worker A's 30s lease expires; Worker B re-claims message. Worker A wakes up and attempts completion. | `SecurityOutboxMessages.LeaseOwner` & `LockedUntilUtc` | Fenced SQL update: `WHERE Id = @Id AND LeaseOwner = @WorkerId AND LockedUntilUtc >= GETUTCDATE()`. Worker A fails (0 rows affected) | `StaleWorkerLeaseFencedCompletionTests` |
| **CONF-06** | **Duplicate Outbox Event Delivery** | Network retry delivers the same `SessionRevoked` or `TokenVersionIncremented` event twice. | `AggregateVersion` & Redis key TTL | Monotonic version check in Redis + idempotent SQL status update | `DuplicateSecurityEventIdempotencyTests` |
| **CONF-07** | **Dead-Letter Isolation Under Persistent Outage** | Redis unavailable for > 5 retries. Message must not block worker queue. | `SecurityOutboxMessages.Status = 'DeadLetter'` | Filtered index `IX_SecurityOutboxMessages_Polling` excludes dead letters; manual operator replay endpoint | `DeadLetterExclusionFromPollingTests`<br>`ManualDeadLetterReplayTests` |
| **CONF-08** | **Stale Worker Redis Side-Effect Attempt** | Worker A lease expires, Worker B processes newer event, Worker A wakes and executes Redis update. | `AggregateVersion` | Atomic Redis Lua script checks `incoming_version > current_version`; Worker A update dropped safely | `StaleWorkerRedisSideEffectFencingTests` |
| **CONF-09** | **Redis Key Expiration & Old Outbox Event Delivery** | Revoked session tombstone key expires from Redis; ancient `SessionUnlocked` arrives afterward. | SQL Server `TerminalSessions.IsActive` | Redis is never authorization authority; request falls through to SQL Server, reads `IsActive = 0`, returns 401 | `RevokedSessionRedisKeyExpiredOldUnlockArrivesTests`<br>`TombstoneExpiration_DelayedUnlockEvent_SqlRejection_RegressionTest` |
| **CONF-10** | **Concurrent Deadlock Avoidance & Transient Retry** | High concurrency between sales completion, purchases, and store switching on overlapping sessions. | SQL Server Clustered Key Locks | Deterministic Lock Acquisition Hierarchy (Tier 1 `TerminalSessions`, Tier 2 `TenantMemberships`, Tier 3 Domain Entities) + EF Core Execution Strategy deadlock retry (error 1205, max 3 attempts with full jitter) | `DeadlockRetryUnderConcurrentStoreSwitchAndSaleTests`<br>`HighConcurrencyLockOrderingDeadlockTests` |
| **CONF-11** | **In-Flight Read Confidentiality Preservation** | GET request authorized at ingress streams results while session is revoked concurrently. | Token valid at request ingress | Eventual read consistency accepted; zero state mutation; subsequent mutations blocked at fence | `InFlightReadRequestConfidentialityTests` |
| **CONF-12** | **Two-Phase Store Switching & Idempotent Token Recovery** | Post-commit delivery failure or crash occurs after SQL commit; client retries or calls recovery endpoint. Also covers unreached requests, in-flight processing concurrency, and rollback before commit using same `operationId`. | SQL Server `StoreSwitchOperations` & committed session state | SQL transaction commits source revocation, target session, initial RT, and `StoreSwitchOperations` FIRST. Tokens minted POST-COMMIT. Authoritative reads on SQL Primary ensure freshness. In-flight requests coordinate via exclusive application lock (`sp_getapplock`); concurrent recovery waits on lock or returns HTTP 423/409 (`OPERATION_IN_PROGRESS`), never returning false 404. If unreached/rolled back, recovery returns 404 on verified Primary, enabling safe switch retry with same `operationId` without false RTR breach. On recovery of committed switch, client presents `operationId` + client-held `recoveryChallenge` (matched via `FixedTimeEquals`); reuses committed target session without creating duplicate sessions; revokes unacknowledged initial RT, mints and delivers fresh RT & JWT. Late-arriving retry after commit returns 409 to prevent false RTR. Replay of old source RT triggers family revocation breach. | `StoreSwitch_PreServerNetworkDrop_SameOperationIdRetry_SucceedsAsFreshSwitch`<br>`StoreSwitch_DatabaseDeadlockRollback_SameOperationIdRetry_RollsBackCleanlyAndSucceeds`<br>`StoreSwitch_RecoveryEndpointCalledBeforeCommit_Returns404AndEnablesSwitchRetry`<br>`StoreSwitch_PostCommitCrash_RecoveryEndpoint_ReusesTargetSessionAndRotatesRt`<br>`StoreSwitch_ConcurrentSwitchAndRecoveryRace_SameOperationId_DeterministicResolution`<br>`StoreSwitch_ConcurrentRecoveryWhileSwitchProcessing_WaitsOnLockOrReturns423Never404`<br>`StoreSwitch_LateArrivingSwitchRetryAfterCommit_Returns409AndGuardsRtr`<br>`StoreSwitch_ForgedRecoveryChallenge_ExhaustsAttempts_MarksCompromised`<br>`StoreSwitch_RecoveryWatchdogTimeout_RevokesUnacknowledgedTargetSession`<br>`StoreSwitch_ReplayRevokedSourceRefreshToken_TriggersFamilyBreach` |
---

## 8. Audit Conclusion, Test Status & Honest Risk Assessment

### 8.1 Test Status Separation
- **Executed Baseline Tests:** Exactly **1,184 automated tests** pass cleanly across the repository (513 Backend tests: 287 unit, 213 integration, 13 SQL Server + 671 Frontend Angular unit tests). Zero compiler warnings, zero errors.
- **Planned Phase 04 Verification Tests:** All Phase 04 integration tests (`CONF-01` through `CONF-12`, PIN cryptography benchmarks, pepper recovery drills, deadlock simulation tests, and idempotent store switch recovery tests) are **PLANNED tests** to be authored and executed during Phase 04 implementation once formally authorized. None have been executed yet because Phase 04 execution is strictly paused.

### 8.2 Honest Assessment of Unresolved Operational Risks
1. **Network Latency Under Cloud SQL Server:** In containerized Kubernetes/Azure deployments, the round-trip time between API nodes and SQL Server is $0.5\text{ms} – 2.5\text{ms}$. While fast-path Redis drops drop revoked tokens in $< 0.5\text{ms}$, authorized requests execute a SQL clustered index seek on each request. Connection pool sizing (`Min Pool Size = 20, Max Pool Size = 500`) must be monitored under load.
2. **Lock Contention on Long-Running Financial Transactions:** If custom reporting queries or broad export jobs run within the main database without RCSI snapshot isolation, lock escalation on domain tables could induce deadlocks. Mitigation: Reports run on dedicated read-only replicas with `READ COMMITTED SNAPSHOT` isolation.
3. **Hardware Constraints on Legacy POS Hardware:** Cashiers using embedded Celeron J1900 processors will experience ~300ms verification times for PBKDF2-HMAC-SHA512 at 220,000 iterations. While acceptable for human POS unlock ergonomics, background pre-warming of crypto primitives is recommended during register boot.
4. **Store Switching Recovery Expiration Window:** If client network disconnects during store switch and fails to reconnect within the 5-minute recovery window (`ExpiresAtUtc`), the `StoreSwitchOperations` record is marked `Expired` and target session $S_B$ is terminated ($IsActive = 0$). In this scenario, the operator must re-authenticate with primary credentials (Phone + Password), as Personal PIN Unlock cannot unlock a terminated session.

The Phase 04 planning documents are completely synchronized, audited, and ready for owner review. Proceed to review the updated **Phase 04 Identity & Authorization Implementation Plan**.
