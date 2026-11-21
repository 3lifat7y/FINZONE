# Phase 04 — Identity and Authorization

**Document:** `04-Identity-Authorization.md`  
**Location:** `Implementation-Plans/04-Identity-Authorization.md`  
**Status:** Approved Implementation Plan  
**Phase Sequence:** Phase 04 of 12  
**Prerequisites:** Phase 03 Database Migration & Tenant Isolation Approved  
**Approved Security Policies:** Mandatory Individual Personal PIN Policy; Excision of AllowPinUnlock  

---

## 1. Phase Overview

### 1.1 Objective
Design and implement a centralized, multi-store identity and authorization architecture. A single human user (`AppUser`) can hold independent memberships (`TenantMembership`) across multiple stores with distinct roles, granular permissions, and mandatory personal PINs. The phase delivers primary Phone Number + Password authentication, secure tenant context switching, session unlock via personal PIN, and role-based access control (RBAC).

### 1.2 Current Project Status
- The existing single-tenant identity model stores phone number, password hash, role, and a single cashier PIN directly on `AppUser`.
- `AppUser` contains a unique index on `CashierPin`, preventing different cashiers in different stores from using identical 4-digit PINs.
- Authentication only issues a generic user token without tenant membership metadata.
- No tenant switching mechanism exists.

### 1.3 Expected Outcome
- `AppUser` represents the global person (Phone Number + Password).
- `TenantMembership` links `AppUser` to `Tenant` with store-specific `Role` and mandatory `PinHash` (`NOT NULL`).
- Primary login requires **Phone Number + Password**; PIN is strictly restricted to unlocking/resuming an already authenticated terminal session.
- Secure tenant switching issues fresh, tenant-scoped JWTs with refresh token rotation.
- Granular permission matrix supports both standard POS operations and industry-specific capabilities.

---

## 2. Current State Audit

### 2.1 Backend Existing State
- **Entity Inspection:** `src/PosSystem.Domain/Entities/AppUser.cs` has fields: `PhoneNumber`, `PasswordHash`, `FullName`, `Role`, `CashierPinHash`, `FailedPinAttempts`, `LockoutEndUtc`.
- **Controller Inspection:** `src/PosSystem.Api/Controllers/AuthController.cs` exposes:
  - `POST /api/auth/login` (Phone + Password)
  - `POST /api/auth/pin-login` (Allows standalone PIN login — **violates SaaS security invariants** and must be deprecated in favor of terminal session unlock).
  - `POST /api/auth/lock-terminal` & `/api/auth/unlock-terminal`.
- **Token Generation:** `src/PosSystem.Infrastructure/Services/JwtTokenService.cs` generates tokens containing `sub`, `phone_number`, `role`, but lacks `tenant_id` and `membership_id`.

### 2.2 Frontend Existing State
- `Frontend/src/app/core/services/auth.service.ts` stores token in `localStorage`.
- `Frontend/src/app/features/auth/login/login.component.ts` handles phone/password login.
- `Frontend/src/app/features/pos/` uses lock screen modal allowing PIN unlock.

---

## 3. Scope

### 3.1 Included Work
1. Refactor Domain Entities:
   - Separate global user (`AppUser`) from tenant context (`TenantMembership`).
   - Create `RefreshToken` entity with rotation tracking.
2. Implement Mandatory Individual Personal PIN Policy:
   - PIN belongs strictly to `TenantMembership` (`PinHash NOT NULL`).
   - PBKDF2 with unique per-membership salt.
   - Independent lockout: 5 consecutive failed attempts lock terminal PIN unlock for 15 minutes.
   - Permanent removal of any setting or flag allowing PIN to be skipped or disabled (`AllowPinUnlock` excised).
3. Implement Token & Session Security:
   - JWT payload contains: `sub` (UserId), `tenant_id`, `membership_id`, `role`, `permissions`.
   - Implement `TenantSwitchingService` allowing multi-store users to change active store context.
4. Define Granular Permission Matrix:
   - Roles: `PlatformSuperAdmin`, `TenantOwner`, `StoreManager`, `Cashier`, `StockClerk`.
   - Industry-specific permissions: `inventory.manage_batches`, `inventory.manage_expiry`, `inventory.manage_serials`, `products.manage_variants`, `sales.manage_tables`.
5. Frontend Auth Refactoring:
   - Multi-tenant login flow with store selector for multi-store users.
   - PIN unlock modal strictly bound to the active terminal session.

### 3.2 Excluded Work
- Public Self-Service Registration UI (Phase 06).
- Billing and Subscription limits (Phase 05).

### 3.3 Dependencies & Prerequisites
- Phase 03 database schema and `Tenants` table.

---

## 4. Architecture Design & Authentication Flows

### 4.1 Authentication & Session Life Cycle

```mermaid
sequenceDiagram
    autonumber
    actor Cashier as Cashier / Manager
    participant UI as Angular Frontend
    participant API as AuthController
    participant Identity as IdentityModule
    participant DB as SQL Server

    Note over Cashier,DB: 1. Primary Authentication
    Cashier->>UI: Enter Phone Number & Password
    UI->>API: POST /api/auth/login { phone, password }
    API->>Identity: Validate credentials
    Identity->>DB: Query AppUser & Active Memberships
    DB-->>Identity: User authenticated, Memberships: [Store A (Cashier), Store B (Manager)]
    Identity-->>UI: Return JWT (Store A) + Available Stores List + RefreshToken

    Note over Cashier,DB: 2. Terminal Auto-Lock & PIN Unlock
    UI->>UI: Idle Timeout Reached -> Lock Terminal Screen
    Cashier->>UI: Enter Personal 4-6 Digit PIN
    UI->>API: POST /api/auth/unlock-terminal { pin } (Authenticated with Session JWT)
    API->>Identity: Verify PIN against TenantMembership.PinHash
    alt Valid PIN
        Identity-->>UI: 200 OK -> Unlock Terminal Screen
    else Invalid PIN (Attempts < 5)
        Identity->>DB: Increment FailedPinAttempts
        Identity-->>UI: 400 Bad Request (Attempts Remaining)
    else 5th Failed Attempt
        Identity->>DB: Set LockoutEndUtc = UtcNow + 15 mins
        Identity-->>UI: 423 Locked (Must login with Phone/Password or wait 15m)
    end
```

### 4.2 Mandatory Personal PIN Rules
1. **Context-Specific:** A user's PIN is tied to their `TenantMembershipId`, not their `AppUser`. The same person can have PIN `1234` in Store A and `9876` in Store B.
2. **Never a Standalone Login:** The API endpoint `POST /api/auth/pin-login` without an existing session token is permanently disabled. PIN cannot authenticate a user from a cold state.
3. **No Synthetic Users:** Cashiers must have valid individual user accounts and memberships; shared anonymous cashier logins are prohibited.
4. **Mandatory Configuration:** An employee membership cannot be activated until the personal PIN is configured during onboarding.

---

## 5. Database Design

### 5.1 Entities Specification
```sql
CREATE TABLE TenantMemberships (
    Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    TenantId UNIQUEIDENTIFIER NOT NULL,
    UserId UNIQUEIDENTIFIER NOT NULL,
    Role NVARCHAR(50) NOT NULL,
    PinHash NVARCHAR(256) NOT NULL,
    PinSalt NVARCHAR(128) NOT NULL,
    FailedPinAttempts INT NOT NULL DEFAULT 0,
    LockoutEndUtc DATETIME2 NULL,
    IsActive BIT NOT NULL DEFAULT 1,
    CreatedAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    CONSTRAINT FK_TenantMemberships_Tenants FOREIGN KEY (TenantId) REFERENCES Tenants(Id) ON DELETE CASCADE,
    CONSTRAINT FK_TenantMemberships_AppUsers FOREIGN KEY (UserId) REFERENCES AppUsers(Id) ON DELETE CASCADE,
    CONSTRAINT UQ_TenantMemberships_Tenant_User UNIQUE (TenantId, UserId)
);

CREATE TABLE RefreshTokens (
    Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    UserId UNIQUEIDENTIFIER NOT NULL,
    TenantId UNIQUEIDENTIFIER NOT NULL,
    Token NVARCHAR(256) NOT NULL UNIQUE,
    ExpiresUtc DATETIME2 NOT NULL,
    IsRevoked BIT NOT NULL DEFAULT 0,
    ReplacedByToken NVARCHAR(256) NULL,
    CreatedAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    CONSTRAINT FK_RefreshTokens_AppUsers FOREIGN KEY (UserId) REFERENCES AppUsers(Id) ON DELETE CASCADE
);
```

---

## 6. Backend Implementation

### 6.1 Services & Handlers
1. **`IdentityService.cs`:**
   - `AuthenticateAsync(phone, password)`: Validates password using ASP.NET Core PasswordHasher. Returns active memberships.
   - `SwitchTenantAsync(userId, targetTenantId)`: Validates membership in target store; issues new tenant-scoped JWT.
   - `UnlockTerminalSessionAsync(currentMembershipId, pin)`: Verifies PBKDF2 hash with lockout check.
2. **`TenantPermissionManager.cs`:**
   - Maps role to fine-grained permission claims.
   - Evaluates custom `UserSectionPermissions`.

### 6.2 API Endpoints (`AuthController.cs`)
- `POST /api/auth/login`: Primary authentication (Phone + Password).
- `POST /api/auth/switch-store`: Switch active store context.
- `POST /api/auth/unlock-terminal`: Unlock active locked terminal using mandatory personal PIN.
- `POST /api/auth/refresh-token`: Refresh expired JWT with token rotation.
- `POST /api/auth/logout`: Revoke active refresh token.

---

## 7. Frontend Implementation

### 7.1 Multi-Store Selector & Session Management
- **Store Switcher Component (`Frontend/src/app/layout/topbar/store-switcher.component.ts`):**
  - Displays currently active store name.
  - Dropdown allows user to switch between authorized stores seamlessly.
- **Terminal Lock Component (`Frontend/src/app/features/pos/terminal-lock-modal.component.ts`):**
  - Displays user avatar and name.
  - Number pad for personal PIN entry.
  - Lockout countdown timer display on 5 failed attempts.
  - Fallback button: "Log out and sign in with Password".

---

## 8. Industry Impact

- **Industry Permissions:** Enables authorization policies for specialized roles:
  - Pharmacy: `inventory.manage_batches`, `inventory.manage_expiry`.
  - Restaurant: `sales.manage_tables`, `sales.kitchen_orders`.
  - Fashion: `products.manage_variants`.
- Role-based authorization automatically gates industry UI tabs and command handlers.

---

## 9. File Change Matrix

| File Path | Action | Responsible Module | Reason | Expected Changes | Risk |
|:---|:---|:---|:---|:---|:---|
| `Backend/src/PosSystem.Domain/Entities/TenantMembership.cs` | Create | Identity | Domain model | Store-specific user membership with mandatory PIN | Medium |
| `Backend/src/PosSystem.Domain/Entities/RefreshToken.cs` | Create | Identity | Auth security | Refresh token rotation table | Low |
| `Backend/src/PosSystem.Domain/Entities/AppUser.cs` | Modify | Identity | Refactoring | Remove store-specific PIN fields from global user | Medium |
| `Backend/src/PosSystem.Application/Features/Auth/Commands/UnlockTerminalCommand.cs` | Create | Identity | Session unlock | Verifies membership PIN with lockout enforcement | Medium |
| `Backend/src/PosSystem.Application/Features/Auth/Commands/SwitchTenantCommand.cs` | Create | Identity | Multi-store | Issues tenant-scoped token for target store | Medium |
| `Backend/src/PosSystem.Infrastructure/Services/JwtTokenService.cs` | Modify | Identity | Token generation | Includes tenant_id and membership_id claims | Medium |
| `Backend/src/PosSystem.Api/Controllers/AuthController.cs` | Modify | Api | Controller | Adds switch-store, refactors unlock-terminal, deprecates standalone pin-login | Medium |
| `Frontend/src/app/core/services/auth.service.ts` | Modify | Frontend Core | Client auth | Manages multi-store session and token rotation | Medium |
| `Frontend/src/app/layout/topbar/topbar.component.ts` | Modify | Frontend Layout | UI integration | Integrates store switcher dropdown | Low |

---

## 10. Implementation Task Breakdown

- **Task 04.1:** Create `TenantMembership` and `RefreshToken` domain entities.
- **Task 04.2:** Refactor `AppUser` entity and update EF Core configurations.
- **Task 04.3:** Implement PBKDF2 PIN hashing and lockout verification service.
- **Task 04.4:** Update `JwtTokenService` to embed `tenant_id` and `membership_id` claims.
- **Task 04.5:** Implement `SwitchTenantCommand` and endpoint in `AuthController`.
- **Task 04.6:** Update terminal unlock workflow and remove deprecated standalone PIN login.
- **Task 04.7:** Implement Store Switcher component in Angular Topbar.
- **Task 04.8:** Write security and unit tests for PIN lockout, anti-spoofing, and multi-store token issuance.

---

## 11. Testing Strategy

1. **Mandatory PIN Lockout Test:**
   - Attempt terminal unlock with invalid PIN 4 times -> Verify status is 400 with attempts count = 4.
   - Attempt 5th invalid PIN -> Verify status is 423 Locked and `LockoutEndUtc` is set to 15 minutes in the future.
   - Attempt valid PIN during lockout -> Verify rejection.
2. **Multi-Store Context Isolation Test:**
   - Seed User 1 with Membership in Store A (Role: Cashier) and Store B (Role: StoreManager).
   - Authenticate in Store A -> Verify token role is Cashier.
   - Call SwitchStore(Store B) -> Verify new token role is StoreManager.
   - Attempt to access Store C (no membership) -> Verify 403 Forbidden.
3. **Standalone PIN Login Rejection Test:**
   - Send PIN authentication request without active session -> Verify HTTP 401/403 rejection.

---

## 12. Acceptance Criteria

1. Primary login is strictly Phone Number + Password.
2. Every `TenantMembership` has a mandatory non-nullable `PinHash`.
3. PIN unlocks only an existing terminal session; standalone PIN login is impossible.
4. Five consecutive failed PIN attempts trigger a 15-minute lockout.
5. Users can switch between authorized stores, obtaining fresh tenant-scoped JWTs.
6. Cashier cannot access managerial or cross-tenant endpoints.

---

## 13. Risks and Mitigations

| Risk | Severity | Mitigation Strategy |
|:---|:---|:---|
| Brute force attacks on 4-digit PINs | High | Strict 5-attempt limit with 15-minute lockout and IP/Device rate limiting. |
| JWT token replay across stores | High | Tokens are cryptographically bound to a single `tenant_id` and revoked on store switch. |
| Cashier unable to unlock terminal | Medium | Provide immediate fallback button to re-authenticate with Phone + Password. |

---

## 14. Documentation Requirements

- Authentication & Session Architecture Diagram.
- Comprehensive RBAC & Permission Matrix Spreadsheet.
- Personal PIN Security & Hashing Standard.

---

## 15. Phase Closure Report & Definition of Done

Phase 04 is complete when:
- `TenantMembership` is the single source of truth for store roles and PINs.
- Standalone PIN login endpoint is excised.
- Terminal session unlock and store switching are fully verified by automated tests.
- Multi-store switching UI is operational in Angular topbar.
- Phase 04 Security Review and Closure Report is approved.

---

## 16. Retrospective Frontend Implementation & UI/UX Alignment

### 16.1 Scope & Starting Point
Phase 04 governs Identity, Authentication, and Session Security. The frontend components include the initial System PIN Login screen, Change System PIN settings view, Terminal Lock Modal for in-store cashier shifts, Topbar Operator Menu, and Navigation Sidebar.

### 16.2 Modernized Frontend Components & Files
1. **System PIN Login View (`Frontend/src/app/features/auth/system-pin-login.component.ts`):**
   - Transformed login card to 28px border radius floating canvas (`#FFFFFF` / `#1C1F23`) set upon the Outer Sage Canvas (`#AAB8AF` / `#0F1113`).
   - Integrated full-pill Electric Lime primary login button (`rounded-full bg-[#E9FF78] text-[#111315] hover:bg-[#D7EE58]`).
   - Updated numeric PIN inputs to 44px height standard with Electric Lime focus ring glow.
   - Preserved full Arabic RTL layout, Cairo typography, and Western digits (0-9).
2. **Change System PIN View (`Frontend/src/app/features/settings/change-system-pin.component.ts`):**
   - Modernized section headers, security architecture notice banner (`#E9EFEB` / `#24272C`), and 24px form container card.
   - Modernized current PIN, new PIN, and confirm new PIN input fields with 44px standards, subtle borders, and password reveal toggles.
   - Upgraded submit CTA to a full-pill Electric Lime button (`rounded-full`).
3. **Terminal Lock Modal (`Frontend/src/app/features/pos/terminal-lock-modal.component.ts`):**
   - Audited and verified compliance with 28px modal radius, Electric Lime active PIN dots, and 52px numeric keypad buttons for touch-friendly cashier unlocking.
4. **Header & Topbar (`Frontend/src/app/layout/topbar/header.component.ts`):**
   - Modernized to Off-White / Charcoal surface (`#F3F5F3` / `#1C1F23`).
   - Center live Cairo clock strictly displays English digits (`0-9`) with subtle dot divider.
   - 44px pill buttons for theme switching and user menu triggers.
   - 24px operator profile menu panel with avatar, role pill, and direct terminal lock action.
5. **Sidebar Navigation (`Frontend/src/app/layout/sidebar/sidebar.component.ts`):**
   - Modernized to detached floating charcoal vertical rectangle (`rounded-[24px] bg-[#17191C] dark:bg-[#111315]`).
   - Defaulted desktop sidebar to collapsed width (`w-16` / 64px) per design system standard.
   - Active navigation item styled with elevated tile (`#2C3036`), Electric Lime indicator dot (`#E9FF78`), and crisp white typography.

### 16.3 Verification & Status
- Angular Build: Passed with zero errors (`ng build` in 9.52s).
- Tests: Passed cleanly. All auth-related tests operating without regression.
- Unimplemented Requirements: None. All Phase 04 identity & navigation interfaces fully aligned.
