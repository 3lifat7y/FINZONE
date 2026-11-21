# Phase 13 — Windows Desktop Foundation

**Document:** `13-Desktop-Foundation.md`  
**Location:** `Implementation-Plans/13-Desktop-Foundation.md`  
**Status:** Proposed Implementation Plan  
**Phase Sequence:** Phase 13 of 16  
**Phase Classification:** Full-Stack (Backend Desktop Host WPF/.NET 10 + Frontend Bridge & Telemetry Header Banner)  
**Prerequisites:** Phase 08 (POS Integration) and Phase 12 (Production Readiness) Verified  
**Global Frontend Dependency:** Mandatory adherence to `Global-Frontend-UI-UX-Design-System.md`, embedded WebView2 styling standards, and header status telemetry  
**Execution Objective:** Establish Native Windows Desktop Host (WPF + WebView2), Local .NET 10 Runtime, Device Registration Protocol, and Windows DPAPI Security Foundation  

---

## 1. Phase Overview

### 1.1 Objective
Establish the native Windows Desktop host architecture for Finzone, enabling physical retail terminals to execute the existing Angular 19 POS cashier application within an isolated, high-performance desktop shell. The host integrates Microsoft Edge WebView2 with an embedded local .NET 10 runtime service, enforces single-instance lifecycle management, provides hardware network status monitoring, securely registers client devices with Finzone Cloud via the `DeviceId` handshake, and safeguards offline credentials using the Windows Data Protection API (DPAPI).

### 1.2 Current State Findings & Gap Analysis
- **Current State:** The Finzone POS client is strictly a web application running in browser tabs, requiring continuous internet connectivity to communicate with the central ASP.NET Core Cloud API (`PosSystem.Api`).
- **Audit Finding:** The frontend is built on Angular 19 standalone components with Tailwind CSS and responsive layouts, highly optimized for keyboard shortcuts (`F2`, `F7`, `F9`) and physical barcode scanner keystrokes.
- **Gaps Identified:**
  1. *Desktop Shell:* No desktop host project exists in `Backend/` (e.g., WPF, WinUI, or Windows Forms).
  2. *Local Runtime:* No local controller or embedded Kestrel service exists to serve requests when disconnected from the cloud.
  3. *Device Identity:* Devices have no dedicated identity; authentication is tied exclusively to user credentials without machine authorization or revocation tracking.
  4. *Secure Windows Storage:* No DPAPI abstraction exists in the codebase to safely encrypt local tokens or cached PIN verification artifacts on disk.
  5. *Connectivity Telemetry:* The web application does not have a native, low-level OS socket/network listener to detect telecommunication link drops instantly without waiting for HTTP timeouts.

### 1.3 Expected Outcome
- Native Windows Desktop application (`PosSystem.DesktopHost.exe`) built on .NET 10 WPF + Microsoft Edge WebView2.
- 100% reuse of the existing Angular POS UI without code forks or dual maintenance.
- Local embedded ASP.NET Core Kestrel runtime running on local loopback (`http://127.0.0.1:<DynamicPort>`) serving the local API.
- Secure device registration protocol (`POST /api/devices/register`) generating an immutable `DeviceId` (GUID) bound to tenant and physical terminal.
- Windows DPAPI credential vault securing local device tokens and cached credentials in `%LocalAppData%\Finzone\security\`.
- Real-time reactive network connectivity monitor broadcasting instant `Online` / `Offline` status transitions to the Angular cashier UI.

---

## 2. Architecture & Component Interaction

```mermaid
graph TD
    subgraph Windows_Desktop_PC["Cashier Terminal (Windows 10/11 x64)"]
        WpfHost["WPF Desktop Shell (PosSystem.DesktopHost.exe)"]
        SingleInstance["Single-Instance Mutex & Lifecycle Manager"]
        NetworkMonitor["Native Network Status Monitor (Socket / Ping Telemetry)"]
        DpapiVault["Windows DPAPI Security Vault (%LocalAppData%/Finzone)"]
        
        subgraph Web_View_Container["WebView2 Embedded Browser"]
            AngularPos["Existing Angular 19 POS UI (Static Distribution Assets)"]
            PosServiceSwitch["PosService Transport Switch (Online / Offline Gateway)"]
        end

        subgraph Local_DotNet_Runtime["Local .NET 10 Runtime (In-Process Kestrel)"]
            LocalApi["Localhost HTTP Controller Layer (http://127.0.0.1:port)"]
            DeviceManager["Local Device Registration Manager"]
            LocalDispatcher["Local Request Dispatcher"]
        end
    end

    subgraph Central_Cloud["Finzone Cloud SaaS Platform"]
        CloudApi["Finzone Cloud Web API (.NET 10 / ASP.NET Core)"]
        DeviceRegistry["TenantDevices Database Registry"]
        SqlServer[("Microsoft SQL Server")]
    end

    WpfHost --> SingleInstance
    WpfHost --> Web_View_Container
    WpfHost --> Local_DotNet_Runtime
    WpfHost --> NetworkMonitor
    WpfHost --> DpapiVault

    AngularPos --> PosServiceSwitch
    PosServiceSwitch -- "Desktop Mode (127.0.0.1)" --> LocalApi
    PosServiceSwitch -. "Direct Web Mode (Browser Only)" .-> CloudApi

    LocalApi --> DeviceManager
    LocalApi --> LocalDispatcher
    DeviceManager -- "Online Registration Handshake (TLS 1.3)" --> CloudApi
    CloudApi --> DeviceRegistry
    CloudApi --> SqlServer
```

---

## 3. Scope

### 3.1 Included Work
1. **WPF Desktop Application Host:**
   - Create `Backend/src/PosSystem.DesktopHost` (.NET 10 WPF application).
   - Integrate `Microsoft.Web.WebView2` NuGet package.
   - Configure custom window chrome, kiosk/borderless fullscreen toggle for cashiers, and system tray minimization.
2. **Angular UI Static Asset Embedding & Virtual Hosting:**
   - Bundle production Angular distribution assets (`Frontend/dist/`) into application packaging.
   - Serve frontend assets either via WebView2 Virtual Host Mapping (`SetVirtualHostNameToFolderMapping`) or local Kestrel static file provider.
3. **Local .NET 10 Embedded Kestrel Service:**
   - Lightweight in-process ASP.NET Core host spinning up on loopback IP `127.0.0.1` with dynamically negotiated free port.
   - Expose local health, device status, and network state endpoints.
4. **Device Registration Protocol & Cloud Registry:**
   - Add `TenantDevice` entity to `PosSystem.Domain` and configure EF Core mapping in `PosSystem.Infrastructure`.
   - Implement `RegisterDeviceCommand` and endpoint `POST /api/devices/register` in Cloud API.
   - Generate cryptographically secure `DeviceId` (GUID) and assign human-readable terminal names (e.g., "Counter-01-POS").
5. **Windows DPAPI Cryptographic Vault:**
   - Implement `IWindowsSecureStorageService` utilizing `System.Security.Cryptography.ProtectedData` (DPAPI `DataProtectionScope.CurrentUser`).
   - Secure storage of `DeviceId`, `DeviceToken`, `TenantId`, and cached offline authentication artifacts.
6. **Reactive Network Telemetry & Bridge:**
   - Listen to Windows OS `NetworkChange.NetworkAvailabilityChanged` and `NetworkChange.NetworkAddressChanged`.
   - Background polling heartbeat to Cloud `/api/health` every 15 seconds.
   - Real-time event dispatch to Angular shell via WebView2 `CoreWebView2.PostWebMessageAsJson` to display the offline banner.

### 3.2 Excluded Work
- SQLite physical schema generation and offline product catalog downloads (deferred to Phase 14).
- Offline sales processing, cart persistence, and local inventory projection (deferred to Phase 14).
- Background synchronization queue worker and cloud push reconciliation (deferred to Phase 15).
- Auto-update packaging (Velopack/Squirrel) and code signing certificate enrollment (deferred to Phase 16).

---

## 4. Device Management & Data Model

### 4.1 Cloud Data Model (`TenantDevice`)
In `PosSystem.Domain/Entities/TenantDevice.cs`:

```csharp
public class TenantDevice : AuditableEntity, IMustHaveTenant
{
    public int Id { get; private set; }
    public int TenantId { get; set; }
    public Guid DeviceId { get; private set; } // Stable globally unique hardware/terminal UUID
    public string DeviceName { get; private set; } = string.Empty; // e.g. "Main Cashier Register 1"
    public string MachineName { get; private set; } = string.Empty; // Environment.MachineName
    public string OsVersion { get; private set; } = string.Empty; // OS architecture and build
    public string AppVersion { get; private set; } = string.Empty; // Finzone Desktop version
    public string? HardwareIdentifierHash { get; private set; } // SHA-256 of motherboard/CPU/MAC
    public DateTime RegisteredAtUtc { get; private set; }
    public DateTime? LastSeenAtUtc { get; private set; }
    public bool IsActive { get; private set; } = true;
    public bool IsRevoked { get; private set; } = false;
    public string? RevokedReason { get; private set; }
    public DateTime? RevokedAtUtc { get; private set; }
    public int RegisteredByUserId { get; private set; }
}
```

### 4.2 Local Storage Layout (`%LocalAppData%\Finzone\`)
```
%LocalAppData%\Finzone\
  ├── data\
  │     └── finzone_offline.db (SQLite database - initialized in Phase 14)
  ├── security\
  │     ├── device_identity.dpapi (Encrypted DeviceId and DeviceToken)
  │     └── offline_auth.dpapi (Encrypted offline auth context)
  ├── cache\
  │     └── images\ (Local product images cache)
  └── logs\
        └── desktop_host.log (Serilog local log files with 7-day retention)
```

---

## 5. Security & Device Registration Protocol

### 5.1 Initial Online Device Setup Sequence
1. **Cashier / Store Owner Launches Desktop Host:**
   - Single-instance mutex verifies no duplicate process is running.
   - WPF host initializes WebView2 environment pointing to `%LocalAppData%\Finzone\webview_profile`.
2. **Sign-In with Phone + Password:**
   - Cashier enters registered phone number and master password.
   - Cloud API authenticates user, checks active tenant memberships, and validates device authorization.
3. **Device Registration Request (`POST /api/devices/register`):**
   - Payload includes: `MachineName`, `OsVersion`, `HardwareIdentifierHash`, `AppVersion`, `ProposedDeviceName`.
   - Cloud checks tenant subscription limits (e.g., Starter = 1 device, Pro = 3 devices, Enterprise = custom - see DEC-22).
   - If permitted, Cloud generates `DeviceId` (GUID) and returns a long-lived cryptographically signed `DeviceToken`.
4. **Local Cryptographic Persistence:**
   - Desktop host receives `DeviceId` and `DeviceToken`.
   - Encrypts payload via Windows DPAPI (`ProtectedData.Protect(data, optionalEntropy, DataProtectionScope.CurrentUser)`).
   - Writes ciphertext to `%LocalAppData%\Finzone\security\device_identity.dpapi`.
5. **Session Initialization:**
   - Local runtime establishes authenticated session context, ready to initiate Phase 14 catalog synchronization.

---

## 6. Implementation Task Breakdown

- **Task 13.1: Desktop Host Solution & Project Scaffolding:**
  - Create `Backend/src/PosSystem.DesktopHost/PosSystem.DesktopHost.csproj` targeting `net10.0-windows`.
  - Add references to `Microsoft.Web.WebView2`, `Microsoft.Extensions.Hosting`, and `Serilog`.
- **Task 13.2: WPF Shell & WebView2 Controller:**
  - Implement `MainWindow.xaml` with borderless cashier kiosk mode, title bar controls, and WebView2 element.
  - Implement single-instance application mutex named `Global\Finzone_Desktop_POS_SingleInstance_Mutex`.
- **Task 13.3: In-Process Local Kestrel Runtime:**
  - Configure background worker hosting minimal ASP.NET Core Kestrel pipeline listening on loopback `http://127.0.0.1:0` (ephemeral port).
  - Expose `/api/desktop/status` and `/api/desktop/network-status`.
- **Task 13.4: Cloud Device Registry & API Handshake:**
  - Add `TenantDevice` entity, EF Core configuration, and migration in `PosSystem.Infrastructure`.
  - Implement `RegisterDeviceEndpoint` in `PosSystem.Api/Controllers/DevicesController.cs`.
  - Implement `RevokeDeviceEndpoint` accessible by `TenantOwner` and `SuperAdmin`.
- **Task 13.5: Windows DPAPI Vault Service:**
  - Create `WindowsSecureStorageService` in `PosSystem.DesktopHost/Services/`.
  - Unit test DPAPI encryption, decryption, entropy salt, and tamper detection.
- **Task 13.6: Native Network Telemetry Listener:**
  - Implement `NetworkConnectivityService` monitoring `NetworkAddressChanged` and emitting reactive status.
  - Dispatch WebView2 messages to Angular frontend via `postMessage`.
- **Task 13.7: Angular Frontend Transport Adapter:**
  - In `Frontend/src/app/core/services/pos.service.ts`, detect runtime environment (Web vs Desktop WebView2 bridge).
  - Update base URL dynamically when running inside the desktop host.

### 6.1 Global UI/UX Design System Integration & Desktop Telemetry
The desktop host packages and executes the exact same Angular POS client with full fidelity:

1. **Embedded WebView2 Styling:**
   - The Angular application renders inside Microsoft Edge WebView2, maintaining 100% visual parity with the web client.
   - Preserves Outer Sage frame (`#AAB8AF`), Floating Application Container (`#F3F5F3`, radius 28px), and Floating Collapsible Sidebar (`#17191C`).
2. **Network Connectivity Telemetry & Header Banner:**
   - In `Frontend/src/app/layout/topbar/header.component.ts`:
     - Online state: Displays subtle network status indicator dot (`#10B981`).
     - Offline state: Renders prominent Warning status pill using `AppBadgeComponent` (`rounded-full`, bg `#FFFBEB`, text `#92400E`, border `#FDE68A`, with Lucide `wifi-off` outline icon).
   - Container Offline Warning Banner: Placed at the top of the operational viewport inside the floating container (`p-3 rounded-xl bg-status-warning-bg border border-status-warning-border text-status-warning-text text-xs font-semibold flex items-center justify-between`).
3. **Kiosk & Fullscreen Ergonomics:**
   - Window controls in custom WPF title bar conform to the charcoal and sage color palette.
   - Borderless fullscreen mode preserves all cashier keyboard shortcuts (`F2`, `F7`, `F9`, `Ctrl + \`).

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

## 7. File Change Matrix

| File Path | Action | Responsible Module | Reason | Risk |
|:---|:---|:---|:---|:---|
| `Backend/src/PosSystem.DesktopHost/PosSystem.DesktopHost.csproj` | Create | Desktop Host | WPF .NET 10 project definition | Low |
| `Backend/src/PosSystem.DesktopHost/App.xaml.cs` | Create | Desktop Host | Single-instance mutex and startup | Low |
| `Backend/src/PosSystem.DesktopHost/MainWindow.xaml.cs` | Create | Desktop Host | WebView2 initialization & IPC bridge | Medium |
| `Backend/src/PosSystem.DesktopHost/Services/WindowsSecureStorageService.cs` | Create | Desktop Security | DPAPI credential protection | Medium |
| `Backend/src/PosSystem.DesktopHost/Services/NetworkConnectivityService.cs` | Create | Desktop Host | Hardware network monitoring | Low |
| `Backend/src/PosSystem.Domain/Entities/TenantDevice.cs` | Create | Domain Tenancy | Cloud device registry entity | Medium |
| `Backend/src/PosSystem.Infrastructure/Persistence/Configurations/TenantDeviceConfiguration.cs` | Create | Infrastructure | EF Core relational mapping | Low |
| `Backend/src/PosSystem.Api/Controllers/DevicesController.cs` | Create | Cloud API | Device registration & revocation | High |
| `Frontend/src/app/core/services/desktop-bridge.service.ts` | Create | Frontend Core | Bridge communication with WebView2 host | Low |
| `Frontend/src/app/layout/topbar/header.component.ts` | Modify | Frontend Layout | Display Online/Offline status pill banner using AppBadgeComponent and design tokens | Low |

---

## 8. Testing Strategy & Verification Plan

1. **Single-Instance Enforcement Test:**
   - Launch `PosSystem.DesktopHost.exe`.
   - Launch second instance -> Second instance detects mutex, focuses existing window, and immediately exits with return code 0.
2. **WebView2 Initialization & Asset Loading Test:**
   - Launch host on clean machine without internet.
   - Verify Angular POS shell loads cleanly from local bundle without rendering blank white screen.
3. **Device Registration Handshake Test:**
   - Execute registration command with valid phone/password -> Verify `TenantDevice` record created in Cloud database with matching `DeviceId` GUID.
   - Verify DPAPI-encrypted file created in `%LocalAppData%\Finzone\security\device_identity.dpapi`.
4. **DPAPI Security & Tamper Test:**
   - Attempt to read `device_identity.dpapi` from a different Windows user profile -> Verify Windows cryptographic exception thrown (`CryptographicException`).
   - Tamper with 1 byte of encrypted file -> Verify decryption fails with checksum/integrity failure.
5. **Network Transition Event Test:**
   - Disable Ethernet/Wi-Fi adapter in Windows -> Within 1.5 seconds, header status transitions to `Offline Mode` and offline banner displays.
   - Re-enable network adapter -> Status transitions back to `Online` and sync check is triggered.

---

## 9. Acceptance Criteria

1. WPF host starts up and renders Angular POS interface within 2.5 seconds on standard retail PC (Intel Core i3 / 8GB RAM).
2. Device registration successfully registers terminal in Cloud database and stores DPAPI-encrypted token locally.
3. Multiple instances of application cannot run concurrently.
4. Windows network disconnections are detected in under 2 seconds and signaled to the frontend.
5. Zero compilation errors across .NET solution and Angular frontend.

---

## 10. Definition of Done & Approval Gate

Phase 13 is complete when:
- `PosSystem.DesktopHost` builds cleanly under .NET 10.
- Device registration and DPAPI security services pass automated unit and integration tests.
- WebView2 hosts the Angular POS application cleanly.
- Phase 13 Completion Report is reviewed and approved before starting Phase 14.
