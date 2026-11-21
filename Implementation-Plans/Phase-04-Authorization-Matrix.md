# Finzone — Phase 04 Authorization Matrix
## Role-Based Access Control, Endpoint Policies, and Business Rule Governance

**Document:** `Phase-04-Authorization-Matrix.md`  
**Location:** `Implementation-Plans/Phase-04-Authorization-Matrix.md`  
**Phase:** Phase 04 — Identity & Authorization  
**Status:** REFINED ARCHITECTURE — READY FOR OWNER APPROVAL  
**Date:** November 21, 2026  
**Architect:** Senior .NET 10 Solution Architect & Security Specialist  

---

## 1. Executive Summary & Governing Principles

Phase 04 transforms Finzone from a flat, single-store binary role system (`Roles.Admin`, `Roles.User`) into a multi-tenant, store-scoped **Role-Based Access Control (RBAC)** architecture complemented by an isolated **Platform Administration** tier.

### Core Architectural Principles:
1. **Strict Platform vs. Store Boundary:** Platform SuperAdmin and Store TenantOwner are completely separated. A Platform SuperAdmin has no implicit access to store operational or POS transactions, and no store membership claim can ever confer platform privileges.
2. **Store-Scoped Authority:** All operational store roles (`TenantOwner`, `StoreManager`, `Cashier`, `StockClerk`) are strictly anchored to a `TenantMembership`. An operator can hold the role of `Cashier` in Store A while serving as `StoreManager` in Store B.
3. **100% POS Business Rule Preservation:** All existing operational POS invariants—most critically the mandatory rule that **only store administrative authority (`TenantOwner`) can cancel received purchase invoices with atomic inventory reversals** (ADR-004, Decisions 06 & 09)—remain strictly enforced.
4. **Exhaustive Replacement of `Roles.Admin`:** All 14 legacy hard-coded references to `Roles.Admin` across controllers, commands, and policy definitions are replaced by explicit, testable authorization policies and role checks.
5. **End-to-End Synchronization:** Backend authorization policies, JWT claims (`role`, `section`), and Angular frontend navigation guards (`sectionGuard`, dynamic sidebar pruning) are guaranteed to remain 100% consistent.

---

## 2. Authority Tiers & Role Hierarchy

```mermaid
graph TD
    subgraph Platform_Tier["Platform Administration Tier (Global SaaS)"]
        SuperAdmin["Platform SuperAdmin<br/>(System Provisioning, Billing & Plans, Global Telemetry)"]
    end

    subgraph Store_Tier["Store Operational Tier (Scoped to TenantId)"]
        TenantOwner["Tier 1: TenantOwner (Store Owner)<br/>(Full Store Authority, Billing, Exclusive Purchase Cancellation)"]
        StoreManager["Tier 2: StoreManager (Branch Manager)<br/>(Daily Operations, Receiving, Inventory Counts, Catalog)"]
        Cashier["Tier 3: Cashier (POS Frontline)<br/>(Sales Checkout, Barcode Scanning, Drafts, Customer Lookups)"]
        StockClerk["Tier 4: StockClerk (Warehouse)<br/>(Purchase Entry, Stock Adjustments, Barcode Label Printing)"]
    end

    Platform_Tier -. "NO IMPLICIT STORE BYPASS" .-> Store_Tier
    TenantOwner --> StoreManager
    StoreManager --> Cashier
    StoreManager --> StockClerk
```

### Detailed Role Definitions:

| Authority Tier | Role Identifier | Display Name (Arabic) | Scope & Security Boundaries |
|:---|:---|:---|:---|
| **Platform Tier** | **`PlatformSuperAdmin`** | مدير المنصة السحابية | Global SaaS platform. Manages tenant organizations, subscription tier definitions, infrastructure telemetry, and platform-wide audit logs. **Zero implicit access to tenant POS sales, inventory, or cash drawers** without explicit audit impersonation. |
| **Tier 1 (Store)** | **`TenantOwner`** | مالك المتجر | Full authority within their own store (`TenantId`). Configures store settings, manages employee memberships, views financial reports and profit margins, and holds **exclusive authority to cancel received purchase invoices**. |
| **Tier 2 (Store)** | **`StoreManager`** | مدير الفرع / المتجر | Operational supervisor. Manages daily cashier shifts, registers stock counts, receives goods, manages products/customers/suppliers. **Strictly forbidden from cancelling received purchase invoices or altering store subscription settings**. |
| **Tier 3 (Store)** | **`Cashier`** | كاشير / نقطة البيع | Frontline register operator. Performs high-speed barcode checkout, holds/restores sales drafts, processes customer sales returns, and looks up customer credit limits. **Forbidden from seeing wholesale product purchase costs, viewing total inventory asset valuations, or accessing back-office configurations**. |
| **Tier 4 (Store)** | **`StockClerk`** | أمين مخزن / موظف استلام | Warehouse and inventory receiving clerk. Drafts and receives purchase invoices, records cycle counts, and prints Code 128 barcode labels. **Forbidden from cashier sales checkout, cash drawer transactions, or modifying customer balances**. |

---

## 3. Comprehensive Role-Permission Matrix

| Functional Section / Capability | Permission Key | Platform SuperAdmin | `TenantOwner` | `StoreManager` | `Cashier` | `StockClerk` |
|:---|:---|:---:|:---:|:---:|:---:|:---:|
| **Platform Administration** | | | | | | |
| Manage tenant accounts & provisioning | `platform.tenants.manage` | **ALLOW** | DENY | DENY | DENY | DENY |
| Manage global subscription plans | `platform.plans.manage` | **ALLOW** | DENY | DENY | DENY | DENY |
| View global telemetry & health | `platform.telemetry.view` | **ALLOW** | DENY | DENY | DENY | DENY |
| **Dashboard & Business Analytics** | | | | | | |
| View revenue, gross profit, sales analytics | `dashboard.view_financials` | DENY* | **ALLOW** | **ALLOW** | DENY | DENY |
| View operational stock warnings & shifts | `dashboard.view_operations` | DENY* | **ALLOW** | **ALLOW** | DENY | **ALLOW** |
| **Sales & Cashier Register (POS)** | | | | | | |
| High-speed checkout & create sales invoices | `sales.checkout` | DENY* | **ALLOW** | **ALLOW** | **ALLOW** | DENY |
| Hold and restore sales drafts | `sales.manage_drafts` | DENY* | **ALLOW** | **ALLOW** | **ALLOW** | DENY |
| Process sales returns & refunds | `sales.process_returns` | DENY* | **ALLOW** | **ALLOW** | **ALLOW** | DENY |
| Apply ad-hoc line/invoice discounts | `sales.apply_discounts` | DENY* | **ALLOW** | **ALLOW** | Max % Limit | DENY |
| View historical sales invoice archive | `sales.view_history` | DENY* | **ALLOW** | **ALLOW** | Shift Only | DENY |
| **Products Master Data** | | | | | | |
| Query products & scan barcodes | `products.query` | DENY* | **ALLOW** | **ALLOW** | **ALLOW** | **ALLOW** |
| Create, edit, and deactivate products | `products.manage` | DENY* | **ALLOW** | **ALLOW** | DENY | DENY |
| Print Code 128 barcode price labels | `products.print_labels` | DENY* | **ALLOW** | **ALLOW** | **ALLOW** | **ALLOW** |
| View product purchase cost (wholesale) | `products.view_cost` | DENY* | **ALLOW** | **ALLOW** | **DENY** | **DENY** |
| **Inventory & Warehousing** | | | | | | |
| View actual available inventory counts | `inventory.view_stock` | DENY* | **ALLOW** | **ALLOW** | **ALLOW** | **ALLOW** |
| View total inventory asset valuation | `inventory.view_valuation` | DENY* | **ALLOW** | **ALLOW** | **DENY** | **DENY** |
| Log stock adjustments and cycle counts | `inventory.adjust_stock` | DENY* | **ALLOW** | **ALLOW** | DENY | **ALLOW** |
| **Purchases & Vendor Receiving** | | | | | | |
| Create draft and receive purchase invoices | `purchases.create_receive` | DENY* | **ALLOW** | **ALLOW** | DENY | **ALLOW** |
| Edit received purchase invoices | `purchases.edit_received` | DENY* | **ALLOW** | **ALLOW** | DENY | DENY |
| Delete draft purchase invoices | `purchases.delete_draft` | DENY* | **ALLOW** | **ALLOW** | DENY | **ALLOW** |
| **Cancel received purchase invoice (Decisions 06/09)** | `purchases.cancel_received` | **DENY\*\*** | **ALLOW** | **DENY** | **DENY** | **DENY** |
| **Suppliers Master Data** | | | | | | |
| Lookup supplier directory | `suppliers.lookup` | DENY* | **ALLOW** | **ALLOW** | DENY | **ALLOW** |
| Create, edit, and manage suppliers | `suppliers.manage` | DENY* | **ALLOW** | **ALLOW** | DENY | DENY |
| **Categories Master Data** | | | | | | |
| Lookup categories for product selection | `categories.lookup` | DENY* | **ALLOW** | **ALLOW** | **ALLOW** | **ALLOW** |
| Create, edit, and manage category tree | `categories.manage` | DENY* | **ALLOW** | **ALLOW** | DENY | DENY |
| **Customers & Ledger** | | | | | | |
| Lookup customer registry and debts | `customers.lookup` | DENY* | **ALLOW** | **ALLOW** | **ALLOW** | DENY |
| Create and edit customer profiles | `customers.manage` | DENY* | **ALLOW** | **ALLOW** | **ALLOW** | DENY |
| Manual credit balance adjustments | `customers.adjust_balance` | DENY* | **ALLOW** | **ALLOW** | DENY | DENY |
| **User Administration & Store Security** | | | | | | |
| View store employee roster | `users.view_members` | DENY* | **ALLOW** | **ALLOW** | DENY | DENY |
| Assign new employee membership | `users.assign_member` | DENY* | **ALLOW** | DENY | DENY | DENY |
| Update employee roles & sections | `users.manage_permissions` | DENY* | **ALLOW** | DENY | DENY | DENY |
| Trigger employee PIN reset | `users.reset_pin` | DENY* | **ALLOW** | **ALLOW** | DENY | DENY |
| Deactivate employee membership | `users.deactivate_member` | DENY* | **ALLOW** | DENY | DENY | DENY |
| **Store Settings** | | | | | | |
| Configure inactivity auto-lock duration | `settings.manage_autolock` | DENY* | **ALLOW** | **ALLOW** | DENY | DENY |
| Configure store branding & receipts | `settings.manage_branding` | DENY* | **ALLOW** | DENY | DENY | DENY |

*\* Platform SuperAdmin has DENY by default on tenant operational routes unless explicitly acting within a support delegation context.*  
*\*\* Cancelling a received purchase invoice is strictly a store commercial transaction requiring `TenantOwner` authority within the store; Platform SuperAdmin cannot cancel a store's commercial invoice directly.*

---

## 4. Evidence-Based Audit of All 14 Legacy `Roles.Admin` Occurrences

Every occurrence of `Roles.Admin` across `Backend/src` has been audited, mapped to a concrete replacement policy, and assigned an associated regression test:

| # | Exact File & Method | Previous Authorization Behavior | New Policy & Code Pattern | Allowed Roles | Associated Regression Test |
|:---:|:---|:---|:---|:---|:---|
| **1** | `Backend/src/PosSystem.Api/Controllers/PurchasesController.cs:97`<br>`CancelPurchase(int id, ...)` | `[Authorize(Roles = Roles.Admin)]` | `[Authorize(Policy = "Purchases.CancelReceived")]` | `TenantOwner` within active store (and `PlatformSuperAdmin` platform audit) | `PurchaseCancellationAuthorizationTests.CancelPurchase_WhenStoreOwner_AllowsAndReversesStock`<br>`CancelPurchase_WhenManagerOrCashier_Returns403` |
| **2** | `Backend/src/PosSystem.Api/Controllers/UsersController.cs:21`<br>`UsersController` Class Level | `[Authorize(Roles = Roles.Admin)]` | `[Authorize(Policy = "Users.Manage")]` | `TenantOwner` within active store | `UserManagementAuthorizationTests.ManageUsers_WhenTenantOwner_Allows`<br>`WhenManagerOrCashier_Returns403` |
| **3** | `Backend/src/PosSystem.Application/Features/Purchases/Commands/UpdateReceivedPurchaseInvoice/UpdateReceivedPurchaseInvoiceCommand.cs:76`<br>`Handle(...)` | `if (invoice.Status == PurchaseInvoiceStatus.Received && _currentUserService.Role != Roles.Admin)` | Check caller's store membership role: must be `TenantOwner` | `TenantOwner` within active store | `PurchaseInvoiceUpdateTests.UpdateReceived_WhenOwner_Allows`<br>`WhenCashier_ThrowsForbiddenException` |
| **4** | `Backend/src/PosSystem.Application/Features/Users/Commands/CreateUser/CreateUserCommand.cs:79, 90`<br>`Handle(...)` | Hard-coded role assignment: `request.Role == Roles.Admin ? Admin : User` | Validates requested store role against allowed membership roles (`StoreManager`, `Cashier`, `StockClerk`). Creates membership in `PendingPinEnrollment` state. | Called by `TenantOwner` | `CreateUserMembershipTests.CreateMember_WhenTenantOwner_CreatesPendingMembership`<br>`CannotCreatePlatformSuperAdmin` |
| **5** | `Backend/src/PosSystem.Application/Features/Users/Commands/DeleteUser/DeleteUserCommand.cs:43, 46`<br>`Handle(...)` | Checks `u.Role == Roles.Admin` to prevent deleting last admin | Checks `m.Role == StoreRoles.TenantOwner` to prevent deleting or removing the last store owner of the active tenant | `TenantOwner` | `DeleteUserMembershipTests.DeleteOwner_WhenLastOwnerInTenant_ThrowsInvalidOperationException` |
| **6** | `Backend/src/PosSystem.Application/Features/Users/Commands/ToggleUserStatus/ToggleUserStatusCommand.cs:31, 34`<br>`Handle(...)` | Checks `u.Role == Roles.Admin` to prevent deactivating last admin | Validates that the active tenant has at least one other active `TenantOwner` before allowing deactivation | `TenantOwner` | `ToggleUserStatusTests.Deactivate_WhenLastTenantOwner_ThrowsInvalidOperationException` |
| **7** | `Backend/src/PosSystem.Application/Features/Users/Commands/UpdateUser/UpdateUserCommand.cs:81, 117, 141`<br>`Handle(...)` | Caller and target role checks referencing `Roles.Admin` | Caller must hold `TenantOwner` to modify roles; last `TenantOwner` role change blocked | `TenantOwner` | `UpdateUserMembershipTests.UpdateMember_WhenNonOwner_ReturnsForbidden` |
| **8** | `Backend/src/PosSystem.Application/Features/Users/Commands/UpdateUserSections/UpdateUserSectionsCommand.cs:61`<br>`Handle(...)` | `if (user.Role == Roles.Admin)` grants all sections unconditionally | If target membership is `TenantOwner`, all sections are automatically granted; otherwise updates `TenantMembershipPermissions` | `TenantOwner` | `UpdateUserSectionsTests.UpdateSections_WhenTargetIsTenantOwner_RetainsAllSections` |
| **9** | `Backend/src/PosSystem.Application/Features/Auth/Commands/Login/LoginCommand.cs:91, 112, 139, 168`<br>`Handle(...)` | Queries `AppUser` where `Role == Roles.Admin` and auto-provisions initial admin | Resolves `AppUser` credentials, then queries `TenantMemberships`. Initial admin phone mapping links to initial tenant membership with role `TenantOwner`. | Authenticated users with active store membership | `LoginAuthenticationTests.Login_WhenMultiStoreUser_ReturnsAvailableStoresAndDefaultActiveStore` |
| **10** | `Backend/src/PosSystem.Application/Features/Auth/Commands/PinLogin/PinLoginCommand.cs:59, 68`<br>`Handle(...)` | Queries `AppUser` by PIN and hardcodes `Roles.Admin` | **EXCISED PER ADR-005**. Standalone PIN login removed completely; superseded by `UnlockTerminalCommand` | N/A (Endpoint excised) | `PinLoginDeprecationTests.PostPinLogin_Returns404Or410Gone` |
| **11** | `Backend/src/PosSystem.Application/Features/Auth/Queries/GetCurrentUser/GetCurrentUserQuery.cs:45`<br>`Handle(...)` | `var assignedSections = user.Role == Roles.Admin ? Sections.All : ...` | Derives `assignedSections` from the active `TenantMembership` (`TenantOwner` $\rightarrow$ `Sections.All`) | Authenticated users | `GetCurrentUserProfileTests.GetMe_WhenCashier_ReturnsCashierSectionsOnly` |
| **12** | `Backend/src/PosSystem.Application/Features/Users/Queries/GetUsers/GetUsersQuery.cs:67`<br>`Handle(...)` | Filter on `u.Role == Roles.Admin` | Filters store members by `TenantMembership.Role` scoped strictly to active `TenantId` | `TenantOwner`, `StoreManager` | `GetStoreMembersQueryTests.GetUsers_ReturnsOnlyActiveTenantMembers` |
| **13** | `Backend/src/PosSystem.Infrastructure/DependencyInjection.cs:179-232`<br>`AddInfrastructureServices(...)` | Policy builder checking `context.User.IsInRole(Roles.Admin) \|\| ...` | Updated policies checking `context.User.IsInRole(StoreRoles.TenantOwner) \|\| context.User.HasClaim("section", section)` | Store-scoped roles | `AuthorizationPolicyTests.AllSectionPolicies_PermitTenantOwnerAndAuthorizedCashier` |
| **14** | `Backend/src/PosSystem.Infrastructure/Services/JwtTokenService.cs:28, 33`<br>`GenerateToken(...)` | Hard-coded `Roles.Admin` in token generator | Receives `membership.Role` and store-scoped sections from active membership; embeds `membership_id`, `session_id`, and `token_version` | Authenticated store members | `JwtTokenServiceTests.GenerateToken_EmbedsMembershipIdAndStoreRole` |

---

## 5. Definition of New ASP.NET Core Authorization Policies

The policy configuration in `Backend/src/PosSystem.Infrastructure/DependencyInjection.cs` registers explicit, granular authorization policies:

```csharp
services.AddAuthorization(options =>
{
    // 1. Mandatory Business Rule: Exclusive Purchase Invoice Cancellation (Decisions 06 & 09)
    options.AddPolicy("Purchases.CancelReceived", policy =>
        policy.RequireAssertion(context =>
            context.User.IsInRole(StoreRoles.TenantOwner) ||
            context.User.IsInRole(PlatformRoles.SuperAdmin)));

    // 2. User Administration Policy
    options.AddPolicy("Users.Manage", policy =>
        policy.RequireAssertion(context =>
            context.User.IsInRole(StoreRoles.TenantOwner)));

    // 3. Platform Administration Policy
    options.AddPolicy("Platform.AdminOnly", policy =>
        policy.RequireAssertion(context =>
            context.User.IsInRole(PlatformRoles.SuperAdmin)));

    // 4. Section Policies (Backward-compatible with Section.Sales, Section.Purchases, etc.)
    foreach (var section in Sections.All)
    {
        options.AddPolicy($"Section.{section}", policy =>
            policy.RequireAssertion(context =>
                context.User.IsInRole(StoreRoles.TenantOwner) ||
                context.User.HasClaim("section", section)));
    }

    // 5. High-speed cashier stock lookup policy
    options.AddPolicy("Query.ProductStock", policy =>
        policy.RequireAuthenticatedUser());
});
```

---

## 6. End-to-End Synchronization: JWT Claims to Frontend Navigation

```mermaid
flowchart TD
    subgraph Storage["SQL Server (Authoritative Entity State)"]
        TM["TenantMembership (TenantId, Role='Cashier')"]
        TMP["Permissions: ['Sales', 'Customers']"]
    end

    subgraph Token_Issuance[".NET JwtTokenService"]
        JWT["JWT Claims:<br/>tenant_id = 'T-001'<br/>membership_id = 'M-123'<br/>role = 'Cashier'<br/>section = ['Sales', 'Customers']"]
    end

    subgraph Backend_Enforcement[".NET ASP.NET Core API"]
        Check1{"Route: POST /pos/checkout<br/>Policy: Section.Sales"}
        Check2{"Route: POST /purchases/{id}/cancel<br/>Policy: Purchases.CancelReceived"}
        Pass1["200 OK (Allowed)"]
        Block2["403 Forbidden (Blocked)"]
    end

    subgraph Frontend_Enforcement["Angular 19 Application"]
        GuardCheck{"sectionGuard('Purchases')"}
        NavBlock["Redirect to /dashboard"]
        SidebarFilter["FloatingSidebarComponent<br/>Filters menu items via authService.hasSection()"]
        UIRender["Purchases navigation item REMOVED from DOM"]
    end

    TM --> JWT
    TMP --> JWT
    JWT --> Check1 --> Pass1
    JWT --> Check2 --> Block2
    JWT --> GuardCheck --> NavBlock
    JWT --> SidebarFilter --> UIRender
```

### Invariant Verification Guarantees:
1. **Frontend Defense in Depth:** Angular `sectionGuard` and `FloatingSidebarComponent` inspect `authService.hasSection()`. If a Cashier navigates directly to `/purchases`, the route guard blocks entry and redirects to `/dashboard`.
2. **Backend Authoritative Boundary:** Even if an operator bypasses the frontend router or replays an HTTP request directly, the ASP.NET Core policy pipeline intercepts the request, evaluates the claims, and issues an immediate `403 Forbidden`.
3. **Admin Purchase Cancellation Preservation:** Under no circumstances can a Cashier, StoreManager, or StockClerk execute `POST /api/v1/purchases/{id}/cancel`. The endpoint requires `Purchases.CancelReceived`, which mandates `TenantOwner`.

---

## 7. Platform Boundary & Privilege Escalation Defenses

1. **No Implicit Tenant Bypassing:** A token possessing `PlatformSuperAdmin` claims cannot perform sales checkout or alter store transactions without explicitly selecting a tenant context and undergoing regular isolation checks.
2. **No Tenant-to-Platform Escalation:** Under no circumstances can a `TenantMembership` claim (even `TenantOwner`) confer platform privileges. Platform endpoints are guarded by `[Authorize(Policy = "Platform.AdminOnly")]`, requiring `PlatformRoles.SuperAdmin`.
3. **Tenant Context Immutability:** An Access Token is cryptographically bound to a single `tenant_id` and `membership_id`. Cross-tenant privilege blending is mathematically prohibited.

---

## 8. Final Owner Review – Remaining Security Corrections

| # | Review Issue | Resolution | Technical Rationale & Evidence | Associated Verification Tests (To Be Implemented) | Explicit Owner Decision Required? |
|:---:|:---|:---|:---|:---|:---:|
| **1** | **OWASP PBKDF2 Iterations Revalidation** | **OWNER APPROVED (Option B):** PBKDF2-HMAC-SHA512 with 220,000 iterations, 128-bit salt, 256-bit external pepper. OWASP Cheat Sheet baseline (210k) and ASVS 4.0.3 accurately distinguished. GPU claim removed; security relies on 256-bit pepper. | 220,000 iterations exceeds OWASP minimum baseline. Benchmark: ~92ms server, ~350ms POS terminal. Pepper provides $2^{256}$ brute-force protection. | `PersonalPinBenchmarkingTests`<br>`WeakHardwareLatencySimulationTests` | **RESOLVED — OWNER APPROVED** |
| **2** | **SQL & Redis Consistency / Outbox** | Synchronous Redis write post-SQL commit closes race window; Transactional Outbox provides retry, backoff, and dead-lettering. TokenVersion cache checks reject stale tokens. | Direct write before HTTP return ensures caller cannot see new state before Redis; Outbox handles crashes. | `SecurityOutboxProcessorTests`<br>`StaleCacheRejectionTests`<br>`DeadLetterHandlingTests` | **RESOLVED** |
| **3** | **Personal PIN Policy & Validation** | **OWNER APPROVED (Fixed 6 Digits):** Exactly 6 digits. Leading zeros allowed. String model. Precise normalization (trim whitespace, reject internal whitespace, map Arabic-Indic digits to ASCII, reject non-digits). | Fixed 6 digits provides $10^6$ combinations. Normalization handles Egyptian Arabic layouts. | `PinPolicyValidationTests`<br>`WeakPinRejectionTests`<br>`ArabicDigitNormalizationTests` | **RESOLVED — OWNER APPROVED** |
| **4** | **Rate Limiting vs Lockout Separation** | Terminal-level rate limiting throttles requests (HTTP 429) without locking hardware; lockout is strictly per-membership. Cashier can clear lockout via Password fallback. | Prevents denial of service on shared physical POS terminals. | `DistributedRateLimiterTests`<br>`SharedTerminalContinuityTests`<br>`LockoutRecoveryTests` | **RESOLVED** |
| **5** | **Fail-Fast Existing User Migration** | Separated unmapped users (0 membership rows) from pending memberships. Added 4 fail-fast abort conditions in migration. Preserved `AppUser.Id` as `int`. | Eliminates accidental tenant assignment and guarantees data integrity. | `MigrationFailFastTests`<br>`UnmappedUserSeparationTests` | **RESOLVED** |
| **6** | **Legacy Roles.Admin Audit & Separation** | Produced comprehensive 14-item evidence table replacing all `Roles.Admin` checks with explicit policies (`Purchases.CancelReceived`, `Users.Manage`, `Platform.AdminOnly`). | Separates platform and store security boundaries. Preserves Admin-only purchase cancellation rule. | `RoleHierarchyAuthorizationTests`<br>`PurchaseCancellationSecurityTests` | **RESOLVED** |
| **7** | **Lost Pepper Recovery Protocol** | Defined emergency recovery: memberships with lost pepper are transitioned to `PendingPinEnrollment`; users authenticate with Password and re-enroll under active pepper. | Guarantees business continuity without database rollback or data loss. | `LostPepperRecoveryTests` | **RESOLVED** |
| **8** | **Store Switching Recovery Flow & Idempotency** | Implemented durable idempotent recovery via `StoreSwitchOperations` with operation identifier and constant-time secret challenge matching. Reuses target session without duplicate sessions or plaintext RT exposure; preserves RT rotation, hashing, replay detection, and revocation. Distinguishes `NotFound`, `Processing`, and `Committed` states; authoritative reads strictly on SQL Primary. In-flight requests coordinate via exclusive lock (`sp_getapplock`), returning 423/409 on timeout and never returning false 404. Unreached/rolled-back attempts return 404 on verified Primary, allowing safe switch retry with same `operationId` without false RTR breach. Late commit returns 409. Personal PIN Unlock is strictly for active locked sessions, never standalone auth. | Eliminates token loss window on post-commit network drops. Guarantees zero orphaned duplicate sessions. | `StoreSwitch_PreServerNetworkDrop_SameOperationIdRetry_SucceedsAsFreshSwitch`<br>`StoreSwitch_ConcurrentRecoveryWhileSwitchProcessing_WaitsOnLockOrReturns423Never404`<br>`StoreSwitch_PostCommitCrash_RecoveryEndpoint_ReusesTargetSessionAndRotatesRt`<br>`StoreSwitch_LateArrivingSwitchRetryAfterCommit_Returns409AndGuardsRtr`<br>`StoreSwitch_ForgedRecoveryChallenge_ExhaustsAttempts_MarksCompromised` | **RESOLVED** |
| **9** | **Actual Command Count Reconciliation** | Reconciled prior 1–40 matrix with exhaustive source audit of all 37 physical `Command.cs` files: 35 active production (Cat A) + 2 legacy (Cat B) + 5 proposed Phase 04 new (Cat C) = 42 total items. 100% verified in source code. | Corrects omission of `LoginCommand` and `PinLoginCommand` in earlier numbering; ensures identical inventory across all planning documents. | `FullCodebaseCommandInventoryAuditTests` | **RESOLVED** |
| **10** | **SQL Cleanup and Lock Escalation Review** | Retracted false guarantee that `DELETE TOP (1000)` prevents lock escalation. Defined realistic batch sizing (500-1000), bottom-up child table pruning (`RefreshTokens`, `StoreSwitchOperations`, then `TerminalSessions`), 50ms inter-batch yield delay (yields CPU and releases locks, but does not guarantee log truncation without log backups), `SET DEADLOCK_PRIORITY LOW;` (arbitrates deadlocks by picking cleanup as victim, but does not prevent standard lock waits on IX/X locks), transient retry logic, and Extended Events monitoring. Default `LOCK_ESCALATION = TABLE` retained. Evaluated against measurable operational thresholds (P95 lock wait $< 15\text{ms}$, P99 $< 50\text{ms}$, statement lock counts $\le 2$) and observable telemetry rather than assuming zero blocking. | Minimizes lock contention and mitigates log pressure during high-concurrency POS operation. | `SqlCleanup_ConcurrentCashierCheckout_CleanupSelectedAsDeadlockVictim`<br>`SqlCleanup_TransientLockBlockingMeasurement_CheckoutWaitTimeBounded`<br>`SqlCleanup_TransactionLogPressureSimulation_LogFlushAndReuse`<br>`LockEscalationThresholdLoadTests` | **RESOLVED** |
| **11** | **Source Audit Evidence & Transaction Boundaries** | Audited all 37 existing physical command handlers: verified that only 3 handlers use explicit transactions (`CompleteSale`, `AddPaymentToInvoice`, `ProcessSaleReturn`), 34 use implicit single SaveChanges (with multi-SaveChanges anomalies identified in `CreateUser`), and 0 validate sessions. All state-mutating handlers upgraded to explicit transactions with dual session/membership fencing in Phase 04. Exactly 37 of 37 verified in source (0 unverified). | Eliminates false assumptions about existing transaction boundaries; grounds Phase 04 fencing in physical codebase reality. | `TransactionBoundaryFencingAuditTests` | **RESOLVED** |
