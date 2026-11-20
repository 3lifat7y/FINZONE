# Finzone — Phase 01 Dependency Matrix

**Document:** `Phase-01-Dependency-Matrix.md`  
**Location:** `Implementation-Plans/Phase-01-Dependency-Matrix.md`  
**Phase:** Phase 01 — Modular Architecture Foundation  
**Status:** Approved Architecture Baseline  
**Date:** November 20, 2026  
**Auditor / Architect:** Senior .NET Solution Architect & Modular Monolith Architect  

---

## 1. Executive Summary

This document details the cross-module, cross-feature, and architectural layer dependencies across the Finzone solution.

### Core Architectural Findings:
1. **Strict Clean Architecture:** All physical dependencies follow the inward-pointing Clean Architecture pattern. No inner layer references an outer layer.
2. **Zero Circular Dependencies:** Verified at both the project-reference level and the assembly-reflection level.
3. **Decoupled Handler Invocations:** MediatR request handlers in `PosSystem.Application` do not inject other request handlers. Feature workflows coordinate through public application services, `IApplicationDbContext`, or direct MediatR requests from the API.
4. **No Speculative Abstractions:** Zero unneeded facades (`IIdentityModule`, `IPosModule`, etc.) and zero unneeded event buses were introduced.

---

## 2. Cross-Module Dependency Matrix

The following matrix documents the allowed and active logical dependencies between the six capability modules:

| Consumer Module \ Target Module | Platform | Identity | Tenancy (Future) | Subscription (Future) | POS | AI (Future) |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| **Platform** | — | Allowed (None) | Allowed (None) | Allowed (None) | Allowed (None) | Prohibited |
| **Identity** | **Active** (BaseEntity, AuditableEntity, Exceptions, TimeZone) | — | Allowed in Phase 02 (TenantId context) | Allowed (None) | Prohibited | Prohibited |
| **Tenancy (Phase 02)** | **Planned** (BaseEntity, Audit) | **Planned** (User memberships) | — | Allowed (None) | Prohibited | Prohibited |
| **Subscription (Future)** | **Planned** (BaseEntity, Audit) | **Planned** (User license) | **Planned** (Tenant license) | — | Prohibited | Prohibited |
| **POS** | **Active** (Entities, Context, TimeZone, Logging) | **Active** (ICurrentUserService, Audit trails) | **Planned in Phase 02** (Store/Tenant filtering) | **Planned** (Entitlement check) | — | Allowed (External API client only) |
| **AI (Future)** | **Planned** (Telemetry) | **Planned** (Caller identity) | **Planned** (Tenant isolation) | **Planned** (AI tier check) | **Planned** (Catalog/Sales read context) | — |

### Key Coupling Rules:
- **Identity does NOT depend on POS:** Users, roles, and authentication operate independently of sales, catalog, and inventory.
- **POS depends on Identity only via abstractions:** Handlers access the current authenticated user via `ICurrentUserService` (to record `CreatedBy`, `CashierId`, and verify section permissions).
- **Platform has zero upward dependencies:** Platform contains purely foundational abstractions and utilities.

---

## 3. Cross-Feature Dependencies within POS Module

Inside the POS module, multiple features cooperate to fulfill retail business workflows. The table below details these interactions and their mechanisms:

| Originating Feature | Interacting Feature | Interaction Purpose | Technical Mechanism |
|---|---|---|---|
| **POS (Checkout)** | **Inventory** | Deduct physical stock upon sale completion; handle negative stock. | `IInventoryService.DeductStockAsync()` invoked within transaction. |
| **POS (Checkout)** | **Customers** | Accrue outstanding customer debt for credit sales (ADR-011). | Direct update on `Customer.OutstandingBalance` via `IApplicationDbContext` inside `CompleteSaleCommandHandler`. |
| **POS (Checkout)** | **Identity** | Record cashier user ID and audit metadata. | `ICurrentUserService.UserId` resolved via DI. |
| **POS (Drafts)** | **Inventory** | Verify product existence without stock reservation. | Direct read via `IApplicationDbContext.Products.AsNoTracking()`. |
| **POS (Payments)** | **Customers** | Reduce outstanding customer debt upon invoice payment tender. | Direct update on `Customer.OutstandingBalance` via `IApplicationDbContext` inside `AddPaymentToInvoiceCommandHandler`. |
| **Returns** | **Inventory** | Restock returned items to on-hand inventory. | `IInventoryService.RestoreStockAsync()` invoked within transaction. |
| **Returns** | **Customers** | Settle existing customer debt before disbursing cash refunds (ADR-013). | Direct query & credit on `Customer.OutstandingBalance` via `IApplicationDbContext`. |
| **Purchases** | **Inventory** | Increase stock on receiving; reverse stock on admin cancellation. | `IInventoryService.AddStockAsync()` and stock guard validation. |
| **Purchases** | **Suppliers** | Validate vendor existence and link purchase invoices. | Foreign key relation on `PurchaseInvoice.SupplierId`. |
| **Barcodes** | **Products** | Assign Code 128 barcodes to catalog products. | Foreign key relation on `Barcode.ProductId` + sequential generation. |

---

## 4. Layer Dependency Direction (Clean Architecture)

```
┌────────────────────────────────────────────────────────┐
│                     PosSystem.Api                      │
│               (Composition Root / HTTP)                │
└───────────────┬────────────────────────┬───────────────┘
                │                        │
                ▼                        ▼
┌────────────────────────┐      ┌────────────────────────┐
│ PosSystem.Application  │◄─────┤ PosSystem.Infrastructure│
│  (Use Cases & Contracts)│      │(EF Core, Security, I/O)│
└───────────────┬────────┘      └────────────┬───────────┘
                │                            │
                ▼                            ▼
┌────────────────────────────────────────────────────────┐
│                   PosSystem.Domain                     │
│               (Entities, Common, Enums)                │
└────────────────────────────────────────────────────────┘
```

### Dependency Audit:
- **`PosSystem.Domain`:** Zero project references. Zero NuGet dependencies. Pure C# domain model.
- **`PosSystem.Application`:** References `PosSystem.Domain`. Depends on abstractions (`MediatR`, `FluentValidation`, `Microsoft.Extensions.Logging.Abstractions`).
- **`PosSystem.Infrastructure`:** References `PosSystem.Application` and `PosSystem.Domain`. Implements Application interfaces (`IApplicationDbContext`, `IInventoryService`, `IBarcodeService`, `IPasswordHasher`, `IJwtTokenService`).
- **`PosSystem.Api`:** References `PosSystem.Application` and `PosSystem.Infrastructure`. Configures ASP.NET Core pipeline, dependency injection, Serilog, and JWT authentication.

---

## 5. Architectural Violations Audit

An exhaustive automated scan was conducted across all solution projects:

| Potential Violation Check | Expected Invariant | Audit Result | Status |
|---|---|:---:|:---:|
| **Inner layer referencing outer layer** | Domain & Application must not reference Infrastructure or Api | 0 references found | **Compliant** |
| **Circular project references** | No cyclical references between .csproj files | 0 circular references found | **Compliant** |
| **Handler-to-Handler direct coupling** | MediatR handlers must not inject other handlers | 0 direct handler dependencies found | **Compliant** |
| **Speculative module facades** | Prohibit unapproved `IIdentityModule`, `IPosModule`, etc. | 0 speculative facades found | **Compliant** |
| **Speculative event buses** | Prohibit unapproved `IEventBus`, `IIntegrationEvent` | 0 speculative event buses found | **Compliant** |
| **Database changes or EF migrations** | Zero migrations or schema changes in Phase 01 | 0 migrations created or modified | **Compliant** |

---

## 6. Recommendations for Phase 02 (Tenancy)

1. **Maintain Inward Dependency Rule:** In Phase 02, multi-tenancy contracts (e.g. `ITenantContext`, `ICurrentTenantService`) must reside in `PosSystem.Application.Common.Interfaces`.
2. **Infrastructure Persistence Implementation:** Tenant resolution middleware will reside in `PosSystem.Api` or `PosSystem.Infrastructure`, populating `ITenantContext` per request.
3. **Preserve POS Clean Architecture:** POS commands and queries must receive `TenantId` transparently via `IApplicationDbContext` query filters, avoiding manual tenant plumbing across every handler.
