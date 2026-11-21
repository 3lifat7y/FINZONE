# Finzone — Phase 03 Migration & Backfill Strategy
## Database Migration Runbook, Data Ownership & Backfill Protocol

**Document:** `Phase-03-Migration-and-Backfill-Strategy.md`  
**Location:** `Implementation-Plans/Phase-03-Migration-and-Backfill-Strategy.md`  
**Phase:** Phase 03 — Database Migration & Tenant Isolation  
**Status:** Official Pre-Implementation Deliverable (Step 7)  
**Date:** November 21, 2026  
**Architect:** Senior .NET 10 Solution Architect, Database Architect & Senior Backend Engineer  

---

## 1. Executive Summary & Critical Stop Rule

Section 10 of the Phase 03 specification mandates:
> **Critical Rule:** Never assign existing records to an arbitrary tenant just to make a migration succeed.  
> Do not invent a default tenant, tenant mapping, ownership assignment, or data deletion strategy.  
> If the correct ownership mapping cannot be established from existing data or approved documentation, stop and present the required decision to the owner.

This document establishes the verified migration runbook, analyzes existing database states, and formally separates **Production Clean Slate Policy** from **Development/Test Database Backfill**.

---

## 2. Existing Database Model & Migration History Audit

### 2.1 Current Migration Snapshot
An audit of `Backend/src/PosSystem.Infrastructure/Persistence/Migrations/` establishes:
- Total historical migrations: **19 migration files** (from `20261105011556_InitialIdentityAndSettings` through `20261117215939_AutomaticCustomerOutstandingBalance`).
- Last applied migration: `20261117215939_AutomaticCustomerOutstandingBalance`.
- Current Model Snapshot: `ApplicationDbContextModelSnapshot.cs` (dated Nov 17, 2026).
- Zero tables currently contain a `TenantId` column.
- Single-tenant indexes and global sequences currently govern the database.

---

## 3. Production Environment vs Development/Test Environments

### 3.1 Production Environment (Governed by ADR-003)
Under **ADR-003 (Commercial Independence & Clean Slate Policy)**:
- Finzone is a brand-new, neutral commercial multi-tenant SaaS platform.
- **Zero legacy customer data (e.g. Younes store operational records) is migrated to production.**
- There are **zero grandfathered production accounts** and **zero legacy records**.
- When Finzone is deployed to production, the initial database schema is created fresh or migrated from a clean state.
- Each new store starts with clean-slate tables and fresh numerical sequences upon merchant registration (Phase 06).
- **Production Data Loss Risk:** **ZERO** (no legacy records exist in production).

### 3.2 Development & Test Databases (The Backfill Dilemma)
In local development environments and CI/CD testing environments, databases may already contain developer seed records or legacy single-tenant test data.

When EF Core applies an `ALTER TABLE [T] ADD [TenantId] UNIQUEIDENTIFIER NOT NULL` migration against a table that already contains rows, SQL Server requires either:
1. A `DEFAULT` constraint (e.g. `DEFAULT '00000000-0000-0000-0000-000000000000'`), which assigns existing records to an arbitrary/invalid tenant, violating Section 10.
2. A nullable column temporarily, followed by a data backfill script, followed by altering the column to `NOT NULL`.
3. Dropping and re-seeding the test database fresh (which is already standard in `SqlServerTestFixture`, where test databases are spun up dynamically with `YounesPos_Test_{Guid}` and dropped upon test completion).

---

## 4. Proposed Backfill Options for Existing Environments

To strictly comply with Section 10 ("Never invent a default tenant mapping... present the required decision to the owner"), the following options are presented for owner sign-off:

### Option A: Clean Slate Reset for Development/Test Databases (Recommended)
- **Mechanism:** In development and test environments, drop existing local test databases and apply the complete migration chain from clean slate. Test fixtures (`SqlServerTestFixture`, integration tests) seed fresh test tenants explicitly.
- **Advantages:** 
  - 100% compliant with ADR-003.
  - Zero arbitrary tenant GUIDs (`00000000-0000-0000-0000-000000000000`) in database history.
  - No temporary nullable column acrobatics or multi-step migration scripts.
  - Simplest, most reliable, and lowest risk.

### Option B: Formal Staged Migration Script with Explicit Seed Tenant
- **Mechanism:**
  1. Migration Step 1: Create `Tenants` table.
  2. Migration Step 2: Insert a documented historical seed tenant:
     `INSERT INTO Tenants (Id, Name, Slug, IsActive) VALUES ('11111111-1111-1111-1111-111111111111', 'Seed Store', 'seed-store', 1)`.
  3. Migration Step 3: Add `TenantId` with `DEFAULT '11111111-1111-1111-1111-111111111111'`.
  4. Migration Step 4: Drop the default constraint so all future inserts must explicitly provide a valid tenant ID.
- **Tradeoffs:**
  - Useful only if developers have long-lived manual test data on local machines that they must preserve.
  - Introduces a synthetic seed tenant into the schema migration script.

---

## 5. Phased Migration Execution Runbook

When authorized by owner sign-off, the migration execution follows this strict sequence:

```mermaid
flowchart TD
    Backup["1. Full Database Backup (YounesPos_Pre_Phase03.bak)"]
    Inspect["2. Record Count Audit (sys.partitions row counts)"]
    ScriptGen["3. Generate Idempotent SQL Script (dotnet ef migrations script)"]
    ApplyTest["4. Apply Migration to Dedicated Test Database"]
    VerifyConstraints["5. Automated Verification of Foreign Keys & Composite Indexes"]
    VerifyAtomic["6. Verify Atomic Counter Tables Initialization"]
    PostAudit["7. Post-Migration Row Count Reconciliation"]
    RollbackDrill["8. Rollback Validation Drill"]

    Backup --> Inspect
    Inspect --> ScriptGen
    ScriptGen --> ApplyTest
    ApplyTest --> VerifyConstraints
    VerifyConstraints --> VerifyAtomic
    VerifyAtomic --> PostAudit
    PostAudit --> RollbackDrill
```

### 5.1 Step 1: Pre-Migration Backup Verification
```sql
BACKUP DATABASE [YounesPos_Dev]
TO DISK = N'C:\Backups\YounesPos_Pre_Phase03.bak'
WITH FORMAT, MEDIANAME = 'Finzone_Phase03_Backup', NAME = 'Full Backup Prior to Phase 03 Migration';
```

### 5.2 Step 2: Pre-Migration Row Count Audit
```sql
SELECT t.NAME AS TableName, p.rows AS ExistingRowCount
FROM sys.tables t
INNER JOIN sys.indexes i ON t.OBJECT_ID = i.object_id
INNER JOIN sys.partitions p ON i.object_id = p.OBJECT_ID AND i.index_id = p.index_id
WHERE t.is_ms_shipped = 0 AND i.index_id <= 1
ORDER BY t.NAME;
```

### 5.3 Step 3: Migration Application
Generated via EF Core:
```bash
dotnet ef migrations add AddMultiTenancyAndTenantIsolation --project Backend/src/PosSystem.Infrastructure --startup-project Backend/src/PosSystem.Api
```

### 5.4 Step 4: Post-Migration Constraint Validation
```sql
-- Validate that all 16 tenant tables possess the active FK constraint to Tenants
SELECT f.name AS ForeignKeyName, OBJECT_NAME(f.parent_object_id) AS TableName
FROM sys.foreign_keys f
WHERE f.name LIKE 'FK_%_Tenants_TenantId';
```

---

## 6. Rollback & Recovery Limitations

1. **Destructive Nature of Down Migrations:** If a rollback is attempted after new multi-tenant data is inserted, dropping the `TenantId` column removes tenant boundaries, intermingling data from multiple stores.
2. **Point-in-Time Recovery Requirement:** If a migration fails during execution on an existing database, the approved recovery path is restoring the pre-migration backup (`YounesPos_Pre_Phase03.bak`) rather than relying solely on EF Core down migrations.
3. **Rollback Drill Requirement:** In accordance with Section 12, rollback procedures must be verified against a temporary test database before any production rollout in Phase 12.
