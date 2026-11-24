# MONO – Phase 07 Pre-Implementation Audit
# Document 06: Multi-Tenancy, Multi-Store & Security Architecture Audit

**Document ID:** MONO-P07-AUDIT-06  
**Audit Date:** 2026-11-22  
**Target Middleware & Services:** `TenantResolutionMiddleware`, `ITenantContext`, `SwitchActiveStoreCommand`  
**Classification:** Multi-Tenant Isolation & Security Risk Analysis  

---

## 1. 5-Layer Multi-Tenancy Defense in Depth

The MONO platform enforces tenant isolation through a 5-layer defense-in-depth model that guarantees data partitioning across multiple stores and commercial tenants.

```mermaid
graph TD
    ClientReq[Incoming HTTP Request] --> L1[Layer 1: Reverse Proxy & CORS Policy]
    L1 --> L2[Layer 2: TenantResolutionMiddleware Anti-Spoofing]
    L2 --> L3[Layer 3: Scoped ITenantContext Lifecycle]
    L3 --> L4[Layer 4: EF Core Global Query Filters]
    L3 --> L5[Layer 5: Tenant Predicates on Raw SQL]

    subgraph Data_Layer[Database & Storage Boundaries]
        L4 --> DB_EF[(Shared SQL Server DB - Filtered)]
        L5 --> DB_SQL[(Atomic SQL Execution - Scoped)]
        L3 --> DiskStorage[Tenant Scoped Asset Storage]
    end
```

### Detailed Layer Audit

#### Layer 1: Gateway & CORS Enforcement
- [Program.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Api/Program.cs#L120-L145) configures `DefaultCorsPolicy`, restricting origins in production to verified domains (e.g. `https://finzone.runasp.net`).

#### Layer 2: `TenantResolutionMiddleware` Anti-Spoofing
- **Location:** [TenantResolutionMiddleware.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Api/Middleware/TenantResolutionMiddleware.cs).
- **Core Function:** Resolves tenant identity strictly from verified JWT claims (`tenant_id`).
- **Anti-Spoofing Guard:** If a client supplies an `X-Tenant-ID` header that contradicts the JWT claim, the middleware immediately rejects the request with `403 Forbidden` (`TENANT_SPOOFING_REJECTED`):
  ```csharp
  if (!string.Equals(headerTenantRaw, jwtTenantId.ToString(), StringComparison.OrdinalIgnoreCase))
  {
      await RejectForbiddenAsync(context, "TENANT_SPOOFING_REJECTED",
          "Supplied X-Tenant-ID header conflicts with the authoritative tenant identity established by your authenticated session.");
      return;
  }
  ```
- If an unauthenticated or legacy token lacks a tenant claim, any client-supplied header is rejected with `403 Forbidden` (`UNAUTHORIZED_TENANT_HEADER`).

#### Layer 3: Scoped `ITenantContext`
- Registered as `Scoped` in dependency injection. Stores the verified `TenantId`. Guarantees immutability during request processing unless explicitly cleared during tenant provisioning.

#### Layer 4: EF Core Global Query Filters
- Configured in [ApplicationDbContext.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Infrastructure/Persistence/ApplicationDbContext.cs):
  ```csharp
  modelBuilder.Entity<TEntity>().HasQueryFilter(e => e.TenantId == CurrentTenantId);
  ```
- Every entity implementing `ITenantEntity` automatically injects `WHERE [TenantId] = @CurrentTenantId` into every query, preventing inadvertent cross-tenant reads or writes.

#### Layer 5: Tenant Predicates on Raw SQL
- On raw SQL commands (such as atomic stock deductions), tenant predicates are hardcoded into the parameterized query:
  ```csharp
  $"UPDATE InventoryItems SET AvailableQuantity = AvailableQuantity - {agg.Quantity} WHERE ProductId = {agg.ProductId} AND TenantId = {tenantId}"
  ```

---

## 2. Multi-Store Architecture & Active Store Switching

### 2.1 Multi-Store Scoping Model
A single merchant (`AppUser`) can own, manage, or operate multiple stores across completely different industries (e.g., Store A is a Supermarket, Store B is a Fashion Boutique).

Each store maintains complete independence:
- **Dedicated `Tenant` entity** with its own commercial name, slug, and settings.
- **Dedicated `TenantIndustryProfile`** with store-specific industry code, subtype, and capabilities.
- **Dedicated `TenantMembership`** defining the user's role and sales visibility scope in that specific store.
- **Isolated Catalog, Inventory & Invoices:** Products, barcodes, stock levels, and sales belong strictly to that store.

---

### 2.2 Store Switching Execution Pipeline
Store switching is governed by [SwitchActiveStoreCommand.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Application/Features/Auth/Commands/SwitchActiveStore/SwitchActiveStoreCommand.cs#L57-L178):

```mermaid
sequenceDiagram
    autonumber
    actor Merchant
    participant UI as StoreSwitcherComponent
    participant API as AuthController (POST /switch-store)
    participant Lock as IStoreSwitchLockCoordinator
    participant DB as SQL Server

    Merchant->>UI: Selects "Store B" from Store Switcher
    UI->>API: POST /api/v1/auth/switch-store (TargetTenantId, OperationId, RecoveryChallenge)
    API->>Lock: TryAcquireLockAsync(OperationId, 5000ms)
    API->>DB: Verify active TenantMembership in TargetTenantId
    API->>DB: Terminate source TerminalSession & revoke refresh tokens
    API->>DB: Create new TerminalSession in TargetTenantId
    API->>DB: Record StoreSwitchOperation (Status: Committed)
    API-->>UI: 200 OK (New JWT Token, SessionId, TargetTenantId)
    UI->>UI: Update TokenStorageService & trigger route refresh
```

### 2.3 Store Switching Concurrency & Idempotency
- **Distributed Locking:** Uses `IStoreSwitchLockCoordinator` with a 5000ms timeout keyed on `OperationId`.
- **Atomic Transition:** Guarantees that the operator cannot have two conflicting active sessions simultaneously.
- **Network Disconnect Recovery:** Exposes `POST /api/v1/auth/switch-store/recover` using `RecoveryChallenge` hashing to re-issue session tokens if the client disconnects after database commit.

---

## 3. Terminal Session Ownership & Cashier Fencing

- **Entity Model:** [TerminalSession.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Domain/Entities/TerminalSession.cs):
  - `TenantId`: Scoped to active store.
  - `UserId`: Scoped to authenticated user.
  - `TenantMembershipId`: Scoped to membership record.
  - `Status`: `Active`, `Locked`, `Terminated`.
- **Enforcement:** [TerminalSessionMiddleware.cs](file:///d:/Projects/Finzone/Backend/src/PosSystem.Api/Middleware/TerminalSessionMiddleware.cs) validates that the session ID in the JWT is active in the database. If locked, any non-auth API returns `423 Locked`.

---

## 4. Potential Cross-Store Data Leakage Risks & Mitigations

| Risk Area | Evaluated Threat | Current Defense / Mitigation | Risk Level |
| :--- | :--- | :--- | :---: |
| **Angular Client State** | Stale cart items remaining in memory after store switch | `store-switcher.component.ts` forces full session reset or navigation reload | **Low** |
| **Product Search Cache** | Caching product search results across store switches | Product search queries are scoped to active JWT token; HTTP cache headers prohibit caching | **Negligible** |
| **Active Drafts Drawer** | Seeing open drafts from Store A while operating Store B | `GetActiveDraftsQuery` is protected by EF Core `TenantId` query filter | **Zero Leakage** |
| **Thermal Receipt Reprint**| Reprinting receipt belonging to another store | `GetSimpleReceiptQueryHandler` enforces tenant matching and `ISalesVisibilityService` checks | **Zero Leakage** |
| **User Section Permissions** | Coarse permissions currently assigned globally per `UserId` | In Phase 07, section permissions are evaluated alongside store-level membership roles | **Low (Architectural Note)**|
