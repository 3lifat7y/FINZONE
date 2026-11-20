# Finzone — Phase 02 Storage & Cache Isolation
## Multi-Tenant File Storage Paths & Cache Namespace Architecture

**Document:** `Phase-02-Storage-Cache-Isolation.md`  
**Location:** `Implementation-Plans/Phase-02-Storage-Cache-Isolation.md`  
**Phase:** Phase 02 — Multi-Tenancy Core Foundation  
**Status:** Approved Technical Architecture Specification  
**Date:** November 21, 2026  
**Auditor / Architect:** Senior .NET 10 Solution Architect & SaaS Multi-Tenancy Specialist  

---

## 1. Executive Summary

This document specifies the tenant namespace isolation rules implemented for file storage and caching layers, implemented in `TenantStorageService.cs` and `TenantCacheService.cs`.

These services guarantee that:
1. Files uploaded by one tenant (e.g. thermal receipt logos, product images) are stored in partitioned physical directories and can never be discovered, overwritten, or traversed by another tenant.
2. Cached in-memory or distributed objects (e.g. category lookups, pricing matrices, system settings) are partitioned by tenant GUID prefix, preventing cross-tenant key collisions or cache contamination.

---

## 2. File Storage Path Isolation

### 2.1 Interface Contract (`ITenantStorageService.cs`)
```csharp
public interface ITenantStorageService
{
    string GenerateTenantFilePath(Guid tenantId, string module, string fileName);
    string GetCurrentTenantFilePath(string module, string fileName);
}
```

### 2.2 Standardized Storage Pattern
```text
storage/tenants/{tenantId}/{module}/{year:D4}/{month:D2}/{fileGuid}{extension}
```

### 2.3 Path Segment Specifications
- `storage/tenants/`: Root storage namespace isolating all multi-tenant assets from global platform assets.
- `{tenantId}`: Authoritative tenant GUID (e.g. `3fa85f64-5717-4562-b3fc-2c963f66afa6`).
- `{module}`: Sanitized lowercase functional capability (e.g. `products`, `receipts`, `invoices`, `branding`).
- `{year:D4}/{month:D2}`: Four-digit year and two-digit month based on `IDateTimeProvider.UtcNow` (e.g. `2026/11`), preventing folder bloat.
- `{fileGuid}{extension}`: Cryptographically secure `Guid.NewGuid()` paired with the original sanitized file extension (e.g. `f47ac10b-58cc-4372-a567-0e02b2c3d479.png`).

### 2.4 Security Invariants
- Direct access using unvalidated file paths is prohibited.
- Directory traversal sequences (`..`, `/`, `\`) in `module` or `fileName` are stripped during sanitization.
- Calling `GetCurrentTenantFilePath` when `ITenantContext.IsResolved == false` immediately throws `InvalidOperationException`.

---

## 3. Cache Namespace Isolation

### 3.1 Interface Contract (`ITenantCacheService.cs`)
```csharp
public interface ITenantCacheService
{
    string GenerateTenantKey(Guid tenantId, string module, string key);
    string GetCurrentTenantKey(string module, string key);
}
```

### 3.2 Standardized Cache Key Pattern
```text
cache:tenant:{tenantId}:{module}:{key}
```

### 3.3 Key Segment Specifications
- `cache:tenant:`: Global cache prefix distinguishing tenant data from platform or infrastructure caches.
- `{tenantId}`: Active tenant GUID.
- `{module}`: Sanitized lowercase module name (e.g. `catalog`, `pricing`, `settings`).
- `{key}`: Specific resource key (e.g. `categories_tree`, `product_100001`, `autolock_config`).

### 3.4 Key Collision Protection
Tenant A and Tenant B caching the same conceptual key (`product_101`) resolve to mathematically distinct cache entries:
- Tenant A: `cache:tenant:11111111-1111-1111-1111-111111111111:catalog:product_101`
- Tenant B: `cache:tenant:22222222-2222-2222-2222-222222222222:catalog:product_101`

Cross-tenant key collisions or data leakages are mathematically impossible.
Calling `GetCurrentTenantKey` with an unresolved tenant context throws `InvalidOperationException`.

---

## 4. Background Job & Scope Isolation (`ITenantScopeExecutor.cs`)

For background workers, cron schedulers, and queue handlers that run outside an active HTTP request pipeline, `TenantScopeExecutor` provides an isolated dependency injection scope:

```csharp
await tenantScopeExecutor.ExecuteAsync(tenantId, async sp =>
{
    var dbContext = sp.GetRequiredService<IApplicationDbContext>();
    // Executes with ITenantContext.TenantId pre-bound to tenantId
});
```

Guarantees:
- Creates an independent `IServiceScope`.
- Sets `ITenantContext` inside that scope before executing the delegate.
- Eliminates ambient static state or cross-job contamination.
- Disposes of the scope upon task completion.
