# Phase 04 — Identity & Authorization Implementation Plan
## Refined Multi-Tenant Architecture, Distributed Session Security, and Execution Specifications

**Document:** `Phase-04-Identity-Authorization-Implementation-Plan.md`  
**Location:** `Implementation-Plans/Phase-04-Identity-Authorization-Implementation-Plan.md`  
**Phase Sequence:** Phase 04 of 16  
**Status:** REFINED ARCHITECTURE PLAN — OWNER DECISIONS CONFIRMED — READY FOR IMPLEMENTATION AUTHORIZATION  
**Prerequisites:** Phase 03 Database Migration & Tenant Isolation Approved & Closed  
**Approved Architecture Decisions:** ADR-001 (Modular Monolith), ADR-002 (Multi-Tenancy Partitioning), ADR-003 (Commercial Independence), ADR-004 (POS Preservation), ADR-005 (Mandatory Individual Personal PIN Policy; Excision of AllowPinUnlock), DEC-P04-01 through DEC-P04-14  

---

> ### MANDATORY GLOBAL FRONTEND DESIGN STANDARD (Enforced for all Frontend Work)
> All frontend development, modal creation, component authoring, and styling modifications in this phase MUST strictly adhere to:
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Design-Tokens.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Component-Catalog.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Layout-and-Navigation.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Responsive-and-Accessibility.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Future-Phase-Integration.md`
>
> All UI work must reuse the global Finzone visual identity:
> 1. **Outer Sage Canvas** (`#AAB8AF` Light / `#0F1113` Dark).
> 2. **Floating Application Container** (`#F3F5F3` Light / `#1C1F23` Dark, radius 28px).
> 3. **Floating Collapsible Sidebar** (`#17191C`, collapsed by default on desktop, 60–64px width, tooltips on hover).
> 4. **Electric Lime Accent** (`#E9FF78`) for primary calls-to-action and active navigation indicators.
> 5. **Soft Mint Surfaces** (`#E9EFEB`) and pure white card surfaces (`#FFFFFF`).
> 6. **Rounded Pill Standard** (`rounded-full`) for buttons and horizontal filter tabs.
> 7. **Minimal Outline Vector Icons** (`@lucide/angular`) with 44px minimum touch targets.
> 8. **Western Arabic Numerals** (`0-9`) for all financial amounts, quantities, and barcodes.
>
> Do not introduce conflicting component libraries, independent sidebar/shell implementations, or rogue hex colors.

---

## 1. Phase Overview

### 1.1 Objective
Transition Finzone from a single-store user model to an enterprise-grade multi-tenant identity, distributed session, and authorization architecture. A single human user (`AppUser`) can hold independent memberships (`TenantMembership`) across multiple stores with distinct roles, granular permissions, and a **mandatory individual personal PIN**.

Key capabilities delivered:
1. **Primary Phone Number + Password Authentication:** Cold authentication strictly requires credentials; standalone PIN login is excised (ADR-005).
2. **Owner-Approved Personal PIN Engine (DEC-P04-01 - OWNER APPROVED):** PBKDF2-HMAC-SHA512 with **220,000 iterations**, 128-bit random salt, and 256-bit external versioned pepper. OWASP Cheat Sheet baseline (210,000) and ASVS v4.0.3 requirements documented. Pepper provides defense-in-depth against DB-only leaks while isolated; intrinsic PIN entropy ($10^6$ combinations) is explicitly documented and guarded by rate limiting.
3. **Owner-Approved Fixed 6-Digit PIN Policy (DEC-P04-12 - OWNER APPROVED):** Exactly 6 decimal digits. Stored strictly as string (leading zeros allowed). Normalization pipeline trims whitespace, rejects internal whitespace, converts Eastern Arabic and Arabic-Indic numerals (`٠-٩`) to ASCII (`0-9`), and rejects non-digits and weak/predictable patterns.
4. **Consistent Membership & PIN Lifecycle:** Nullable `PinHash`/`PinSalt` during `PendingPinEnrollment` status (`IsActive = 0`), guarded by database check constraint `CK_TenantMemberships_Pin_Active` requiring non-null credentials before activation.
5. **Authoritative SQL Validation & Outbox Worker Lease Architecture (DEC-P04-11):** Authoritative SQL validation in `TerminalSessionMiddleware` eliminates the stale positive cache window (0.0 ms window); Redis acts as a fast-path negative cache and is never an authorization authority. Expired Redis keys or cache misses fall through to SQL Server. Transactional Outbox (`SecurityOutboxMessages`) implements an explicit worker lease model (`ProcessingStartedAtUtc`, `LockedUntilUtc`, `LeaseOwner`) with fenced completion, crash watchdog, and Lua-based atomic Redis version fencing ensuring stale worker Redis updates are safely discarded.
6. **Immediate Revocation & Complete Mutation Fencing Inventory (DEC-P04-05):** Switching stores immediately terminates old `TerminalSessions` in SQL Server and Redis. All 12 state-mutating operation groups (sales, drafts, payments, returns, refunds, purchases, inventory, customer balances, membership changes, PIN operations, permissions, and store switching) execute transaction-bound session fencing via `WITH (UPDLOCK, HOLDLOCK, ROWLOCK)` on `TerminalSessions` inside their ACID transaction, immediately rolling back if the session is revoked or locked concurrently, preserving POS financial atomicity. A strict deterministic lock hierarchy (Tier 1 `TerminalSessions`, Tier 2 `TenantMemberships`, Tier 3 Domain Entities) eliminates deadlocks. In-flight read query confidentiality is preserved.
7. **Rate Limiting vs. Lockout Separation (DEC-P04-13):** Terminal rate limiting (HTTP 429) throttles requests without locking hardware; lockout is strictly per-membership, preventing register denial-of-service sabotage against coworkers.
8. **Fail-Fast User Migration & Unmapped User Separation (DEC-P04-14):** Unmapped users have zero `TenantMembership` rows (not enrolled pending memberships). Migration fails fast on missing owner phone, duplicate phones, or ambiguous tenants; `AppUser.Id` preserved as `int`.
9. **Platform SuperAdmin vs. TenantOwner Separation:** Complete line-by-line audit for all 14 legacy `Roles.Admin` occurrences, guaranteeing preservation of Admin-only purchase cancellation for `TenantOwner`.

### 1.2 Baseline Verification Status
- **Backend Tests:** 513 automated tests passing cleanly (100% pass rate: 287 unit, 213 integration, 13 SQL Server).
- **Backend Release Build:** 0 compiler warnings, 0 compiler errors.
- **Frontend Tests:** 671 unit tests passing cleanly (100% pass rate).
- **Frontend Build:** Generates successfully with clean chunk optimization.
- **Tenancy Baseline:** All 16 Category A business entities are partitioned by composite keys and composite foreign keys under `TenantId`.

---

## 2. Technical Architecture & Distributed Session Workflows

### 2.1 Multi-Node Distributed Session & Transactional Outbox Architecture

```mermaid
graph TD
    subgraph Clients["POS Client Applications"]
        POS1["POS Terminal 1 (Browser)"]
        POS2["POS Terminal 2 (Desktop)"]
    end

    subgraph LoadBalancer["Load Balancer"]
        LB["Round-Robin / IP-Hash LB"]
    end

    subgraph ApiCluster[".NET 10 API Cluster (Stateless Instances)"]
        API1["API Instance 1<br/>TerminalSessionMiddleware"]
        API2["API Instance 2<br/>TerminalSessionMiddleware"]
        API3["API Instance 3<br/>TerminalSessionMiddleware"]
    end

    subgraph StateTier["Authoritative Distributed State Tier"]
        Redis[("Redis Distributed Cache<br/>session:{id}:locked<br/>session:{id}:revoked<br/>membership:{id}:token_version")]
        SqlServer[("Microsoft SQL Server<br/>TerminalSessions Table<br/>TenantMemberships Table<br/>SecurityOutboxMessages Table")]
    end

    POS1 --> LB
    POS2 --> LB
    LB --> API1
    LB --> API2
    LB --> API3

    API1 <--> Redis
    API2 <--> Redis
    API3 <--> Redis

    API1 --> SqlServer
    API2 --> SqlServer
    API3 --> SqlServer
    SqlServer -. "Outbox Worker Guarantee" .-> Redis
```

### 2.2 Complete Terminal Session & Lock Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Cashier as Cashier / Operator
    participant UI as Angular Frontend
    participant Middleware as TerminalSessionMiddleware
    participant AuthCtrl as AuthController
    participant Identity as Identity & PIN Service
    participant Outbox as SQL Outbox & DB
    participant Redis as Redis Cache

    Note over Cashier,Redis: 1. Primary Cold Authentication (Phone + Password)
    Cashier->>UI: Enter Phone Number & Password
    UI->>AuthCtrl: POST /api/v1/auth/login { phoneNumber, password }
    AuthCtrl->>Identity: AuthenticateCredentialsAsync(phone, password)
    Identity->>Outbox: Query AppUser & Active TenantMemberships
    Outbox-->>Identity: User authenticated, Memberships: [Store A (Cashier), Store B (Manager)]
    Identity->>Outbox: INSERT TerminalSession (S1), INSERT RefreshToken (RT1)
    Identity->>Redis: SET session:S1:locked = false, SET session:S1:info = {UserId, TenantId}
    Identity-->>AuthCtrl: Issue JWT (exp: 15m, tenant_id: A, session_id: S1) + RT1
    AuthCtrl-->>UI: 200 OK (JWT, activeStore: A, availableStores, RT1)
    UI->>UI: Store JWT in memory & open POS Register

    Note over Cashier,Redis: 2. Terminal Locking (10m Inactivity or Manual Ctrl+L)
    UI->>UI: Inactivity timer fires -> Open Terminal Lock Modal
    UI->>AuthCtrl: POST /api/v1/auth/lock-terminal (Session JWT)
    AuthCtrl->>Outbox: UPDATE TerminalSessions SET IsLocked = 1, INSERT SecurityOutbox (SessionLocked)
    Note over AuthCtrl,Redis: Synchronous Write Before HTTP Return
    AuthCtrl->>Redis: SET session:S1:locked = true (TTL: 960s)
    AuthCtrl-->>UI: 200 OK (Marked Locked on Server)

    Note over Cashier,Redis: 3. Server-Side Enforcement (Bypass Attempt Blocked)
    Cashier->>Middleware: POST /api/v1/pos/checkout { ... } (JWT: session_id = S1)
    Middleware->>Redis: GET session:S1:locked
    Redis-->>Middleware: TRUE
    Middleware-->>Cashier: 423 Locked ("TERMINAL_LOCKED: PIN unlock required")

    Note over Cashier,Redis: 4. Terminal Unlock via Personal PIN (ADR-005)
    Cashier->>UI: Enter 6-Digit Personal PIN
    UI->>AuthCtrl: POST /api/v1/auth/unlock-terminal { pin } (Session JWT)
    AuthCtrl->>Identity: VerifyMembershipPinAsync(membershipId, pin)
    alt Valid Personal PIN
        Identity->>Outbox: Reset FailedPinAttempts = 0, UPDATE TerminalSessions SET IsLocked = 0, INSERT Outbox (SessionUnlocked)
        Identity->>Redis: SET session:S1:locked = false
        AuthCtrl-->>UI: 200 OK -> Close Modal & Resume POS Checkout
    else Invalid PIN (Attempts < 5)
        Identity->>Outbox: Increment FailedPinAttempts for this Membership
        AuthCtrl-->>UI: 400 Bad Request { attemptsRemaining: 5 - N }
        UI->>UI: Shake animation & announce remaining attempts
    else 5th Failed Attempt
        Identity->>Outbox: Set LockoutEndUtc = UtcNow + 15 mins for this Membership, INSERT Outbox
        AuthCtrl-->>UI: 423 Locked { lockoutSeconds: 900 }
        UI->>UI: Display 15-minute countdown timer & offer Password fallback
    end
```

### 2.3 Immediate Access Token Revocation & Two-Phase Store Switching

```mermaid
sequenceDiagram
    autonumber
    actor Operator as Multi-Store Operator
    participant UI as Angular Frontend
    participant Middleware as TerminalSessionMiddleware
    participant AuthCtrl as AuthController
    participant Outbox as SQL Outbox & DB
    participant Redis as Redis Cache

    Operator->>UI: Click Store Switcher -> Select "Store B"
    Note over UI: Generate operationId (UUIDv4) & recoveryChallenge (256-bit secret)<br/>Store in sessionStorage, compute recoverySecretHash = SHA256(challenge)
    UI->>AuthCtrl: POST /api/v1/auth/switch-store { operationId, targetTenantId: "Store-B", refreshToken: RT-A, recoverySecretHash } (Bearer JWT Store-A)
    AuthCtrl->>Outbox: Verify active membership exists for User in Store B
    Outbox-->>AuthCtrl: Membership found (Role: StoreManager, Status: 'Active')

    Note over AuthCtrl,Outbox: SQL Transaction Phase 1 (Authoritative Commit)
    AuthCtrl->>Outbox: UPDATE TerminalSessions SET IsActive = 0, TerminatedAtUtc = UtcNow, TerminationReason = 'StoreSwitched' WHERE Id = S1
    AuthCtrl->>Outbox: UPDATE RefreshTokens SET IsRevoked = 1, RevokedAtUtc = UtcNow WHERE TerminalSessionId = S1
    AuthCtrl->>Outbox: INSERT TerminalSession (S2, Store-B, IsActive = 1, SessionVersion = 1)
    AuthCtrl->>Outbox: INSERT RefreshToken (RT-B1 Record, TokenHash = SHA256(RT-B1))
    AuthCtrl->>Outbox: INSERT StoreSwitchOperations (operationId, S1, S2, Store-B, recoverySecretHash, Status = 'Committed')
    AuthCtrl->>Outbox: INSERT SecurityOutboxMessages (SessionRevoked, S1)
    AuthCtrl->>Outbox: COMMIT TRANSACTION

    Note over AuthCtrl,Redis: Phase 2: Post-Commit Token Issuance & Synchronous Write
    AuthCtrl->>AuthCtrl: Mint JWT Access Token (Store B, 15m lifetime)
    AuthCtrl->>AuthCtrl: Format Plaintext RT-B1 (from ephemeral Phase 1 secret)
    AuthCtrl->>Redis: SET session:S1:revoked = true (TTL: 960s)
    AuthCtrl-->>UI: 200 OK (New JWT for Store B, New RT-B1, activeStore: Store-B)
    Note over UI: Clear operationId & recoveryChallenge from sessionStorage

    Note over Operator,Middleware: Stale Store A Token Replay Blocked Immediately on Any Node (Zero Stale Window)
    Operator->>Middleware: POST /api/v1/pos/checkout (Bearer JWT Store-A, Session S1)
    alt Fast-Path Negative Cache Hit in Redis
        Middleware->>Redis: GET session:S1:revoked
        Redis-->>Middleware: TRUE
        Middleware-->>Operator: 401 Unauthorized ("SESSION_TERMINATED: Store context has changed.")
    else Redis Unreachable OR Direct Write Failed on Node A (Authoritative SQL Validation)
        Middleware->>Outbox: Query SQL: SELECT IsActive FROM TerminalSessions WHERE Id = S1
        Outbox-->>Middleware: IsActive = 0 (Committed in SQL Server during SwitchStore)
        Middleware-->>Operator: 401 Unauthorized ("SESSION_TERMINATED: Store context has changed.")
    end
```

#### Durable Idempotent Store Switching Recovery Protocol:
To resolve the edge case where SQL Server commits Phase 1 (source session revoked, target session & initial RT record created, operation receipt persisted), but token delivery is interrupted or the HTTP response is lost over the network:

1. **Client-Side Operation Initialization & Ephemeral Secret:**
   - Prior to calling `POST /api/v1/auth/switch-store`, the Angular client generates:
     - `operationId = crypto.randomUUID()` (UUIDv4 durable identifier).
     - `recoveryChallenge = base64(crypto.getRandomValues(new Uint8Array(32)))` (256-bit client-held high-entropy secret).
     - `recoverySecretHash = SHA256(recoveryChallenge)`.
   - The client persists `{ operationId, targetTenantId, recoveryChallenge, createdAt }` in browser `sessionStorage`.
   - The switch request transmits: `{ operationId, targetTenantId, refreshToken: RT_A, recoverySecretHash }`.

2. **Durable Atomic Receipt in SQL Server (`StoreSwitchOperations`):**
   - Inside the Phase 1 database transaction, SQL Server durably persists:
     - `OperationId` (PK, `UNIQUEIDENTIFIER`).
     - `UserId`, `SourceSessionId` ($S_1$), `TargetSessionId` ($S_2$), `TargetTenantId`.
     - `RecoverySecretHash` (`NVARCHAR(64)` — the plaintext `recoveryChallenge` is NEVER transmitted to or stored in SQL Server).
     - `Status = 'Committed'`, `AttemptCount = 0`.
     - `CreatedAtUtc = GETUTCDATE()`, `ExpiresAtUtc = DATEADD(MINUTE, 5, GETUTCDATE())`.
   - Phase 1 commits atomically.

3. **Confidentiality & Zero Plaintext Refresh Token Exposure Invariant:**
   - Plaintext refresh tokens are **NEVER** stored in database storage, logs, cache, or operation receipts (only cryptographic SHA-256 hashes are persisted).
   - The initial plaintext $RT_{B1}$ existed only in ephemeral RAM during the initial switch request.
   - If the network drops or response fails, $RT_{B1}$ is unacknowledged and can never be retrieved from the server.

4. **Safe Idempotent Recovery Protocol (`POST /api/v1/auth/switch-store/recover`):**
   - On network failure, connection drop, or HTTP 5xx, the client detects the pending operation in `sessionStorage` and immediately calls:
     `POST /api/v1/auth/switch-store/recover` with payload `{ operationId, recoveryChallenge }`.
   - **No Active Session Bearer Token Required:** Because source session $S_1$ is already committed as terminated ($IsActive = 0$), requiring an active session token would guarantee an HTTP 401 failure. Instead, identity and operation authorization are proven strictly by constant-time verification:
     $$\text{CryptographicOperations.FixedTimeEquals}(\text{SHA256}(recoveryChallenge), operation.RecoverySecretHash)$$
   - **Prevention of Duplicate Target Sessions:**
     - The recovery handler queries `StoreSwitchOperations` where `OperationId = @operationId AND Status = 'Committed' AND ExpiresAtUtc > GETUTCDATE()`.
     - It reuses the exact committed `TargetSessionId` ($S_2$). Zero duplicate sessions are created.
   - **Refresh Token Rotation & Invalidation of Unacknowledged Tokens:**
     - Inside an ACID SQL transaction, the recovery handler atomically marks the unacknowledged initial target refresh token record ($RT_{B1}$) as revoked:
       `UPDATE RefreshTokens SET IsRevoked = 1, RevokedReason = 'ReplacedByRecovery', RevokedAtUtc = GETUTCDATE() WHERE TerminalSessionId = @TargetSessionId AND IsRevoked = 0;`
     - It mints a fresh target refresh token $RT_{B2}$ (64 secure random bytes), stores `TokenHash = SHA256(RT_{B2})`, and binds it to $S_2$.
     - Updates `StoreSwitchOperations` to `Status = 'Completed', CompletedAtUtc = GETUTCDATE()`.
   - **Post-Commit Delivery:**
     - Mints a fresh JWT Access Token for committed target session $S_2$.
     - Returns HTTP 200 OK with `{ accessToken: JWT_B, refreshToken: RT_{B2}_plaintext, activeStore: StoreB }`.
     - Client updates session memory and clears the pending operation from `sessionStorage`.

4.1 **Safe Retry Protocol & Concurrency Coordination (Same `operationId`):**
   - **Explicit Lifecycle States of `StoreSwitchOperations`:**
     - `NotFound`: Exactly 0 rows exist in `StoreSwitchOperations` for `operationId` on the **authoritative SQL primary**, and no active in-flight lock exists.
     - `Processing`: The switch request has reached the server and is actively executing inside the SQL primary transaction (or holding the exclusive lock `StoreSwitch_{operationId}`).
     - `Committed`: Phase 1 database transaction has completed durable commit. Source session $S_1$ is terminated (`IsActive = 0`), $RT_A$ is revoked, target session $S_2$ is active (`IsActive = 1`), and initial $RT_{B1}$ record is stored.
     - `Completed`: Tokens delivered or rotated via recovery.
     - `Expired`: 5-minute recovery window elapsed; target session $S_2$ terminated by watchdog.
     - `Compromised`: 3 invalid challenge attempts; target session $S_2$ terminated and breach alerted.
   - **Authoritative SQL Primary Read Requirement:**
     - All store switch recovery and retry requests (`POST /switch-store/recover` and retry `POST /switch-store`) **MUST execute strictly against the authoritative SQL Server Primary (Write database instance)**. Querying read replicas is strictly prohibited to eliminate replication lag anomalies.
   - **Atomic Coordination Between In-Flight Switch & Concurrent Recovery/Retry:**
     - Handlers acquire an exclusive transaction-scoped application lock on the Primary:
       `EXEC sp_getapplock @Resource = 'StoreSwitch_' + @OperationId, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 5000;`
     - If a client timeout occurs and the client issues `POST /switch-store/recover` while the switch is still `Processing`:
       - The recovery handler blocks and waits up to 5 seconds for the switch transaction to commit or roll back.
       - If the switch **commits**, recovery acquires the lock, sees `Status = 'Committed'`, and safely rotates tokens.
       - If the switch **rolls back**, recovery acquires the lock, sees **`NotFound`** on the Primary, and returns **HTTP 404 `OPERATION_NOT_FOUND`**.
       - If the lock wait **times out** while processing continues, recovery returns **HTTP 423 Locked / HTTP 409 Conflict (`OPERATION_IN_PROGRESS`)** with `Retry-After: 1`.
       - **CRITICAL GUARANTEE:** An in-progress operation **NEVER returns HTTP 404**. HTTP 404 is strictly reserved for authoritatively verified `NotFound`, preventing unsafe retries.
   - **Safe Retry Execution Under Authoritative `NotFound`:**
     - When `/recover` returns 404, the client deterministically knows Phase 1 never committed and safely retries `POST /switch-store` with the same `operationId` and original $RT_A$.
     - Server sees no prior record, executing a clean switch. Because $RT_A$ was never revoked, **no false Refresh Token Reuse (RTR) breach is triggered**.
   - **Idempotency Guard Against Late-Arriving Races:**
     - If the client retries `POST /switch-store` with the same `operationId` after Phase 1 already committed, the server detects existing `StoreSwitchOperations(operationId)` with `Status = 'Committed'`.
     - Instead of interpreting $RT_A$ as an attacker replay, it returns **HTTP 409 Conflict (`SWITCH_ALREADY_COMMITTED_USE_RECOVERY`)**, directing the client to `/recover` and preventing false token family revocation.

5. **Security Invariants & Failure-Mode Analysis:**
   - **Revoked Source Sessions Permanent:** $S_1$ remains $IsActive = 0$; it can never be reactivated.
   - **Personal PIN Unlock IS NOT Standalone Authentication:** Personal PIN Unlock is strictly a terminal un-locking mechanism for an existing active session that has entered a locked state (`IsLocked = 1`). It is **NEVER** treated as standalone authentication and cannot unlock or resurrect a revoked session. When a store switch occurs, $S_1$ is dead; if recovery fails or expires, the user MUST re-authenticate using primary credentials (**Phone + Password**).
   - **Refresh Token Replay Protection Guaranteed:** If an adversary attempts to replay old $RT_A$, SQL Server already has $RT_A.IsRevoked == 1$. RTR family reuse detection triggers immediately, invalidates the entire token family, increments `TokenVersion`, and alerts `AUTH_TOKEN_REUSE_BREACH`.
   - **Operation Expiration (5 Minutes):** If recovery is not attempted within 5 minutes, the operation expires. A background watchdog marks it `Status = 'Expired'` and terminates target session $S_2$ ($IsActive = 0$). The client clears `sessionStorage` and redirects to cold login (Phone + Password).
   - **Attacker Interception Defense:** An attacker with `operationId` cannot forge `recoveryChallenge` ($2^{256}$ keyspace). Three failed challenge attempts transition the operation to `Status = 'Compromised'`, immediately terminate target session $S_2$, and alert `AUTH_STORE_SWITCH_BREACH`.

---

## 3. Database Schema & Invariant Specifications

```sql
-- 1. TenantMemberships: User membership in store with nullable PIN during enrollment
CREATE TABLE TenantMemberships (
    Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    TenantId UNIQUEIDENTIFIER NOT NULL,
    UserId INT NOT NULL,
    Role NVARCHAR(50) NOT NULL,
    Status NVARCHAR(50) NOT NULL DEFAULT 'PendingPinEnrollment', -- PendingPinEnrollment, Active, Suspended, Deactivated
    PinHash NVARCHAR(256) NULL,                                  -- Nullable during pending enrollment
    PinSalt NVARCHAR(128) NULL,                                  -- Nullable during pending enrollment
    HashAlgorithm NVARCHAR(20) NOT NULL DEFAULT 'SHA512',        -- Algorithm metadata (DEC-P04-01)
    Iterations INT NOT NULL DEFAULT 220000,                      -- Iteration metadata (DEC-P04-01)
    PepperVersion NVARCHAR(10) NOT NULL DEFAULT 'v1',            -- Pepper rotation tracking
    FailedPinAttempts INT NOT NULL DEFAULT 0,
    LockoutEndUtc DATETIME2 NULL,
    IsActive BIT NOT NULL DEFAULT 0,                             -- False until PIN enrolled
    TokenVersion INT NOT NULL DEFAULT 1,                         -- Incremented on permission/role/PIN changes
    CreatedAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    LastModifiedAtUtc DATETIME2 NULL,
    CONSTRAINT FK_TenantMemberships_Tenants FOREIGN KEY (TenantId) REFERENCES Tenants(Id) ON DELETE CASCADE,
    CONSTRAINT FK_TenantMemberships_AppUsers FOREIGN KEY (UserId) REFERENCES AppUsers(Id) ON DELETE CASCADE,
    CONSTRAINT UQ_TenantMemberships_TenantId_UserId UNIQUE (TenantId, UserId),
    -- MANDATORY INVARIANT: Active membership MUST have non-null PIN credentials
    CONSTRAINT CK_TenantMemberships_Pin_Active CHECK (
        (Status = 'PendingPinEnrollment' AND IsActive = 0) OR
        (Status = 'Active' AND IsActive = 1 AND PinHash IS NOT NULL AND PinSalt IS NOT NULL) OR
        (Status IN ('Suspended', 'Deactivated') AND IsActive = 0)
    )
);
CREATE INDEX IX_TenantMemberships_TenantId ON TenantMemberships(TenantId);
CREATE INDEX IX_TenantMemberships_UserId ON TenantMemberships(UserId);
CREATE INDEX IX_TenantMemberships_Status ON TenantMemberships(Status);

-- 2. TenantMembershipPermissions: Store-scoped granular permissions per membership
CREATE TABLE TenantMembershipPermissions (
    Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    TenantMembershipId UNIQUEIDENTIFIER NOT NULL,
    PermissionKey NVARCHAR(100) NOT NULL,
    AssignedAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    AssignedByUserId INT NULL,
    CONSTRAINT FK_TenantMembershipPermissions_Membership FOREIGN KEY (TenantMembershipId) REFERENCES TenantMemberships(Id) ON DELETE CASCADE,
    CONSTRAINT FK_TenantMembershipPermissions_AppUser FOREIGN KEY (AssignedByUserId) REFERENCES AppUsers(Id) ON DELETE SET NULL,
    CONSTRAINT UQ_TenantMembershipPermissions_Membership_Permission UNIQUE (TenantMembershipId, PermissionKey)
);
CREATE INDEX IX_TenantMembershipPermissions_MembershipId ON TenantMembershipPermissions(TenantMembershipId);

-- 3. TerminalSessions: Authoritative server-side terminal session state
CREATE TABLE TerminalSessions (
    Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    UserId INT NOT NULL,
    TenantId UNIQUEIDENTIFIER NOT NULL,
    TenantMembershipId UNIQUEIDENTIFIER NOT NULL,
    TerminalId NVARCHAR(100) NOT NULL DEFAULT 'DEFAULT_REGISTER',
    SessionVersion INT NOT NULL DEFAULT 1,                       -- Monotonic version counter for fencing
    IsLocked BIT NOT NULL DEFAULT 0,
    IsActive BIT NOT NULL DEFAULT 1,
    LockedAtUtc DATETIME2 NULL,
    TerminatedAtUtc DATETIME2 NULL,
    TerminationReason NVARCHAR(100) NULL,                        -- Logout, StoreSwitched, CompromiseRevoked, Expired
    CreatedAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    LastActivityAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    FamilyId UNIQUEIDENTIFIER NOT NULL,
    CONSTRAINT FK_TerminalSessions_AppUsers FOREIGN KEY (UserId) REFERENCES AppUsers(Id) ON DELETE CASCADE,
    CONSTRAINT FK_TerminalSessions_Tenants FOREIGN KEY (TenantId) REFERENCES Tenants(Id) ON DELETE CASCADE,
    CONSTRAINT FK_TerminalSessions_Memberships FOREIGN KEY (TenantMembershipId) REFERENCES TenantMemberships(Id) ON DELETE NO ACTION
);
CREATE INDEX IX_TerminalSessions_UserId_TenantId ON TerminalSessions(UserId, TenantId);
CREATE INDEX IX_TerminalSessions_IsActive ON TerminalSessions(IsActive);
-- Lock Escalation Architecture: Retain default LOCK_ESCALATION = TABLE.
-- Point-lookup queries on Id acquire 1 row lock per statement and never trigger 5,000-lock threshold.
-- Realistic maintenance cleanup: All session purging executes bottom-up (child tables first) in configurable batches (@BatchSize = 500-1000) with a 50ms inter-batch yield delay, SET DEADLOCK_PRIORITY LOW, and dedicated filtered indexes.

-- 4. RefreshTokens: Token rotation with family compromise tracking
CREATE TABLE RefreshTokens (
    Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    FamilyId UNIQUEIDENTIFIER NOT NULL,
    UserId INT NOT NULL,
    TenantId UNIQUEIDENTIFIER NOT NULL,
    TerminalSessionId UNIQUEIDENTIFIER NOT NULL,
    Token NVARCHAR(256) NOT NULL UNIQUE,
    ExpiresUtc DATETIME2 NOT NULL,
    IsRevoked BIT NOT NULL DEFAULT 0,
    ReplacedByToken NVARCHAR(256) NULL,
    CreatedAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    RevokedAtUtc DATETIME2 NULL,
    RevokedReason NVARCHAR(100) NULL,
    CONSTRAINT FK_RefreshTokens_AppUsers FOREIGN KEY (UserId) REFERENCES AppUsers(Id) ON DELETE CASCADE,
    CONSTRAINT FK_RefreshTokens_Tenants FOREIGN KEY (TenantId) REFERENCES Tenants(Id) ON DELETE CASCADE,
    CONSTRAINT FK_RefreshTokens_TerminalSessions FOREIGN KEY (TerminalSessionId) REFERENCES TerminalSessions(Id) ON DELETE CASCADE
);
CREATE INDEX IX_RefreshTokens_FamilyId ON RefreshTokens(FamilyId);
CREATE INDEX IX_RefreshTokens_Token ON RefreshTokens(Token);
CREATE NONCLUSTERED INDEX IX_RefreshTokens_Cleanup ON RefreshTokens(ExpiresUtc);

-- 5. StoreSwitchOperations: Durable atomic receipts for idempotent store switching recovery
CREATE TABLE StoreSwitchOperations (
    OperationId UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
    UserId INT NOT NULL,
    SourceSessionId UNIQUEIDENTIFIER NOT NULL,
    TargetSessionId UNIQUEIDENTIFIER NOT NULL,
    TargetTenantId UNIQUEIDENTIFIER NOT NULL,
    RecoverySecretHash NVARCHAR(64) NOT NULL, -- SHA-256 of client-held recovery challenge (plaintext secret never stored)
    Status NVARCHAR(20) NOT NULL DEFAULT 'Committed', -- Committed, Completed, Expired, Compromised
    AttemptCount INT NOT NULL DEFAULT 0,
    CreatedAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    ExpiresAtUtc DATETIME2 NOT NULL DEFAULT DATEADD(MINUTE, 5, GETUTCDATE()),
    CompletedAtUtc DATETIME2 NULL,
    CONSTRAINT FK_StoreSwitchOperations_AppUsers FOREIGN KEY (UserId) REFERENCES AppUsers(Id) ON DELETE CASCADE,
    CONSTRAINT FK_StoreSwitchOperations_SourceSession FOREIGN KEY (SourceSessionId) REFERENCES TerminalSessions(Id) ON DELETE NO ACTION,
    CONSTRAINT FK_StoreSwitchOperations_TargetSession FOREIGN KEY (TargetSessionId) REFERENCES TerminalSessions(Id) ON DELETE NO ACTION,
    CONSTRAINT FK_StoreSwitchOperations_TargetTenant FOREIGN KEY (TargetTenantId) REFERENCES Tenants(Id) ON DELETE CASCADE
);
CREATE INDEX IX_StoreSwitchOperations_ExpiresAtUtc ON StoreSwitchOperations(ExpiresAtUtc);
CREATE NONCLUSTERED INDEX IX_StoreSwitchOperations_Cleanup ON StoreSwitchOperations(ExpiresAtUtc) WHERE Status IN ('Completed', 'Expired', 'Compromised');

-- 6. SecurityOutboxMessages: Guaranteed consistency for distributed security events
CREATE TABLE SecurityOutboxMessages (
    Id BIGINT IDENTITY(1,1) PRIMARY KEY,
    EventId UNIQUEIDENTIFIER NOT NULL DEFAULT NEWSEQUENTIALID(),
    EventType NVARCHAR(100) NOT NULL, -- SessionLocked, SessionUnlocked, SessionRevoked, StoreSwitched, MembershipDeactivated, TokenVersionIncremented, PinReset
    AggregateType NVARCHAR(50) NOT NULL, -- TerminalSession, TenantMembership
    AggregateId NVARCHAR(100) NOT NULL,
    AggregateVersion BIGINT NOT NULL,    -- Monotonic version counter
    PayloadJson NVARCHAR(MAX) NOT NULL,
    Status NVARCHAR(20) NOT NULL DEFAULT 'Pending', -- Pending, Processing, Processed, DeadLetter
    AttemptCount INT NOT NULL DEFAULT 0,
    NextAttemptAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    ProcessingStartedAtUtc DATETIME2 NULL,
    LockedUntilUtc DATETIME2 NULL,       -- Explicit lease deadline (30s)
    LeaseOwner NVARCHAR(100) NULL,       -- WorkerId / Host GUID
    CreatedAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    ProcessedAtUtc DATETIME2 NULL,
    DeadLetteredAtUtc DATETIME2 NULL,
    LastError NVARCHAR(MAX) NULL
);
CREATE INDEX IX_SecurityOutboxMessages_Polling 
ON SecurityOutboxMessages(Status, NextAttemptAtUtc) 
WHERE Status = 'Pending';
CREATE INDEX IX_SecurityOutboxMessages_LeaseWatchdog 
ON SecurityOutboxMessages(Status, LockedUntilUtc) 
WHERE Status = 'Processing';
CREATE INDEX IX_SecurityOutboxMessages_DeadLetter 
ON SecurityOutboxMessages(DeadLetteredAtUtc) 
WHERE Status = 'DeadLetter';
```

---

## 4. Personal PIN Cryptography Standard & Validation

### 4.1 Cryptographic Implementation & Versioned Pepper (DEC-P04-01 & DEC-P04-08)

```csharp
public class PersonalPinService : IPersonalPinService
{
    private const int SaltSizeBytes = 16;       // 128-bit cryptographic salt
    private const int KeySizeBytes = 32;        // 256-bit derived key
    private const int Iterations = 220_000;     // OWNER APPROVED: Exceeds OWASP Cheat Sheet 210,000 baseline
    private static readonly HashAlgorithmName Algorithm = HashAlgorithmName.SHA512;
    
    private readonly byte[] _activePepper;
    private readonly string _activePepperVersion;
    private readonly IReadOnlyDictionary<string, byte[]> _allPeppers;

    public PersonalPinService(IConfiguration configuration)
    {
        _activePepperVersion = configuration["FINZONE_ACTIVE_PIN_PEPPER_VERSION"] ?? "v1";

        var peppers = new Dictionary<string, byte[]>();
        var v1Base64 = configuration["FINZONE_PIN_PEPPER_V1"]
            ?? throw new InvalidOperationException("CRITICAL: FINZONE_PIN_PEPPER_V1 secret is not configured.");
        peppers["v1"] = Convert.FromBase64String(v1Base64);

        var v2Base64 = configuration["FINZONE_PIN_PEPPER_V2"];
        if (!string.IsNullOrEmpty(v2Base64))
        {
            peppers["v2"] = Convert.FromBase64String(v2Base64);
        }

        _allPeppers = peppers;
        _activePepper = _allPeppers[_activePepperVersion];
    }

    public (string Hash, string Salt, string PepperVersion) HashPin(string pin)
    {
        var normalizedPin = NormalizeAndValidatePin(pin);

        var salt = RandomNumberGenerator.GetBytes(SaltSizeBytes);
        var pepperedInput = ComputeHmacSha512(_activePepper, Encoding.UTF8.GetBytes(normalizedPin));
        var derivedKey = Rfc2898DeriveBytes.Pbkdf2(pepperedInput, salt, Iterations, Algorithm, KeySizeBytes);

        return (Convert.ToBase64String(derivedKey), Convert.ToBase64String(salt), _activePepperVersion);
    }

    public bool VerifyPin(string pin, string storedHashBase64, string storedSaltBase64, string storedPepperVersion)
    {
        if (!_allPeppers.TryGetValue(storedPepperVersion, out var pepper))
        {
            throw new PepperUnavailableException(storedPepperVersion, 
                "Stored pepper version is unavailable in configuration. Trigger emergency recovery.");
        }

        var normalizedPin = NormalizeAndValidatePin(pin);
        var salt = Convert.FromBase64String(storedSaltBase64);
        var expectedHash = Convert.FromBase64String(storedHashBase64);
        var pepperedInput = ComputeHmacSha512(pepper, Encoding.UTF8.GetBytes(normalizedPin));
        var actualHash = Rfc2898DeriveBytes.Pbkdf2(pepperedInput, salt, Iterations, Algorithm, expectedHash.Length);

        return CryptographicOperations.FixedTimeEquals(actualHash, expectedHash);
    }

    public void ExecuteDummyHash()
    {
        var dummySalt = new byte[SaltSizeBytes];
        var dummyInput = ComputeHmacSha512(_activePepper, Encoding.UTF8.GetBytes("000000"));
        _ = Rfc2898DeriveBytes.Pbkdf2(dummyInput, dummySalt, Iterations, Algorithm, KeySizeBytes);
    }

    public static string NormalizeAndValidatePin(string rawPin)
    {
        if (string.IsNullOrWhiteSpace(rawPin))
            throw new BusinessRuleValidationException("EMPTY_PIN", "PIN cannot be empty.");

        var trimmed = rawPin.Trim();
        
        // Reject internal whitespace explicitly (do not silently strip)
        if (trimmed.Any(char.IsWhiteSpace))
            throw new BusinessRuleValidationException("INVALID_PIN_CHARACTERS", "PIN must not contain spaces.");

        // Convert Eastern Arabic / Arabic-Indic digits to ASCII
        var sb = new StringBuilder(trimmed.Length);
        foreach (var c in trimmed)
        {
            if (c >= '٠' && c <= '٩')
                sb.Append((char)('0' + (c - '٠')));
            else if (c >= '۰' && c <= '۹')
                sb.Append((char)('0' + (c - '۰')));
            else
                sb.Append(c);
        }
        var normalized = sb.ToString();

        // Exact Fixed 6-digit Decimal Validation (DEC-P04-12)
        if (!Regex.IsMatch(normalized, @"^[0-9]{6}$"))
            throw new BusinessRuleValidationException("INVALID_PIN_LENGTH", "PIN must consist of exactly 6 decimal digits.");

        // Reject repeated single digits (e.g. 000000, 111111)
        if (normalized.Distinct().Count() == 1)
            throw new BusinessRuleValidationException("WEAK_PIN_REPEATED", "PIN cannot consist of a single repeated digit.");

        // Reject sequential ascending or descending (e.g. 123456, 654321, 012345)
        if (IsSequential(normalized))
            throw new BusinessRuleValidationException("WEAK_PIN_SEQUENTIAL", "PIN cannot be an obvious ascending or descending sequence.");

        return normalized;
    }

    private static bool IsSequential(string s)
    {
        bool asc = true, desc = true;
        for (int i = 0; i < s.Length - 1; i++)
        {
            if (s[i + 1] - s[i] != 1) asc = false;
            if (s[i] - s[i + 1] != 1) desc = false;
        }
        return asc || desc;
    }

    private static byte[] ComputeHmacSha512(byte[] key, byte[] data)
    {
        using var hmac = new HMACSHA512(key);
        return hmac.ComputeHash(data);
    }
}
```

### 4.2 Pepper Security Scope, Entropy Realities, and Tripartite Incident Protocols

#### 4.2.1 Mathematical Entropy Realities & Threat Model
1. **Intrinsic Entropy Boundary:** A 6-digit decimal PIN ($000000$ to $999999$) has exactly $1,000,000$ possible values ($\approx 19.93$ bits of entropy).
2. **Pepper Does NOT Expand PIN Entropy:** A 256-bit external secret pepper does **not** mathematically expand a 6-digit PIN's intrinsic entropy to $2^{256}$, nor does it eliminate dictionary search attacks once the verification oracle is accessed.
3. **Defense-in-Depth Against Database-Only Compromise:**
   - When SQL Server database tables (`TenantMemberships`) are leaked or exfiltrated in isolation, the attacker does not possess the pepper stored in Azure Key Vault / external environment configuration.
   - Without the pepper, offline dictionary and rainbow-table attacks against the extracted `PinHash` values are cryptographically thwarted ($2^{256}$ keyspace required to evaluate candidate PINs).
4. **Application Runtime Compromise Reality:**
   - If both the application execution runtime and external pepper are compromised, the attacker can search the 1,000,000 PIN keyspace in minutes.
   - Therefore, external pepper is strictly **defense-in-depth**, and is **never a substitute** for:
     - Mandatory multi-tier rate limiting (HTTP 429 before PBKDF2 execution).
     - Membership account lockout (5-attempt limit with 15-minute exponential backoff).
     - Full Phone + Password primary credentials for initial login and password re-authentication fallback.
     - Real-time SIEM security alerting on brute-force patterns.

#### 4.2.2 Tripartite Pepper Incident & Disaster Recovery Protocols
1. **Incident Class A — Temporary Key Vault Outage / Network Transient:**
   - *Behavior:* System **fails closed** immediately. When Key Vault is unreachable, `VerifyPin` and `HashPin` throw `PepperUnavailableException`, returning **HTTP 503 Service Unavailable**.
   - *Recovery Invariant:* **Never** reset PINs, drop to unpeppered hashing, or mark memberships invalid during a transient outage. When Key Vault connectivity restores, terminal unlock and PIN verification immediately resume normally. Existing hashes remain 100% valid and preserved.
2. **Incident Class B — Permanent Loss of Key Material (Disaster Recovery):**
   - *Behavior:* A disaster scenario where a pepper key version is permanently destroyed without backup.
   - *Recovery Invariant:* Controlled operational incident response. Any `TenantMembership` records keyed with the lost pepper version have their status set to `PendingPinEnrollment` (`PinHash = NULL, PinSalt = NULL, IsActive = 0`).
   - *Cashier Experience:* Cashiers authenticate using their primary Phone + Password credentials, are prompted with the confidential PIN enrollment modal, and enroll a new 6-digit personal PIN under the active pepper version (`v2`).
   - *Financial Integrity Invariant:* Zero business transactions, invoices, or audit records are altered.
3. **Incident Class C — Suspected Pepper Secret Leak / Key Compromise:**
   - *Behavior:* Generate and deploy a new 256-bit secret pepper version (`v2`).
   - *Recovery Invariant:* Immediately revoke all active terminal sessions (`session:{id}:revoked = true`) and increment `TokenVersion` on all memberships. Mark all existing memberships `PendingPinEnrollment`. Cashiers re-authenticate via Password and enroll new PINs under `v2`. Deprecated pepper `v1` is permanently expunged.

---

## 5. Membership Lifecycle & Safe Migration Strategy

### 5.1 Safe Membership Onboarding Lifecycle

```mermaid
stateDiagram-v2
    [*] --> PendingPinEnrollment: TenantOwner invites employee (PinHash = NULL, IsActive = 0)
    PendingPinEnrollment --> Active: Employee authenticates with Password & enrolls private PIN (IsActive = 1)
    Active --> Active: Daily POS unlock with Personal PIN (5-attempt lockout enforced)
    Active --> PendingPinEnrollment: TenantOwner triggers PIN Reset (Clears hash/salt, TokenVersion++)
    Active --> Suspended: Temporary suspension by Store Owner (Immediate 401 via TokenVersion)
    Suspended --> Active: Re-activated by Store Owner
    Active --> Deactivated: Employee departs store (IsActive = 0, Sessions revoked via Outbox)
    Deactivated --> [*]
```

### 5.2 Legacy AppUser Migration Safeguards (DEC-P04-09 & DEC-P04-14)
1. **Preserve `AppUser.Id` (`int`):** All 11 foreign key relationships across sales invoices, purchase invoices, payments, adjustments, and barcodes remain completely intact with zero column alterations.
2. **Explicit Separation of Unmapped Users:**
   - An existing `AppUser` without a verified store assignment has **zero rows in `TenantMemberships`**. They are NOT placed in `PendingPinEnrollment`.
   - Only users explicitly invited/associated with a store possess a `TenantMembership` record in `Status = 'PendingPinEnrollment'`.
3. **Explicit Fail-Fast Abort Triggers:**
   - Missing `FINZONE_PRIMARY_STORE_OWNER_PHONE` in Production $\rightarrow$ Abort migration with explicit configuration error.
   - Duplicate normalized phone numbers in active `AppUsers` $\rightarrow$ Abort migration with data integrity exception.
   - Configured owner linked to another unexpected tenant $\rightarrow$ Abort migration with topology error.
   - Ambiguous primary tenant (0 or >1 unflagged tenants) $\rightarrow$ Abort migration.
4. **Zero Test PINs in Production:**
   - In Production (`ASPNETCORE_ENVIRONMENT == "Production"`), `TenantMemberships` are initialized strictly in `Status = 'PendingPinEnrollment'` with `PinHash = NULL` and `PinSalt = NULL`.
   - In `Development` and `Testing` environments ONLY, test seeders initialize personal PIN `"123456"` to ensure headless integration and unit test batteries run automatically.

### 5.3 Outbox Worker Lease Architecture, Fenced Completion & Crash Recovery (DEC-P04-11)
To ensure that distributed security state changes (session revocations, terminal locks, membership deactivations, token version increments) are never lost, processed out-of-order, or duplicated across multi-instance API deployments, the outbox worker implements an explicit lease-based distributed worker pattern:

1. **Explicit Worker Lease Schema:**
   The `SecurityOutboxMessages` entity maintains dedicated lease tracking columns rather than overloading `NextAttemptAtUtc`:
   - `AggregateType`: `NVARCHAR(50)` (e.g. `TerminalSession`, `TenantMembership`).
   - `AggregateId`: `NVARCHAR(100)` (e.g. `SessionId`, `MembershipId`).
   - `AggregateVersion`: `BIGINT NOT NULL` (strictly monotonic sequence generated at commit).
   - `Status`: `NVARCHAR(20)` (`Pending`, `Processing`, `Processed`, `DeadLetter`).
   - `AttemptCount`: `INT NOT NULL DEFAULT 0`.
   - `NextAttemptAtUtc`: `DATETIME2 NOT NULL DEFAULT GETUTCDATE()`.
   - `ProcessingStartedAtUtc`: `DATETIME2 NULL`.
   - `LockedUntilUtc`: `DATETIME2 NULL` (lease deadline, set to `UtcNow + 30 seconds`).
   - `LeaseOwner`: `NVARCHAR(100) NULL` (unique identifier of the claiming worker instance: `MachineName_ProcessId_Guid`).

2. **Atomic Message Claiming via Row-Level Fencing:**
   Multiple background worker instances concurrently poll `SecurityOutboxMessages`. Message claiming is atomic using SQL Server transaction isolation hints:
   ```sql
   WITH ClaimBatch AS (
       SELECT TOP (@BatchSize) Id, Status, AttemptCount, ProcessingStartedAtUtc, LockedUntilUtc, LeaseOwner
       FROM SecurityOutboxMessages WITH (ROWLOCK, READPAST, UPDLOCK)
       WHERE Status = 'Pending' 
         AND NextAttemptAtUtc <= GETUTCDATE()
       ORDER BY Id ASC
   )
   UPDATE ClaimBatch
   SET Status = 'Processing',
       AttemptCount = AttemptCount + 1,
       ProcessingStartedAtUtc = GETUTCDATE(),
       LockedUntilUtc = DATEADD(SECOND, 30, GETUTCDATE()),
       LeaseOwner = @WorkerId
   OUTPUT 
       inserted.Id, 
       inserted.EventId, 
       inserted.EventType, 
       inserted.AggregateType,
       inserted.AggregateId, 
       inserted.AggregateVersion, 
       inserted.PayloadJson, 
       inserted.AttemptCount,
       inserted.LockedUntilUtc,
       inserted.LeaseOwner;
   ```
   - `ROWLOCK, READPAST, UPDLOCK` guarantees that concurrent worker instances skip already-claimed rows without blocking, scaling horizontally with zero deadlocks.

3. **Fenced Completion & Stale Worker Redis Side-Effect Safety:**
   - **The Stale Worker Race Scenario:**
     Worker A claims an outbox message ($v=3$, e.g. `SessionRevoked`) with a 30-second lease. Worker A pauses for 35 seconds (GC or network freeze).
     Worker A's lease expires; Watchdog resets message to `Pending`. Worker B claims the message, processes it, and updates Redis to $v=3$.
     A subsequent message ($v=4$, e.g. `SessionUnlocked`) is claimed by Worker B, which updates Redis to $v=4$ with `is_locked = "false"`.
     Worker A wakes up and sends its Redis update ($v=3$) **before** calling SQL Server to check its lease.
   - **Why Atomic Aggregate-Version Lua Fencing Makes This 100% Safe:**
     Worker A calls `update_session_state.lua` with `incoming_version = 3`.
     Redis checks `incoming_version > current_version` ($3 > 4$).
     This evaluates to false, returning `0` (no-op). Worker A's stale Redis update is safely dropped with zero corruption to Redis state!
   - **Fenced SQL Completion Guard:**
     Worker A then executes its SQL completion:
     ```sql
     UPDATE SecurityOutboxMessages
     SET Status = 'Processed',
         ProcessedAtUtc = GETUTCDATE(),
         LockedUntilUtc = NULL,
         LastError = NULL
     WHERE Id = @Id 
       AND Status = 'Processing' 
       AND LeaseOwner = @WorkerId 
       AND LockedUntilUtc >= GETUTCDATE();
     ```
     - If `RowsAffected == 0`, Worker A detects that its lease expired and was acquired by another worker. Worker A immediately discards the batch and logs `OUTBOX_LEASE_EXPIRED_COMPLETION_ABORTED`. It cannot overwrite newer work or corrupt state.
   - **Automated Verification:** `StaleWorkerRedisSideEffectFencingTests` verifies this sequence end-to-end.

4. **Crash Recovery Watchdog:**
   A dedicated background watchdog executes every 15–30 seconds. It detects messages stuck in `Status = 'Processing'` whose lease has elapsed (`LockedUntilUtc < GETUTCDATE()`):
   ```sql
   UPDATE SecurityOutboxMessages
   SET Status = 'Pending',
       NextAttemptAtUtc = DATEADD(SECOND, 5, GETUTCDATE()),
       LockedUntilUtc = NULL,
       LeaseOwner = NULL,
       LastError = 'Worker lease expired; re-queued by watchdog'
   WHERE Status = 'Processing'
     AND LockedUntilUtc < GETUTCDATE();
   ```
   - If a worker process crashes, terminates, or suffers host failure, all claimed messages are freed within 30 seconds.

5. **Safe Completion, Backoff & Dead-Letter Isolation:**
   - On error: Exponential backoff delay ($\text{DelaySeconds} = 2^{\text{AttemptCount}} \times 2$) updates `NextAttemptAtUtc`, clears `LockedUntilUtc` and `LeaseOwner`, and resets `Status = 'Pending'`.
   - After 5 failures: Transition to `DeadLetter` status:
     ```sql
     UPDATE SecurityOutboxMessages
     SET Status = 'DeadLetter', 
         DeadLetteredAtUtc = GETUTCDATE(), 
         LockedUntilUtc = NULL,
         LastError = @ErrorDetails
     WHERE Id = @Id;
     ```
     Triggers critical security alert `SECURITY_OUTBOX_DEADLETTER`.
   - **Filtered Polling Index:** `IX_SecurityOutboxMessages_Polling` on `(Status, NextAttemptAtUtc) WHERE Status = 'Pending'` physically excludes dead-lettered messages from polling queries, preventing infinite retry loops.
   - **Manual Replay Endpoint:** Administrative endpoint (`POST /api/v1/platform/outbox/{id}/replay`) resets dead-lettered records to `Pending` with `AttemptCount = 0`, `NextAttemptAtUtc = GETUTCDATE()`, and nullifies lease fields.

6. **Zero Lost Security Events Guarantee:**
   - Outbox messages are inserted in the exact same SQL Server transaction that modifies the business state.
   - Durably written to the database transaction log prior to commit.
   - Cannot be dropped, lost, or skipped due to network partitions or process crashes.

### 5.4 Monotonic Security Event Versions & Lua-Based Redis Fencing
To guarantee that out-of-order, delayed, or duplicate security events can never corrupt Redis state, resurrect revoked sessions, or undo lock states:

1. **Monotonic Aggregate Versioning:**
   - `TerminalSessions` maintains `SessionVersion INT NOT NULL DEFAULT 1`. Every state change (`Lock`, `Unlock`, `Revoke`, `StoreSwitch`) atomically increments `SessionVersion = SessionVersion + 1`.
   - `TenantMemberships` maintains `TokenVersion INT NOT NULL DEFAULT 1`. Every deactivation, role change, or PIN reset atomically increments `TokenVersion = TokenVersion + 1`.
   - Every security event in `SecurityOutboxMessages` embeds the exact monotonic version: `AggregateVersion`.

2. **Atomic Lua-Based Redis Fencing:**
   Redis updates MUST NOT use naive `SET` commands. They MUST execute atomic Lua scripts (`EVAL`) that enforce monotonic version progression:
   ```lua
   -- update_session_state.lua
   -- KEYS[1]: session:{id}:state
   -- ARGV[1]: incoming_version (number)
   -- ARGV[2]: is_locked ("true" or "false")
   -- ARGV[3]: is_revoked ("true" or "false")
   -- ARGV[4]: ttl_seconds (960)

   local current = redis.call('HMGET', KEYS[1], 'version', 'is_revoked')
   local current_version = tonumber(current[1]) or 0
   local current_revoked = current[2]

   -- Invariant: Once revoked, a session can NEVER be un-revoked
   if current_revoked == "true" and ARGV[3] == "false" then
       return 0 -- Rejected: cannot resurrect revoked session
   end

   -- Monotonic version check: only accept strictly higher versions
   local incoming_version = tonumber(ARGV[1])
   if incoming_version > current_version then
       redis.call('HMSET', KEYS[1], 'version', incoming_version, 'is_locked', ARGV[2], 'is_revoked', ARGV[3])
       redis.call('EXPIRE', KEYS[1], tonumber(ARGV[4]))
       return 1 -- Applied successfully
   else
       return 0 -- Stale or duplicate event dropped safely
   end
   ```
   For token versions:
   ```lua
   -- update_token_version.lua
   -- KEYS[1]: membership:{id}:token_version
   -- ARGV[1]: incoming_version (number)
   -- ARGV[2]: ttl_seconds (960)

   local current_version = tonumber(redis.call('GET', KEYS[1])) or 0
   local incoming_version = tonumber(ARGV[1])
   if incoming_version > current_version then
       redis.call('SET', KEYS[1], incoming_version, 'EX', tonumber(ARGV[2]))
       return 1
   else
       return 0
   end
   ```
3. **Security Invariant Guarantees:**
   - **No Session Resurrection:** Once marked `is_revoked = "true"`, no subsequent outbox event or replayed unlock request can un-revoke the session.
   - **No Lock Inversion:** An old `SessionUnlocked` ($v=3$) arriving after `SessionLocked` ($v=4$) is rejected because $3 \le 4$.
   - **Idempotent Replay:** Redelivering the same event ($v=4$) is a safe no-op.

---

## 6. Granular RBAC Role-Permission Architecture (DEC-P04-10)

### 6.1 Role Hierarchy & Existing Rule Preservation
- **`PlatformSuperAdmin`**: Platform-wide SaaS administration. Isolated from store operational routes.
- **`TenantOwner`**: Full store authority. All 9 sections (`Dashboard`, `Sales`, `Products`, `Inventory`, `Purchases`, `Suppliers`, `Categories`, `Customers`, `Settings`), user administration, settings management.
  - **CRITICAL POS RULE PRESERVATION:** `TenantOwner` is the **only store role permitted to cancel received purchase invoices** (`PurchasesController.CancelPurchase` with policy `Purchases.CancelReceived`).
- **`StoreManager`**: Operational supervisor. Manages POS, inventory counts, receiving purchases, products, suppliers, customers. **Strictly forbidden from cancelling received purchase invoices** (prevents inventory manipulation).
- **`Cashier`**: Frontline register operator. Authorized for POS checkout, sales drafts, customer lookups, return receipts. **Strictly forbidden from purchases, inventory valuation, and settings**.
- **`StockClerk`**: Warehouse clerk. Authorized for purchases receiving, inventory counts, product label printing. **Strictly forbidden from cashier sales checkout and cash drawer**.

---

## 7. Frontend Global Design System Specifications

### 7.1 Topbar Store Switcher (`Frontend/src/app/layout/topbar/store-switcher.component.ts`)
- Mounted in `header.component.ts` on the left side of the topbar.
- Conforms strictly to `Global-Frontend-UI-UX-Design-System.md`:
  - **Single-Store Operator:** Renders a rounded-full pill badge with Soft Mint surface (`#E9EFEB` Light / `#281A38` Dark), subtle border, and `@lucide/angular: Store` icon.
  - **Multi-Store Operator:** Renders an interactive dropdown pill with 44px min touch target:
    - Displays active store name with a small chevron.
    - On click: opens floating menu card (`#FFFFFF` Light / `#1C1F23` Dark, radius 16px, subtle shadow).
    - Lists each authorized store with: store name, role badge (`AppBadgeComponent` with `variant="lime"` for TenantOwner), and active checkmark.
    - Selecting a store calls `authService.switchStore(tenantId)`.

### 7.2 Floating Terminal Lock Modal (`Frontend/src/app/features/pos/terminal-lock-modal.component.ts`)
- Mounted under `AppShellComponent`. Triggered when `lockService.isLocked() == true`.
- Conforms strictly to Global Design System standards:
  - **Dimmed Backdrop:** Soft backdrop overlay (`rgba(15, 17, 19, 0.65)`), zero heavy GPU blur filters to preserve performance on low-spec POS terminals.
  - **Floating Modal Card:** Centered floating container (`#FFFFFF` Light / `#1C1F23` Dark, radius 28px, border `#E5E7EB` / `#2D3139`).
  - **Operator Identity Header:** Circular avatar with employee initials, Cashier full name, store role pill badge, and active store name.
  - **Masked PIN Indicator:** Exactly 6 circular dot pills (`w-3.5 h-3.5 rounded-full`) that fill with Electric Lime (`#E9FF78` / `#17191C`) as digits are entered.
  - **Touch Numeric Keypad:** 3x4 grid of circular buttons (digits 0–9, backspace, clear) with **$52\text{px} \times 52\text{px}$ touch targets** styled in Soft Mint surface (`#E9EFEB` / `#26292E`). Full physical keyboard support (numpad, enter, backspace).
  - **Lockout Countdown State:** If 5 failed attempts occur for the cashier, keypad disables and an Amber alert banner renders with a countdown timer:
    `"تم قفل حسابك لمدة 15 دقيقة لتكرار المحاولات الخاطئة. يمكن لزميل آخر تسجيل الدخول."`
  - **Password Fallback Pill:** Bottom pill button styled with outline standard:
    `"تسجيل الخروج والدخول بكلمة المرور"` (navigates to `/login` to clear lockout or switch operator).

---

## 8. File Change Matrix

| File Path | Action | Responsible Module | Description | Risk |
|:---|:---|:---|:---|:---:|
| `Backend/src/PosSystem.Domain/Entities/TenantMembership.cs` | **Create** | Domain / Identity | Store membership with nullable PIN for pending enrollment, lockout tracking, role, and token version | Low |
| `Backend/src/PosSystem.Domain/Entities/TerminalSession.cs` | **Create** | Domain / Identity | Server-side terminal session tracking with `IsLocked`, `TerminatedAtUtc`, `TerminationReason` | Low |
| `Backend/src/PosSystem.Domain/Entities/RefreshToken.cs` | **Create** | Domain / Identity | Refresh token rotation entity with family compromise tracking | Low |
| `Backend/src/PosSystem.Domain/Entities/SecurityOutboxMessage.cs` | **Create** | Domain / Persistence | Transactional outbox entity for distributed security events | Low |
| `Backend/src/PosSystem.Domain/Entities/TenantMembershipPermission.cs` | **Create** | Domain / Identity | Store-scoped granular permissions per membership | Low |
| `Backend/src/PosSystem.Domain/Entities/AppUser.cs` | **Modify** | Domain / Identity | Decouple store-specific role to membership while preserving `int Id` and global identity | Medium |
| `Backend/src/PosSystem.Domain/Constants/Roles.cs` | **Modify** | Domain / Identity | Add `PlatformRoles` and `StoreRoles` (`TenantOwner`, `StoreManager`, `StockClerk`) while preserving `Admin`, `User` | Low |
| `Backend/src/PosSystem.Application/Common/Interfaces/IPersonalPinService.cs` | **Create** | Application / Auth | Service contract for PBKDF2-SHA512 (220k rounds), 6-digit validation, normalization, and dummy hash | Low |
| `Backend/src/PosSystem.Application/Common/Interfaces/IApplicationDbContext.cs` | **Modify** | Application / Persistence | Add DbSets for `TenantMemberships`, `TerminalSessions`, `RefreshTokens`, `TenantMembershipPermissions`, `SecurityOutboxMessages` | Low |
| `Backend/src/PosSystem.Application/Features/Auth/DTOs/AuthDTOs.cs` | **Modify** | Application / Auth | Add `TenantStoreDto`, `UnlockTerminalRequest`, `SwitchStoreRequest`, `EnrollPinRequest` | Low |
| `Backend/src/PosSystem.Application/Features/Auth/Commands/UnlockTerminal/UnlockTerminalCommand.cs` | **Create** | Application / Auth | Personal PIN unlock with 5-attempt limit, rate limiter check, and server session unlock | Medium |
| `Backend/src/PosSystem.Application/Features/Auth/Commands/LockTerminal/LockTerminalCommand.cs` | **Create** | Application / Auth | Sets `TerminalSession.IsLocked = true` synchronously in Redis and writes Outbox event | Low |
| `Backend/src/PosSystem.Application/Features/Auth/Commands/SwitchStore/SwitchStoreCommand.cs` | **Create** | Application / Auth | Store context switching with synchronous direct revocation in Redis (`session:{id}:revoked`) | Medium |
| `Backend/src/PosSystem.Application/Features/Auth/Commands/RefreshToken/RefreshTokenCommand.cs` | **Create** | Application / Auth | Token rotation handler with token family reuse breach revocation | Medium |
| `Backend/src/PosSystem.Application/Features/Auth/Commands/EnrollPin/EnrollPinCommand.cs` | **Create** | Application / Auth | Confidential personal PIN enrollment transitioning membership from `PendingPinEnrollment` to `Active` | Low |
| `Backend/src/PosSystem.Application/Features/Auth/Commands/Login/LoginCommand.cs` | **Modify** | Application / Auth | Populate store memberships, resolve default store, issue 15m JWT, create TerminalSession | Medium |
| `Backend/src/PosSystem.Application/Features/Auth/Commands/PinLogin/PinLoginCommand.cs` | **Deprecate** | Application / Auth | Remove standalone cold PIN login (ADR-005) | Medium |
| `Backend/src/PosSystem.Application/Features/Purchases/Commands/CancelPurchase/CancelPurchaseCommand.cs` | **Audit/Modify** | Application / Purchases | Gated strictly by `Purchases.CancelReceived` policy requiring `TenantOwner` | Low |
| `Backend/src/PosSystem.Application/Features/Users/Commands/CreateUser/CreateUserCommand.cs` | **Modify** | Application / Users | Scope user creation to current store membership in `PendingPinEnrollment` state | Medium |
| `Backend/src/PosSystem.Infrastructure/Services/PersonalPinService.cs` | **Create** | Infrastructure / Security | Implements PBKDF2-SHA512 (220k rounds, salt, pepper), 6-digit normalization, pattern rejection, and dummy hash | Low |
| `Backend/src/PosSystem.Infrastructure/Services/SecurityOutboxProcessor.cs` | **Create** | Infrastructure / Background | Background worker ensuring at-least-once dispatch of security outbox messages to Redis | Low |
| `Backend/src/PosSystem.Infrastructure/Services/JwtTokenService.cs` | **Modify** | Infrastructure / Auth | Include `membership_id`, `session_id`, `token_version` claims with 15-minute expiry | Medium |
| `Backend/src/PosSystem.Infrastructure/DependencyInjection.cs` | **Modify** | Infrastructure / DI | Register explicit policies (`Purchases.CancelReceived`, `Users.Manage`, `Platform.AdminOnly`, `Section.*`) | Medium |
| `Backend/src/PosSystem.Infrastructure/Persistence/Configurations/TenantMembershipConfiguration.cs` | **Create** | Infrastructure / Persistence | EF Core configuration with composite alternate key `(TenantId, UserId)` and `CK_TenantMemberships_Pin_Active` | Low |
| `Backend/src/PosSystem.Infrastructure/Persistence/Configurations/TerminalSessionConfiguration.cs` | **Create** | Infrastructure / Persistence | EF Core configuration for server-side terminal sessions | Low |
| `Backend/src/PosSystem.Infrastructure/Persistence/Configurations/RefreshTokenConfiguration.cs` | **Create** | Infrastructure / Persistence | EF Core configuration with unique token index and family indexing | Low |
| `Backend/src/PosSystem.Infrastructure/Persistence/Configurations/SecurityOutboxMessageConfiguration.cs` | **Create** | Infrastructure / Persistence | EF Core configuration for outbox messages table | Low |
| `Backend/src/PosSystem.Infrastructure/Persistence/Configurations/TenantMembershipPermissionConfiguration.cs` | **Create** | Infrastructure / Persistence | EF Core configuration for store-scoped permissions | Low |
| `Backend/src/PosSystem.Infrastructure/Persistence/ApplicationDbContextInitializer.cs` | **Modify** | Infrastructure / Persistence | Seed primary store membership for verified owner; fail-fast checks; test PINs in dev/test only | Low |
| `Backend/src/PosSystem.Infrastructure/Persistence/Migrations/20261121XXXXXX_AddTenantMembershipsAndPersonalPin.cs` | **Create** | Infrastructure / Migrations | EF Core migration adding `TenantMemberships`, `TerminalSessions`, `RefreshTokens`, `SecurityOutboxMessages` | Medium |
| `Backend/src/PosSystem.Api/Middleware/TerminalSessionMiddleware.cs` | **Create** | Api / Middleware | Intercepts requests on locked sessions via Redis and returns HTTP 423 Locked; checks revoked sessions and token version | Medium |
| `Backend/src/PosSystem.Api/Controllers/AuthController.cs` | **Modify** | Api / Auth | Add `lock-terminal`, `unlock-terminal`, `switch-store`, `refresh-token`, `enroll-pin` | Medium |
| `Backend/src/PosSystem.Api/Controllers/PurchasesController.cs` | **Modify** | Api / Purchases | Replace `[Authorize(Roles = Roles.Admin)]` on `CancelPurchase` with `[Authorize(Policy = "Purchases.CancelReceived")]` | Low |
| `Backend/src/PosSystem.Api/Controllers/UsersController.cs` | **Modify** | Api / Users | Replace `[Authorize(Roles = Roles.Admin)]` with `[Authorize(Policy = "Users.Manage")]` | Low |
| `Frontend/src/app/core/models/auth.models.ts` | **Modify** | Frontend Core / Auth | Add store membership interfaces, unlock request, switch store, and session types | Low |
| `Frontend/src/app/core/services/auth.service.ts` | **Modify** | Frontend Core / Auth | Add `switchStore`, `lockTerminal`, `unlockTerminal`, `refreshToken`, and session signals | Medium |
| `Frontend/src/app/layout/topbar/store-switcher.component.ts` | **Create** | Frontend Layout | Topbar store switcher dropdown conforming to Global Design System | Low |
| `Frontend/src/app/layout/topbar/header.component.ts` | **Modify** | Frontend Layout | Embed store switcher component in topbar | Low |
| `Frontend/src/app/features/pos/terminal-lock-modal.component.ts` | **Create** | Frontend Features / POS | Floating personal PIN unlock modal with keypad, lockout timer, and password fallback | Medium |
| `Frontend/src/app/layout/shell/app-shell.component.ts` | **Modify** | Frontend Layout | Mount terminal lock modal conditionally when session is locked | Low |

---

## 9. Testing & Verification Battery (Planned Specifications)

1. **PIN Enrollment & Lifecycle Tests (`TenantMembershipLifecycleTests.cs`):**
   - Verify membership in `PendingPinEnrollment` has `PinHash == null`, `PinSalt == null`, and `IsActive == false`.
   - Verify setting `IsActive = true` while `PinHash == null` throws SQL check constraint violation `CK_TenantMemberships_Pin_Active`.
   - Verify completing `EnrollPinCommand` transitions status to `Active`, sets valid hash/salt, and activates membership.
2. **Transactional Outbox & Distributed Session Tests (`DistributedTerminalSessionTests.cs`):**
   - Multi-node simulation: Lock session on Node 1 $\rightarrow$ Send checkout to Node 2 $\rightarrow$ Node 2 returns **HTTP 423 Locked**.
   - Outbox processing test: Simulate Redis down during SQL commit; restart Redis; verify Outbox worker dispatches pending state to Redis with exponential backoff.
   - Stale cache rejection test: Token with older `token_version` is rejected with **HTTP 401 Unauthorized**.
3. **Immediate Store Switching Invalidation Tests (`StoreSwitchingSecurityTests.cs`):**
   - Operator switches from Store A to Store B.
   - Present old Store A token $\rightarrow$ Middleware checks Redis `session:{oldId}:revoked` $\rightarrow$ Returns **HTTP 401 Unauthorized**.
   - Present Store B token $\rightarrow$ Request succeeds.
4. **Existing User Migration Safeguards Tests (`UserMigrationSafeguardsTests.cs`):**
   - Fail-fast test: Missing `FINZONE_PRIMARY_STORE_OWNER_PHONE` in Production throws exception and halts startup.
   - Fail-fast test: Duplicate phones among active users throws exception.
   - Verify all 11 foreign key relationships to `AppUsers(Id)` remain intact.
5. **Platform SuperAdmin vs TenantOwner Authorization Tests (`RoleHierarchyAuthorizationTests.cs`):**
   - `TenantOwner` executes `POST /purchases/{id}/cancel` $\rightarrow$ **200 OK** (inventory reversed).
   - `StoreManager`, `Cashier`, or `StockClerk` executes `POST /purchases/{id}/cancel` $\rightarrow$ **403 Forbidden**.
   - `TenantOwner` attempts platform route $\rightarrow$ **403 Forbidden**.
   - `PlatformSuperAdmin` attempts POS checkout $\rightarrow$ **403 Forbidden**.
6. **PIN Normalization, Cryptography & Rate Limiting Tests (`PersonalPinSecurityTests.cs`):**
   - Verify input normalization converts Eastern Arabic digits (`٠-٩`) to ASCII (`0-9`).
   - Verify leading zeros are preserved (`"012345"` valid).
   - Verify internal spaces are rejected (`"12 34 56"` throws `INVALID_PIN_CHARACTERS`).
   - Verify weak PIN rejection: `"000000"`, `"123456"`, `"654321"` throw validation errors.
   - Verify multi-tier rate limiter: drops excessive requests with **HTTP 429** before PBKDF2 executes without locking register hardware.
7. **Distributed Consistency & Failure-Mode Tests (`DistributedSecurityFailureModeTests.cs`):**
   - `RedisUnavailableAfterSqlRevocationTests`: Verify that if SQL Server commits a session revocation or store switch but Redis is completely down or unreachable, subsequent requests presenting the old token are still rejected with **HTTP 401 Unauthorized** via authoritative SQL validation.
   - `StalePositiveRedisCacheTests`: Verify that an API node with a stale positive Redis cache hit or un-invalidated cache cannot authorize a revoked session; authoritative SQL verification blocks the request immediately.
   - `StoreSwitchMultiNodeRejectionTests`: Verify that immediately after an operator switches from Store A to Store B on Node A, presenting the Store A token to Node B returns **HTTP 401 Unauthorized** with zero delay (0.0 ms stale window).
   - `ConcurrentStoreSwitchVsSaleCompletionTests`: Verify that when a sale checkout and store switch execute concurrently for the same session, transaction-bound revalidation (`WITH (UPDLOCK, ROWLOCK)`) serializes the transactions: either the sale commits before switch, or the sale aborts and rolls back cleanly with HTTP 401.
   - `OutOfOrderSessionLockEventsLuaFencingTests`: Verify that an older `SessionUnlocked` event cannot unlock a terminal after a newer `SessionLocked` event has been applied in Redis (Lua version fencing).
   - `SessionRevocationCannotBeUndoneTests`: Verify that Redis Lua scripts permanently reject any attempt to set `is_revoked = false` on an already revoked session.
   - `WorkerCrashWatchdogRecoveryTests`: Verify that when a background worker holding messages in `Status = 'Processing'` crashes, the watchdog safely resets the messages to `Status = 'Pending'` after the 30-second lease expires without losing any security events.
   - `StaleWorkerLeaseFencedCompletionTests`: Verify that a worker whose 30-second lease has expired cannot mark messages as `Processed` or overwrite work completed by a newer worker instance.
   - `DuplicateSecurityEventIdempotencyTests`: Verify that duplicate outbox event dispatches to Redis are idempotent and cannot overwrite newer version state.
   - `StaleVersionRejectionTests`: Verify that when membership `TokenVersion` or `SessionVersion` is incremented in SQL Server, requests presenting older version claims are rejected with **HTTP 401 Unauthorized**.
   - `DeadLetterExclusionFromPollingTests`: Verify messages with `Status = 'DeadLetter'` are strictly excluded from normal dispatcher polling queries.
   - `ManualDeadLetterReplayTests`: Verify operator replay endpoint resets dead-lettered message to `Status = 'Pending'` with `AttemptCount = 0` and `NextAttemptAtUtc = GETUTCDATE()`.
   - `TemporaryKeyVaultOutageWithoutMassResetTests`: Verify transient Key Vault outage returns **HTTP 503 Service Unavailable** without modifying stored hashes, salt, or membership status.
   - `PermanentPepperLossRecoveryTests`: Verify disaster recovery protocol transitions affected memberships to `PendingPinEnrollment` without database rollbacks or invoice corruption.
   - `PepperCompromiseIncidentTests`: Verify pepper rotation to `v2` revokes all active sessions, forces PIN re-enrollment, and expunges deprecated pepper `v1`.
   - `RevokedSessionRedisKeyExpiredOldUnlockArrivesTests`: Verify that when a revoked session's Redis tombstone expires and an ancient `SessionUnlocked` ($v=2$) event arrives in Redis, any API request presenting that token is still rejected with HTTP 401 Unauthorized via authoritative SQL Server validation.
   - `TombstoneExpiration_DelayedUnlockEvent_SqlRejection_RegressionTest`: End-to-end regression test confirming Redis expiration followed by delayed unlock cannot authorize a revoked session.
   - `RedisPartition_OutboxDelayed_SqlImmediateRevocation_RegressionTest`: Regression test confirming SQL Server immediate revocation is 100% effective (0.0ms window) even if Redis write partitions.
   - `StaleWorkerRedisSideEffectFencingTests`: Verify that when Worker A's lease expires and Worker B applies a newer event to Redis, Worker A's subsequent Redis update is dropped by Lua version fencing and Worker A's SQL completion matches 0 rows and raises `OutboxLeaseExpiredException`.
   - `DeadlockRetryUnderConcurrentStoreSwitchAndSaleTests`: Executes 100 concurrent sales completions and 20 concurrent store switches with micro-delays; verifies that transient 1205 deadlocks are automatically retried by the execution strategy and all valid sales complete cleanly.
   - `HighConcurrencyLockOrderingDeadlockTests`: Verify that 50 concurrent sales completions and 50 concurrent store switches execute with deterministic lock ordering (Tier 1 `TerminalSessions` $\rightarrow$ Tier 2 `TenantMemberships` $\rightarrow$ Tier 3 Domain Entities).
   - `LockContentionDurationBenchmarkTests`: Verify that 95% of `TerminalSessions` row locks during financial writes are held for $< 15\text{ms}$.
   - `InFlightReadRequestConfidentialityTests`: Verify that in-flight GET requests complete with eventual read consistency while state-mutating requests are transaction-fenced and rejected.

---

## 10. Phase 04 Acceptance Criteria & Closure Gate

Phase 04 will be considered **officially complete** only when all of the following criteria are met:
1. `TenantMembership`, `TerminalSession`, `RefreshToken`, and `SecurityOutboxMessages` database tables are created with check constraint `CK_TenantMemberships_Pin_Active` enforcing non-null PIN credentials on active memberships.
2. Every active `TenantMembership` has a mandatory personal `PinHash` with PBKDF2-HMAC-SHA512 (220,000 iterations), unique 128-bit salt, and versioned external pepper.
3. Personal PIN policy strictly enforces fixed 6 decimal digits with precise normalization and weak pattern rejection.
4. Standalone PIN login is excised; cold login strictly requires **Phone Number + Password**.
5. Terminal session locking is enforced across distributed nodes via shared Redis cache + SQL Server; business API routes return **HTTP 423 Locked** when the session is locked.
6. Switching stores immediately invalidates previous store sessions in Redis (`session:{id}:revoked = true`), returning **HTTP 401 Unauthorized** if the old store token is presented.
7. Transactional Outbox ensures security state changes cannot leave stale Redis cache accepted; stale tokens are rejected via version counters.
8. Terminal-level rate limiting (HTTP 429) protects against DoS without register-wide lockout; lockout is strictly per-membership with primary Password fallback.
9. Existing user migration guarantees verified store mapping without arbitrary tenant assignments or test PINs in Production, fully preserving `AppUser.Id` as `int`.
10. Platform SuperAdmin and Store TenantOwner roles are strictly isolated; Admin-only purchase cancellation remains preserved exclusively for `TenantOwner`.
11. All 14 occurrences of `Roles.Admin` across controllers, commands, and policies are replaced with explicit policies.
12. Angular Topbar includes an operational Store Switcher component compliant with the Global Frontend Design System.
13. Angular POS includes a floating Terminal Lock & PIN Unlock modal with countdown timer and password fallback.
14. 100% of automated unit, integration, and SQL Server tests pass (0 failures, 0 regressions).
15. Release build succeeds with 0 errors and 0 warnings.
16. A comprehensive Phase 04 Closure and Verification Report is compiled for formal owner acceptance.

---

## 11. Final Owner Review – Remaining Security Corrections

| # | Review Issue | Resolution | Technical Rationale & Evidence | Associated Verification Tests (To Be Implemented) | Explicit Owner Decision Required? |
|:---:|:---|:---|:---|:---|:---:|
| **1** | **OWASP PBKDF2 Iterations Revalidation** | **OWNER APPROVED (Option B):** PBKDF2-HMAC-SHA512 with 220,000 iterations, 128-bit salt, 256-bit external pepper. OWASP Cheat Sheet baseline (210k) and ASVS 4.0.3 accurately distinguished. GPU claim removed; security relies on 256-bit pepper. | 220,000 iterations exceeds OWASP minimum baseline. Benchmark: ~92ms server, ~350ms POS terminal. Pepper provides defense in depth against database-only dumps ($10^6$ combinations preserved); does not expand intrinsic entropy. | `PersonalPinBenchmarkingTests`<br>`WeakHardwareLatencySimulationTests` | **RESOLVED — OWNER APPROVED** |
| **2** | **SQL & Redis Consistency / Outbox** | Authoritative SQL Session Validation in `TerminalSessionMiddleware` ensures zero-delay revocation (0.0 ms window). Redis serves as a fast-path negative cache. Transactional Outbox provides retry, backoff, and dead-letter isolation with atomic batch claim and crash watchdog. | SQL Server is the sole durable authority. Absence of a Redis key never grants authorization. RCSI index seek takes <0.2ms. | `RedisUnavailableAfterSqlRevocationTests`<br>`StalePositiveRedisCacheTests`<br>`StoreSwitchMultiNodeRejectionTests`<br>`StaleVersionRejectionTests` | **RESOLVED** |
| **3** | **Personal PIN Policy & Validation** | **OWNER APPROVED (Fixed 6 Digits):** Exactly 6 digits. Leading zeros allowed. String model. Precise normalization (trim whitespace, reject internal whitespace, map Arabic-Indic digits to ASCII, reject non-digits). | Fixed 6 digits provides $10^6$ combinations. Normalization handles Egyptian Arabic layouts. | `PinPolicyValidationTests`<br>`WeakPinRejectionTests`<br>`ArabicDigitNormalizationTests` | **RESOLVED — OWNER APPROVED** |
| **4** | **Rate Limiting vs Lockout Separation** | Terminal-level rate limiting throttles requests (HTTP 429) without locking hardware; lockout is strictly per-membership. Cashier can clear lockout via Password fallback. | Prevents denial of service on shared physical POS terminals. | `DistributedRateLimiterTests`<br>`SharedTerminalContinuityTests`<br>`LockoutRecoveryTests` | **RESOLVED** |
| **5** | **Fail-Fast Existing User Migration** | Separated unmapped users (0 membership rows) from pending memberships. Added 4 fail-fast abort conditions in migration. Preserved `AppUser.Id` as `int`. | Eliminates accidental tenant assignment and guarantees data integrity. | `MigrationFailFastTests`<br>`UnmappedUserSeparationTests` | **RESOLVED** |
| **6** | **Legacy Roles.Admin Audit & Separation** | Produced comprehensive 14-item evidence table replacing all `Roles.Admin` checks with explicit policies (`Purchases.CancelReceived`, `Users.Manage`, `Platform.AdminOnly`). | Separates platform and store security boundaries. Preserves Admin-only purchase cancellation rule. | `RoleHierarchyAuthorizationTests`<br>`PurchaseCancellationSecurityTests` | **RESOLVED** |
| **7** | **Lost Pepper Recovery Protocol** | Tripartite incident protocol distinguishes temporary outages (fail-closed HTTP 503, no resets), permanent loss (re-enrollment via Password), and compromise (rotate to `v2`, session revocation). | Guarantees business continuity and cryptographic soundness under all failure scenarios. | `LostPepperRecoveryTests`<br>`PepperCompromiseIncidentTests` | **RESOLVED** |

---

## 12. Final Security Invariants and Failure-Mode Analysis

The following 10 mandatory security invariants govern the Phase 04 implementation across all failure modes:

| Invariant ID | Security Invariant / Failure Mode | Architectural Mechanism | Enforcement Layer | Failure Behavior / Handling |
|:---|:---|:---|:---|:---|
| **INV-01** | **Direct Redis Write Failure After SQL Commit** | Synchronous Redis write post-SQL commit with fail-closed return | Application / Controller | If Redis write fails post-commit, request returns **HTTP 503 Service Unavailable**; outbox processor asynchronously repairs Redis cache. Client is never issued active token until Redis is updated. |
| **INV-02** | **Stale Positive Cache on Concurrent Nodes** | Authoritative SQL Session Validation + Fast-Path Negative Redis Cache | SQL Server / Middleware | SQL Server is the sole durable authority. A request without a negative Redis marker authoritatively verifies `s.IsActive` and `TokenVersion` in SQL Server (<0.2ms). Old store tokens or revoked sessions are rejected across ALL nodes with HTTP 401 immediately (0.0 ms stale window). |
| **INV-03** | **Multi-Node Race on Session Invalidation** | Atomic Redis SET (`NX` / `XX` with TTL) + database monotonic version increment | Redis / SQL Server | Highest version wins; SQL Server transaction serializes state change; Outbox guarantees eventual delivery to all nodes. |
| **INV-04** | **Duplicate Outbox Event Dispatch** | Idempotent event consumer (`SET session:{id}:revoked true EX 960`) | Outbox Processor / Redis | Duplicate delivery is a safe no-op; Redis TTL refreshed; no state corruption or unintended session resurrection possible. |
| **INV-05** | **Out-of-Order Outbox Event Delivery** | Version-gated updates (`SET IF version > cached_version`) | Outbox Processor / Redis | Older events cannot overwrite newer session or token version state in Redis. |
| **INV-06** | **Outbox Poison Message / Failure Exhaustion** | 4-state lifecycle (`Pending`, `Processing`, `Processed`, `DeadLetter`) with backoff | SQL Server Table | After 5 failed attempts, message moves to `DeadLetter` (`DeadLetteredAtUtc = GETUTCDATE()`), excluded from polling query, triggering Critical SIEM alert. |
| **INV-07** | **Dead-Letter Replay Safety** | Dedicated manual operator replay endpoint | Admin API / Outbox Processor | Replay resets `Status = 'Pending'`, `AttemptCount = 0`, `NextAttemptAtUtc = GETUTCDATE()`; idempotency guarantees safe replay. |
| **INV-08** | **Temporary Key Vault / Pepper Outage** | Fail-closed PIN verification (`PepperUnavailableException`) | Crypto / API Gateway | Returns **HTTP 503 Service Unavailable**; never resets PINs or drops to unpeppered hash; hashes preserved; normal operation resumes upon Key Vault reconnection. |
| **INV-09** | **Permanent Pepper Loss Disaster Recovery** | Controlled re-enrollment via primary credentials | Identity Service / Database | Affected memberships transitioned to `PendingPinEnrollment`; users authenticate with Password and enroll new PIN under active pepper; zero invoice or transaction data altered. |
| **INV-10** | **Pepper Compromise Incident Protocol** | Pepper rotation (`v2`), session revocation, re-enrollment | Identity Service / Outbox | Active sessions immediately revoked in Redis; memberships marked `PendingPinEnrollment`; users re-authenticate via Password; deprecated pepper `v1` expunged. |

---

## 13. Concurrency, Fencing & Worker Lease Guarantees

### 13.1 In-Flight Request Safety & Complete Mutation Fencing Inventory

#### Authoritative Command Count Reconciliation (35 Production + 2 Legacy + 5 Proposed New = 42 Items)
An exhaustive codebase audit investigated and resolved the prior discrepancy between 37 commands and the 1–40 matrix:
- **Physical Source Code Audit:** `Backend/src/PosSystem.Application/Features` contains exactly **37 physical `Command.cs` source files**.
- **Discrepancy Cause:** An earlier conceptual matrix numbered rows 1–40 by combining 34 Category A commands, 1 legacy command (`ChangeSharedPinCommand`), and 5 proposed Phase 04 commands, while accidentally omitting `LoginCommand` and `PinLoginCommand`.
- **Authoritative Classification:**
  - **Category A (Existing Active Production Handlers):** Exactly **35 handlers** verified in source code.
  - **Category B (Existing Legacy Handlers):** Exactly **2 handlers** present in source code (`PinLoginCommand` and `ChangeSharedPinCommand`).
  - **Subtotal Physically Present Handlers:** Exactly **37 handlers** ($35 + 2 = 37$).
  - **Category C (Proposed New Phase 04 Handlers):** Exactly **5 handlers** (`SwitchActiveStoreCommand`, `EnrollPersonalPinCommand`, `LockSessionCommand`, `UnlockSessionCommand`, `RevokeSessionCommand`).
  - **Overall Reconciled Total:** Exactly **42 handlers**.
- **Source Verification Status:** Exactly **37 out of 37 existing handlers (100%)** were directly inspected and verified in source code. Exactly **0 handlers** could not be verified.

#### Source Audit Evidence on Existing Transaction Boundaries vs. Planned Phase 04 Behavior
- **Existing Production Code Reality:**
  - **Only 3 handlers** currently manage explicit database transactions (`await _context.BeginTransactionAsync(...)`): `CompleteSaleCommandHandler`, `AddPaymentToInvoiceCommandHandler`, and `ProcessSaleReturnCommandHandler`.
  - **34 existing handlers** rely solely on EF Core single-call implicit transactions within `SaveChangesAsync()`.
  - **Multi-SaveChanges Anomaly in Production:** `CreateUserCommandHandler` contains 2 sequential `SaveChangesAsync()` calls without an explicit transaction, creating a risk where `AppUser` is committed but permissions fail. (`GenerateProductBarcode` and `RegisterManualProductBarcode` contain 2 conditional calls in exclusive branches; `LoginCommand` contains 4 conditional calls in bootstrap branches).
  - **Zero Handlers Validate Sessions:** In existing source code, session validation is handled solely at request ingress via ASP.NET Core `[Authorize]` attributes; zero handlers check session or membership state.
- **Planned Phase 04 Transaction Boundary & Fencing Standard:**
  - All state-mutating handlers will execute within explicit `IDbContextTransaction` boundaries (or bind to existing explicit transactions).
  - Every state-mutating handler will validate **BOTH** `TerminalSessions` ($IsActive=1, IsLocked=0, SessionVersion$) and `TenantMemberships` ($IsActive=1, Status='Active', TokenVersion$, permission checks) using `WITH (UPDLOCK, HOLDLOCK, ROWLOCK)`.
  - If a concurrent session termination, store switch, or membership deactivation occurs, the shared transaction rolls back cleanly, throwing `SessionTerminatedException` (HTTP 401/423).

| # | Actual Command Class & Source Path | Actual Handler Name | Classif. | State Mutation Description | Existing Source Transaction Boundary | Planned Phase 04 Transaction Boundary & Auth Integration | Required Policy | Required Automated Test |
|:---:|:---|:---|:---:|:---|:---|:---|:---|:---|
| **1** | `Features/Pos/Commands/CompleteSale/CompleteSaleCommand.cs` | `CompleteSaleCommandHandler` | Cat A | Creates `SalesInvoice`, creates lines, deducts stock, records payment / customer balance. | **Explicit Tx Present** (`BeginTransactionAsync`), 1 SaveChanges. | Binds `TerminalSessions` & `TenantMemberships` validation to existing explicit tx. | `Sales.Create` | `ConcurrentSaleAndStoreSwitchTests`<br>`ConcurrentSaleAndTerminalLockTests` |
| **2** | `Features/Pos/Commands/SaveSalesDraft/SaveSalesDraftCommand.cs` | `SaveSalesDraftCommandHandler` | Cat A | Creates or updates sales draft invoice and lines based on `Id.HasValue`. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Sales.Drafts` | `ConcurrentDraftMutationAndRevocationTests` |
| **3** | `Features/Pos/Commands/DeleteDraft/DeleteDraftCommand.cs` | `DeleteDraftCommandHandler` | Cat A | Deletes sales draft invoice and draft items. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Sales.Drafts` | `ConcurrentDraftDeleteAndSessionRevocationTests` |
| **4** | `Features/Pos/Commands/AddPaymentToInvoice/AddPaymentToInvoiceCommand.cs` | `AddPaymentToInvoiceCommandHandler` | Cat A | Records payment on invoice, updates invoice balance, adjusts customer credit. | **Explicit Tx Present** (`BeginTransactionAsync`), 1 SaveChanges. | Binds session & membership check to existing explicit tx. | `Sales.Payments` | `ConcurrentPaymentAndSessionRevocationTests` |
| **5** | `Features/Returns/Commands/ProcessSaleReturnCommand.cs` | `ProcessSaleReturnCommandHandler` | Cat A | Restocks `InventoryItems`, creates `ReturnInvoice`/items, records refund/credit. | **Explicit Tx Present** (`BeginTransactionAsync`), 1 SaveChanges. | Binds session & membership check to existing explicit tx. | `Sales.Returns` | `ConcurrentReturnAndRevocationTests` |
| **6** | `Features/Purchases/Commands/CreatePurchaseInvoice/CreatePurchaseInvoiceCommand.cs` | `CreatePurchaseInvoiceCommandHandler` | Cat A | Creates draft purchase invoice and lines. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Purchases.Create` | `ConcurrentPurchaseDraftAndSessionExpiryTests` |
| **7** | `Features/Purchases/Commands/ConfirmPurchaseReceiving/ConfirmPurchaseReceivingCommand.cs` | `ConfirmPurchaseReceivingCommandHandler` | Cat A | Increases inventory stock, updates product cost, credits supplier balance. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Purchases.Receive` | `ConcurrentPurchaseReceivingAndRevocationTests` |
| **8** | `Features/Purchases/Commands/UpdateReceivedPurchaseInvoice/UpdateReceivedPurchaseInvoiceCommand.cs` | `UpdateReceivedPurchaseInvoiceCommandHandler` | Cat A | Modifies quantities/costs, adjusts stock deltas, recalculates supplier balance. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Purchases.UpdateReceived` | `ConcurrentPurchaseUpdateAndRevocationTests` |
| **9** | `Features/Purchases/Commands/CancelReceivedPurchaseInvoice/CancelReceivedPurchaseInvoiceCommand.cs` | `CancelReceivedPurchaseInvoiceCommandHandler` | Cat A | Reverses inventory stock additions (ADR-004), cancels invoice, reverses supplier balance. | Implicit Tx (1 SaveChanges). Existing role check: `Roles.Admin`. | Upgrades to explicit tx; binds session/membership check; policy `TenantOwner ONLY`. | `Purchases.CancelReceived`<br>(**TenantOwner ONLY**) | `PurchaseCancellationSecurityTests` |
| **10** | `Features/Purchases/Commands/DeleteDraftPurchaseInvoice/DeleteDraftPurchaseInvoiceCommand.cs` | `DeleteDraftPurchaseInvoiceCommandHandler` | Cat A | Deletes draft purchase invoice and items. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Purchases.Delete` | `ConcurrentPurchaseDeleteAndRevocationTests` |
| **11** | `Features/Customers/Commands/CreateCustomer/CreateCustomerCommand.cs` | `CreateCustomerCommandHandler` | Cat A | Inserts customer entity. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Customers.Create` | `CustomerCreationAuthorizationTests` |
| **12** | `Features/Customers/Commands/UpdateCustomer/UpdateCustomerCommand.cs` | `UpdateCustomerCommandHandler` | Cat A | Updates customer profile and credit limit. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Customers.Update` | `CustomerUpdateAuthorizationTests` |
| **13** | `Features/Customers/Commands/DeleteCustomer/DeleteCustomerCommand.cs` | `DeleteCustomerCommandHandler` | Cat A | Soft deletes customer (`IsDeleted = true`). | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Customers.Delete` | `CustomerDeleteAuthorizationTests` |
| **14** | `Features/Customers/Commands/AdjustCustomerBalance/AdjustCustomerBalanceCommand.cs` | `AdjustCustomerBalanceCommandHandler` | Cat A | Manually adjusts balance, appends to `CustomerBalanceHistory`. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Customers.CreditManage` | `ConcurrentCustomerBalanceAndSwitchStoreTests` |
| **15** | `Features/Products/Commands/CreateProduct/CreateProductCommand.cs` | `CreateProductCommandHandler` | Cat A | Inserts product record. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Products.Create` | `ProductCreationAuthorizationTests` |
| **16** | `Features/Products/Commands/UpdateProduct/UpdateProductCommand.cs` | `UpdateProductCommandHandler` | Cat A | Updates product pricing, category, reorder point. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Products.Update` | `ProductUpdateAuthorizationTests` |
| **17** | `Features/Products/Commands/DeleteProduct/DeleteProductCommand.cs` | `DeleteProductCommandHandler` | Cat A | Soft deletes product (`IsDeleted = true`). | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Products.Delete` | `ProductDeleteAuthorizationTests` |
| **18** | `Features/Barcodes/Commands/GenerateProductBarcode/GenerateProductBarcodeCommand.cs` | `GenerateProductBarcodeCommandHandler` | Cat A | Generates barcode, updates `BarcodeReservation` and history. | Implicit Tx (2 exclusive branches, 1 SaveChanges per execution). | Upgrades to explicit tx; binds session & membership check. | `Products.Update` | `BarcodeGenerationAuthorizationTests` |
| **19** | `Features/Barcodes/Commands/RegisterManualProductBarcode/RegisterManualProductBarcodeCommand.cs` | `RegisterManualProductBarcodeCommandHandler` | Cat A | Binds manual barcode number, updates reservation/history. | Implicit Tx (2 exclusive branches, 1 SaveChanges per execution). | Upgrades to explicit tx; binds session & membership check. | `Products.Update` | `BarcodeRegistrationAuthorizationTests` |
| **20** | `Features/Categories/Commands/CreateCategory/CreateCategoryCommand.cs` | `CreateCategoryCommandHandler` | Cat A | Inserts category entity. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Categories.Create` | `CategoryCreationAuthorizationTests` |
| **21** | `Features/Categories/Commands/UpdateCategory/UpdateCategoryCommand.cs` | `UpdateCategoryCommandHandler` | Cat A | Updates category name. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Categories.Update` | `CategoryUpdateAuthorizationTests` |
| **22** | `Features/Categories/Commands/DeleteCategory/DeleteCategoryCommand.cs` | `DeleteCategoryCommandHandler` | Cat A | Soft deletes category. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Categories.Delete` | `CategoryDeleteAuthorizationTests` |
| **23** | `Features/Suppliers/Commands/CreateSupplier/CreateSupplierCommand.cs` | `CreateSupplierCommandHandler` | Cat A | Inserts supplier entity. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Suppliers.Create` | `SupplierCreationAuthorizationTests` |
| **24** | `Features/Suppliers/Commands/UpdateSupplier/UpdateSupplierCommand.cs` | `UpdateSupplierCommandHandler` | Cat A | Updates supplier fields. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Suppliers.Update` | `SupplierUpdateAuthorizationTests` |
| **25** | `Features/Suppliers/Commands/DeleteSupplier/DeleteSupplierCommand.cs` | `DeleteSupplierCommandHandler` | Cat A | Soft deletes supplier. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Suppliers.Delete` | `SupplierDeleteAuthorizationTests` |
| **26** | `Features/Settings/Commands/UpdateAutoLockSettingCommand.cs` | `UpdateAutoLockSettingCommandHandler` | Cat A | Updates `AutoLockTimeoutMinutes` in `SystemAuthSetting`. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Settings.ManageAutoLock` | `AutoLockSettingUpdateTests` |
| **27** | `Features/Users/Commands/CreateUser/CreateUserCommand.cs` | `CreateUserCommandHandler` | Cat A | Creates user and section permissions. | **Multi-SaveChanges Anomaly** (2 sequential SaveChanges, no tx). | Upgrades to explicit tx wrapping user & membership creation. | `Users.Manage` | `UserCreationAuthorizationTests` |
| **28** | `Features/Users/Commands/UpdateUser/UpdateUserCommand.cs` | `UpdateUserCommandHandler` | Cat A | Updates user details, email, name. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Users.Manage` | `UserUpdateAuthorizationTests` |
| **29** | `Features/Users/Commands/DeleteUser/DeleteUserCommand.cs` | `DeleteUserCommandHandler` | Cat A | Soft deletes user, deactivates memberships, `TokenVersion++`. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | `Users.Manage` | `UserDeleteAuthorizationTests` |
| **30** | `Features/Users/Commands/ResetUserPassword/ResetUserPasswordCommand.cs` | `ResetUserPasswordCommandHandler` | Cat A | Admin resets password; increments target user's `TokenVersion`. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check; enqueues outbox. | `Users.Manage` | `UserPasswordResetAuthorizationTests` |
| **31** | `Features/Users/Commands/ToggleUserStatus/ToggleUserStatusCommand.cs` | `ToggleUserStatusCommandHandler` | Cat A | Toggles active status; increments target user's `TokenVersion`. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check; enqueues outbox. | `Users.Manage` | `ToggleUserStatusAuthorizationTests` |
| **32** | `Features/Users/Commands/UpdateUserSections/UpdateUserSectionsCommand.cs` | `UpdateUserSectionsCommandHandler` | Cat A | Modifies user permissions; increments `TokenVersion`. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check; enqueues outbox. | `Users.Manage` | `UpdateUserSectionsAuthorizationTests` |
| **33** | `Features/Auth/Commands/Login/LoginCommand.cs` | `LoginCommandHandler` | Cat A | Authenticates phone+password; handles admin bootstrap. | Implicit Tx (4 conditional SaveChanges for admin bootstrap). | Creates `TerminalSession` & `RefreshToken` inside explicit tx on successful login. | Anonymous / Public | `LoginAuthenticationTests` |
| **34** | `Features/Auth/Commands/UpdatePersonalProfile/UpdatePersonalProfileCommand.cs` | `UpdatePersonalProfileCommandHandler` | Cat A | Self-updates authenticated user's name and phone. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check. | Authenticated Self | `PersonalProfileAuthorizationTests` |
| **35** | `Features/Auth/Commands/ChangePassword/ChangePasswordCommand.cs` | `ChangePasswordCommandHandler` | Cat A | Self-changes password; updates hash and increments `TokenVersion`. | Implicit Tx (1 SaveChanges). | Upgrades to explicit tx; binds session & membership check; enqueues outbox. | Authenticated Self | `ChangePasswordRevocationTests` |
| **36** | `Features/Auth/Commands/PinLogin/PinLoginCommand.cs` | `PinLoginCommandHandler` | Cat B (Legacy) | Authenticates using shared system PIN against `SystemAuthSetting`. | Read-only auth (0 SaveChanges). Violates ADR-005. | **EXCISED IN PHASE 04**. Replaced by terminal unlock on active sessions. | Excised | `PinLoginDeprecationTests` |
| **37** | `Features/Auth/Commands/ChangeSharedPin/ChangeSharedPinCommand.cs` | `ChangeSharedPinCommandHandler` | Cat B (Legacy) | Updates shared system PIN in `SystemAuthSetting`. | Implicit Tx (1 SaveChanges). | **DEPRECATED IN PHASE 04**. Superseded by personal PIN enrollment. | Superseded | `SharedPinDeprecationTests` |
| **38** | `Features/Auth/Commands/SwitchActiveStore/SwitchActiveStoreCommand.cs` | `SwitchActiveStoreCommandHandler` | Cat C (Phase 04 New) | Two-phase store switch: commits session revocation & target session/RT; mints tokens post-commit. | Not yet in source. | Explicit `IDbContextTransaction` commits DB state first; tokens minted post-commit. Idempotent recovery. | `Store.Switch` | `ConcurrentStoreSwitchVsSaleCompletionTests`<br>`StoreSwitchPostCommitTokenIssuanceTests`<br>`StoreSwitchIdempotentRecoveryTests` |
| **39** | `Features/Auth/Commands/EnrollPersonalPin/EnrollPersonalPinCommand.cs` | `EnrollPersonalPinCommandHandler` | Cat C (Phase 04 New) | Enrolls 6-digit personal PIN (PBKDF2-HMAC-SHA512, 220k rounds) for target membership. | Not yet in source. | Explicit `IDbContextTransaction`: updates hash/salt, activates membership, enqueues outbox event. | `Pin.Enroll` | `PersonalPinEnrollmentTests` |
| **40** | `Features/Auth/Commands/LockSession/LockSessionCommand.cs` | `LockSessionCommandHandler` | Cat C (Phase 04 New) | Locks active terminal session (`IsLocked = 1`). | Not yet in source. | Explicit `IDbContextTransaction`: updates lock status, increments SessionVersion, enqueues outbox. | `Session.Lock` | `SessionLockStateFencingTests` |
| **41** | `Features/Auth/Commands/UnlockSession/UnlockSessionCommand.cs` | `UnlockSessionCommandHandler` | Cat C (Phase 04 New) | Unlocks locked session via personal PIN verification. | Not yet in source. | Explicit `IDbContextTransaction`: validates PIN, updates `IsLocked = 0`, increments SessionVersion. | `Session.Unlock` | `SessionUnlockStateFencingTests` |
| **42** | `Features/Auth/Commands/RevokeSession/RevokeSessionCommand.cs` | `RevokeSessionCommandHandler` | Cat C (Phase 04 New) | Explicit logout: marks session `IsActive = 0`, revokes RTs. | Not yet in source. | Explicit `IDbContextTransaction`: revokes session and RTs, increments version, enqueues outbox. | `Session.Revoke` | `SessionExplicitRevocationTests` |


---

### 13.2 Accepted Confidentiality Behavior for In-Flight Read Requests
In-flight read queries (e.g. `GET /api/v1/products`, `GET /api/v1/sales/history`, `GET /api/v1/customers/balances`) authorized at request ingress that complete while a session is concurrently revoked return read data valid at request initiation. This eventual consistency for read queries is accepted because:
- No financial balances, inventory counts, or credentials are mutated.
- Zero cash or inventory is transferred.
- Any subsequent state-mutating command attempted with that token will immediately fail at middleware ingress or within the database transaction fence.
- Read queries over HTTPS are safe from interception, and Access Tokens expire within 15 minutes.

---

### 13.3 SQL Server Locking Guarantees, Lock Escalation & Realistic Deadlock Policies

#### 1. Audit of Explicit and Implicit Locks Across Operations
In complex multi-entity transactions, operations acquire both explicit and implicit locks:
- **`CompleteSaleCommand`:** Acquires explicit `U` locks on `TerminalSessions` and `TenantMemberships`. When inserting `SalesInvoices`, SQL Server acquires implicit `S` locks on foreign keys (`Tenants`, `Customers`, `AppUsers`), `X` locks on the new invoice row, and `X` locks on non-clustered index keys. When updating stock in `InventoryItems`, it acquires `U` $\rightarrow$ `X` locks on item rows and associated index leaf keys.
- **`SwitchStoreCommand`:** Acquires explicit `U` $\rightarrow$ `X` lock on `TerminalSessions` where `Id = @OldSessionId`, implicit `S` locks on foreign keys, `X` lock on the new session row, and `X` lock on `SecurityOutboxMessages`.
- **`DeactivateMembershipCommand`:** Acquires explicit `U` $\rightarrow$ `X` lock on target `TenantMemberships`, updates all active sessions for that member to `IsActive = 0` (acquiring multiple `U` $\rightarrow$ `X` row locks on `TerminalSessions`), and inserts outbox messages.

#### 2. Removing Unsupported "Deadlock-Free" Claims
In SQL Server, **deadlocks cannot be declared mathematically impossible**.
Even with strict top-level lock ordering (Tier 1 `TerminalSessions` $\rightarrow$ Tier 2 `TenantMemberships` $\rightarrow$ Tier 3 Domain Entities), deadlocks can still emerge under high concurrency due to:
1. **Implicit Foreign Key Validation:** Inserting a child row acquires shared locks (`S`) on parent rows. If another transaction holds an exclusive lock on that parent or attempts to update it, lock conversion deadlocks (`S` waiting for `X` while holding another lock) can occur.
2. **Non-Clustered Index Key Maintenance:** Updating `InventoryItems.StockQuantity` or inserting `SalesInvoices` updates secondary indexes (e.g. `IX_InventoryItems_TenantId_Barcode`). Index locks are acquired in the order of the secondary index keys, which can interleave with concurrent scans or adjustments in opposite physical page order.
3. **Lock Conversion Cycles:** A transaction holding a shared or update lock attempting to promote to an exclusive lock (`U` $\rightarrow$ `X`) concurrently with another transaction doing the same on adjacent keys within the same index page.

#### 3. Realistic Deadlock Prevention and Transient Fault Retry Policy
Because deadlocks are a natural concurrency phenomenon in high-throughput ACID database engines, Finzone implements an enterprise-grade **Deadlock Detection & Retry Strategy**:

1. **Deadlock Victim Handling:** SQL Server automatically detects cycles in its lock wait-for graph, chooses the transaction with the lowest rollback cost as the deadlock victim, terminates it, and throws `SqlException` with error code **1205** (`Transaction was deadlocked on resources with another process and has been chosen as the deadlock victim. Rerun the transaction.`).
2. **Execution Strategy via Polly / EF Core:**
   All state-mutating command handlers execute through an EF Core `ExecutionStrategy` configured with deadlock retry policies:
   - **Max Retry Count:** Exactly 3 retry attempts.
   - **Backoff Algorithm:** Exponential backoff with full jitter:
     $$\text{Delay} = \text{Random}(0, \min(200\text{ms}, 25\text{ms} \times 2^{\text{attempt}}))$$
     Full jitter breaks concurrency synchronization and prevents thundering herd retries.
3. **Transaction Re-Execution Invariant:**
   On deadlock retry, **the entire transaction block is re-executed from the very beginning**:
   - The session and membership verification query re-runs inside the fresh transaction.
   - If the concurrent transaction that caused the deadlock was `SwitchStoreCommand` (which committed session revocation), the retried transaction's revalidation check reads `IsActive = 0`.
   - The transaction immediately rolls back and throws `SessionTerminatedException` (HTTP 401). It **never** blindly re-executes business writes under a revoked session!
4. **Deadlock Telemetry:** Deadlock retries emit structured operational log `DATABASE_DEADLOCK_TRANSIENT_RETRY` with correlation ID, command name, and attempt count.

#### 4. Re-Evaluation of SQL Server Lock Escalation: Default vs. DISABLE

##### Architectural Context & Mechanics:
In SQL Server, lock escalation converts many fine-grained locks (Row/Page) into a coarse Table-level exclusive lock (`X` or `S`).
- **Trigger Condition:** SQL Server initiates lock escalation when a **single Transact-SQL statement acquires $\ge 5,000$ locks on a single table**, or when lock memory consumption exceeds dynamic thresholds.
- **Available Settings on Tables:**
  - `TABLE` (Default): Escalates row/page locks to a table lock upon reaching 5,000 locks in a single statement.
  - `AUTO`: Escalates to partition-level lock on partitioned tables; on non-partitioned tables, defaults to `TABLE`.
  - `DISABLE`: Forbids lock escalation completely; forces SQL Server to retain individual row/page locks regardless of statement size.

##### Comprehensive Comparison: Default (`TABLE`) vs. `DISABLE`:

| Evaluation Dimension | Default (`LOCK_ESCALATION = TABLE`) | `LOCK_ESCALATION = DISABLE` |
|:---|:---|:---|
| **OLTP Point-Lookup Behavior** | Every session validation query is a clustered index seek (`WHERE Id = @Id`), acquiring **exactly 1 row lock** per statement. 500 concurrent registers each holding 1 row lock **never aggregate to 5,000 locks** (threshold is strictly evaluated per-statement, not across transactions). Escalation **never occurs** during normal OLTP checkout. | Identical row lock behavior for point lookups. Row locks held per terminal. |
| **Lock Memory Footprint** | SQL Server consumes ~96 to 128 bytes per lock resource + lock owner on 64-bit systems.<br>At peak load (500 active registers): $500 \times 96\text{ bytes} \approx 48\text{ KB}$ of memory. Completely negligible. | Holds individual row locks even during mass operations. For 50,000 rows: $\approx 4.8\text{ MB}$. For 500,000 rows: $\approx 48\text{ MB}$. |
| **Operational Risk (Mass Purge / Batch Job)** | If a background session cleanup job executes an unbatched statement: `DELETE FROM TerminalSessions WHERE TerminatedAtUtc < @cutoff;`, acquiring $\ge 5,000$ locks, SQL Server escalates to a `TABLE` lock. All active POS registers across all stores are blocked until the purge statement completes. | If an unbatched delete touches 500,000 rows, SQL Server holds 500,000 row locks. Table lock is avoided, but server risks memory pressure and lock manager hash table contention. |
| **DBA & Platform Standard Compliance** | Standard SQL Server behavior. Predictable memory management. Follows Microsoft SQL Server best practices. | Non-standard override. Requires DBA exception; can cause out-of-memory if rogue unindexed maintenance script executes. |

##### Final Engineering Recommendation & Authoritative SQL Cleanup Strategy:
**Maintain the default `LOCK_ESCALATION = TABLE` for `TerminalSessions`, reinforced by realistic configurable batching and bottom-up child table pruning:**

1. **Retraction of False Guarantees:** Claims that a `DELETE TOP (1000)` batch "guarantees zero lock escalation" or "absolutely prevents lock escalation" are false under SQL Server architecture and are formally retracted. Lock escalation can be triggered by memory pressure thresholds, unindexed clustered index scans on `TerminalSessions`, or foreign-key validation scans on referencing child tables (`RefreshTokens`, `StoreSwitchOperations`).
2. **Authoritative SQL Cleanup Strategy:**
   - **Configurable Batch Sizing:** Cleanup routines must use configurable batch sizing (`@BatchSize INT = 500` to `1000`, default 500 in high-concurrency environments).
   - **Inter-Batch Yield Pause & Log Growth Limitations:**
     - An explicit delay (`WAITFOR DELAY '00:00:00.050'` — 50ms) MUST execute between batches to yield CPU slices and release row/page locks held by each batch.
     - **Architectural Limitations:** `WAITFOR DELAY` alone **does not guarantee log truncation or prevent transaction log truncation starvation**. In SQL Server (Full recovery model), transaction log space is only truncated and reclaimed during active transaction log backups (`log_reuse_wait_desc = LOG_BACKUP`). If log backups are stalled or a concurrent long-running transaction holds the Active Log Open, the transaction log will continue expanding regardless of inter-batch delays. Furthermore, batch deletes generate Write-Ahead Logging (WAL) traffic, which can elevate `WRITELOG` wait states under disk I/O pressure. Scheduled log backup cadences and log size alerts remain mandatory.
   - **Bottom-Up Referential Cleanup (Child Tables First):**
     Direct deletion from parent `TerminalSessions` while child records exist is strictly forbidden, as foreign key checks on child tables acquire additional shared/exclusive locks and can force table scans.
     ```sql
     -- Step 1: Clean expired child RefreshTokens
     DELETE TOP (@BatchSize) FROM RefreshTokens
     WHERE ExpiresAtUtc < DATEADD(DAY, -30, GETUTCDATE());

     -- Step 2: Clean expired child StoreSwitchOperations
     DELETE TOP (@BatchSize) FROM StoreSwitchOperations
     WHERE ExpiresAtUtc < DATEADD(DAY, -7, GETUTCDATE());

     -- Step 3: Clean terminated parent TerminalSessions
     DELETE TOP (@BatchSize) FROM TerminalSessions
     WHERE IsActive = 0 AND TerminatedAtUtc < DATEADD(DAY, -30, GETUTCDATE());
     ```
   - **Mandatory Dedicated Index Support:**
     Pure index seeks are strictly required to avoid range or table scans:
     `CREATE NONCLUSTERED INDEX IX_TerminalSessions_Cleanup ON TerminalSessions(TerminatedAtUtc) WHERE IsActive = 0;`
     `CREATE NONCLUSTERED INDEX IX_RefreshTokens_Cleanup ON RefreshTokens(ExpiresUtc);`
     `CREATE NONCLUSTERED INDEX IX_StoreSwitchOperations_Cleanup ON StoreSwitchOperations(ExpiresAtUtc) WHERE Status IN ('Completed', 'Expired', 'Compromised');`
   - **Deadlock Priority & Blocking Limitations:**
     - Cleanup jobs MUST set `SET DEADLOCK_PRIORITY LOW;`.
     - **Architectural Limitations:** `DEADLOCK_PRIORITY LOW` **only** resolves true cyclic deadlocks detected by the SQL Server lock engine by designating the cleanup job as the 1205 victim, allowing concurrent cashier checkouts to complete.
     - However, it **does not prevent normal lock contention, wait queues, or transient blocking**. While the cleanup statement executes, it holds `IX` and `X` locks on index keys and pages; cashier checkouts accessing those same pages will experience standard lock waits (`LCK_M_U`, `LCK_M_X`, `LCK_M_S`) until the batch commits. It does not provide 'zero cashier disruption' or 'zero cashier blocking'. Jobs must run off-peak with 500-row batches and Polly retry policies.
   - **Maintenance Retry Behavior:**
     Cleanup jobs implement transient error retry (up to 3 retries with jittered backoff: 100ms–500ms) upon encountering deadlock 1205.
3. **Preservation of `LOCK_ESCALATION = TABLE`:**
   - The default `LOCK_ESCALATION = TABLE` is preserved as the approved architectural decision.
   - Overriding to `DISABLE` or `AUTO` introduces severe memory pressure risks, increases lock manager hash table bloat, and is prohibited unless empirical Extended Events telemetry during production load demonstrates severe, unresolvable blocking.
4. **Telemetry & Monitoring Requirements:**
   - SQL Server Extended Events session tracking `sqlserver.lock_escalation` and `sqlserver.xml_deadlock_report`.
   - DMV monitoring of lock wait times via `sys.dm_tran_locks` and `sys.dm_os_wait_stats` (tracking `LCK_M_X`, `LCK_M_U`).
   - Structured cleanup progress logs recording batch duration, rows purged per second, and retry events.

#### 5. Executable Concurrency & Deadlock Test Scenarios
- `SqlCleanup_ConcurrentCashierCheckout_CleanupSelectedAsDeadlockVictim`: Simulates high-frequency cashier checkouts on `TerminalSessions` concurrent with 500-row cleanup batch. Injects lock inversion; verifies cleanup job with `DEADLOCK_PRIORITY LOW` selected as 1205 victim; cashier checkout commits successfully; cleanup worker retries via Polly without operator impact.
- `SqlCleanup_TransientLockBlockingMeasurement_CheckoutWaitTimeBounded`: Runs 500-row batched delete with 50ms pause while 100 concurrent cashier sessions execute validation seeks. Captures DMV wait times (`sys.dm_os_waiting_tasks`); evaluates against documented acceptable limits: cashier lock wait latency (`LCK_M_U` / `LCK_M_S`) remains P95 $< 15\text{ms}$ and P99 $< 50\text{ms}$ under baseline storage, with zero query timeouts ($< 30\text{s}$). Throttles batch down to 100 rows if P99 exceeds 100ms.
- `SqlCleanup_TransactionLogPressureSimulation_LogFlushAndReuse`: Simulates purging 50,000 expired session/token records across 100 consecutive batches with 50ms pauses under concurrent OLTP writes. Measures `WRITELOG` wait durations; confirms WAL flushes do not starve OLTP commits; verifies log reuse occurs upon log backup.
- `SqlCleanup_ReferentialIntegrityChildFirstDeletion_NoConstraintViolationsOrTableLocks`: Concurrently creates active sessions while cleanup deletes child `RefreshTokens` and parent `TerminalSessions`. Bottom-up ordering prunes child rows before parent rows; zero foreign key constraint violations; monitors `sys.dm_tran_locks` to observe absence of child-table lock escalation under representative concurrency.
- `LockEscalationThresholdLoadTests`: Representative load test: 100 concurrent simulated POS registers scanning and checking out up to 500 RPS; monitors Extended Event `sqlserver.lock_escalation` and `sys.dm_tran_locks`. Statement lock counts remain $\le 2$ locks per statement (far below 5,000 threshold); lock memory remains $< 1\%$; table lock escalation events on `TerminalSessions` remain at 0 under representative load while remaining fully observable via telemetry.
- `BatchedCleanupLockImpactTests`: Executes the batched 500-row session cleanup script concurrently with 500 checkout validation queries; measures latency distribution to ensure P95 checkout latency remains $< 15\text{ms}$ and no table locks are observed on `TerminalSessions`.

---

### 13.4 Redis Expiration, Tombstone Handling & Revocation Safety
- **Acknowledgement of Stale State:** Redis may temporarily contain stale state during TTL expiration, network latency, or worker pauses.
- **Zero Authorization Authority:** Redis is strictly an acceleration negative cache, **NEVER an authorization authority**.
- Redis cache misses, expired keys, or evicted tombstones **NEVER authorize a request**. All non-negative outcomes fall through to SQL Server.
- If a Redis tombstone (`session:{id}:state`, TTL = 960s) expires, subsequent requests query SQL Server, observe `IsActive = 0`, and reject with HTTP 401.
- If a delayed outbox event (`SessionUnlocked`, $v=2$) arrives in Redis after tombstone expiration, it cannot resurrect the session because positive authorization is verified strictly in SQL Server.
- Stale Worker Redis Side Effects are safely dropped via atomic Lua scripts enforcing `incoming_version > current_version`.

---

### 13.5 SQL Authorization Performance & Load-Testing Benchmark Plan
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

### 13.6 Concurrency, Fencing & Worker Lease Invariants Matrix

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

> ### STRICT GOVERNANCE DIRECTIVE
> **DO NOT start implementation** until this refined Phase 04 Implementation Plan has been formally reviewed and explicitly approved by the user.  
> **DO NOT commit or push** without separate authorization.  
> **DO NOT start Phase 05**.
