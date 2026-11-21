# Phase 16 — Desktop Distribution and Certification

**Document:** `16-Desktop-Distribution-Certification.md`  
**Location:** `Implementation-Plans/16-Desktop-Distribution-Certification.md`  
**Status:** Proposed Implementation Plan  
**Phase Sequence:** Phase 16 of 16 (Final Desktop Certification Gate)  
**Phase Classification:** Full-Stack / Platform-Wide Certification (Packaging + Auto-Update + Frontend Device Admin UI + 5-Pillar Battery)  
**Prerequisites:** Phase 13 (Desktop Foundation), Phase 14 (Offline POS Engine), and Phase 15 (Cloud Synchronization Engine) Approved  
**Global Frontend Dependency:** Mandatory adherence to `Global-Frontend-UI-UX-Design-System.md`, Device Administration UI, and shared component reuse  
**Execution Objective:** Package Production Windows Installer (Setup.exe), Implement Non-Disruptive Auto-Update System, Deploy Cloud Device Administration Portal, and Certify Offline Durability, Multi-Device Concurrency, and Hardware Reliability  

---

## 1. Phase Overview

### 1.1 Objective
Execute the comprehensive, multi-pillar certification, packaging, and distribution protocol for Finzone Desktop. This final phase packages the complete solution into an enterprise-grade Windows installer executable, deploys a non-disruptive background auto-update mechanism, provides store owners and platform administrators with a centralized device management and revocation portal, and subjects the integrated hybrid platform to rigorous offline durability, hardware crash, multi-terminal concurrency, security penetration, and high-volume performance benchmarks.

### 1.2 Current State Findings & Gap Analysis
- **Current State:** Phases 13, 14, and 15 designed and built the desktop shell, SQLite offline sales engine, and idempotent cloud sync pipeline.
- **Audit Findings:**
  1. *Packaging:* The application currently exists as source code in `Backend/src/PosSystem.DesktopHost/` and `Frontend/dist/` without a single-click production installer.
  2. *Auto-Update:* No mechanism exists to deliver seamless security hotfixes and catalog schema upgrades to physical cashier PCs without requiring manual technician visits.
  3. *Device Management UI:* Store owners and Platform Admins lack a visual dashboard to monitor registered terminals, observe sync lag, or revoke compromised devices.
- **Gaps Identified:**
  1. Absence of production installer and uninstaller automation (e.g. Velopack / Inno Setup).
  2. Absence of device management UI in Platform Administration and Store Settings.
  3. Need for a formal certification battery validating offline reliability, crash recovery, and multi-device stress under load.

### 1.3 Expected Outcome
- Production-ready, signed Windows setup package (`Finzone-POS-Setup-x64.exe`) with silent prerequisites check (WebView2 Runtime).
- Non-disruptive background auto-update system applying version upgrades cleanly upon application restart (DEC-20).
- Cloud Device Administration module allowing merchants to view terminal status, sync telemetry, and execute instant remote device revocations.
- Complete execution of the 5-pillar Desktop Certification Battery (Functional, Reliability, Synchronization, Security, Performance) with zero failures.
- Formal issuance of the **Finzone Desktop Offline POS Certification Certificate**.

---

## 2. Architecture & Distribution Lifecycle

```mermaid
graph TD
    subgraph Build_Pipeline["CI/CD Packaging Pipeline"]
        DotNetBuild[".NET 10 DesktopHost Release Build"]
        AngularBuild["Angular 19 Production Distribution"]
        VelopackPacker["Velopack / Windows Installer Packaging"]
        CodeSigner["Windows Authenticode Code Signing"]
        InstallerExe["Finzone-POS-Setup-x64.exe"]

        DotNetBuild --> VelopackPacker
        AngularBuild --> VelopackPacker
        VelopackPacker --> CodeSigner
        CodeSigner --> InstallerExe
    end

    subgraph Cashier_PC["Cashier Windows PC"]
        InstallerExe --> InstalledApp["Installed App in %LocalAppData%/Programs/Finzone"]
        InstalledApp --> WebView2Runtime["WebView2 Evergreen Runtime"]
        InstalledApp --> BackgroundUpdate["Background Update Service"]
        InstalledApp --> OfflinePos["Offline POS & SQLite Engine"]
    end

    subgraph Cloud_Platform["Finzone Cloud SaaS Platform"]
        UpdateServer["Release Assets Storage / CDN"]
        DeviceAdminApi["Device Management API (/api/devices)"]
        AdminPortal["Platform Admin & Store Settings UI"]

        BackgroundUpdate -- "Check Version (SHA-256)" --> UpdateServer
        InstalledApp -- "Device Heartbeat & Sync" --> DeviceAdminApi
        AdminPortal --> DeviceAdminApi
    end
```

---

## 3. Scope

### 3.1 Included Work
1. **Production Windows Installer & Setup Packaging:**
   - Package WPF Host, embedded Kestrel runtime, compiled Angular static assets, SQLite native dependencies, and default configurations into a single-file executable (`Finzone-POS-Setup-x64.exe`).
   - Automated detection and silent installation of the Microsoft Edge WebView2 Evergreen Runtime if missing on target machine.
   - Clean uninstallation routine removing binary assets while securely prompting whether to preserve or purge local sales databases (`finzone_offline.db`).
2. **Non-Disruptive Background Auto-Update Pipeline:**
   - Integrate modern desktop update framework (Velopack / Squirrel.Windows).
   - Desktop host checks for releases on startup and every 6 hours during online connectivity.
   - Updates are downloaded silently in the background and applied cleanly upon next application launch without interrupting cashier checkout (DEC-20).
   - The installer/updater binary directory is separate from the persistent data directory (`%LocalAppData%\Finzone\data\`). Update packages, cleanup, and uninstall routines must exclude the SQLite database, WAL/SHM files, local images, device identity, and unsynchronized sales/returns outbox.
   - Before any local-schema migration, create a verified, versioned backup of the complete persistent data set. Apply only forward-compatible, resumable local migrations; reject an update that cannot read the current supported data version.
   - If applying an update or migration fails, restore/reopen the last known-good application and preserved database backup, retain the downloaded update diagnostic, and keep all unsynchronized operations available for later synchronization. No updater path may purge or replace pending sales or returns.
3. **Cloud Device Administration & Monitoring Portal:**
   - Add Device Management view in Store Settings (`Frontend/src/app/features/settings/devices-management.component.ts`).
   - Display: Device Name, `DeviceId`, Machine Name, OS Build, App Version, Last Sync Timestamp, Pending Sync Count, and Status (Active/Revoked).
   - Provide one-click "Revoke Device" button for store owners and platform superadmins.
4. **Mandatory 5-Pillar Desktop Certification Battery:**
   - Complete execution and evidentiary documentation across all 5 testing pillars.

### 3.2 Excluded Work
- Developing native macOS or Linux POS installers (Finzone Desktop is certified exclusively for Windows 10/11 x64 per DEC-21).
- Custom native driver development for legacy serial printers (standard ESC/POS communication relies on Windows spooler and raw socket).

---

## 4. Mandatory Testing & Certification Plan

The Desktop Offline POS certification battery enforces rigorous validation across five distinct operational dimensions:

```mermaid
graph TD
    P1["Pillar 1: Offline Functional Verification"]
    P2["Pillar 2: Reliability & Crash Recovery Drills"]
    P3["Pillar 3: Synchronization & Multi-Device Concurrency"]
    P4["Pillar 4: Security & Penetration Testing"]
    P5["Pillar 5: High-Volume Performance Benchmarking"]

    P1 --> CertificationGate["Desktop Production Certification Sign-Off"]
    P2 --> CertificationGate
    P3 --> CertificationGate
    P4 --> CertificationGate
    P5 --> CertificationGate
```

### 4.1 Pillar 1: Offline Functional Verification Tests
- **TC-FUNC-01 (Full Catalog Availability):** Perform initial catalog sync of 5,000 items. Disconnect internet. Assert that 100% of products, categories, variants, and cached images are accessible offline.
- **TC-FUNC-02 (High-Speed Search & Barcode Scan):** Scan physical barcode `100045`. Assert item added to cart within 20ms. Perform fuzzy text search for "Sauvage"; assert results populate in under 30ms.
- **TC-FUNC-03 (Offline Sales Invoice Completion):** Add 3 items, apply quantity, select Cash payment, and complete sale. Assert transaction saved in SQLite, local stock decremented, and receipt prints.
- **TC-FUNC-04 (Offline Sales Draft Lifecycle):** Create draft with 2 items; save draft; create second draft; resume first draft, add 1 item, and complete sale. Assert inventory only deducts once completed.
- **TC-FUNC-05 (Local ESC/POS Thermal Printing):** Print receipt on USB thermal printer. Verify strictly 9 approved fields are rendered, Arabic typography is crisp, and paper cut executes.
- **TC-FUNC-06 (Local Sales History):** Open "Today's Sales" tab while offline. Assert all locally completed sales are visible with "Pending Sync" status badge.

### 4.2 Pillar 2: Reliability & Crash Recovery Drills
- **TC-REL-01 (Windows Reboot Recovery):** Complete sale offline. Immediately execute hard Windows restart (`shutdown /r /t 0`). Upon reboot, launch Finzone Desktop. Assert sale record is intact in SQLite, stock remains projected, and `SyncQueue` holds the operation.
- **TC-REL-02 (Process Kill During Transaction):** Inject a 200ms latency into SQLite transaction commit; forcefully kill `PosSystem.DesktopHost.exe` with `taskkill /F`. Relaunch application. Assert SQLite WAL rollback cleanly restored database consistency with zero corrupt pages (`PRAGMA integrity_check;` returns `ok`).
- **TC-REL-03 (Network Loss During Sale):** Sever Ethernet cable while cashier is tendering payment. Assert application does not throw unhandled exception or freeze; smoothly transitions to offline mode and completes transaction.
- **TC-REL-04 (Network Loss During Sync Upload):** Start sync of 50 queued sales; sever network mid-batch. Relaunch network. Assert sync worker resumes from the exact point of interruption without duplicating committed invoices.
- **TC-REL-05 (Failed Application Update & Local Migration Recovery):** Trigger an auto-update with a simulated faulty local SQLite migration script. Assert that: (1) Persistent data directory (`%LocalAppData%\Finzone\data\`) is strictly preserved; (2) Verified pre-migration database backup is restored cleanly; (3) Application rolls back to last known-good binary; (4) Unsynchronized sales and returns in `SyncQueue` remain 100% intact and resume synchronization without loss.

### 4.3 Pillar 3: Synchronization & Multi-Device Concurrency Tests
- **TC-SYNC-01 (At-Least-Once Delivery / Server-Side Idempotency):** Transmit sync payload with `OperationId = OP-999`. Force network drop before receiving HTTP response. Client resubmits `OP-999`. Assert Cloud returns the original recorded outcome without creating a duplicate record or inventory posting.
- **TC-SYNC-05 (Concurrent Offline Returns):** Two terminals return quantities whose total exceeds the original invoice line. Assert both committed local operations are retained; the server emits separate financial-audit, quantity-validation, inventory-restock, and conflict-review outcomes, with no silent loss.
- **TC-SYNC-02 (Multi-Device Concurrent Sales):** Connect 3 physical Desktop terminals to Tenant A. Seed Product stock = 10. Disconnect all 3 terminals.
  - Terminal 1 sells 6 units.
  - Terminal 2 sells 7 units.
  - Terminal 3 sells 5 units.
  - Reconnect all 3 terminals simultaneously.
  - Assert Cloud commits all 3 sales in arrival sequence; cumulative stock becomes `10 - 6 - 7 - 5 = -8` per ADR-009 with zero database deadlocks.
- **TC-SYNC-03 (Price Change Divergence):** Raise product price on Cloud from $40 to $50. Terminal was offline and sold item at $40. Sync terminal. Assert sale accepted at $40; delta pull updates local product price to $50 for future sales.
- **TC-SYNC-04 (Discontinued Product Sale):** Deactivate product on Cloud. Offline terminal sells remaining shelf stock. Sync terminal. Assert sale accepted, stock decremented, warning flagged in audit log.

### 4.4 Pillar 4: Security & Device Penetration Tests
- **TC-SEC-01 (Cross-Tenant Data Isolation):** Inspect local SQLite database file. Assert that zero records (products, customers, sales) belonging to other tenants exist in the database.
- **TC-SEC-02 (Remote Device Revocation):** Mark terminal `Revoked` in Store Settings. Terminal attempts sync or heartbeat. Assert Cloud returns `HTTP 403 Device Revoked`; desktop host immediately invalidates active session, clears DPAPI token, and locks UI.
- **TC-SEC-03 (DPAPI Vault Extraction):** Copy `device_identity.dpapi` file to a different machine/user account. Attempt decryption. Assert Windows OS throws `CryptographicException`.
- **TC-SEC-04 (Cashier Inactivity Lock & PIN Protection):** Allow terminal to sit idle for auto-lock duration (e.g. 5 minutes). Verify screen locks. Enter invalid PIN 5 times. Assert 15-minute brute-force lockout triggered offline.
- **TC-SEC-05 (Tenant Suspension Enforcement):** Suspend tenant on Cloud. Terminal reconnects. Assert sync is rejected with `HTTP 403 TENANT_SUSPENDED`; local sales are locked in read-only state for legal audit (DEC-15).

### 4.5 Pillar 5: High-Volume Performance Benchmarking
- **TC-PERF-01 (Large Catalog Scale):** Seed SQLite database with **50,000 products** and **10,000 categories**.
  - Barcode lookup latency: **< 15ms**.
  - Name search latency: **< 30ms**.
  - Memory consumption of Desktop Host: **< 350MB RAM**.
- **TC-PERF-02 (High-Volume Offline Queue):** Queue **1,000 completed sales** in `SyncQueue` while offline.
  - Reconnect network.
  - Sync worker dispatches entire queue in batches of 50.
  - Total sync time for 1,000 sales: **< 45 seconds** (throughput > 22 sales/sec).
  - Zero deadlocks on Cloud SQL Server.
- **TC-PERF-03 (Database Disk Growth):** Process 10,000 sales in SQLite over simulated 30-day period. Run automated vacuum. Verify database size remains **< 45MB**.

---

## 5. Device Administration Portal Specification

### 5.1 Store Owner Device Settings UI (`/settings/devices`) & Design System Integration
The Device Administration Portal must strictly consume the shared component catalog and adhere to `Global-Frontend-UI-UX-Design-System.md`:

1. **Layout & Shell Integration:**
   - Mounts within `AppShellComponent` inside `Frontend/src/app/features/settings/`.
   - Framed by `PageContainerComponent` and `PageHeaderComponent` ("إدارة الأجهزة ونقاط البيع").
2. **Summary Metric Cards:**
   - 3-column responsive grid (`ResponsiveGridComponent`).
   - Reuses `MetricCardComponent` (Total Registered Terminals, Active Terminals, Offline / Pending Sync Count) with outline iconography (`@lucide/angular`) and monospace counts.
3. **Device Data Grid:**
   - Reuses `AppTableComponent` with soft mint sticky headers (`bg-surface-secondary`), hover highlights, and automatic card view on mobile.
   - Columns:
     - `Device Name`: Editable label with inline edit trigger (`IconButtonComponent`).
     - `Device ID`: Monospace truncated GUID (`font-mono text-xs`).
     - `Machine Name`: Windows PC hostname (`font-mono`).
     - `App Version`: Monospace release tag (`v1.2.0`).
     - `Last Seen`: Relative timestamp with live status indicator dot.
     - `Sync Status`: Badge showing sync state.
     - `Actions`: Action buttons including "Revoke Device".
4. **Status Badges (`AppBadgeComponent`):**
   - Full pill geometry (`rounded-full`):
     - Active: Success pill (`bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]`, green dot `#10B981`).
     - Offline / Pending Sync: Warning pill (`bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]`, yellow dot `#F59E0B`).
     - Revoked: Danger pill (`bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]`, red dot `#EF4444`).
5. **Revoke Device Confirmation Modal:**
   - Reuses `AppModalComponent` (`rounded-3xl` container, deep charcoal backdrop, focus trap, Escape dismissal).
   - Warning banner: `HighlightCardComponent` in Danger tint.
   - Password verification: `AppInputComponent` with masked password type and validation errors.
   - Actions: `AppButtonComponent` with full pill geometry (Danger variant for "تأكيد إلغاء تفويض الجهاز", Neutral for "إلغاء").
6. **Numeric Standard:**
   - Standard Western Arabic numerals (`0-9`) exclusively for all device counts, terminal IDs, and timestamps.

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

## 6. Implementation Task Breakdown

- **Task 16.1: Windows Installer Packaging & Build Automation:**
  - Create Velopack / Inno Setup deployment script `Packaging/Windows/FinzoneSetup.iss` or `vpk pack` manifest.
  - Bundle prerequisites: WebView2 Evergreen Bootstrapper check.
  - Configure Desktop and Start Menu shortcut creation.
- **Task 16.2: Background Auto-Update Pipeline:**
  - Implement `UpdateManagerService` in `PosSystem.DesktopHost`.
  - Add update check hooks on application startup and periodic timer.
  - Download update payloads to `%LocalAppData%\Finzone\updates\`.
  - Implement persistent-data exclusion, pre-migration backup verification, supported-version compatibility checks, and failed-update recovery drills that preserve unsynchronized sales and returns.
- **Task 16.3: Cloud Device Management UI:**
  - Implement `DevicesManagementComponent` in `Frontend/src/app/features/settings/`.
  - Connect to `/api/devices` endpoints for listing, renaming, and revoking registered terminals.
- **Task 16.4: Automated Certification Test Suites:**
  - Author and execute automated integration tests covering the 5 certification pillars:
    - `PosSystem.DesktopTests/Functional/OfflineSalesTests.cs`
    - `PosSystem.DesktopTests/Reliability/CrashDurabilityTests.cs`
    - `PosSystem.DesktopTests/Sync/MultiDeviceSyncTests.cs`
    - `PosSystem.DesktopTests/Security/DeviceSecurityTests.cs`
    - `PosSystem.DesktopTests/Performance/ScaleBenchmarkTests.cs`
- **Task 16.5: Documentation & Certification Synthesis:**
  - Compile all execution logs, benchmark reports, and certification checklists into the official **Finzone Desktop POS Production Readiness Certificate**.

---

## 7. File Change Matrix

| File Path | Action | Responsible Module | Reason | Risk |
|:---|:---|:---|:---|:---|
| `Packaging/Windows/FinzoneSetup.iss` | Create | Packaging | Inno Setup production installer script | Medium |
| `Packaging/Windows/VelopackSetup.json` | Create | Packaging | Velopack auto-update manifest | Medium |
| `Backend/src/PosSystem.DesktopHost/Services/UpdateManagerService.cs` | Create | Desktop Host | Background auto-update manager | Medium |
| `Frontend/src/app/features/settings/devices-management.component.ts` | Create | Frontend Settings | Device management UI consuming AppTableComponent, MetricCardComponent, and AppModalComponent | Low |
| `Frontend/src/app/features/settings/devices-management.component.html` | Create | Frontend Settings | Device grid and revocation modal | Low |
| `Backend/tests/PosSystem.DesktopTests/PosSystem.DesktopTests.csproj` | Create | Testing | Desktop test project definition | Low |
| `Backend/tests/PosSystem.DesktopTests/Sync/MultiDeviceSyncTests.cs` | Create | Testing | 5-terminal concurrent sync verification | Medium |
| `Backend/tests/PosSystem.DesktopTests/Reliability/CrashDurabilityTests.cs` | Create | Testing | SQLite WAL crash durability test | High |

---

## 8. Acceptance Criteria (Desktop Certification Gate)

A formal **CERTIFIED FOR PRODUCTION DISTRIBUTION** release requires 100% compliance with the following criteria:

1. **Installer Verified:** `Finzone-POS-Setup-x64.exe` installs cleanly in under 45 seconds on fresh Windows 10/11 machines, automatically provisioning WebView2 if absent.
2. **Offline Durability Certified:** Zero transactions lost across 100 simulated application crash drills and hard reboots.
3. **At-Least-Once Sync / Idempotent Processing Certified:** 1,000 retried deliveries produce no duplicate invoices, returns, or inventory postings.
4. **Update Safety Certified:** A failed update and failed local-schema migration recover without loss of the persistent data directory or unsynchronized sales/returns.
4. **Multi-Device Scalability Certified:** 5 concurrent offline terminals sync simultaneously without database deadlocks; negative inventory calculates accurately.
5. **Security Certified:** Remote device revocation immediately terminates access; DPAPI vault rejects unauthorized local extraction.
6. **Performance Certified:** Sub-20ms barcode lookup verified on 50,000-product SQLite catalogs.
7. **Official Sign-off:** Desktop Certification Report signed by Lead Desktop Architect, QA Director, and Platform Owner.

---

## 9. Definition of Done & Approval Gate

Phase 16 is complete when:
- Production installer and auto-update artifacts are built and tested.
- All 5 testing pillars achieve 100% passing results with verifiable evidence logs.
- Device administration portal is functional in Store Settings.
- Formal Desktop Production Readiness Certificate is issued and approved.
