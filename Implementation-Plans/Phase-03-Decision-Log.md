# Finzone — Phase 03 Architecture Decision Log
## Phase 03 Decision Register & Governance Approval Gate

**Document:** `Phase-03-Decision-Log.md`  
**Location:** `Implementation-Plans/Phase-03-Decision-Log.md`  
**Phase:** Phase 03 — Database Migration & Tenant Isolation  
**Status:** Official Pre-Implementation Deliverable (Step 9)  
**Date:** November 21, 2026  
**Architect:** Senior .NET 10 Solution Architect, Database Architect & Senior Backend Engineer  

---

## 1. Executive Summary

In strict compliance with ADR-018 (Strict Sequential Phase Governance Protocol) and Section 3 of the Phase 03 Implementation Execution Prompt:
> **Approval Gate:** Before making any Phase 03 source-code or database changes, verify that Phase 02 has explicit owner approval. If explicit approval cannot be verified, stop and request it. Do not interpret a completion report or an earlier implementation request as approval.

This document formally records the architectural decisions, tradeoff evaluations, architect recommendations, and approval statuses for Phase 03.

---

## 2. Phase 03 Architectural Decisions Register

### DEC-P03-01: Phase 02 Formal Owner Sign-off
- **Question:** Has the project owner explicitly signed off on the Phase 02 Closure Report (`Phase-02-Closure-Report.md`), confirming that the application-level multi-tenancy core foundation meets all commercial and architectural expectations?
- **Context:** Phase 02 implemented `ITenantContext`, `TenantResolutionMiddleware`, `TenantSaveChangesInterceptor`, anti-spoofing rejection, storage/caching isolation, and 51 new automated tests (1,167 total solution tests passing). The Phase 02 closure report concluded with `READY FOR OWNER REVIEW` and stood by for owner approval.
- **Current Status:** **`[PENDING OWNER APPROVAL]`** (Stop Condition Active).
- **Architect Recommendation:** **Approve Phase 02**. All 17 Phase 02 acceptance criteria are 100% satisfied with verifiable empirical evidence and zero regressions.

---

### DEC-P03-02: Existing Data Migration & Backfill Strategy
- **Question:** How shall database migrations handle existing records in development and local test databases when non-nullable `TenantId` columns are added?
- **Available Options:**
  - **Option A (Clean Slate Policy per ADR-003 - Recommended):** In accordance with ADR-003, no legacy customer data is grandfathered. In development and test environments, test databases are reset/recreated fresh, and test suites seed their own explicit tenants. The migration script adds non-nullable `TenantId` without a permanent default value.
  - **Option B (Synthetic Seed Tenant Backfill):** The migration script creates a synthetic `Seed Tenant` (`11111111-1111-1111-1111-111111111111`), temporarily assigns existing dev rows to it via a temporary default, and then drops the default.
- **Tradeoff Analysis:**
  - *Risks of Option B:* Introduces synthetic/arbitrary tenant IDs into database migration history, violating Section 10 ("Never assign existing records to an arbitrary tenant just to make a migration succeed").
  - *Advantages of Option A:* 100% clean, production-grade schema; zero synthetic debt; completely aligned with ADR-003.
- **Architect Recommendation:** **Option A (Clean Slate Policy)**.
- **Current Status:** **`[PENDING OWNER APPROVAL]`** (Stop Condition Active).

---

### DEC-P03-03: Transition of Sequence Generators to Tenant Atomic Counters
- **Question:** Should single-tenant SQL Server `SEQUENCE` objects (`BarcodeSequence`, `SalesInvoiceSequence`, `ReturnInvoiceSequence`) be retired and replaced with atomic counter tables (`TenantBarcodeCounters`, `TenantInvoiceCounters`)?
- **Available Options:**
  - **Option A (Atomic Row-Level Counter Tables - Recommended):** Introduce `TenantBarcodeCounters` and `TenantInvoiceCounters`. Each tenant maintains independent sequences starting at `100001` (barcodes) and `1` (invoices) without cross-tenant sequence gaps or leaking business velocity.
  - **Option B (Shared Global Sequences):** Keep single SQL Server sequences and let all tenants draw numbers from the same pool.
- **Tradeoff Analysis:**
  - *Risks of Option B:* Tenant A gets invoice #101, Tenant B gets #102, Tenant A gets #103. Cashiers and customers can deduce the order volume of other stores, violating multi-tenant privacy.
  - *Advantages of Option A:* Completely independent numbering per store; atomic `UPDATE ... OUTPUT` handles high concurrency without sequence contention.
- **Architect Recommendation:** **Option A (Atomic Counter Tables)**.
- **Current Status:** **`[PENDING OWNER APPROVAL]`** (Stop Condition Active).

---

### DEC-P03-04: Relational Composite Foreign Keys vs Application-Only Guards
- **Question:** Should cross-tenant relationships be enforced physically at the SQL Server engine level using composite foreign keys (`[TenantId], [ParentId]`), or rely solely on EF Core global query filters and interceptors?
- **Available Options:**
  - **Option A (Defense-in-Depth: Physical Composite FKs + EF Interceptors - Recommended):** Enforce composite foreign keys directly in SQL Server schema, backed by unique composite keys on parent entities.
  - **Option B (Application-Only Filtering):** Keep single-column primary key FKs and rely entirely on EF Core global query filters and SaveChanges interceptors.
- **Tradeoff Analysis:**
  - *Risks of Option B:* If raw SQL, a direct script, or an administrative utility updates a row without checking tenant IDs, cross-tenant associations could be persisted without database engine rejection.
  - *Advantages of Option A:* Physically impossible for child records of Tenant A to reference parent records of Tenant B, even under direct database manipulation.
- **Architect Recommendation:** **Option A (Defense-in-Depth Composite FKs)**.
- **Current Status:** **`[PENDING OWNER APPROVAL]`** (Stop Condition Active).

---

## 3. Formal Sign-Off Gate Status

| Decision ID | Description | Architect Recommendation | Sign-Off Status |
|:---|:---|:---:|:---:|
| **DEC-P03-01** | Phase 02 Formal Owner Sign-off | **APPROVE** | **PENDING OWNER APPROVAL** |
| **DEC-P03-02** | Existing Data Migration & Backfill Strategy | **OPTION A (Clean Slate)** | **PENDING OWNER APPROVAL** |
| **DEC-P03-03** | Sequence Generators Transition to Atomic Counters | **OPTION A (Atomic Counters)** | **PENDING OWNER APPROVAL** |
| **DEC-P03-04** | Relational Composite Foreign Keys Enforcement | **OPTION A (Composite FKs)** | **PENDING OWNER APPROVAL** |

In accordance with Section 18 of the Phase 03 prompt, **all source-code and database changes remain strictly suspended until the owner provides explicit sign-off on the decisions above.**
