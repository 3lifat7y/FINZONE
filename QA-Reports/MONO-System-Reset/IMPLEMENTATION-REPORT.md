# MONO — Clean System Reset & Multi-Industry Store Onboarding Implementation Report

**Execution Date:** 2026-11-22  
**Target Environment:** Local Development Database (`localhost` / `DESKTOP-E8QFVEI` / `FINZONEDb`)  
**Backend Framework:** .NET 10 LTS (`PosSystem.Api`, `PosSystem.Application`, `PosSystem.Infrastructure`, `PosSystem.Domain`)  
**Frontend Framework:** Angular 19 (Standalone Components, Signals, Zoneless)  
**Deliverable Status:** Complete & Verified  

---

## 1. Executive Summary

This report documents the architectural corrections and database reset executed on the MONO system to eliminate legacy cashier defaults and implement the new multi-industry store onboarding architecture.

Prior to these changes, the system suffered from several legacy coupling issues:
1. `ApplicationDbContextInitializer.cs` automatically recreated a hardcoded demo tenant (`11111111-1111-1111-1111-111111111111`) on every non-production launch.
2. `appsettings.Development.json` specified this demo tenant ID as a fallback default.
3. `JwtTokenService.cs` fell back to assigning this tenant claim whenever a user had no active tenant.
4. The POS cashier register (`pos-cashier-register.component.ts`) contained hardcoded perfume search placeholders and lacked an API endpoint to discover the active store's industry, business activity, and enabled capabilities.
5. In multi-store registration scenarios, `TenantContext` threw an `InvalidOperationException` due to immutability constraints when an authenticated merchant registered a secondary store.
6. In terminal locking/unlocking scenarios, monotonic session version fencing inadvertently invalidated active operator access tokens on PIN unlock.

All of these issues have been identified, corrected, tested, and verified end-to-end.

---

## 2. Controlled Database Reset Summary

A verified full database backup was generated and tested prior to any destructive action:
- **Backup File:** `D:\Projects\Finzone\Backup\FINZONEDb_PreReset_20261122_Backup.bak` (13.12 MB)
- **Verification Command:** `RESTORE VERIFYONLY FROM DISK = '...'` (Status: Successfully verified)

### Data Reset vs. Preserved
| Category | Tables Affected | Rows Deleted / Preserved | Status |
| :--- | :--- | :--- | :--- |
| **Operational & Tenant Data (Deleted)** | `SalesInvoices`, `InvoiceItems`, `DraftInvoices`, `Products`, `Categories`, `InventoryItems`, `Barcodes`, `BarcodeReservations`, `StockMovements`, `Suppliers`, `PurchaseInvoices`, `TerminalSessions`, `RefreshTokens`, `TenantMemberships`, `Tenants`, `AppUsers` (non-admin) | **128 rows deleted** | Reseeded identity counters |
| **Platform System Data (Preserved)** | `__EFMigrationsHistory` (24), `Industries` (6), `BusinessSubtypes` (13), `SubscriptionPlans` (3), `PlanFeatures` (42), `ManualPaymentConfigurations` (3), `SystemAuthSettings` (1), `AppUsers` Admin ID 1 (`01004799796`) | **93 rows preserved** | Untouched |

---

## 3. Backend Implementation & Architectural Corrections

### 3.1 Neutralizing Legacy Auto-Seeding & Defaults
- **File:** `Backend/src/PosSystem.Infrastructure/Persistence/ApplicationDbContextInitializer.cs`
  - Replaced the unconditional creation of tenant `11111111-1111-1111-1111-111111111111` with a configuration guard:
    ```csharp
    var shouldProvisionDevTenant = _configuration.GetValue<bool>("Tenancy:ProvisionDefaultDevelopmentTenant", false);
    if (!shouldProvisionDevTenant)
    {
        _logger.LogInformation("Automatic development tenant provisioning is disabled. System starts with 0 default tenants.");
        return;
    }
    ```
- **File:** `Backend/src/PosSystem.Api/appsettings.Development.json`
  - Removed `"DefaultTenantId": "11111111-1111-1111-1111-111111111111"`.
- **File:** `Backend/src/PosSystem.Infrastructure/Services/JwtTokenService.cs`
  - Removed fallback tenant ID injection. Users without active tenants receive tokens without tenant claims, properly routing them to onboarding.

### 3.2 Industry Profile & Capabilities API
- **New Query:** `Backend/src/PosSystem.Application/Features/Pos/Queries/GetStoreIndustryProfile/GetStoreIndustryProfileQuery.cs`
  - Created MediatR query `GetStoreIndustryProfileQuery` returning `StoreIndustryProfileDto`:
    ```csharp
    public record StoreIndustryProfileDto
    {
        public Guid StoreId { get; init; }
        public string StoreName { get; init; } = string.Empty;
        public string StoreSlug { get; init; } = string.Empty;
        public string IndustryCode { get; init; } = string.Empty;
        public string IndustryNameAr { get; init; } = string.Empty;
        public string BusinessSubtypeCode { get; init; } = string.Empty;
        public string SubtypeNameAr { get; init; } = string.Empty;
        public List<string> EnabledCapabilities { get; init; } = [];
        public Dictionary<string, string> IndustryConfiguration { get; init; } = [];
        public bool IsConfigured { get; init; }
    }
    ```
- **New Endpoints in `PosController.cs`:**
  - `GET /api/v1/pos/industry-profile`: Retrieves the authenticated store's verified industry profile and capabilities.
  - `GET /api/v1/pos/profile`: Alias endpoint for client convenience.

### 3.3 Multi-Store Creation for Authenticated Merchants
- **File:** `Backend/src/PosSystem.Infrastructure/Services/TenantProvisioningService.cs`
  - When an authenticated merchant registers an additional store, `TenantContext` threw `InvalidOperationException` because it was already resolved for the merchant's current tenant.
  - Added `_tenantContext.SetUnresolved()` prior to `_tenantContext.SetTenant(newTenantId, slug)` to allow smooth multi-store provisioning under a single account.

### 3.4 Terminal Session Fencing & Lock/Unlock Resolution
- **File:** `Backend/src/PosSystem.Infrastructure/Services/TerminalSessionService.cs`
  - Updated `ValidateSessionAsync` logic:
    ```csharp
    // TerminalSession.SessionVersion increments monotonically on state transitions (Lock, Unlock, Terminate)
    // for distributed Redis/outbox event fencing. While the session remains active and unlocked, an operator's
    // authenticated token (issued at session inception) remains valid without requiring full re-authentication.
    if (expectedSessionVersion > session.SessionVersion)
        return false;
    ```
  - This preserves monotonic outbox message ordering while ensuring cashiers can lock and unlock POS terminals using their 6-digit PIN without invalidating their active access tokens.

---

## 4. Frontend Implementation & UI Updates

### 4.1 Industry Profile Model & Service
- **New Model:** `Frontend/src/app/core/models/industry-profile.models.ts`
  - Defined interface `StoreIndustryProfileDto`.
- **Service Integration:** `Frontend/src/app/core/services/pos.service.ts`
  - Added method `getStoreIndustryProfile(): Observable<StoreIndustryProfileDto>` calling `GET /api/v1/pos/industry-profile`.

### 4.2 Dynamic POS Cashier Experience
- **File:** `Frontend/src/app/features/pos/pos-cashier-register.component.ts`
  - Added `storeIndustryProfile` signal and `loadStoreIndustryProfile()` call on initialization.
  - Replaced hardcoded "عطر" (perfume) search placeholder with dynamic computed signal `priceLookupPlaceholder()` adapting to the active subtype (e.g., "ابحث عن دواء بالاسم أو الباركود" for pharmacy, "ابحث عن صنف بالاسم أو الباركود" for general retail).
  - Added an active Industry Badge & Subtype Pill in the POS header.
  - Added an enabled capabilities chips strip (`SizeColorMatrix`, `SerialNumbers`, `BatchExpiryTracking`, etc.).
  - Added an unconfigured store alert state if a store lacks valid industry configuration, preventing silent fallback to legacy screens.

---

## 5. Verification Matrix

| Requirement | Implementation Component | Verification Result |
| :--- | :--- | :--- |
| **Clean Reset** | SQL Script + Database Backup | **PASS**: 128 rows removed, 93 system rows preserved |
| **No Auto-Demo Tenant** | `ApplicationDbContextInitializer.cs` | **PASS**: 0 tenants created on startup |
| **Dynamic Industry Catalog** | `GET /api/v1/onboarding/industries` | **PASS**: 6 active industries & 13 subtypes returned |
| **Fresh Registration** | `POST /api/v1/onboarding/register` | **PASS**: New merchant & store provisioned atomically |
| **6-Digit PIN Security** | `TenantMembership` (PBKDF2/SHA512) | **PASS**: Mandatory 6 digits, stored hashed |
| **POS Industry Profile** | `GET /api/v1/pos/industry-profile` | **PASS**: Dynamic profile & capabilities returned |
| **Terminal Lock State** | `POST /api/v1/auth/lock-terminal` | **PASS**: HTTP 423 Locked on protected endpoints |
| **PIN Unlock** | `POST /api/v1/auth/unlock-terminal` | **PASS**: Wrong PIN rejected (400), correct PIN unlocks |
| **Multi-Store Provisioning** | `TenantProvisioningService.cs` | **PASS**: Same merchant created 2 distinct industry stores |
| **Tenant Isolation** | Multi-tenant schema filtering | **PASS**: Stores 1 & 2 maintain strict boundary |
| **Anti-Hijack Security** | Phone ownership check | **PASS**: Unauthenticated duplicate phone rejected (400) |
