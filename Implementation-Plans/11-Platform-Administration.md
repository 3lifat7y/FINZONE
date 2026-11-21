# Phase 11 — SaaS Platform Administration

**Document:** `11-Platform-Administration.md`  
**Location:** `Implementation-Plans/11-Platform-Administration.md`  
**Status:** Approved Implementation Plan  
**Phase Sequence:** Phase 11 of 16  
**Phase Classification:** Full-Stack (Backend Platform Controllers & Security + Frontend SuperAdmin Portal)  
**Prerequisites:** Phase 10 AI Features Approved  
**Global Frontend Dependency:** Mandatory adherence to `Global-Frontend-UI-UX-Design-System.md`, reuse of universal `AppShellComponent` and `FloatingSidebarComponent` with Platform Navigation Dataset  
**Security Boundary:** Absolute Authorization Separation; PlatformSuperAdmin Strictly Isolated from Tenant Roles  

---

## 1. Phase Overview

### 1.1 Objective
Construct the central administrative control plane for the SaaS platform owner. This phase delivers tenant lifecycle management (activation, suspension, monitoring), subscription plan configuration (pricing, quotas, feature flags), high-level business intelligence dashboards, industry distribution analytics, global security audit logging, and platform-wide performance telemetry.

### 1.2 Current Project Status
- The existing system only contains store-level administrative roles (`Admin`, `Cashier`).
- No super-administrator role or platform-wide management interface exists.
- Cross-tenant metrics, subscription monitoring, and global audit logs are unavailable.

### 1.3 Expected Outcome
- `PlatformSuperAdmin` role established with dedicated authorization policies.
- Absolute privilege separation: Store owners (`TenantOwner`) have zero visibility into platform administrative routes, and platform admins cannot access operational store data.
- Platform Dashboard displays: Total Tenants, Active/Suspended counts, Subscription ARR/MRR, AI consumption, and system health telemetry.
- Tenant Management interface allows searching, viewing subscription status, and suspending non-compliant or past-due accounts.
- Commercial Subscription Manager allows configuring tier pricing and feature toggles.
- Industry Analytics aggregates adoption metrics across business types and capabilities without exposing tenant-specific operational records.

---

## 2. Current State Audit

### 2.1 Backend Existing State
- **Role Constants:** `src/PosSystem.Domain/Constants/RoleConstants.cs` defines `Admin` and `Cashier`. No `PlatformSuperAdmin` exists.
- **Controllers:** Controllers inherit from `ApiControllerBase` and authorize based on store roles. No `/api/platform/*` controller hierarchy exists.

### 2.2 Frontend Existing State
- Angular navigation is strictly scoped to the store shell. No administrative platform portal exists.

---

## 3. Scope

### 3.1 Included Work
1. **Platform Security & Role Segregation:**
   - Define `PlatformSuperAdmin` role in `RoleConstants.cs`.
   - Implement `PlatformAuthorizeAttribute` enforcing platform claims.
   - Prevent privilege escalation: TenantOwners cannot access platform endpoints.
2. **Tenant Management Suite:**
   - `GET /api/platform/tenants`: List tenants with status, industry profile, subscription, and user count.
   - `POST /api/platform/tenants/{id}/suspend` and `activate`.
3. **Subscription & Plan Administration:**
   - CRUD for `SubscriptionPlans` (edit pricing, adjust quotas, toggle active status).
   - Past-due subscription monitor.
4. **Platform Analytics & Telemetry:**
   - Aggregated KPI cards: Total Stores, Active Stores, Monthly Revenue, Total AI OCR Scans.
   - Industry distribution charts (Stores per Industry / Subtype).
   - System telemetry: Average API latency, error counts, AI service health.
5. **Global Platform Audit Log:**
   - `PlatformAuditLogs` table recording super-admin actions (e.g., plan price changes, tenant suspensions).
6. **Angular Platform Portal (`Frontend/src/app/features/platform/`):**
   - Independent layout shell distinct from the retail POS interface.

### 3.2 Excluded Work
- Modifying operational tenant data: Platform admins cannot view or alter a store's specific sales invoices, inventory, or customer lists (Privacy & Data Segregation).

### 3.3 Dependencies & Prerequisites
- Phase 04 Identity & Phase 05 Subscription modules.

---

## 4. Architecture Design & Security Boundary

### 4.1 Authorization Isolation Architecture

```mermaid
graph TD
    subgraph Client["Frontend Client Application"]
        AdminUser["Platform SuperAdmin"]
        StoreUser["Store Owner / Cashier"]
    end

    subgraph AuthPipeline["Authorization Middleware"]
        CheckSuperAdmin{"Role == PlatformSuperAdmin?"}
        CheckStoreRole{"TenantMembership Active?"}
    end

    subgraph Endpoints["API Endpoints"]
        PlatformAPI["/api/platform/* (Tenant Mgmt, Plans, Telemetry)"]
        StoreAPI["/api/pos/*, /api/sales/* (Tenant Operational Data)"]
    end

    AdminUser --> CheckSuperAdmin
    StoreUser --> CheckStoreRole

    CheckSuperAdmin -- Yes --> PlatformAPI
    CheckSuperAdmin -- No --> DenyPlatform["HTTP 403 Forbidden"]

    CheckStoreRole -- Yes --> StoreAPI
    CheckStoreRole -- No --> DenyStore["HTTP 403 Forbidden"]
    
    CheckSuperAdmin -.->|Blocked: No Cross-Access| StoreAPI
```

---

## 5. Database Design

### 5.1 Platform Entities Specification
```sql
CREATE TABLE PlatformAuditLogs (
    Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    SuperAdminUserId UNIQUEIDENTIFIER NOT NULL,
    Action NVARCHAR(100) NOT NULL,       -- e.g. "SuspendTenant", "UpdatePlanPrice"
    TargetEntity NVARCHAR(50) NOT NULL,  -- e.g. "Tenant", "SubscriptionPlan"
    TargetId NVARCHAR(100) NOT NULL,
    DetailsJson NVARCHAR(MAX) NULL,
    IpAddress NVARCHAR(50) NULL,
    CreatedAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    CONSTRAINT FK_PlatformAuditLogs_AppUsers FOREIGN KEY (SuperAdminUserId) REFERENCES AppUsers(Id)
);
```

---

## 6. Backend Implementation

### 6.1 Platform Controllers (`PosSystem.Api/Controllers/Platform/`)
1. **`PlatformTenantsController.cs`:**
   - `GET /api/platform/tenants`: Server-side paginated list of all stores with industry and subscription metadata.
   - `POST /api/platform/tenants/{id}/suspend`: Suspends store, immediately revoking active sessions.
   - `POST /api/platform/tenants/{id}/activate`: Reinstates suspended store.
2. **`PlatformPlansController.cs`:**
   - `GET /api/platform/plans`: List commercial plans.
   - `PUT /api/platform/plans/{id}`: Update commercial prices and limits.
   - `POST /api/platform/plans/{id}/toggle-active`: Activate or deactivate plan.
3. **`PlatformDashboardController.cs`:**
   - `GET /api/platform/metrics`: Returns aggregated KPIs and telemetry stats.
   - `GET /api/platform/industry-analytics`: Aggregates stores by industry hierarchy.

---

## 7. Frontend Implementation

### 7.1 Angular Platform Administration Portal & Design System Standards
Located in `Frontend/src/app/features/platform/`:

- **Universal Shell & Layout Alignment (Resolved Invariant):**
  - **Resolution of Former Conflict:** The Platform Portal does NOT create an independent layout shell or custom sidebar. In accordance with Invariant 1 and 2 of `Global-Frontend-UI-UX-Design-System.md`, the platform portal reuses the shared `AppShellComponent` and `FloatingSidebarComponent`, dynamically configured with the **Platform Navigation Dataset** (`platformNavItems`):
    - Platform Dashboard (`/platform/dashboard`)
    - Tenant Management (`/platform/tenants`)
    - Subscription Plans (`/platform/plans`)
    - Platform Audit Logs (`/platform/audit-logs`)
    - System Telemetry (`/platform/telemetry`)
- **Platform Executive Dashboard (`platform-dashboard.component.ts`):**
  - Wrapped in `PageContainerComponent` with `PageHeaderComponent`.
  - 4-Column Metric Grid using `ResponsiveGridComponent` and `MetricCardComponent` (Active Stores, Monthly Recurring Revenue, Active Users, Total AI OCR Scans) with monospace KPI numbers, trend pills, and outline icons (`@lucide/angular`).
  - Distribution Visualizations: Industry adoption breakdowns using theme-compliant surfaces (`bg-surface-card rounded-2xl border border-border-subtle p-6`).
- **Tenant Management View (`tenant-list.component.ts`):**
  - Search and filter bar consuming `SearchFieldComponent` and `PillTabsComponent` (All, Active, PastDue, Suspended).
  - Enterprise data table consuming `AppTableComponent` with soft mint sticky headers (`bg-surface-secondary`), hover states, and responsive card transformation on mobile screens (`< 768px`).
  - Status Badges: Reusable `AppBadgeComponent` (`rounded-full`) showing tenant states:
    - Active: Success pill (`#ECFDF5`, text `#065F46`, dot `#10B981`)
    - PastDue: Warning pill (`#FFFBEB`, text `#92400E`, dot `#F59E0B`)
    - Suspended: Danger pill (`#FEF2F2`, text `#991B1B`, dot `#EF4444`)
  - Suspend / Re-Activate Modal: Reusable `AppModalComponent` with explicit confirmation prompt, reason text input (`AppInputComponent`), and `AppButtonComponent` (Danger pill for Suspend, Success pill for Activate).
- **Subscription Plan Editor (`plan-management.component.ts`):**
  - Reusable card grid showing commercial plans (`PricingCardComponent` / `CardComponent`).
  - Inline modal editor using `AppInputComponent` (monthly price, annual price, product limit, cashier limit) and `AppSwitchComponent` for capability toggles (`ai.invoice_ocr`, `ai.forecasting`, `product.variants`).
- **Platform Security Guard (`platform-admin.guard.ts`):**
  - Restricts route navigation strictly to users holding the `PlatformSuperAdmin` role claim.
- **Strict Western Arabic Digits:** All financial amounts (ARR, MRR, plan prices), percentages, and tenant counts must render using Western numerals (`0-9`).

```markdown
> ### MANDATORY GLOBAL FRONTEND DESIGN STANDARD
> Before implementing any frontend page, component, workflow, or UI modification, read and follow:
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-UI-UX-Design-System.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Design-Tokens.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Component-Catalog.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Layout-and-Navigation.md`
> - `Implementation-Plans/Global-Frontend-UI-UX/Global-Frontend-Responsive-and-Accessibility.md`
>
> Also inspect the existing implemented shared design-system components in `Frontend/src/app/shared/components/` and tokens in `Frontend/src/assets/styles/tokens.scss`.
>
> All frontend work must reuse and comply with the global Finzone visual identity:
> - Outer Sage Green canvas (`#AAB8AF`).
> - Floating off-white application container (`#F3F5F3`, radius 28px).
> - Floating collapsible charcoal navigation sidebar (`#17191C`, collapsed by default on desktop).
> - Electric Lime accent (`#E9FF78`) for primary CTAs and active route indicators.
> - Soft Mint surfaces (`#E9EFEB`) and pure white cards (`#FFFFFF`).
> - Rounded pill action buttons and horizontal pill tabs (`rounded-full`).
> - Minimal outline icons (`@lucide/angular`) with 44px minimum touch targets.
> - Standard Western Arabic digits (`0-9`) for all financial amounts, stock balances, and barcodes.
>
> Do not introduce a separate visual design system, rogue UI libraries, or conflicting component styles.
> If a new UI pattern is required, extend the global design system centrally and document the extension.
```

---

## 8. Industry Impact & Aggregated Analytics

- **Industry Adoption Metrics:** Tracks platform health without violating tenant isolation:
  - Top 5 industries by tenant count.
  - Most active capabilities (e.g., % of stores using `product.variants`).
  - Error rate by industry workflow (e.g., monitoring scale integration stability).

---

## 9. File Change Matrix

| File Path | Action | Responsible Module | Reason | Expected Changes | Risk |
|:---|:---|:---|:---|:---|:---|
| `Backend/src/PosSystem.Domain/Constants/RoleConstants.cs` | Modify | Identity | Role definition | Adds PlatformSuperAdmin role constant | Low |
| `Backend/src/PosSystem.Domain/Entities/PlatformAuditLog.cs` | Create | Platform | Audit Entity | Logs super-admin actions | Low |
| `Backend/src/PosSystem.Application/Features/Platform/Queries/GetPlatformMetricsQuery.cs` | Create | Platform | Dashboard Query | Aggregates system KPIs and metrics | Medium |
| `Backend/src/PosSystem.Application/Features/Platform/Commands/SuspendTenantCommand.cs` | Create | Platform | Tenant Lifecycle | Suspends tenant and revokes tokens | Medium |
| `Backend/src/PosSystem.Api/Controllers/Platform/PlatformTenantsController.cs` | Create | Platform / Api | Controller | Tenant management endpoints | Medium |
| `Backend/src/PosSystem.Api/Controllers/Platform/PlatformDashboardController.cs` | Create | Platform / Api | Controller | Telemetry and analytics endpoints | Low |
| `Frontend/src/app/features/platform/platform-dashboard.component.ts` | Create | Frontend Feature | Admin UI | Executive platform dashboard reusing AppShellComponent, MetricCardComponent, and tokens | Medium |
| `Frontend/src/app/features/platform/platform.routes.ts` | Create | Frontend Feature | Routing | Platform admin routes | Low |
| `Frontend/src/app/core/guards/platform-admin.guard.ts` | Create | Frontend Core | Route Guard | Restricts access to PlatformSuperAdmin | Low |

---

## 10. Implementation Task Breakdown

- **Task 11.1:** Add `PlatformSuperAdmin` role and register platform authorization policies.
- **Task 11.2:** Create `PlatformAuditLog` entity and EF Core configuration.
- **Task 11.3:** Implement `GetPlatformMetricsQuery` and `GetIndustryAnalyticsQuery`.
- **Task 11.4:** Implement `SuspendTenantCommand` and `ActivateTenantCommand`.
- **Task 11.5:** Implement Platform API controllers (`PlatformTenantsController`, `PlatformDashboardController`).
- **Task 11.6:** Build Angular Platform Portal views reusing universal `AppShellComponent` and `FloatingSidebarComponent` (with platformNavItems), `MetricCardComponent`, and `AppTableComponent`.
- **Task 11.7:** Author automated tests verifying that TenantOwners cannot access platform routes.

---

## 11. Testing Strategy

1. **Strict Role Separation Test:**
   - Authenticate as `TenantOwner` of Store 1.
   - Attempt to call `GET /api/platform/tenants` -> Assert `HTTP 403 Forbidden`.
   - Attempt to call `POST /api/platform/tenants/{id}/suspend` -> Assert `HTTP 403 Forbidden`.
2. **Tenant Suspension Enforcement Test:**
   - Call `SuspendTenant(Store 1)` as `PlatformSuperAdmin`.
   - User from Store 1 makes POS request -> Assert `HTTP 403 Forbidden` with message `TENANT_SUSPENDED`.
   - Re-activate Store 1 -> Assert POS requests succeed immediately.
3. **Aggregated Analytics Isolation Test:**
   - Assert `GetIndustryAnalyticsQuery` returns only count and percentage aggregates; zero tenant customer names, sales details, or invoices are returned.

---

## 12. Acceptance Criteria

1. PlatformSuperAdmin role is completely distinct from tenant store roles.
2. TenantOwners and Cashiers are strictly prevented from viewing platform administrative endpoints.
3. Platform dashboard displays real-time aggregated metrics across all active stores.
4. Super-administrators can suspend and activate tenants with immediate effect.
5. All administrative mutations are recorded in `PlatformAuditLogs`.
6. Platform UI provides an intuitive, dedicated administrative experience.

---

## 13. Risks and Mitigations

| Risk | Severity | Mitigation Strategy |
|:---|:---|:---|
| Super-admin credentials compromise | Critical | Enforce multi-factor authentication (MFA) and strict IP allowlisting for platform routes. |
| Performance degradation on aggregate queries | Medium | Compute dashboard metrics from cached summary projections updated asynchronously. |

---

## 14. Documentation Requirements

- Platform Administration Operator Manual.
- Super-Admin Security & Role Isolation Specification.
- Platform Telemetry & KPI Calculation Methodology.

---

## 15. Phase Closure Report & Definition of Done

Phase 11 is complete when:
- Platform control plane is operational.
- Security tests confirm zero privilege escalation.
- Tenant suspension and plan management are verified.
- Phase 11 Administration Review Report is approved before entering final certification in Phase 12.
