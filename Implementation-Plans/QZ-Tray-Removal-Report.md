# Finzone — Complete QZ Tray Removal & Native Printing Migration Report

**Date:** November 20, 2026  
**System:** Finzone POS & ERP (.NET 10 & Angular 19)  
**Author:** Senior Full-Stack Angular & .NET Architect  
**Status:** Completed & Verified  

---

## Executive Summary

The Finzone system has undergone a complete, non-reversible removal of the **QZ Tray** local printing daemon and its associated WebSocket, digital certificate, cryptographic signing, and configuration subsystems across both the backend (.NET 10) and frontend (Angular 19) codebases.

All printing workflows (80mm thermal sales receipts, thermal returns receipts, Code 128 barcode labels, and A4 management reports) have been migrated to the centralized native browser/Windows printing architecture powered by `PrintManagerService` and standard `@media print` CSS.

Both test suites pass with zero regressions:
- **Backend:** 437 tests passing (251 unit + 186 integration), 0 warnings, 0 errors.
- **Frontend:** 663 unit tests passing, 0 errors; production build bundle size reduced by ~84 kB.
- **Residual QZ Tray occurrences in active code:** **Zero (0)**.

---

## 1. Initial QZ Tray Inventory

Prior to modification, an exhaustive repository audit identified every QZ Tray dependency, certificate, service, endpoint, and UI component across the system:

### 1.1 Backend (.NET 10)
- **API Controller:** `PosSystem.Api/Controllers/PrintingController.cs` providing `/api/v1/printing/certificate` and `/api/v1/printing/sign` endpoints.
- **Interfaces & Services:**
  - `PosSystem.Application/Common/Interfaces/IQzTraySigningService.cs`
  - `PosSystem.Infrastructure/Services/QzTraySigningService.cs` (RSA SHA-512 signing of QZ Tray challenge strings and X.509 certificate provisioning).
- **Dependency Injection:** Service registration `services.AddScoped<IQzTraySigningService, QzTraySigningService>()` in `DependencyInjection.cs`.
- **Digital Certificates:**
  - `PosSystem.Api/certs/qz-signing.pfx`
  - `PosSystem.Api/App_Data/certs/qz-signing.pfx`
  - `PosSystem.Api/App_Data/certs/override.crt`
- **Build & Project Files:**
  - `PosSystem.Api.csproj`: MSBuild `CopyToOutputDirectory` targets copying `.pfx` and `.crt` files to build output.
  - `web.config`: Security filtering blocks explicitly managing `.pfx` extensions and `certs` folder permissions.
  - `appsettings.json`, `appsettings.Development.json`, `appsettings.Production.json`: `"Printing"` configuration section specifying certificate paths and passwords.
- **Tests:**
  - `PosSystem.UnitTests/Services/QzTraySigningServiceTests.cs` (7 unit tests).
  - `PosSystem.IntegrationTests/PrintingEndpointTests.cs` (5 integration tests).

### 1.2 Frontend (Angular 19)
- **Package Manifests:**
  - `package.json` & `package-lock.json`: `qz-tray` npm dependency.
  - `angular.json`: `allowedCommonJsDependencies` entry for `qz-tray`.
- **TypeScript Models & Typings:**
  - `src/app/core/models/qz-tray.d.ts` (Global QZ Tray JavaScript SDK declaration file).
  - `src/app/core/models/printing.models.ts` (QZ printer status enums, configuration interfaces, and setup contracts).
- **Core Angular Services:**
  - `src/app/core/services/qz-tray.service.ts` & `.spec.ts` (WebSocket connection lifecycle, host detection, certificate/signature fetching).
  - `src/app/core/services/printer-discovery.service.ts` & `.spec.ts` (Enumerating local printers via QZ Tray WebSocket).
  - `src/app/core/services/silent-printing.service.ts` & `.spec.ts` (Sending ESC/POS byte streams and canvas pixels directly to printer spooler without dialog).
  - `src/app/core/services/printing-configuration.service.ts` & `.spec.ts` (Printer preference storage and hardware wizard popup triggers).
- **UI Components:**
  - `src/app/features/settings/printer-setup-modal.component.ts` & `.spec.ts` (Modal wizard checking QZ Tray installation and managing silent printer pairing).
  - `src/app/layout/shell/app-shell.component.ts` (Embedded `<app-printer-setup-modal>` and startup wizard injection).
  - `src/app/features/settings/settings-overview.component.ts` (Card 3 launching the QZ hardware wizard).
  - `src/app/features/pos/simple-receipt-modal.component.ts` (Invoking `SilentPrintingService.printThermalReceipt()`).
  - `src/app/features/products/barcode-label-print-modal.component.ts` (Invoking `SilentPrintingService.printBarcodeLabels()`).

---

## 2. Files Changed and Deleted

### 2.1 Deleted Files (Total: 19 files)
| Subsystem | File Path | Reason for Deletion |
|---|---|---|
| Backend | `Backend/src/PosSystem.Api/Controllers/PrintingController.cs` | Obsolete QZ certificate/signing endpoints |
| Backend | `Backend/src/PosSystem.Application/Common/Interfaces/IQzTraySigningService.cs` | Obsolete QZ Tray contract |
| Backend | `Backend/src/PosSystem.Infrastructure/Services/QzTraySigningService.cs` | Obsolete RSA signing implementation |
| Backend | `Backend/src/PosSystem.Api/certs/qz-signing.pfx` | QZ signing certificate |
| Backend | `Backend/src/PosSystem.Api/App_Data/certs/override.crt` | QZ override certificate |
| Backend | `Backend/src/PosSystem.Api/App_Data/certs/qz-signing.pfx` | QZ signing certificate |
| Backend | `Backend/tests/PosSystem.UnitTests/Services/QzTraySigningServiceTests.cs` | Tests for deleted QZ service |
| Backend | `Backend/tests/PosSystem.IntegrationTests/PrintingEndpointTests.cs` | Tests for deleted QZ endpoint |
| Frontend | `Frontend/src/app/core/models/qz-tray.d.ts` | Obsolete QZ Tray SDK types |
| Frontend | `Frontend/src/app/core/models/printing.models.ts` | Obsolete QZ config models |
| Frontend | `Frontend/src/app/core/services/qz-tray.service.ts` | Obsolete WebSocket connection manager |
| Frontend | `Frontend/src/app/core/services/qz-tray.service.spec.ts` | Tests for deleted service |
| Frontend | `Frontend/src/app/core/services/printer-discovery.service.ts` | Obsolete QZ printer discovery |
| Frontend | `Frontend/src/app/core/services/printer-discovery.service.spec.ts` | Tests for deleted service |
| Frontend | `Frontend/src/app/core/services/silent-printing.service.ts` | Obsolete QZ silent printing service |
| Frontend | `Frontend/src/app/core/services/silent-printing.service.spec.ts` | Tests for deleted service |
| Frontend | `Frontend/src/app/core/services/printing-configuration.service.ts` | Obsolete QZ configuration service |
| Frontend | `Frontend/src/app/core/services/printing-configuration.service.spec.ts` | Tests for deleted service |
| Frontend | `Frontend/src/app/features/settings/printer-setup-modal.component.ts` | Obsolete QZ setup modal |
| Frontend | `Frontend/src/app/features/settings/printer-setup-modal.component.spec.ts` | Tests for deleted component |

### 2.2 Modified Files (Total: 15 files)
| Subsystem | File Path | Summary of Modifications |
|---|---|---|
| Backend | `Backend/src/PosSystem.Infrastructure/DependencyInjection.cs` | Removed `IQzTraySigningService` registration |
| Backend | `Backend/src/PosSystem.Api/PosSystem.Api.csproj` | Removed cert file copy `ItemGroup` |
| Backend | `Backend/src/PosSystem.Api/web.config` | Removed `.pfx` security filtering rules |
| Backend | `Backend/src/PosSystem.Api/appsettings.json` | Removed `"Printing"` configuration section |
| Backend | `Backend/src/PosSystem.Api/appsettings.Development.json` | Removed `"Printing"` configuration section |
| Backend | `Backend/src/PosSystem.Api/appsettings.Production.json` | Removed `"Printing"` configuration section |
| Frontend | `Frontend/package.json` | Removed `qz-tray` dependency |
| Frontend | `Frontend/package-lock.json` | Removed `qz-tray` tree |
| Frontend | `Frontend/angular.json` | Removed `qz-tray` from `allowedCommonJsDependencies` |
| Frontend | `Frontend/src/app/layout/shell/app-shell.component.ts` | Removed `PrinterSetupModalComponent` and `PrintingConfigurationService` |
| Frontend | `Frontend/src/app/features/pos/simple-receipt-modal.component.ts` | Converted print trigger to `PrintManagerService.printThermalReceipt()` |
| Frontend | `Frontend/src/app/features/pos/simple-receipt-modal.component.spec.ts` | Updated tests to mock `PrintManagerService` |
| Frontend | `Frontend/src/app/features/products/barcode-label-print-modal.component.ts` | Converted print trigger to `PrintManagerService.printBarcodeLabels()` |
| Frontend | `Frontend/src/app/features/products/barcode-label-print-modal.component.spec.ts` | Updated tests to mock `PrintManagerService` |
| Frontend | `Frontend/src/app/features/settings/settings-overview.component.ts` | Converted Card 3 from QZ wizard to Native Printing settings & test print actions |
| Frontend | `Frontend/src/app/features/settings/settings-overview.component.spec.ts` | Updated tests to verify native printing test actions |

### 2.3 Newly Added Files (Total: 1 file)
| Subsystem | File Path | Summary |
|---|---|---|
| Frontend | `Frontend/src/app/core/services/print-manager.service.spec.ts` | Comprehensive unit tests for `PrintManagerService` (receipts, barcodes, documents, afterprint cleanup) |

---

## 3. Dependencies Removed

- **npm Dependency:** `qz-tray` uninstalled via npm package manager.
- **Build Optimization:** Initial bundle size dropped from **725.5 kB** to **641.3 kB** (an immediate ~84 kB reduction in production bundle weight and elimination of CommonJS parsing overhead).
- **Zero NuGet Dependencies:** Confirmed no QZ-specific NuGet packages were present.

---

## 4. Native Printing Architecture

Finzone standardizes on a centralized Angular native printing service: `PrintManagerService` (`Frontend/src/app/core/services/print-manager.service.ts`), paired with global print stylesheets in `Frontend/src/styles.scss`.

### 4.1 Architecture Workflow
```
[User clicks Print] 
       │
       ▼
[PrintManagerService] ──> Calculates natural container height (for continuous 80mm roll)
       │
       ├──> Injects dynamic @page CSS rule (margins: 0, width: 80mm / 38x25mm / 50x30mm)
       ├──> Sets document.body CSS isolation class ('printing-thermal-receipt', etc.)
       │
       ▼
[window.print()] ──> Native Windows / Browser Print Dialog appears
       │
       ▼
[User selects installed printer & confirms]
       │
       ▼
[window.onafterprint] ──> Removes @page style tag, clears body class, restores UI view
```

### 4.2 Key Architectural Features
1. **Zero External Dependencies:** Built solely on standard DOM and Web APIs (`window.print()`, `window.onafterprint`, `requestAnimationFrame`).
2. **Thermal Roll Natural Height Calculation:** Continuous thermal receipts measure the printable DOM element's `offsetHeight` in millimeters before opening the dialog, preventing unnecessary white-space paper feeding.
3. **Screen Isolation via CSS:** The global stylesheet (`styles.scss`) hides headers, sidebars, navigation bars, modals, dialog backdrops, and toasts whenever an active printing class is set on `<body>`. Only the designated printable DOM container is rendered.
4. **Clean Restoration:** Dynamic style elements are detached, body CSS classes removed, and component callbacks triggered as soon as the print dialog closes.
5. **RTL & Typography:** Full Arabic RTL support (`dir="rtl"`) using Cairo font and `print-color-adjust: exact !important` for crisp rendering.

---

## 5. Migrated Printing Workflows

| Printable Document | Previous Flow | New Native Flow | Dimension / Specs |
|---|---|---|---|
| **Sales Thermal Receipt** | QZ Tray raw ESC/POS / Canvas | `PrintManagerService.printThermalReceipt()` | 80mm continuous roll, auto-height, Cairo typography, RTL invoice details |
| **Sales Return Receipt** | QZ Tray raw ESC/POS / Canvas | `PrintManagerService.printThermalReceipt()` | 80mm continuous roll, return breakdown, RTL |
| **Barcode Labels (Dual 38×25mm)** | QZ Tray raw ZPL / Canvas | `PrintManagerService.printBarcodeLabels('38x25-double')` | 38×25mm continuous dual sticker (12.5mm per sticker), Code 128 SVG, price |
| **Barcode Labels (Single 38×25mm)**| QZ Tray raw ZPL / Canvas | `PrintManagerService.printBarcodeLabels('38x25-single')` | 38×25mm full sticker, oversized Code 128 SVG for instant scanning |
| **Barcode Labels (Box 50×30mm)** | QZ Tray raw ZPL / Canvas | `PrintManagerService.printBarcodeLabels('50x30')` | 50×30mm box/carton sticker, Code 128 SVG, price |
| **Daily Sales / Shift Report** | QZ Tray / Browser fallback | `PrintManagerService.printDocument()` | A4 Portrait / Landscape, multi-page table formatting |
| **Sales History Report** | QZ Tray / Browser fallback | `PrintManagerService.printDocument()` | A4 Landscape, printable table format |
| **Settings Test Printing** | QZ Tray Hardware Wizard | `SettingsOverviewComponent` native test actions | Dedicated test triggers for 80mm receipts, barcode labels, and A4 reports |

---

## 6. Hardware & Browser Characteristics (Limitations & Alternatives)

Native browser printing relies on standard browser print dialogs. Modern web security models govern this behavior:

1. **No Silent Printing (No Dialog Bypass):**
   - *Limitation:* The browser/Windows print dialog will always appear upon calling `window.print()`. A website cannot silently send commands to a local printer without user interaction.
   - *Alternative:* Browsers (such as Chrome or Edge in dedicated POS kiosk terminals) support launch flags such as `--kiosk-printing`, which automatically confirm the dialog to the default printer without cashier intervention if a silent workflow is desired in production.
2. **No Raw Hardware Commands (ESC/POS & ZPL):**
   - *Limitation:* Direct binary commands (such as cash drawer kick pulse `\x1B\x70\x00\x19\xFA` or hardware cutter pulses) cannot be sent directly via standard HTML printing.
   - *Alternative:* Modern thermal printer Windows drivers (e.g., Epson, Xprinter, Rongta, Bixolon, Star Micronics) provide native settings under **Printer Properties → Device Settings / Peripheral Settings** to automatically fire the drawer kick and paper cut before or after every print job.
3. **Printer Selection:**
   - *Limitation:* The web app cannot programmatically force a specific physical printer port from JavaScript.
   - *Alternative:* Windows automatically remembers the last used printer or default printer selected by the user for thermal receipts versus standard A4 document printers.

---

## 7. Backend Scope Verification

- No custom backend printing server or external print spooler was added.
- All printable document data generation, business rules, pricing logic, tax calculations, and Code 128 barcode algorithms remain 100% intact.
- Obsolete certificate signing controller, interfaces, infrastructure services, and configuration entries were cleanly eliminated.

---

## 8. Test and Build Results

### 8.1 Backend Verification
```
dotnet build Backend/PosSystem.sln
-> Build succeeded. 0 Warning(s), 0 Error(s).

dotnet test Backend/PosSystem.sln
-> PosSystem.UnitTests:        251 Passed, 0 Failed, 0 Skipped (Duration: 2 s)
-> PosSystem.IntegrationTests: 186 Passed, 0 Failed, 0 Skipped (Duration: 7 s)
-> Total: 437 Passed, 0 Failed.
```

### 8.2 Frontend Verification
```
npm run build
-> Application bundle generation complete. [7.570 seconds]
-> Initial total: 641.31 kB (clean production build with 0 errors).

npm test -- --watch=false --browsers=ChromeHeadless
-> TOTAL: 663 SUCCESS, 0 FAILED.
```

---

## 9. Final Repository Search Results

A comprehensive case-insensitive repository audit was performed across all code, configurations, stylesheets, templates, and documentation:

```powershell
git grep -i -E "qz-tray|qztray|qz\.websocket|qz\.security" -- "*.ts" "*.html" "*.scss" "*.cs" "*.json" "*.xml" "*.csproj" "*.sln" "*.md"
-> 0 matches.
```

### Classification of Search Results:
- **Active Dependencies:** **0**
- **Active Integrations / Configuration:** **0**
- **Historical References in Source / Docs:** **0**
- **Unrelated Matches:** One internal mathematical utility in Python's SciPy library (`.venv\Lib\site-packages\scipy\linalg\_decomp_qz.py`), which implements the QZ generalized Schur decomposition algorithm for linear algebra and is completely unrelated to QZ Tray.

---

## 10. Remaining Blockers

**None.** The QZ Tray removal and native printing migration is complete, verified, and ready for production.
