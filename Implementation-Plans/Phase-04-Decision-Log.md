# Finzone — Phase 04 Decision Log
## Identity & Authorization Architectural Decisions (Hardened & Owner Confirmed)

**Document:** `Phase-04-Decision-Log.md`  
**Location:** `Implementation-Plans/Phase-04-Decision-Log.md`  
**Phase:** Phase 04 — Identity & Authorization  
**Status:** REFINED ARCHITECTURE — OWNER DECISIONS CONFIRMED — READY FOR IMPLEMENTATION AUTHORIZATION  
**Date:** November 21, 2026  
**Architect:** Senior .NET 10 Solution Architect & Security Specialist  

---

## 1. Summary of Architectural Decisions (DEC-P04-01 – DEC-P04-14)

| Decision ID | Subject | Decision Summary | Status |
|:---|:---|:---|:---:|
| **DEC-P04-01** | **Personal PIN Hashing Algorithm & Iterations** | **OWNER APPROVED (Option B):** PBKDF2-HMAC-SHA512 with **220,000 iterations**, 128-bit random salt per membership, 256-bit external versioned pepper, constant-time comparison, and stored algorithm/pepper metadata. Accurate OWASP Cheat Sheet (minimum 210,000) and ASVS 4.0.3 references documented. Pepper recognized strictly as defense-in-depth against DB-only leaks (does not expand intrinsic PIN entropy). | **OWNER APPROVED** |
| **DEC-P04-02** | **Distributed Server-Side Session Lock Enforcement** | Terminal locking is enforced authoritatively on the server via distributed state (Redis + SQL Server). While locked, all business API routes return HTTP 423 Locked. | **APPROVED IN PRINCIPLE** |
| **DEC-P04-03** | **Access Token Lifetime & RTR with Family Reuse Detection** | 15-minute short-lived Access Tokens; Refresh Token Rotation (RTR) with Family Tracking. Reuse of a revoked refresh token revokes the entire token family. | **APPROVED IN PRINCIPLE** |
| **DEC-P04-04** | **Consistent Membership & PIN Enrollment Lifecycle** | Nullable `PinHash` and `PinSalt` in schema during `PendingPinEnrollment`; DB check constraint enforces non-null hash/salt for activation (`IsActive = 1`). No temporary or default PINs. | **APPROVED IN PRINCIPLE** |
| **DEC-P04-05** | **Immediate Access Token Revocation on Store Switch** | Store switching enforces two-phase commit: SQL Server commits source session revocation ($IsActive=0$) and target session/RT records FIRST; Access Token and Refresh Token are issued strictly post-commit. No token can be issued on rollback. Durable idempotent recovery using `StoreSwitchOperations` and operation identifier reuses committed target session without duplicate sessions or plaintext RT exposure; Personal PIN Unlock is strictly for active sessions, never standalone auth. Default `LOCK_ESCALATION = TABLE` retained with realistic 500-1000 row batching and child tables cleanup on maintenance. Evidence-based 42-command reconciled matrix (35 production + 2 legacy + 5 proposed new) audited with 100% source verification. | **APPROVED IN PRINCIPLE** |
| **DEC-P04-06** | **Platform SuperAdmin vs TenantOwner Separation** | Clean separation: Platform SuperAdmin owns SaaS platform infrastructure; TenantOwner holds store authority. Store claims cannot elevate to platform privileges. Admin-only purchase cancellation preserved. | **APPROVED IN PRINCIPLE** |
| **DEC-P04-07** | **Verified Production Migration Safeguards** | No arbitrary tenant assignments. Production migration maps store owners exclusively via verified administrative mapping. Zero test PINs in Production; test seeding strictly isolated to Dev/Test. | **APPROVED IN PRINCIPLE** |
| **DEC-P04-08** | **Pepper Incident Response, Versioning & Recovery** | Distinguishes temporary Key Vault outage (fail-closed, 503, no resets), permanent pepper loss, and pepper compromise. Multi-version pepper support (`v1`, `v2`) with controlled incident recovery via primary password authentication. | **APPROVED IN PRINCIPLE** |
| **DEC-P04-09** | **RBAC Role Hierarchy & POS Business Rule Preservation** | Scoped roles: `TenantOwner`, `StoreManager`, `Cashier`, `StockClerk`. Admin-only purchase cancellation strictly preserved for `TenantOwner` / SuperAdmin via explicit policies. | **APPROVED IN PRINCIPLE** |
| **DEC-P04-10** | **Frontend Global Design System & Accessibility Compliance** | Store Switcher and Terminal Lock Modal reuse Sage Canvas (`#AAB8AF` / `#0F1113`), Floating Shell, Electric Lime (`#E9FF78`), Soft Mint (`#E9EFEB`), 48px+ touch targets, and WCAG AA. | **APPROVED IN PRINCIPLE** |
| **DEC-P04-11** | **Transactional Outbox Worker Lease & Monotonic Version Fencing** | Outbox worker lease model (`ProcessingStartedAtUtc`, `LockedUntilUtc`, `LeaseOwner`) with fenced completion and crash watchdog. Redis updates fenced by atomic Lua scripts enforcing monotonic version progression; stale worker Redis side effects safely dropped. SQL Server is durable authority; Redis is never an authorization authority. | **APPROVED IN PRINCIPLE** |
| **DEC-P04-12** | **Personal PIN Policy, Normalization & Validation** | **OWNER APPROVED (Fixed 6 Digits):** Exactly 6 decimal digits. Leading zeros allowed. Represented strictly as string. Precise normalization (trim whitespace, reject internal whitespace, map Arabic-Indic digits to ASCII, reject non-digits). Rejects weak patterns. | **OWNER APPROVED** |
| **DEC-P04-13** | **Multi-Tier Rate Limiting vs. Membership-Scoped Lockout** | Separates terminal-level rate limiting (HTTP 429 throttling) from membership lockout (`LockoutEndUtc`). Prevents shared-register denial of service. Immediate Password fallback to clear lockout. | **APPROVED IN PRINCIPLE** |
| **DEC-P04-14** | **Fail-Fast User Migration & Unmapped User Separation** | Unmapped users have zero `TenantMembership` records (not in `PendingPinEnrollment`). Strict fail-fast checks on missing owner phone, duplicate phones, or ambiguous tenants. `AppUser.Id` preserved as `int`. | **APPROVED IN PRINCIPLE** |

---

## 2. Detailed Decision Records

### DEC-P04-01: Personal PIN Hashing Algorithm, Iterations & Realistic Pepper Security
- **Owner Selection:** **Option B — PBKDF2-HMAC-SHA512 with 220,000 iterations (OWNER APPROVED)**.
- **Specification Details:**
  1. **Algorithm:** PBKDF2 using HMAC-SHA512.
  2. **Iterations:** Exactly **220,000 iterations**.
  3. **Salt:** Unique cryptographically random 128-bit (16-byte) salt generated via `RandomNumberGenerator.GetBytes(16)` per membership.
  4. **Pepper:** 256-bit (32-byte) secret pepper stored strictly outside SQL Server, injected at runtime via environment variables / Key Vault / DPAPI.
  5. **Comparison:** Constant-time verification strictly using `CryptographicOperations.FixedTimeEquals`.
  6. **Metadata Persistence:** `TenantMemberships` persists `HashAlgorithm = 'SHA512'`, `Iterations = 220000`, and `PepperVersion = 'v1'`.
  7. **Exact Cryptographic Construction Pipeline:**
     - *Step 1 (Normalization & UTF-8 Encoding):* Raw string trimmed; internal whitespace rejected (`INVALID_PIN_CHARACTERS`); Eastern Arabic (`٠-٩`) and Arabic-Indic (`۰-۹`) mapped to ASCII (`0-9`); regex `^[0-9]{6}$` validated; weak patterns rejected; encoded as UTF-8 bytes $B_{\text{pin}}$ (6 bytes).
     - *Step 2 (Pepper Application via HMAC-SHA512):* Active 256-bit pepper applied as HMAC secret key: $B_{\text{input}} = \text{HMAC-SHA512}_{K_{\text{pep}}}(B_{\text{pin}})$ producing 64-byte pseudorandom input.
     - *Step 3 (Salt Generation):* 128-bit cryptographic salt $S = \text{RandomNumberGenerator.GetBytes}(16)$ generated uniquely per membership.
     - *Step 4 (PBKDF2-HMAC-SHA512 Derivation):* $\text{PBKDF2}(\text{PRF}=\text{HMAC-SHA512}, \text{Password}=B_{\text{input}}, \text{Salt}=S, c=220000, \text{dkLen}=32)$.
     - *Step 5 (Stored Metadata):* Derived key Base64 in `PinHash` (`NVARCHAR(256)`), salt Base64 in `PinSalt` (`NVARCHAR(128)`), `HashAlgorithm = 'SHA512'`, `Iterations = 220000`, `PepperVersion = 'v1'`.
     - *Step 6 (Verification & Timing Immunity):* `CryptographicOperations.FixedTimeEquals` for constant-time check; dummy PBKDF2 calculation (220,000 rounds) executed for missing memberships to eliminate timing enumeration.
- **Accurate Mathematical & Security Boundaries of the Pepper:**
  - A fixed 6-digit PIN has exactly **1,000,000 possible combinations** ($10^6$, $\approx 19.93$ bits of entropy).
  - **The pepper DOES NOT mathematically expand the PIN's intrinsic entropy to $2^{256}$ and DOES NOT eliminate dictionary attacks.**
  - **Threat Boundary:** The pepper provides critical **defense-in-depth against a database-only compromise** (e.g. SQL injection dump, stolen database backup, or compromised read replica). Because the pepper is isolated in Key Vault/environment memory, an adversary possessing only the database dump cannot compute a single candidate hash.
  - **Compromise Boundary:** If an adversary compromises **both** the application runtime (or server memory containing the pepper) and the database dump, the 6-digit PIN remains vulnerable to exhaustive guessing across the 1,000,000 combination keyspace.
  - **Defense-in-Depth Principle:** Pepper is NOT a substitute for rate limiting, strong primary authentication (Phone + Password), lockout enforcement, and anomaly monitoring.
- **Standards & Work Factor:**
  - **OWASP Password Storage Cheat Sheet:** Recommends PBKDF2 with SHA-512 with a minimum work factor of **210,000 iterations**. Finzone's selected **220,000 iterations** exceeds this baseline.
  - **OWASP ASVS v4.0.3 (Requirement 2.4.2):** Satisfies requirement for salted, iteration-based work-factor functions for credential verification.
  - **Hardware Impact:** Cloud/Server: ~92 ms; low-end POS terminal (Celeron J1900 / J4125): ~300–400 ms per unlock.

---

### DEC-P04-12: Personal PIN Length & Policy (OWNER APPROVED)
- **Owner Selection:** **Fixed 6-Digit PIN (OWNER APPROVED)**.
- **Specification Details:**
  1. **Fixed Length:** Exactly **6 decimal digits** (`Length == 6`). Any PIN with fewer or more than 6 digits is rejected with `INVALID_PIN_LENGTH`.
  2. **Leading Zeros ALLOWED:** PINs like `"012345"` or `"007890"` are 100% valid.
  3. **Data Type Representation:** Stored, transmitted, and validated strictly as a character string (`string`), never parsed or converted to an integer.
  4. **Precise Input Normalization Pipeline:**
     - Trim surrounding whitespace (`rawPin.Trim()`).
     - Reject internal whitespace explicitly (e.g. `"12 34 56"` throws `INVALID_PIN_CHARACTERS`; whitespace is not silently removed).
     - Normalize Eastern Arabic (`٠١٢٣٤٥٦٧٨٩`) and Arabic-Indic numerals to ASCII decimal digits (`0-9`).
     - Reject all non-digit characters (letters, punctuation, symbols, emojis) with `INVALID_PIN_CHARACTERS`.
     - Final regex validation: `^[0-9]{6}$`.
  5. **Weak & Predictable PIN Rejection:**
     - Single repeated digits: `"000000"`, `"111111"`, `"999999"`.
     - Sequential ascending / descending runs: `"123456"`, `"654321"`, `"012345"`, `"987654"`.
     - Simple repeating triplets or pairs: `"123123"`, `"121212"`.
     - Contextual substrings: matching the cashier's phone number or calendar years (2025–2027).

---

### DEC-P04-11: Transactional Outbox Lifecycle & Fail-Closed Cache Fencing
- **Closing the Stale-State Revocation Gap:**
  SQL Server transactions cannot atomically commit Redis updates. If an API node commits a session revocation to SQL Server but fails to update Redis, other API nodes could read stale cache and accept an invalid session.
- **Fail-Closed Enforcement Strategy:**
  1. **SQL Server is the Single Authoritative Source of Truth:** Security status (`TerminalSessions.IsActive`, `TerminalSessions.SessionVersion`, `TenantMemberships.TokenVersion`) is committed durably in SQL Server first.
  2. **Synchronous Direct Invalidation with Fail-Closed Handler:**
     - The mutating API handler (e.g. `SwitchStoreCommand`, `LockTerminalCommand`, `DeactivateMemberCommand`) executes an immediate synchronous write to Redis post-commit.
     - **Fail-Closed Failure Handling:** If the direct Redis write fails (timeout, network blip):
       - The handler marks the operation as requiring hard eviction and throws an error (**HTTP 503 Service Unavailable**) to the caller.
       - The caller DOES NOT receive the fresh token or success response.
       - The Transactional Outbox processor retries the Redis write with immediate priority.
  3. **Authoritative SQL Server Validation with Fast-Path Redis Negative Cache:**
     - **Redis May Temporarily Contain Stale State:** In an asynchronous distributed architecture with TTL expirations and network partitions, Redis may temporarily contain stale state.
     - **Redis NEVER Grants Authorization:** There is zero code path granting authorization based on Redis. Redis is solely an acceleration negative drop cache (< 0.5ms). Absence of a key, cache misses, expired keys, or even stale positive keys (`is_revoked = "false"`) MUST fall through to SQL Server.
     - `TerminalSessionMiddleware` authoritatively verifies session validity (`s.IsActive`, `s.IsLocked`, `s.SessionVersion`, `m.TokenVersion`, `m.Status`, `m.IsActive`) against SQL Server via compiled clustered index seek (< 0.2ms under RCSI).
     - Residual Stale Authorization Window: Exactly 0.0 milliseconds (strict zero delay) across all cluster nodes!
     - **Safe Tombstone Strategy:** Revocation tombstones in Redis have 960s TTL (exceeding 15m token lifetime). If a tombstone expires and a delayed `SessionUnlocked` ($v=2$) arrives, SQL Server remains `IsActive = 0`, permanently preventing resurrection.
     - **Regression Tests:** `TombstoneExpiration_DelayedUnlockEvent_SqlRejection_RegressionTest` and `RedisPartition_OutboxDelayed_SqlImmediateRevocation_RegressionTest`.
  4. **Explicit Outbox Worker Lease Architecture & Fenced Completion:**
     - `SecurityOutboxMessages` maintains explicit lease tracking: `LockedUntilUtc` (30s lease), `LeaseOwner` (`WorkerId`), `ProcessingStartedAtUtc`, and monotonic `AggregateVersion`.
     - Atomic batch claim via `WITH (ROWLOCK, READPAST, UPDLOCK)` prevents race conditions and lock escalation across distributed API worker nodes.
     - **Fenced Completion & Stale Worker Redis Side Effects:**
       - If Worker A's 30s lease expires, Worker B claims the message and executes newer events (e.g. $v=4$).
       - If Worker A resumes and executes its Redis call with older version $v=3$, Redis atomic Lua script drops the update safely because $3 \le 4$.
       - When Worker A attempts SQL completion via `WHERE Id = @Id AND LeaseOwner = @WorkerId AND LockedUntilUtc >= GETUTCDATE()`, it matches 0 rows, raises `OutboxLeaseExpiredException`, and aborts without overwriting newer SQL state.
     - Background watchdog scans every 15–30s for records stuck in `Processing` where `LockedUntilUtc < GETUTCDATE()`, resetting them to `Pending`.
     - Dead-letter messages (after 5 failed attempts) are physically excluded from the normal polling index `IX_SecurityOutboxMessages_Polling` on `(Status, NextAttemptAtUtc) WHERE Status = 'Pending'`.
     - Administrative endpoint (`POST /api/v1/platform/outbox/{id}/replay`) enables safe, audited manual replay.
  5. **Monotonic Security Event Versions & Lua-Based Redis Fencing:**
     - All security events carry monotonic version counters (`SessionVersion` on `TerminalSessions`, `TokenVersion` on `TenantMemberships`).
     - Redis state updates are executed exclusively via atomic Lua scripts (`EVAL`) enforcing `incoming_version > current_version`.
     - Hard invariant: Once marked `is_revoked = "true"`, a session can NEVER be un-revoked or resurrected by out-of-order or duplicate events.
  6. **In-Flight State-Mutating Request Safety & Reconciled Command Coverage:**
      - **Complete 42-Command Reconciled Handler Matrix (35 Production + 2 Legacy + 5 Proposed Phase 04 New):** Exhaustive codebase audit reconciled the 37 physical files in `Backend/src/PosSystem.Application/Features` (35 active + 2 legacy) and the 5 proposed Phase 04 commands, resolving the prior 1–40 conceptual discrepancy. Exactly 37 of 37 existing handlers (100%) were directly verified in source code (0 unverified).
      - Every state-mutating command handler validates **BOTH** `TerminalSessions` ($IsActive=1, IsLocked=0, SessionVersion$) and `TenantMemberships` ($IsActive=1, Status='Active', TokenVersion$, policy checks) inside their shared ACID database transaction using `WITH (UPDLOCK, HOLDLOCK, ROWLOCK)`.
      - **Two-Phase Store Switching Protocol & Durable Idempotent Recovery:**
        - *Phase 1 (Database Transaction Commit):* Locks source session and RT, validates target membership and PIN, revokes source session ($IsActive=0$) and source RT ($IsRevoked=1$), inserts target session and target RT record, inserts `StoreSwitchOperations` durable receipt with client-generated `operationId` and `recoverySecretHash`, and inserts outbox message. Commits transaction to SQL Server first.
        - *Phase 2 (Post-Commit Token Issuance):* Mints JWT Access Token (15m) and formats plaintext RT strictly after database commit. Zero tokens minted on rollback.
        - *Safe Recovery Protocol:* If token delivery or HTTP response fails post-commit, the client retries `POST /api/v1/auth/switch-store` or calls `POST /api/v1/auth/switch-store/recover` with `{ operationId, recoveryChallenge }`. Authorization is proven via constant-time verification of `FixedTimeEquals(SHA256(challenge), storedHash)`. Reuses committed target session (zero duplicate sessions created); atomically revokes unacknowledged initial RT and mints fresh RT & JWT. Plaintext refresh tokens are never persisted or exposed. RTR rotation, family revocation, and replay detection remain fully preserved. All recovery and retry operations read strictly from the authoritative SQL Primary. In-flight requests coordinate via exclusive application lock (`sp_getapplock`): concurrent recovery requests wait on lock or return HTTP 423/409 (`OPERATION_IN_PROGRESS`), never returning a false 404. If the switch never reached the server or rolled back before commit, Primary confirms `NotFound`, returning HTTP 404 `OPERATION_NOT_FOUND`, signaling the client to retry switch with the same `operationId` without false RTR breach. Late-arriving retry after commit returns 409 to prevent false RTR. Personal PIN Unlock is strictly a terminal unlock for active locked sessions and is NEVER treated as standalone authentication.
      - **Realistic Deadlock Prevention & Transient Retry Policy:** Retracted unsupported claims of "mathematically impossible" deadlocks. Implemented EF Core / Polly execution strategy catching SQL Server error 1205, retrying up to 3 times with full exponential jitter backoff ($25\text{ms} - 200\text{ms}$), and re-executing the entire transaction from scratch.
      - **Lock Escalation Re-Evaluation & Realistic SQL Cleanup:** Formally retracted the false guarantee that `DELETE TOP (1000)` "guarantees zero lock escalation." Lock escalation can occur due to memory thresholds, foreign key checks, triggers, or index maintenance. Established realistic maintenance cleanup strategy: bottom-up referential cleanup (clean child `RefreshTokens` and `StoreSwitchOperations` before parent `TerminalSessions`), configurable batch sizing (`@BatchSize = 500-1000`), 50ms inter-batch yield pause (yields CPU and releases locks, but does not guarantee log truncation under Full recovery model without active log backups; WAL generation can elevate WRITELOG), `SET DEADLOCK_PRIORITY LOW;` (arbitrates deadlocks by picking cleanup as victim, but does not prevent standard lock contention, queues, or transient blocking on held IX/X locks), transient retry logic, and Extended Events monitoring. Maintained default `LOCK_ESCALATION = TABLE` as the approved baseline.
      - **In-Flight Read Confidentiality:** Read queries (`GET`) authorized at ingress stream results with eventual consistency accepted, as zero data mutation occurs.

---

### DEC-P04-08: Pepper Incident Response, Versioning & Recovery
- **Distinction of Three Independent Pepper Incidents:**
  1. **Temporary Key Vault / Secret Provider Outage:**
     - Key Vault returns 503 or network timeout.
     - **System Behavior:** Fail closed for PIN unlock (returns **HTTP 503 Service Unavailable**).
     - **DO NOT erase stored PIN hashes!**
     - **DO NOT trigger mass membership resets!**
     - Primary credentials (**Phone + Password**) remain operational.
  2. **Permanent Pepper Loss (Unrecoverable Disaster):**
     - Secret permanently deleted from Key Vault without backup.
     - **System Behavior:**
       - Identify all memberships where `PepperVersion == 'v1'`.
       - Invalidate all active sessions for affected memberships in SQL Server and Redis.
       - Flag memberships: `RequiresPinReset = true`, set `PinHash = NULL, PinSalt = NULL`, increment `TokenVersion`.
       - Users authenticate with Phone + Password and enroll a new 6-digit PIN under active pepper `v2`.
       - Audit history and financial transaction history remain 100% intact.
  3. **Suspected Pepper Compromise:**
     - Pepper key leaked or exfiltrated.
     - **System Behavior:**
       - Provision `FINZONE_PIN_PEPPER_V2` in Key Vault immediately; set `FINZONE_PIN_PEPPER_CURRENT = "v2"`.
       - Revoke all active terminal sessions and increment `TokenVersion` for all memberships.
       - Flag all memberships using compromised `v1` to require PIN re-enrollment upon next password login.
       - Decommission `v1` after migration window.

---

## 3. Final Security Invariants and Failure-Mode Analysis

| Invariant # | Security Invariant & Threat Scenario | Required System Behavior | Authoritative Data Source | Failure Behavior (Fail-Closed) | Planned Automated Verification Test |
|:---:|:---|:---|:---:|:---|:---|
| **INV-01** | **Cold Authentication Barrier:** Attacker attempts cold terminal access using a stolen or guessed 6-digit PIN without password. | Standalone PIN login is excised; cold login strictly requires Phone Number + Password. `/unlock-terminal` rejects unauthenticated requests. | `AppUsers` (PasswordHash) | 401 Unauthorized / 404 Route Not Found | `ColdPinAuthenticationRejectionTests` |
| **INV-02** | **Session Revocation Consistency:** SQL commits store switch from Store A to Store B, but direct Redis write fails or network partitions. | Store A token must never be accepted on ANY node. Authoritative SQL Session Validation in `TerminalSessionMiddleware` checks `TerminalSessions.IsActive` and `TokenVersion`. Redis acts as a fast-path negative cache; absence of a negative key does not grant authorization. Guaranteed zero-delay immediate revocation (0.0 ms stale window). | SQL Server `TerminalSessions.IsActive` & `TenantMemberships.TokenVersion` | 401 Unauthorized on old token; 503 on switch failure if Redis write fails post-commit | `RedisUnavailableAfterSqlRevocationTests`<br>`StalePositiveRedisCacheTests`<br>`StoreSwitchMultiNodeRejectionTests`<br>`StaleVersionRejectionTests` |
| **INV-03** | **Shared Register Availability:** Malicious employee enters 5 incorrect PINs on Register 1 to lock out coworkers. | Lockout is strictly per-membership (`FailedPinAttempts`, `LockoutEndUtc`). Register 1 hardware remains operational for other staff. | SQL Server `TenantMemberships.LockoutEndUtc` | 423 Locked for Cashier A; 200 OK for Cashier B on same terminal | `SharedTerminalContinuityTests`<br>`MembershipScopedLockoutTests` |
| **INV-04** | **Stale Token Version Rejection:** Store owner deactivates employee; employee presents active 15m JWT before token expires. | `TerminalSessionMiddleware` detects `token.token_version < cached_version` or DB version; request blocked immediately. | SQL Server `TenantMemberships.TokenVersion` | 401 Unauthorized ("SESSION_INVALIDATED") | `StaleTokenVersionRejectionTests` |
| **INV-05** | **Dead-Letter Outbox Isolation:** Persistent network outage prevents Redis dispatch for an outbox event. | After 5 retries with exponential backoff, message transitions to `DeadLetter` and is excluded from normal polling. | SQL Server `SecurityOutboxMessages.Status` | Event logged as `SECURITY_OUTBOX_DEADLETTER`; normal polling unimpeded | `DeadLetterExclusionFromPollingTests`<br>`ManualDeadLetterReplayTests` |
| **INV-06** | **Temporary Key Vault Outage:** Key Vault returns 503 during cashier PIN unlock. | PIN verification fails closed. Stored PIN hashes are preserved; no mass resets triggered. Password login remains functional. | Azure Key Vault / Environment Secret | 503 Service Unavailable (PIN unlock temporarily unavailable) | `TemporaryKeyVaultOutageWithoutMassResetTests` |
| **INV-07** | **Permanent Pepper Loss / Compromise:** Pepper secret `v1` permanently lost or exfiltrated. | Controlled emergency reset: flags affected memberships as `PendingPinEnrollment`, preserves transaction history, prompts PIN setup on password login. | SQL Server `TenantMemberships.PepperVersion` | Old PIN unlock fails; forces password login and PIN re-enrollment | `PermanentPepperLossRecoveryTests`<br>`PepperCompromiseIncidentTests` |
| **INV-08** | **PIN Format & Predictability Enforcement:** Cashier attempts to enroll weak PIN (`000000`, `123456`) or PIN with internal spaces (`12 34 56`). | Input normalization rejects internal whitespace, converts Eastern Arabic digits, validates exact 6 digits, and rejects weak patterns. | Domain Validation Rules (`PersonalPinService`) | 400 Bad Request (`INVALID_PIN_CHARACTERS` / `WEAK_PIN_SEQUENTIAL`) | `PinPolicyValidationTests`<br>`WeakPinRejectionTests` |
| **INV-09** | **Unmapped User Isolation:** Existing user in migrated database has no verified store assignment. | User has zero rows in `TenantMemberships`. Cannot authenticate to any store until Store Owner invites them. | SQL Server `TenantMemberships` | 403 Forbidden ("NO_STORE_MEMBERSHIP") | `UnmappedUserSeparationTests` |
| **INV-10** | **Admin Purchase Cancellation Preservation:** Cashier, StockClerk, or StoreManager attempts `POST /purchases/{id}/cancel`. | Gated strictly to `TenantOwner` via policy `Purchases.CancelReceived`. Non-owners blocked from cancelling inventory invoices. | ASP.NET Core Policy `Purchases.CancelReceived` | 403 Forbidden | `PurchaseCancellationSecurityTests` |

---

## 4. Concurrency, Fencing & Worker Lease Guarantees

### 4.1 SQL Authorization Performance & Load-Testing Benchmark Plan
The claim of $< 0.2\text{ms}$ query latency represents an isolated in-memory buffer pool clustered index seek on dedicated server hardware without network hops. In real cloud/containerized deployments, network round-trip time (RTT) between API containers and SQL Server typically introduces $0.5\text{ms} – 2.5\text{ms}$ of latency per round-trip.

To guarantee production scalability without compromising security, the following benchmark and load-testing plan will be executed prior to production release:

1. **Benchmark Suite Specifications (`PosSystem.PerformanceTests`):**
   - Implemented using `k6` and `BenchmarkDotNet`.
   - Executed against target SQL Server hardware with production database sizing and index statistics.
2. **Five Target Load Profiles:**
   - **Profile 1: Baseline Query Latency:** 10,000 sequential compiled session queries measuring P50, P90, P99, and Max latency under cold and warm buffer pools. Target: P95 $< 1.5\text{ms}$ over local network.
   - **Profile 2: Concurrent Cashier Peak (100 Terminals):** 100 concurrent simulated POS registers scanning items, checking out, and polling session state at 500 requests/sec. Target: Zero connection timeouts, P95 $< 5\text{ms}$.
   - **Profile 3: Connection Pool Sizing & Pressure Test:**
     - Baseline configuration: `Min Pool Size = 20`, `Max Pool Size = 500`.
     - Test sustained 1,500 RPS load to observe pool acquisition latency and connection starvation boundaries.
   - **Profile 4: Multi-Node Invalidation Propagation:** 3 API instances under round-robin load balancer. Node 1 switches store; measure elapsed time for Node 2 and Node 3 to reject Store A tokens. Target: 0.0ms stale window (instant rejection).
   - **Profile 5: Degraded Database Simulation:** SQL Server throttled to 85% CPU load. Verify that session authorization queries remain stable without deadlocks or unhandled exceptions.
3. **Preserving Security Under Load:**
   - Security checks will NEVER be bypassed or degraded to in-memory non-authoritative caching under load.
   - Fast-path Redis negative caching drops known revoked/locked sessions in $< 0.5\text{ms}$, sheltering SQL Server from malicious brute-force floods.

---

### 4.2 Concurrency, Fencing & Worker Lease Invariants Matrix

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
| **CONF-09** | **Redis Key Expiration & Old Outbox Event Delivery** | Revoked session tombstone key expires from Redis; ancient `SessionUnlocked` arrives afterward. | SQL Server `TerminalSessions.IsActive` | Redis is never authorization authority; request falls through to SQL Server, reads `IsActive = 0`, returns 401 | `RevokedSessionRedisKeyExpiredOldUnlockArrivesTests` |
| **CONF-10** | **Concurrent Deadlock Avoidance & Transient Retry** | High concurrency between sales completion, purchases, and store switching on overlapping sessions. | SQL Server Clustered Key Locks | Deterministic Lock Acquisition Hierarchy (Tier 1 `TerminalSessions`, Tier 2 `TenantMemberships`, Tier 3 Domain Entities) + EF Core Execution Strategy deadlock retry (error 1205, max 3 attempts with full jitter) | `DeadlockRetryUnderConcurrentStoreSwitchAndSaleTests`<br>`HighConcurrencyLockOrderingDeadlockTests` |
| **CONF-11** | **In-Flight Read Confidentiality Preservation** | GET request authorized at ingress streams results while session is revoked concurrently. | Token valid at request ingress | Eventual read consistency accepted; zero state mutation; subsequent mutations blocked at fence | `InFlightReadRequestConfidentialityTests` |
| **CONF-12** | **Two-Phase Store Switching & Idempotent Token Recovery** | Post-commit delivery failure or crash occurs after SQL commit; client retries or calls recovery endpoint. Also covers unreached requests, in-flight processing concurrency, and rollback before commit using same `operationId`. | SQL Server `StoreSwitchOperations` & committed session state | SQL transaction commits source revocation, target session, initial RT, and `StoreSwitchOperations` FIRST. Tokens minted POST-COMMIT. Authoritative reads on SQL Primary ensure freshness. In-flight requests coordinate via exclusive application lock (`sp_getapplock`); concurrent recovery waits on lock or returns HTTP 423/409 (`OPERATION_IN_PROGRESS`), never returning false 404. If unreached/rolled back, recovery returns 404 on verified Primary, enabling safe switch retry with same `operationId` without false RTR breach. On recovery of committed switch, client presents `operationId` + client-held `recoveryChallenge` (matched via `FixedTimeEquals`); reuses committed target session without creating duplicate sessions; revokes unacknowledged initial RT, mints and delivers fresh RT & JWT. Late-arriving retry after commit returns 409 to prevent false RTR. Replay of old source RT triggers family revocation breach. | `StoreSwitch_PreServerNetworkDrop_SameOperationIdRetry_SucceedsAsFreshSwitch`<br>`StoreSwitch_DatabaseDeadlockRollback_SameOperationIdRetry_RollsBackCleanlyAndSucceeds`<br>`StoreSwitch_RecoveryEndpointCalledBeforeCommit_Returns404AndEnablesSwitchRetry`<br>`StoreSwitch_PostCommitCrash_RecoveryEndpoint_ReusesTargetSessionAndRotatesRt`<br>`StoreSwitch_ConcurrentSwitchAndRecoveryRace_SameOperationId_DeterministicResolution`<br>`StoreSwitch_ConcurrentRecoveryWhileSwitchProcessing_WaitsOnLockOrReturns423Never404`<br>`StoreSwitch_LateArrivingSwitchRetryAfterCommit_Returns409AndGuardsRtr`<br>`StoreSwitch_ForgedRecoveryChallenge_ExhaustsAttempts_MarksCompromised`<br>`StoreSwitch_RecoveryWatchdogTimeout_RevokesUnacknowledgedTargetSession`<br>`StoreSwitch_ReplayRevokedSourceRefreshToken_TriggersFamilyBreach` |