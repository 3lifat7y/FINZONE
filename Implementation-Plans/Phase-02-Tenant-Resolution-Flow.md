# Finzone — Phase 02 Tenant Resolution Flow
## Multi-Tenancy Request Resolution & Anti-Spoofing Pipeline

**Document:** `Phase-02-Tenant-Resolution-Flow.md`  
**Location:** `Implementation-Plans/Phase-02-Tenant-Resolution-Flow.md`  
**Phase:** Phase 02 — Multi-Tenancy Core Foundation  
**Status:** Approved Technical Resolution Specification  
**Date:** November 21, 2026  
**Auditor / Architect:** Senior .NET 10 Solution Architect & SaaS Multi-Tenancy Specialist  

---

## 1. Executive Summary

This document specifies the exact request execution flow, claim extraction rules, header validation logic, and anti-spoofing security guardrails implemented in `TenantResolutionMiddleware.cs`.

---

## 2. Request Resolution Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant API as ASP.NET Core Pipeline
    participant Auth as UseAuthentication()
    participant Middleware as TenantResolutionMiddleware
    participant Context as Scoped ITenantContext
    participant AuthZ as UseAuthorization()
    participant Endpoint as Controller / Endpoint

    Client->>API: HTTP Request (Headers, Cookies, JWT Bearer)
    API->>Auth: Authenticate Token
    Auth-->>API: ClaimsPrincipal (HttpContext.User)

    API->>Middleware: InvokeAsync(context, tenantContext)
    
    alt Request is Unauthenticated (Public / Health / Login)
        Middleware->>Context: SetUnresolved()
        Middleware->>AuthZ: Next()
        AuthZ->>Endpoint: Execute Public Endpoint
    else Request is Authenticated with JWT
        alt JWT contains 'tenant_id' Claim
            alt Header 'X-Tenant-ID' is Present AND != JWT Claim
                Middleware-->>Client: 403 Forbidden (TENANT_SPOOFING_REJECTED)
            else Header is Matching OR Header is Absent
                Middleware->>Context: SetTenant(jwtTenantId)
                Middleware->>AuthZ: Next()
                AuthZ->>Endpoint: Execute Authorized Endpoint
            end
        else JWT Lacks 'tenant_id' Claim (Pre-Phase 04 User)
            alt Header 'X-Tenant-ID' is Present
                Middleware-->>Client: 403 Forbidden (UNAUTHORIZED_TENANT_HEADER)
            else Header is Absent
                Middleware->>Context: SetUnresolved()
                Middleware->>AuthZ: Next()
                AuthZ->>Endpoint: Execute Existing POS Endpoint
            end
        end
    end
```

---

## 3. Detailed Decision Tree

```text
START: Request arrives at TenantResolutionMiddleware
  │
  ├── [Is User Authenticated?]
  │     ├── NO  ──► Call tenantContext.SetUnresolved() ──► Proceed to Next()
  │     │
  │     └── YES ──► Check ClaimsPrincipal for "tenant_id" or "tenant"
  │                   │
  │                   ├── [Claim Found & Parsed as Guid?]
  │                   │     │
  │                   │     ├── YES ──► [Is X-Tenant-ID Header Present?]
  │                   │     │             ├── YES ──► [Header Value == JWT Claim Value?]
  │                   │     │             │             ├── YES ──► tenantContext.SetTenant(jwtTenantId) ──► Proceed to Next()
  │                   │     │             │             └── NO  ──► REJECT: HTTP 403 Forbidden ("TENANT_SPOOFING_REJECTED")
  │                   │     │             │
  │                   │     │             └── NO  ──► tenantContext.SetTenant(jwtTenantId) ──► Proceed to Next()
  │                   │     │
  │                   │     └── NO  ──► [Is X-Tenant-ID Header Present?]
  │                   │                   ├── YES ──► REJECT: HTTP 403 Forbidden ("UNAUTHORIZED_TENANT_HEADER")
  │                   │                   │          (Client header cannot self-assign tenant without JWT claim)
  │                   │                   │
  │                   │                   └── NO  ──► tenantContext.SetUnresolved() ──► Proceed to Next()
  │                   │                              (Allows existing single-tenant POS users to operate seamlessly)
```

---

## 4. RFC 7807 Security Rejection Payloads

### 4.1 Tenant Spoofing Detected (`TENANT_SPOOFING_REJECTED`)
When an authenticated client with an active JWT passes a conflicting `X-Tenant-ID` header:
```json
{
  "status": 403,
  "title": "Forbidden",
  "detail": "Supplied X-Tenant-ID header conflicts with the authoritative tenant identity established by your authenticated session.",
  "instance": "/api/v1/pos/complete-sale",
  "code": "TENANT_SPOOFING_REJECTED"
}
```

### 4.2 Unauthorized Header Without Claim (`UNAUTHORIZED_TENANT_HEADER`)
When a user whose token lacks a verified tenant membership attempts to specify a tenant header:
```json
{
  "status": 403,
  "title": "Forbidden",
  "detail": "Client-supplied tenant header is not authorized: your authenticated token does not contain a verified tenant membership claim.",
  "instance": "/api/v1/customers",
  "code": "UNAUTHORIZED_TENANT_HEADER"
}
```

### 4.3 Ambiguous Conflicting Claims (`AMBIGUOUS_TENANT_CLAIMS`)
When an authenticated token contains conflicting `tenant_id` and legacy `tenant` claims:
```json
{
  "status": 403,
  "title": "Forbidden",
  "detail": "Conflicting tenant claims detected in authenticated token.",
  "instance": "/api/v1/sales",
  "code": "AMBIGUOUS_TENANT_CLAIMS"
}
```

---

## 5. Canonical vs. Legacy Tenant Identity Matrix

### 5.1 Identity Source Confirmation
- **Canonical Claim:** `tenant_id` is the primary and authoritative tenant identity claim.
- **Legacy Alias:** `tenant` is accepted as an identity source **only as a backwards-compatible alias** when `tenant_id` is absent.
- **Conflicting Claims:** If an authenticated token contains both `tenant_id` and `tenant` and their values differ, the request is immediately rejected with HTTP 403 Forbidden (`AMBIGUOUS_TENANT_CLAIMS`) to prevent privilege escalation or ambiguous isolation.
- **Header Precedence:** The client header `X-Tenant-ID` is an anti-spoofing assertion check only; it can never grant or override tenant identity.

### 5.2 Complete Request Resolution Matrix (16 Scenarios across 6 Categories)

| Case # | Request / Claims State | `X-Tenant-ID` Header | Resolution Result | HTTP Status | Detail / Error Code |
|---|---|---|---|:---:|---|
| **1a** | Authenticated: `tenant_id = T1`, `tenant = null` | Excluded | Resolves `TenantId = T1`, `IsResolved = true` | `200 OK` | Canonical claim resolves authoritative tenant identity. Pipeline continues. |
| **1b** | Authenticated: `tenant_id = T1`, `tenant = null` | Included (`X-Tenant-ID = T1`) | Resolves `TenantId = T1`, `IsResolved = true` | `200 OK` | Header matches token authority. Assertion succeeds. |
| **1c** | Authenticated: `tenant_id = T1`, `tenant = null` | Included (`X-Tenant-ID = T2`) | Unresolved (`IsResolved = false`) | `403 Forbidden` | `TENANT_SPOOFING_REJECTED` (Header conflicts with token claim). |
| **2a** | Authenticated: `tenant_id = null`, `tenant = T1` | Excluded | Resolves `TenantId = T1`, `IsResolved = true` | `200 OK` | Legacy alias accepted as identity source in absence of `tenant_id`. |
| **2b** | Authenticated: `tenant_id = null`, `tenant = T1` | Included (`X-Tenant-ID = T1`) | Resolves `TenantId = T1`, `IsResolved = true` | `200 OK` | Header matches legacy alias. Assertion succeeds. |
| **2c** | Authenticated: `tenant_id = null`, `tenant = T1` | Included (`X-Tenant-ID = T2`) | Unresolved (`IsResolved = false`) | `403 Forbidden` | `TENANT_SPOOFING_REJECTED` (Header conflicts with legacy claim). |
| **3a** | Authenticated: `tenant_id = T1`, `tenant = T1` | Excluded | Resolves `TenantId = T1`, `IsResolved = true` | `200 OK` | Both claims agree; canonical claim used. |
| **3b** | Authenticated: `tenant_id = T1`, `tenant = T1` | Included (`X-Tenant-ID = T1`) | Resolves `TenantId = T1`, `IsResolved = true` | `200 OK` | Both claims agree; header matches token authority. |
| **3c** | Authenticated: `tenant_id = T1`, `tenant = T1` | Included (`X-Tenant-ID = T2`) | Unresolved (`IsResolved = false`) | `403 Forbidden` | `TENANT_SPOOFING_REJECTED` (Header conflicts with token claims). |
| **4a** | Authenticated: `tenant_id = T1`, `tenant = T2` | Excluded | Unresolved (`IsResolved = false`) | `403 Forbidden` | `AMBIGUOUS_TENANT_CLAIMS` (Conflicting token claims detected). |
| **4b** | Authenticated: `tenant_id = T1`, `tenant = T2` | Included (any value) | Unresolved (`IsResolved = false`) | `403 Forbidden` | `AMBIGUOUS_TENANT_CLAIMS` (Rejection precedes header evaluation). |
| **5a** | Authenticated: `tenant_id = null`, `tenant = null` [Scenario A] | Excluded | Unresolved (`IsResolved = false`, `TenantId = null`) | `200 OK` | Pre-Phase 04 single-tenant passthrough for existing operators. |
| **5b** | Authenticated: `tenant_id = null`, `tenant = null` [Scenario B] | Included (`X-Tenant-ID = any`) | Unresolved (`IsResolved = false`) | `403 Forbidden` | `UNAUTHORIZED_TENANT_HEADER` (Header cannot grant tenant membership). |
| **6a** | Unauthenticated: Public endpoint [Scenario C] | Excluded | Unresolved (`IsResolved = false`, `TenantId = null`) | `200 OK` | Public endpoints (`/api/health`, `/swagger`, `/api/v1/auth/login`) accessible. |
| **6b** | Unauthenticated: Public endpoint [Scenario D] | Included (`X-Tenant-ID = any`) | Unresolved (`IsResolved = false`, `TenantId = null`) | `200 OK` | Header alone NEVER establishes tenant identity; public endpoint accessible. |
| **6c** | Unauthenticated: Protected endpoint [Scenario E] | Excluded / Included (`X-Tenant-ID = any`) | Unresolved (`IsResolved = false`, `TenantId = null`) | `401 Unauthorized` | Downstream `UseAuthorization` challenges unauthenticated requests with 401. |
