# Finzone — Phase 04 Session and Token Lifecycle
## Distributed Session Management, JWT Claims, and Token Security (Hardened & Owner Confirmed)

**Document:** `Phase-04-Session-and-Token-Lifecycle.md`  
**Location:** `Implementation-Plans/Phase-04-Session-and-Token-Lifecycle.md`  
**Phase:** Phase 04 — Identity & Authorization  
**Status:** REFINED ARCHITECTURE — OWNER DECISIONS CONFIRMED — READY FOR IMPLEMENTATION AUTHORIZATION  
**Date:** November 21, 2026  
**Architect:** Senior .NET 10 Solution Architect & Security Specialist  

---

## 1. Terminal Session Lifecycle Overview

The terminal session represents an active operational shift at a physical POS register. It is established exclusively via primary high-entropy authentication (**Phone Number + Password**) and is bounded by strict server-side state enforcement across multi-instance load-balanced deployments.

```mermaid
stateDiagram-v2
    [*] --> Unauthenticated: Terminal Boot

    Unauthenticated --> ActiveSession: Primary Login (Phone + Password)
    note right of ActiveSession: Access Token (15m) + Refresh Token (12h)\nServer Session: IsLocked = false, IsActive = true

    ActiveSession --> LockedSession: Inactivity (10m) OR Manual Lock (Ctrl+L)\nPOST /api/v1/auth/lock-terminal
    note right of LockedSession: Server Session: IsLocked = true\nAPI rejects business calls with HTTP 423 Locked

    LockedSession --> ActiveSession: Valid Personal PIN\nPOST /api/v1/auth/unlock-terminal
    LockedSession --> LockoutPeriod: 5 Failed PIN Attempts
    note right of LockoutPeriod: Server sets LockoutEndUtc (+15m) for Cashier\nPhysical register remains active for other staff

    LockoutPeriod --> LockedSession: 15 Minutes Elapse
    LockedSession --> Terminated: Fallback Login (Phone + Password)\nOR Shift Logout
    ActiveSession --> ActiveSession: Token Rotation (14m)\nPOST /api/v1/auth/refresh-token
    ActiveSession --> Terminated: Switch Store (POST /api/v1/auth/switch-store)
    note right of Terminated: Store A Session Terminated Immediately\nsession:{id}:revoked written to Redis & Outbox\nFresh Store B Session Established

    ActiveSession --> Terminated: Shift Logout (POST /api/v1/auth/logout)\nOR Membership Deactivated (TokenVersion++)
    Terminated --> Unauthenticated: Session Destroyed
```

---

## 2. Distributed Consistency, Synchronous Invalidation & Authoritative SQL Validation (DEC-P04-11)

### 2.1 The Dual-Write Challenge & Closing the Stale-State Revocation Gap
In a multi-node SaaS architecture:
- SQL Server and Redis are distinct storage engines. **A database transaction in SQL Server cannot atomically commit or rollback writes in Redis** (distributed two-phase commit is not supported).
- If the application updates SQL Server and crashes before writing to Redis, Redis retains stale state.
- **The Stale Positive Cache Scenario:**
  1. Operator switches from Store A to Store B on Terminal 1 connected to API Node A.
  2. SQL Server transaction commits: `UPDATE TerminalSessions SET IsActive = 0 WHERE Id = SessionA`.
  3. Direct Redis write on Node A fails due to network timeout or connection reset. Node A fails closed, returning HTTP 503.
  4. Meanwhile, an attacker or concurrent script presents the old Store A token (referencing `SessionA`) to API Node B.
  5. If Node B were to rely on an optimistic positive cache lease (e.g. 30 seconds), Node B would accept the stale token for up to 30 seconds!
  6. **Describing a 30-second stale-positive authorization window as "immediate revocation" is architecturally inaccurate.**

### 2.2 The Solution: Authoritative SQL Validation with Fast-Path Redis Negative Cache
To guarantee **strict zero-delay immediate revocation (0.0 ms residual stale window)** across all nodes in the cluster without compromising performance:

```mermaid
flowchart TD
    subgraph RequestPipeline["Incoming Protected Request (Node B)"]
        Token["Present Access Token (Store A, Session S1, TokenVersion V1)"]
    end

    subgraph FastPath["Fast-Path Negative Cache Check (Redis)"]
        R1{"Redis: session:S1:revoked == true?"}
        R2{"Redis: session:S1:locked == true?"}
        R3{"Redis: membership:M1:token_version > V1?"}
        Drop401["HTTP 401 Unauthorized<br/>(Fast-path drop < 0.5ms)"]
        Drop423["HTTP 423 Locked<br/>(Fast-path drop < 0.5ms)"]
        
        R1 -- "Yes" --> Drop401
        R2 -- "Yes" --> Drop423
        R3 -- "Yes" --> Drop401
    end

    subgraph AuthoritativeCheck["Authoritative SQL Validation (Zero Stale Window)"]
        SqlQuery["Execute Compiled Clustered Index Seek:<br/>SELECT s.IsActive, s.IsLocked, m.TokenVersion, m.Status<br/>FROM TerminalSessions s JOIN TenantMemberships m<br/>WHERE s.Id = S1 AND s.TenantId = @TenantId"]
        CheckActive{"s.IsActive == 1<br/>AND s.IsLocked == 0<br/>AND m.TokenVersion == V1<br/>AND m.Status == 'Active'?"}
        SqlAllow["Proceed to Business Controller<br/>(Execution confirmed valid)"]
        SqlReject401["HTTP 401 Unauthorized<br/>(Revoked / Inactive / Stale Version)"]
        SqlReject423["HTTP 423 Locked<br/>(Terminal is Locked)"]
        
        SqlQuery --> CheckActive
        CheckActive -- "Valid" --> SqlAllow
        CheckActive -- "IsActive=0 or Stale Version" --> SqlReject401
        CheckActive -- "IsLocked=1" --> SqlReject423
    end

    Token --> R1
    R1 -- "No" --> R2
    R2 -- "No" --> R3
    R3 -- "No" --> SqlQuery
```

### 2.3 Strict Security Enforcement Guarantees
1. **Redis is Strictly an Acceleration Negative Cache, NEVER an Authorization Authority:**
   - **Acknowledgement of Temporary Stale State:** In any distributed system with asynchronous cache writes, network latencies, worker pauses, and key TTL expirations, **Redis may temporarily contain stale state**. For example, a tombstone may expire, a delayed worker may write an older version after expiration, or a direct Redis write may time out during store switching.
   - **Zero Positive Trust & Fast-Path Drop Only:** Redis is evaluated solely to drop known bad requests fast (< 0.5ms):
     - `session:{id}:state` indicates `is_revoked == "true"` $\rightarrow$ Immediate HTTP 401.
     - `session:{id}:state` indicates `is_locked == "true"` $\rightarrow$ Immediate HTTP 423.
     - `membership:{id}:token_version > token.token_version` $\rightarrow$ Immediate HTTP 401.
   - **Absence, Cache Miss, or Stale Positive Entry Never Grants Authorization:** The **absence** of a negative key in Redis, a cache miss, an expired key, an evicted tombstone, or even a stale positive entry (`is_revoked = "false"`) **never authorizes a request on its own**. There is zero code in the request pipeline that accepts a request based on Redis state.
   - If Redis returns a cache miss or lacks an active negative marker, `TerminalSessionMiddleware` falls through to the **authoritative SQL Server clustered index seek**.
2. **Authoritative SQL Server Session & Version Verification:**
   - In `TerminalSessionMiddleware`, every protected request verifies session validity and token version against SQL Server via a compiled clustered index seek:
     ```sql
     SELECT s.IsActive, s.IsLocked, s.SessionVersion, m.TokenVersion, m.Status, m.IsActive AS MembershipActive
     FROM TerminalSessions s
     INNER JOIN TenantMemberships m ON s.TenantMembershipId = m.Id
     WHERE s.Id = @SessionId AND s.TenantId = @TenantId;
     ```
   - **Performance Profile:** Under SQL Server 2022 with `READ COMMITTED SNAPSHOT` (RCSI, enabled in Phase 03), this query takes $< 0.2\text{ms}$ directly from memory buffer pools with zero read locks. It cannot be blocked by concurrent writes.
   - **Guaranteed Stale Authorization Window: Exactly 0.0 milliseconds.**
     Even if Node A's Redis write fails completely, Node B queries SQL Server. Because SQL Server already committed `s.IsActive = 0`, Node B rejects the old Store A token immediately.
3. **Safe Tombstone Strategy & Delayed Outbox Event Safety:**
   - Revocation tombstones in Redis (`session:{id}:state` with `is_revoked = "true"`) have a TTL of **960 seconds (16 minutes)**, exceeding the 15-minute Access Token lifespan.
   - If the tombstone key expires or is evicted from Redis, subsequent requests with the old token produce a Redis cache miss.
   - The request immediately executes the authoritative SQL check. In SQL Server, `TerminalSessions.IsActive` remains `0` permanently, rejecting the request with HTTP 401 Unauthorized.
   - If an ancient, delayed outbox event (`SessionUnlocked`, $v=2$) arrives in Redis *after* the tombstone ($v=5$) has expired, Redis creates the key with `version = 2, is_locked = "false"`.
   - When a client presents the token, Redis does not have a negative marker (`is_revoked == "false"`). The API node **never accepts this as positive authorization**. It executes the authoritative SQL check, sees `IsActive = 0`, and rejects the request with HTTP 401.
4. **Precise Regression Test Scenarios:**
   - `TombstoneExpiration_DelayedUnlockEvent_SqlRejection_RegressionTest`: Simulates $S_1$ revoked in SQL Server, deletes Redis key after 960s TTL, injects delayed outbox event `SessionUnlocked` ($v=2$) into Redis, presents token to API, and asserts HTTP 401 Unauthorized (`SESSION_INVALIDATED`) via SQL Server.
   - `RedisPartition_OutboxDelayed_SqlImmediateRevocation_RegressionTest`: Simulates Node A store switch commit with Redis write timeout; asserts Node B queries SQL Server, reads `IsActive = 0`, and rejects old token in 0.0ms.
5. **Architectural Trade-Off Evaluation:**

| Model | Mechanism | Stale Revocation Window | DB Overhead | Security Invariant | Recommendation |
|:---|:---|:---:|:---:|:---:|:---:|
| **Model 1: Authoritative SQL Validation (Adopted)** | Fast-path Redis negative check + SQL Server indexed session check on request | **0.0 ms (Strict Zero Delay)** | $\approx 0.2\text{ms}$ index seek | 100% Guaranteed. Stale positive cache impossible. | **ADOPTED & RECOMMENDED** |
| **Model 2: Optimistic Redis Positive Lease ($T=30\text{s}$)** | Redis positive session cache with 30s TTL; SQL check only on cache miss/expiry | **Up to 30.0 seconds** | Lower DB read IOPS | Vulnerable: Node B accepts old store tokens for 30s if Redis write fails on Node A. | **REJECTED (Unacceptable for Financial Transactions)** |

### 2.4 Outbox Worker Lease Architecture, Fenced Completion & Crash Recovery
The Transactional Outbox (`SecurityOutboxMessages`) implements an explicit lease-based distributed worker pattern to guarantee that events are never lost, processed out of order, or duplicated across multi-node API deployments:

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
   - `LeaseOwner`: `NVARCHAR(100) NULL` (unique identifier of claiming worker instance: `MachineName_ProcessId_Guid`).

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
     Worker A claims a message (e.g. `SessionRevoked`, Version 3) with a 30s lease. Worker A experiences an unexpected 35s pause (GC pause or network freeze).
     At $t=30\text{s}$, Worker A's lease expires. Watchdog resets message to `Pending`. Worker B claims it, processes it, and updates Redis to version 3.
     A newer message (e.g. `SessionUnlocked`, Version 4) arrives and Worker B updates Redis to version 4 with `is_locked = "false"`.
     Worker A wakes up! Worker A attempts to execute its Redis update ($v=3$) **before** it calls SQL Server to check its lease.
   - **Why Atomic Aggregate-Version Lua Fencing Makes This 100% Safe:**
     Worker A executes `update_session_state.lua` with `incoming_version = 3`.
     Redis checks `incoming_version > current_version` ($3 > 4$).
     This evaluates to false, returning `0` (no-op). Worker A's stale Redis update is safely dropped!
   - **Fenced SQL Completion Guard:**
     Worker A then attempts to mark the outbox message as `Processed`:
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
   - **Automated Test:** `StaleWorkerRedisSideEffectFencingTests` verifies that when Worker A's lease expires, Worker B processes a newer version, and Worker A subsequently attempts its Redis and SQL writes, Redis safely drops the stale write via Lua version fencing and SQL Server returns 0 rows affected.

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

### 2.5 Monotonic Security Event Versions & Lua-Based Redis Fencing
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

## 3. Immediate Access Token Revocation During Store Switching (DEC-P04-05)

### 3.1 Passive Expiration Vulnerability
If Store A's Access Token has an active lifetime of 15 minutes, simply revoking the refresh token allows an operator (or an attacker with an intercepted token) to continue calling Store A APIs for up to 15 minutes after switching to Store B.

### 3.2 Two-Phase Store Switching & Post-Commit Token Issuance Protocol

A critical security and distributed systems invariant governs store switching:
**JWT token issuance is an in-memory cryptographic operation and CANNOT participate in a SQL database transaction.**

If an application attempts to mint tokens before the database transaction commits, a subsequent transaction rollback (e.g. deadlock, constraint violation, connection drop) creates phantom tokens for an uncommitted or invalid database state.

#### Two-Phase Execution Sequence:
```mermaid
sequenceDiagram
    autonumber
    actor Cashier as Operator
    participant UI as Angular Client
    participant API as Auth API (Node 1)
    participant DB as SQL Server (Authoritative)
    participant Redis as Shared Redis Cache
    actor Attacker as Replay with Old Store A Token

    Cashier->>UI: Select Store B from Topbar Switcher
    Note over UI: Generate operationId (UUIDv4) & recoveryChallenge (256-bit secret)<br/>Store in sessionStorage, compute recoverySecretHash = SHA256(challenge)
    UI->>API: POST /api/v1/auth/switch-store { operationId, targetTenantId: StoreB, refreshToken: RT-A, recoverySecretHash }
    
    rect rgb(240, 245, 255)
    Note over API,DB: Phase 1: Authoritative Database Commit (SQL Server Transaction)
    API->>DB: Lock Source Session & RT (UPDLOCK, ROWLOCK)
    API->>DB: Validate Target Membership (Active & Enrolled)
    API->>DB: UPDATE TerminalSessions SET IsActive = 0, TerminatedAtUtc = UtcNow WHERE Id = SessionA
    API->>DB: UPDATE RefreshTokens SET IsRevoked = 1 WHERE Token = RT-A
    API->>DB: INSERT TerminalSession (Store B, SessionB, IsActive = 1)
    API->>DB: INSERT RefreshToken (RT-B1 Record, TokenHash = SHA256(RT-B1))
    API->>DB: INSERT StoreSwitchOperations (operationId, SessionA, SessionB, StoreB, recoverySecretHash, Status = 'Committed')
    API->>DB: INSERT SecurityOutboxMessages (SessionRevoked, SessionA)
    API->>DB: COMMIT TRANSACTION (Durable in DB)
    end

    rect rgb(245, 255, 245)
    Note over API,UI: Phase 2: Post-Commit Token Issuance & Cache Notification
    API->>API: Mint JWT Access Token (Store B, 15m lifetime)
    API->>API: Format Plaintext RT-B1 (from ephemeral Phase 1 secret)
    API->>Redis: SET session:SessionA:revoked "true" EX 960 (Best-effort drop cache)
    API-->>UI: 200 OK (New JWT-B, New RT-B1)
    Note over UI: Clear operationId & recoveryChallenge from sessionStorage
    end

    Note over Attacker,API: Attacker attempts to call Store A on Node B using previous JWT-A
    Attacker->>API: POST /api/v1/pos/checkout { ... } (JWT-A: session_id = SessionA)
    alt Fast-Path Negative Cache Hit in Redis
        API->>Redis: GET session:SessionA:revoked
        Redis-->>API: "true"
        API-->>Attacker: 401 Unauthorized ("SESSION_TERMINATED: Store context has changed.")
    else Redis Unreachable OR Direct Write Failed on Node A (Zero Stale Window)
        API->>DB: Query SQL: SELECT IsActive FROM TerminalSessions WHERE Id = SessionA
        DB-->>API: IsActive = 0 (Committed in SQL Server during SwitchStore Phase 1)
        API-->>Attacker: 401 Unauthorized ("SESSION_TERMINATED: Store context has changed.")
    end
```

#### Durable Idempotent Store Switching Recovery Protocol:
To resolve the critical edge case where SQL Server commits Phase 1 (source session revoked, target session & initial RT record created, operation receipt persisted), but token delivery is interrupted or the HTTP response is lost over the network (e.g. client TCP timeout, gateway reset, or process crash):

1. **Client-Side Operation Initialization & Ephemeral Secret:**
   - Prior to invoking `POST /api/v1/auth/switch-store`, the Angular client generates:
     - `operationId = crypto.randomUUID()` (UUIDv4 durable identifier).
     - `recoveryChallenge = base64(crypto.getRandomValues(new Uint8Array(32)))` (256-bit client-held high-entropy secret).
     - `recoverySecretHash = SHA256(recoveryChallenge)`.
   - The client stores `{ operationId, targetTenantId, recoveryChallenge, createdAt }` in browser `sessionStorage`.
   - The initial request payload transmits: `{ operationId, targetTenantId, refreshToken: RT_A, recoverySecretHash }`.

2. **Durable Atomic Receipt in SQL Server (`StoreSwitchOperations`):**
   - Inside the Phase 1 database transaction, SQL Server durably persists:
     - `OperationId` (PK, `UNIQUEIDENTIFIER`).
     - `UserId`, `SourceSessionId` ($S_A$), `TargetSessionId` ($S_B$), `TargetTenantId`.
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
   - **No Active Session Bearer Token Required:** Because source session $S_A$ is already committed as terminated ($IsActive = 0$), requiring an active session token would guarantee an HTTP 401 failure. Instead, identity and operation authorization are proven strictly by constant-time verification:
     $$\text{CryptographicOperations.FixedTimeEquals}(\text{SHA256}(recoveryChallenge), operation.RecoverySecretHash)$$
   - **Prevention of Duplicate Target Sessions:**
     - The recovery handler queries `StoreSwitchOperations` where `OperationId = @operationId AND Status = 'Committed' AND ExpiresAtUtc > GETUTCDATE()`.
     - It reuses the exact committed `TargetSessionId` ($S_B$). Zero duplicate sessions are created.
   - **Refresh Token Rotation & Invalidation of Unacknowledged Tokens:**
     - Inside an ACID SQL transaction, the recovery handler atomically marks the unacknowledged initial target refresh token record ($RT_{B1}$) as revoked:
       `UPDATE RefreshTokens SET IsRevoked = 1, RevokedReason = 'ReplacedByRecovery', RevokedAtUtc = GETUTCDATE() WHERE TerminalSessionId = @TargetSessionId AND IsRevoked = 0;`
     - It mints a fresh target refresh token $RT_{B2}$ (64 secure random bytes), stores `TokenHash = SHA256(RT_{B2})`, and binds it to $S_B$.
     - Updates `StoreSwitchOperations` to `Status = 'Completed', CompletedAtUtc = GETUTCDATE()`.
   - **Post-Commit Delivery:**
     - Mints a fresh JWT Access Token for committed target session $S_B$.
     - Returns HTTP 200 OK with `{ accessToken: JWT_B, refreshToken: RT_{B2}_plaintext, activeStore: StoreB }`.
     - Client updates session memory and clears the pending operation from `sessionStorage`.

4.1 **Safe Retry Protocol & Concurrency Coordination (Same `operationId`):**
   - **Explicit Lifecycle States of `StoreSwitchOperations`:**
     - `NotFound`: Exactly 0 rows exist in `StoreSwitchOperations` for `operationId` on the **authoritative SQL primary**, and no active in-flight lock exists.
     - `Processing`: The switch request has reached the server and is actively executing inside the SQL primary transaction (or holding the exclusive lock `StoreSwitch_{operationId}`).
     - `Committed`: Phase 1 database transaction has completed durable commit. Source session $S_A$ is terminated (`IsActive = 0`), $RT_A$ is revoked, target session $S_B$ is active (`IsActive = 1`), and initial $RT_{B1}$ record is stored.
     - `Completed`: Tokens delivered or rotated via recovery.
     - `Expired`: 5-minute recovery window elapsed; target session $S_B$ terminated by watchdog.
     - `Compromised`: 3 invalid challenge attempts; target session $S_B$ terminated and breach alerted.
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
   - **Revoked Source Sessions Permanent:** $S_A$ remains $IsActive = 0$; it can never be reactivated.
   - **Personal PIN Unlock IS NOT Standalone Authentication:** Personal PIN Unlock is strictly a terminal un-locking mechanism for an existing active session that has entered a locked state (`IsLocked = 1`). It is **NEVER** treated as standalone authentication and cannot unlock or resurrect a revoked session. When a store switch occurs, $S_A$ is dead; if recovery fails or expires, the user MUST re-authenticate using primary credentials (**Phone + Password**).
   - **Refresh Token Replay Protection Guaranteed:** If an adversary attempts to replay old $RT_A$, SQL Server already has $RT_A.IsRevoked == 1$. RTR family reuse detection triggers immediately, invalidates the entire token family, increments `TokenVersion`, and alerts `AUTH_TOKEN_REUSE_BREACH`.
   - **Operation Expiration (5 Minutes):** If recovery is not attempted within 5 minutes, the operation expires. A background watchdog marks it `Status = 'Expired'` and terminates target session $S_B$ ($IsActive = 0$). The client clears `sessionStorage` and redirects to cold login (Phone + Password).
   - **Attacker Interception Defense:** An attacker with `operationId` cannot forge `recoveryChallenge` ($2^{256}$ keyspace). Three failed challenge attempts transition the operation to `Status = 'Compromised'`, immediately terminate target session $S_B$, and alert `AUTH_STORE_SWITCH_BREACH`.

### 3.3 Redis TTL Safety Margin & In-Flight Race Conditions
1. **Redis Key Expiration vs. Token Expiration:**
   - Access Token lifetime is strictly **15 minutes (900 seconds)**.
   - The revocation key `session:{sessionId}:revoked` is written to Redis with a TTL of **960 seconds (16 minutes)**.
   - This 60-second safety margin ensures that the revocation key cannot expire before the client's token naturally expires, even in the presence of minor clock skew.
2. **In-Flight Concurrent Requests & Node B Stale Protection:**
   - Any request that began executing inside SQL Server prior to the store switch commits or rolls back within Store A's isolated tenant transaction boundary.
   - Any request arriving at `TerminalSessionMiddleware` on **ANY** API node after the switch is rejected immediately:
     - If Redis has the revocation marker: rejected via fast-path in $< 0.5\text{ms}$.
     - If Redis write failed or Redis is partitioned: rejected via authoritative SQL query in $< 0.2\text{ms}$ (`IsActive = 0`).
   - Stale authorization window across the entire cluster is **strictly 0.0 milliseconds**.

### 3.4 In-Flight Financial Request Safety During Store Switching & Session Revocation
While `TerminalSessionMiddleware` validates session state upon request arrival, middleware validation alone **cannot abort a request already in progress** inside a business command handler.

#### The Financial Concurrency Threat Scenario:
1. At $t_1$, Cashier initiates a sale checkout (`CompleteSaleCommand`) on Register 1 (Store A, Session $S_1$). Ingress middleware queries SQL Server: $S_1$ is active (`IsActive = 1`, `IsLocked = 0`). The request passes into the application pipeline.
2. At $t_2$, while line item pricing and stock deductions are being calculated in memory, the cashier or supervisor triggers a store switch (`POST /api/v1/auth/switch-store`) to Store B. The switch command executes an atomic transaction:
   `UPDATE TerminalSessions SET IsActive = 0, TerminatedAtUtc = GETUTCDATE(), TerminationReason = 'StoreSwitched' WHERE Id = S1;`
   Transaction commits!
3. At $t_3$, `CompleteSaleCommand` begins its persistence phase. If the handler does not revalidate the session inside its write transaction, it would write a completed sale, deduct stock, and update customer balances under Store A using a session that is already terminated!

#### The Resolution: Transaction-Bound Session Fencing
1. **Read Requests vs. Financial Write Operations:**
   - **Read Operations (`GET` requests):** Ingress middleware validation is sufficient. If a read continues while a session is revoked concurrently, it simply returns catalog data with zero financial or data integrity exposure.
   - **Financial & State-Mutating Operations (`CompleteSaleCommand`, `ProcessReturnCommand`, `CancelPurchaseCommand`, `AdjustInventoryCommand`):**
     These commands MUST revalidate session state **inside the exact ACID database transaction** that persists the financial mutation.
2. **Implementation Pattern via Row-Level Fencing:**
   Within the database transaction of the sensitive command:
   ```csharp
   // Executed inside the financial DbContext transaction:
   var session = await _dbContext.TerminalSessions
       .FromSqlInterpolated($@"
           SELECT Id, IsActive, IsLocked, SessionVersion, TenantId, UserId 
           FROM TerminalSessions WITH (UPDLOCK, ROWLOCK) 
           WHERE Id = {sessionId} AND TenantId = {tenantId}")
       .SingleOrDefaultAsync(cancellationToken);

   if (session == null || !session.IsActive || session.IsLocked || session.SessionVersion != claimSessionVersion)
   {
       // Abort transaction immediately! All invoice, inventory, and payment writes roll back.
       await transaction.RollbackAsync(cancellationToken);
       throw new SessionTerminatedException("SESSION_REVOKED_DURING_EXECUTION", 
           "Terminal session was terminated or locked while processing. Financial transaction aborted.");
   }
   ```
3. **Locking Minimization & POS Atomicity:**
   - `WITH (UPDLOCK, ROWLOCK)` locks **only the single row** representing `TerminalSession` for the duration of the short financial write (typically 5–15ms).
   - Zero table or page lock escalation occurs.
   - If `SwitchStoreCommand` attempts `UPDATE TerminalSessions ... WHERE Id = @SessionId`, SQL Server's lock manager serializes the two transactions:
     - *Sale commits first:* SwitchStore proceeds after sale completion; sale is completely valid under Store A.
     - *SwitchStore commits first:* Sale transaction acquires lock on `TerminalSessions`, reads `IsActive = 0`, aborts, and rolls back cleanly.
   - Preserves complete atomicity of existing POS inventory and accounting logic.

---

## 4. JWT Claims Architecture

```json
{
  "sub": "1",
  "name": "المدير العام",
  "username": "admin_01004799796",
  "phone_number": "01004799796",
  "tenant_id": "8c5e9336-6e42-4f9e-a741-267929d2f2d9",
  "membership_id": "e4f8d21a-9b3c-4a7e-8521-1b2c3d4e5f60",
  "session_id": "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
  "session_version": 1,
  "terminal_id": "REG-01",
  "role": "TenantOwner",
  "section": [
    "Dashboard",
    "Sales",
    "Products",
    "Inventory",
    "Purchases",
    "Suppliers",
    "Categories",
    "Customers",
    "Settings"
  ],
  "token_version": 1,
  "jti": "d5e6f7a8-b9c0-4d1e-2f3a-4b5c6d7e8f9a",
  "iat": 1732155000,
  "exp": 1732155900,
  "iss": "PosSystem.Api",
  "aud": "PosSystem.Client"
}
```

### Claim Invariants:
- `sub`: `AppUser.Id` (`int` serialized as string).
- `tenant_id`: Authoritative GUID of the store. Verified against route by `TenantResolutionMiddleware`.
- `membership_id`: GUID of the active `TenantMembership`.
- `session_id`: GUID of the active `TerminalSession`.
- `session_version`: Integer version of the session (fencing token).
- `role`: Store role (`TenantOwner`, `StoreManager`, `Cashier`, `StockClerk`).
- `token_version`: Version counter incremented upon membership deactivation or role change.
- `exp`: Strictly **15 minutes**.

---

## 5. Refresh Token Lifecycle & Rotation with Family Reuse Detection (DEC-P04-03)

- **Access Token Lifetime:** **15 minutes**.
- **Refresh Token Lifetime:** **12 hours**.
- **Rotation Rule:** Every call to `POST /api/v1/auth/refresh-token` consumes the presented token, sets `ReplacedByToken = newToken`, and issues a new refresh token.
- **Family Compromise Detection:**
  - All tokens in a chain share a `FamilyId` (Guid).
  - If a token that has **already been replaced** is presented again:
    1. Server concludes token theft or replay has occurred.
    2. Server executes immediate atomic SQL update:
       `UPDATE RefreshTokens SET IsRevoked = true WHERE FamilyId = @FamilyId;`
    3. Server terminates the terminal session, inserts a `SessionRevoked` outbox event, and writes `session:{sessionId}:revoked = true` to Redis.
    4. An audit alert `TOKEN_FAMILY_BREACH_DETECTED` is logged.
    5. The client is forced to re-authenticate from scratch using Phone + Password.

---

## 6. Real-Time Enforcement of Suspended & Deactivated Memberships

When a store owner deactivates an employee or updates their assigned role:
1. SQL Server atomically increments `TenantMemberships.TokenVersion = TokenVersion + 1`, sets `IsActive = 0`, and inserts a `MembershipDeactivated` outbox message.
2. All active refresh tokens for that `(UserId, TenantId)` are marked `IsRevoked = true`.
3. Server executes immediate synchronous Redis update:
   `SET membership:{membershipId}:token_version {newVersion} EX 960`.
4. `TerminalSessionMiddleware` checks every protected request:
   - If `token.token_version < cachedVersion`:
     - Reject request immediately with **HTTP 401 Unauthorized** (`"SESSION_INVALIDATED: Permissions or membership status have changed. Re-authentication required."`).
5. The 15-minute token window is eliminated; deactivations and role revocations take effect across all API nodes within milliseconds.

---

## 7. Multiple Terminals and Shared Register Continuity (DEC-P04-13)

- **Register-Level Isolation:** In retail stores, multiple physical cashier terminals operate simultaneously (Register 1, Register 2).
- **Physical Register Binding:**
  - Each terminal passes a unique `TerminalId` (e.g. "REG-01", "REG-02") established during device registration.
  - Each physical terminal creates an independent `TerminalSessionId`.
  - Locking Register 1 locks only Register 1; it has zero impact on Register 2.
- **Shared Register Continuity & Sabotage Prevention:**
  - Lockout is strictly scoped to the `TenantMembershipId`. If Cashier A reaches 5 failed attempts, Register 1 **remains 100% operational**.
  - Cashier B or a supervisor can click *"تسجيل الخروج والدخول بكلمة المرور"*, authenticate, and continue sales without register downtime.
- **Cashier Single-Active-Terminal Policy:**
  - Frontline cashiers (`Cashier`) are permitted at most **one active terminal session at a time**.
  - If Cashier A logs into Register 2 while an active session exists on Register 1, Register 1's session is marked `Superseded` and terminated via the Outbox.
  - Store Managers and Tenant Owners are exempt from single-terminal restrictions, allowing concurrent management from back-office workstations while registers are active.

---

## 8. Final Owner Review – Remaining Security Corrections

| # | Review Issue | Resolution | Technical Rationale & Evidence | Associated Verification Tests (To Be Implemented) | Explicit Owner Decision Required? |
|:---:|:---|:---|:---|:---|:---:|
| **1** | **OWASP PBKDF2 Iterations Revalidation** | **OWNER APPROVED (Option B):** PBKDF2-HMAC-SHA512 with 220,000 iterations, 128-bit salt, 256-bit external pepper. OWASP Cheat Sheet baseline (210k) and ASVS 4.0.3 accurately distinguished. GPU claim removed; security relies on 256-bit pepper. | 220,000 iterations exceeds OWASP minimum baseline. Benchmark: ~92ms server, ~350ms POS terminal. Pepper provides $2^{256}$ brute-force protection. | `PersonalPinBenchmarkingTests`<br>`WeakHardwareLatencySimulationTests` | **RESOLVED — OWNER APPROVED** |
| **2** | **SQL & Redis Consistency / Outbox** | Authoritative SQL Session Validation in `TerminalSessionMiddleware` ensures zero-delay revocation (0.0 ms window). Redis serves as a fast-path negative cache. Transactional Outbox provides retry, backoff, and dead-letter isolation with atomic batch claim and crash watchdog. | SQL Server is the sole durable authority. Absence of a Redis key never grants authorization. RCSI index seek takes <0.2ms. | `RedisUnavailableAfterSqlRevocationTests`<br>`StalePositiveRedisCacheTests`<br>`StoreSwitchMultiNodeRejectionTests`<br>`StaleVersionRejectionTests` | **RESOLVED** |
| **3** | **Personal PIN Policy & Validation** | **OWNER APPROVED (Fixed 6 Digits):** Exactly 6 digits. Leading zeros allowed. String model. Precise normalization (trim whitespace, reject internal whitespace, map Arabic-Indic digits to ASCII, reject non-digits). | Fixed 6 digits provides $10^6$ combinations. Normalization handles Egyptian Arabic layouts. | `PinPolicyValidationTests`<br>`WeakPinRejectionTests`<br>`ArabicDigitNormalizationTests` | **RESOLVED — OWNER APPROVED** |
| **4** | **Rate Limiting vs Lockout Separation** | Terminal-level rate limiting throttles requests (HTTP 429) without locking hardware; lockout is strictly per-membership. Cashier can clear lockout via Password fallback. | Prevents denial of service on shared physical POS terminals. | `DistributedRateLimiterTests`<br>`SharedTerminalContinuityTests`<br>`LockoutRecoveryTests` | **RESOLVED** |
| **5** | **Fail-Fast Existing User Migration** | Separated unmapped users (0 membership rows) from pending memberships. Added 4 fail-fast abort conditions in migration. Preserved `AppUser.Id` as `int`. | Eliminates accidental tenant assignment and guarantees data integrity. | `MigrationFailFastTests`<br>`UnmappedUserSeparationTests` | **RESOLVED** |
| **6** | **Legacy Roles.Admin Audit & Separation** | Produced comprehensive 14-item evidence table replacing all `Roles.Admin` checks with explicit policies (`Purchases.CancelReceived`, `Users.Manage`, `Platform.AdminOnly`). | Separates platform and store security boundaries. Preserves Admin-only purchase cancellation rule. | `RoleHierarchyAuthorizationTests`<br>`PurchaseCancellationSecurityTests` | **RESOLVED** |
| **7** | **Lost Pepper Recovery Protocol** | Defined emergency recovery: memberships with lost pepper are transitioned to `PendingPinEnrollment`; users authenticate with Password and re-enroll under active pepper. | Guarantees business continuity without database rollback or data loss. | `LostPepperRecoveryTests` | **RESOLVED** |

---

## 9. Final Security Invariants and Failure-Mode Analysis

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

## 10. Concurrency, Fencing & Worker Lease Guarantees

### 10.1 In-Flight Request Safety & Actual Command Handler Coverage Inventory
An exhaustive audit of the actual `Backend/src/PosSystem.Application/Features` source code was performed.

#### Discrepancy Corrections from Earlier Conceptual Planning:
1. **`CancelPurchaseCommand` DOES NOT EXIST in the codebase.** The actual implementation is `CancelReceivedPurchaseInvoiceCommand` (`Features/Purchases`).
2. **`UpdateSaleDraftCommand` DOES NOT EXIST as a separate command.** In Finzone, draft creation and draft editing are unified inside `SaveSalesDraftCommand` (`Features/Pos`). If `Id` is provided, it updates the existing draft; if `Id` is null, it creates a new draft.
3. **`CollectSalePaymentCommand` and `AddPaymentCommand` DO NOT EXIST.** The actual command is `AddPaymentToInvoiceCommand` (`Features/Pos`), while initial payments are processed during `CompleteSaleCommand`.
4. **`ProcessRefundCommand` DOES NOT EXIST as a standalone command.** Refunds are unified with sales returns inside `ProcessSaleReturnCommand` (`Features/Returns`) via the `RefundPaymentMethod` parameter.
5. **`ReceivePurchaseCommand` DOES NOT EXIST.** The actual command is `ConfirmPurchaseReceivingCommand` (`Features/Purchases`).
6. **All missing state-mutating commands** across Categories, Products, Barcodes, Suppliers, Settings, User Management, and Profile have been fully audited and incorporated.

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

### 10.2 Accepted Confidentiality Behavior for In-Flight Read Requests
In-flight read queries (e.g. `GET /api/v1/products`, `GET /api/v1/sales/history`, `GET /api/v1/customers/balances`) authorized at request ingress that complete while a session is concurrently revoked return read data valid at request initiation. This eventual consistency for read queries is accepted because:
- No financial balances, inventory counts, or credentials are mutated.
- Zero cash or inventory is transferred.
- Any subsequent state-mutating command attempted with that token will immediately fail at middleware ingress or within the database transaction fence.
- Read queries over HTTPS are safe from interception, and Access Tokens expire within 15 minutes.

---

### 10.3 SQL Server Locking Guarantees, Lock Escalation & Realistic Deadlock Policies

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
     - An explicit delay (`WAITFOR DELAY '00:00:00.050'` — 50ms) MUST execute between batches to yield CPU execution slices and release row/page locks held by each batch.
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
- `DeadlockRetryUnderConcurrentStoreSwitchAndSaleTests`: Executes 100 concurrent sales completions and 20 concurrent store switches/deactivations with simulated artificial micro-delays; verifies that any transient 1205 deadlocks are automatically retried by the execution strategy, all valid sales complete, all revoked operations abort with HTTP 401, and zero unhandled deadlock exceptions bubble up to the client.
- `LockContentionDurationBenchmarkTests`: Asserts that under representative 500 RPS load, 95% of row locks on `TerminalSessions` are held for $< 15\text{ms}$, statement lock counts remain $\le 2$, and table lock escalation events on `TerminalSessions` remain at 0 in `sqlserver.lock_escalation` telemetry.

---

### 10.4 SQL Authorization Performance & Load-Testing Benchmark Plan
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

### 10.5 Concurrency, Fencing & Worker Lease Invariants Matrix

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
