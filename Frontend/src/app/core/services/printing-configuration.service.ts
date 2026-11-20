import { Injectable, inject, signal, computed } from '@angular/core';
import {
  PrinterSettings,
  DEFAULT_PRINTER_SETTINGS,
  PrinterSetupState,
  MissingPrinterRole,
  CURRENT_PRINTER_CONFIG_SCHEMA_VERSION
} from '../models/printing.models';
import { PrinterDiscoveryService } from './printer-discovery.service';
import { QzTrayService } from './qz-tray.service';

/**
 * Cashier Workstation Printer Configuration & Local Persistence Service
 * Younes Perfumes & Cosmetics POS System
 *
 * Architecture Invariants:
 * - Printer assignments are device-scoped: saved in browser localStorage (unes_pos_printer_config).
 * - Multi-terminal support: Each physical Windows cashier computer stores its own USB printer bindings.
 * - Explicit Confirmation Required: Discovered printers are NEVER auto-assigned without cashier confirmation.
 * - Non-sensitive preferences: Strictly stores printer device names and roll dimensions. Never stores private keys.
 * - Missing Printer Detection: Detects disconnected/renamed printers and prompts for reconfiguration preserving valid selections.
 */
@Injectable({
  providedIn: 'root'
})
export class PrintingConfigurationService {
  private static readonly STORAGE_KEY = 'unes_pos_printer_config';
  private readonly discoveryService = inject(PrinterDiscoveryService);
  private readonly qzTrayService = inject(QzTrayService);

  private startupPromise: Promise<PrinterSetupState> | null = null;

  readonly settings = signal<PrinterSettings>(DEFAULT_PRINTER_SETTINGS);
  readonly isInitialized = signal<boolean>(false);
  readonly isDirty = signal<boolean>(false);

  readonly setupState = signal<PrinterSetupState>('NOT_CONFIGURED');
  readonly isSetupModalOpen = signal<boolean>(false);
  readonly missingPrinterRole = signal<MissingPrinterRole | null>(null);
  readonly missingPrinterDetails = signal<{ receiptName?: string; barcodeName?: string }>({});

  readonly receiptPrinterName = computed(() => this.settings().receiptPrinterName);
  readonly barcodePrinterName = computed(() => this.settings().barcodePrinterName);
  readonly receiptPaperWidthMm = computed(() => this.settings().receiptPaperWidthMm);
  readonly barcodeRollSize = computed(() => this.settings().barcodeRollSize);
  readonly silentPrintingEnabled = computed(() => this.settings().silentPrintingEnabled);

  // Invariant: Confirmed flag must be true in addition to non-empty printer name
  readonly isReceiptPrinterConfigured = computed(() =>
    this.settings().isConfirmed && !!this.receiptPrinterName()
  );
  readonly isBarcodePrinterConfigured = computed(() =>
    this.settings().isConfirmed && !!this.barcodePrinterName()
  );

  constructor() {
    this.loadSettings();
  }

  /**
   * Load saved printer settings from workstation localStorage.
   * Validates schema version (1) and explicit confirmation flag.
   */
  loadSettings(): PrinterSettings {
    if (typeof window === 'undefined' || !window.localStorage) {
      this.settings.set(DEFAULT_PRINTER_SETTINGS);
      this.setupState.set('NOT_CONFIGURED');
      this.isInitialized.set(true);
      return DEFAULT_PRINTER_SETTINGS;
    }

    try {
      const raw = localStorage.getItem(PrintingConfigurationService.STORAGE_KEY);
      if (!raw) {
        this.settings.set(DEFAULT_PRINTER_SETTINGS);
        this.setupState.set('NOT_CONFIGURED');
        this.isInitialized.set(true);
        return DEFAULT_PRINTER_SETTINGS;
      }

      const parsed = JSON.parse(raw);
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        parsed.schemaVersion !== CURRENT_PRINTER_CONFIG_SCHEMA_VERSION ||
        !parsed.isConfirmed
      ) {
        console.warn('Printer configuration in localStorage is missing, outdated, or unconfirmed. Requiring setup.');
        this.settings.set(DEFAULT_PRINTER_SETTINGS);
        this.setupState.set('NOT_CONFIGURED');
        this.isInitialized.set(true);
        return DEFAULT_PRINTER_SETTINGS;
      }

      const receiptName = typeof parsed.receiptPrinterName === 'string' && parsed.receiptPrinterName.trim()
        ? parsed.receiptPrinterName.trim()
        : null;

      const barcodeName = typeof parsed.barcodePrinterName === 'string' && parsed.barcodePrinterName.trim()
        ? parsed.barcodePrinterName.trim()
        : null;

      const merged: PrinterSettings = {
        ...DEFAULT_PRINTER_SETTINGS,
        ...parsed,
        schemaVersion: CURRENT_PRINTER_CONFIG_SCHEMA_VERSION,
        isConfirmed: true,
        receiptPrinterName: receiptName,
        barcodePrinterName: barcodeName,
        receiptPaperWidthMm: parsed.receiptPaperWidthMm === 80 ? 80 : 80,
        receiptCopies: Math.max(1, Math.min(10, parsed.receiptCopies || 1)),
        barcodeCopies: Math.max(1, Math.min(100, parsed.barcodeCopies || 1)),
        barcodeRollSize: parsed.barcodeRollSize || '38x25-double'
      };

      this.settings.set(merged);
      this.setupState.set(receiptName && barcodeName ? 'CONFIGURED' : 'AWAITING_CONFIRMATION');
      this.isDirty.set(false);
      this.isInitialized.set(true);
      return merged;
    } catch (e) {
      console.warn('Failed to parse saved printer settings from localStorage:', e);
      this.settings.set(DEFAULT_PRINTER_SETTINGS);
      this.setupState.set('NOT_CONFIGURED');
      this.isInitialized.set(true);
      return DEFAULT_PRINTER_SETTINGS;
    }
  }

  /**
   * Save confirmed printer configuration to workstation localStorage.
   * Both receipt and barcode printers must be selected and present in discovery results.
   */
  saveConfirmedConfiguration(config: {
    receiptPrinterName: string;
    barcodePrinterName: string;
    receiptPaperWidthMm?: number;
    receiptCopies?: number;
    barcodeRollSize?: string;
    barcodeCopies?: number;
  }): boolean {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }

    const current = this.settings();
    const receipt = (config.receiptPrinterName !== undefined ? config.receiptPrinterName : (current.receiptPrinterName || '')).trim();
    const barcode = (config.barcodePrinterName !== undefined ? config.barcodePrinterName : (current.barcodePrinterName || '')).trim();

    if (!receipt || !barcode) {
      console.warn('Cannot save printer configuration: both receipt and barcode printers must be selected.');
      return false;
    }

    // Verify selected printers exist in discovered list if printers were discovered (case-insensitive)
    const printers = this.discoveryService.printers();
    if (printers.length > 0) {
      const receiptExists = printers.some(p => p.name && p.name.trim().toLowerCase() === receipt.toLowerCase());
      const barcodeExists = printers.some(p => p.name && p.name.trim().toLowerCase() === barcode.toLowerCase());
      if (!receiptExists || !barcodeExists) {
        console.warn('Selected printer does not exist in discovered printer list.');
        return false;
      }
    }

    try {
      const updated: PrinterSettings = {
        ...current,
        schemaVersion: CURRENT_PRINTER_CONFIG_SCHEMA_VERSION,
        receiptPrinterName: receipt,
        barcodePrinterName: barcode,
        receiptPaperWidthMm: config.receiptPaperWidthMm ?? current.receiptPaperWidthMm ?? 80,
        receiptCopies: Math.max(1, Math.min(10, config.receiptCopies ?? current.receiptCopies ?? 1)),
        barcodeRollSize: config.barcodeRollSize ?? current.barcodeRollSize ?? '38x25-double',
        barcodeCopies: Math.max(1, Math.min(100, config.barcodeCopies ?? current.barcodeCopies ?? 1)),
        silentPrintingEnabled: true,
        isConfirmed: true,
        configuredAt: new Date().toISOString(),
        lastSavedAt: new Date().toISOString()
      };

      localStorage.setItem(PrintingConfigurationService.STORAGE_KEY, JSON.stringify(updated));
      this.settings.set(updated);
      this.setupState.set('CONFIGURED');
      this.missingPrinterRole.set(null);
      this.missingPrinterDetails.set({});
      this.isDirty.set(false);
      this.isSetupModalOpen.set(false);
      return true;
    } catch (err) {
      console.error('Failed to save printer configuration to localStorage:', err);
      return false;
    }
  }

  /**
   * Save printer settings directly (e.g. from Settings overview page).
   */
  saveSettings(partialSettings?: Partial<PrinterSettings>): boolean {
    if (!partialSettings) {
      return false;
    }
    const current = this.settings();
    const receipt = partialSettings.receiptPrinterName !== undefined
      ? (partialSettings.receiptPrinterName || '')
      : (current.receiptPrinterName || '');
    const barcode = partialSettings.barcodePrinterName !== undefined
      ? (partialSettings.barcodePrinterName || '')
      : (current.barcodePrinterName || '');

    if (!receipt || !barcode) {
      return false;
    }
    return this.saveConfirmedConfiguration({
      receiptPrinterName: receipt,
      barcodePrinterName: barcode,
      receiptPaperWidthMm: partialSettings.receiptPaperWidthMm,
      receiptCopies: partialSettings.receiptCopies,
      barcodeRollSize: partialSettings.barcodeRollSize,
      barcodeCopies: partialSettings.barcodeCopies
    });
  }

  /**
   * Application Startup Initialization Workflow
   * Handles Scenario A (First Visit), Scenario B (Subsequent Visit),
   * Scenario C (Missing Printer), Scenario D (QZ Tray Offline), and Scenario E (No Printers Found).
   * Idempotent: Deduplicates simultaneous executions.
   */
  async initializeSetupWorkflow(force = false): Promise<PrinterSetupState> {
    if (this.startupPromise && !force) {
      return this.startupPromise;
    }

    this.startupPromise = this.executeSetupWorkflow();
    try {
      return await this.startupPromise;
    } finally {
      this.startupPromise = null;
    }
  }

  private async executeSetupWorkflow(): Promise<PrinterSetupState> {
    // 1. Check local configuration
    this.loadSettings();

    // 2. Connect to QZ Tray
    this.setupState.set('CONNECTING');
    const isConnected = await this.qzTrayService.connect();
    if (!isConnected) {
      // Scenario D: QZ Tray is not running
      this.setupState.set('DISCOVERY_ERROR');
      // Do not open setup modal on subsequent visits if already configured and idle,
      // but if unconfigured, open modal to guide the user.
      if (!this.settings().isConfirmed) {
        this.isSetupModalOpen.set(true);
      }
      return 'DISCOVERY_ERROR';
    }

    // 3. Discover installed Windows printers
    this.setupState.set('DISCOVERING');
    const printers = await this.discoveryService.discoverPrinters(true);

    if (printers.length === 0) {
      // Scenario E: No printers found in Windows Spooler
      this.setupState.set('NO_PRINTERS_FOUND');
      this.isSetupModalOpen.set(true);
      return 'NO_PRINTERS_FOUND';
    }

    // 4. Evaluate configuration
    const current = this.settings();
    if (!current.isConfirmed || !current.receiptPrinterName || !current.barcodePrinterName) {
      // Scenario A: First Visit — require explicit cashier selection and confirmation
      this.setupState.set('AWAITING_CONFIRMATION');
      this.isSetupModalOpen.set(true);
      return 'AWAITING_CONFIRMATION';
    }

    // 5. Subsequent visits: verify availability of both saved printers
    const receiptAvailable = this.discoveryService.isPrinterAvailable(current.receiptPrinterName);
    const barcodeAvailable = this.discoveryService.isPrinterAvailable(current.barcodePrinterName);

    if (receiptAvailable && barcodeAvailable) {
      // Scenario B: Both printers present and ready
      this.setupState.set('CONFIGURED');
      this.isSetupModalOpen.set(false);
      return 'CONFIGURED';
    }

    // Scenario C: A saved printer is missing
    this.setupState.set('PRINTER_MISSING');
    let missingRole: MissingPrinterRole;
    if (!receiptAvailable && !barcodeAvailable) {
      missingRole = 'both';
    } else if (!receiptAvailable) {
      missingRole = 'receipt';
    } else {
      missingRole = 'barcode';
    }

    this.missingPrinterRole.set(missingRole);
    this.missingPrinterDetails.set({
      receiptName: current.receiptPrinterName || undefined,
      barcodeName: current.barcodePrinterName || undefined
    });
    this.isSetupModalOpen.set(true);
    return 'PRINTER_MISSING';
  }

  /**
   * Open the printer setup modal dialog.
   */
  openSetupModal(): void {
    this.isSetupModalOpen.set(true);
  }

  /**
   * Close the printer setup modal dialog.
   */
  closeSetupModal(): void {
    this.isSetupModalOpen.set(false);
  }

  /**
   * Reset configuration to factory defaults.
   */
  resetToDefaults(): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.removeItem(PrintingConfigurationService.STORAGE_KEY);
    }
    this.settings.set(DEFAULT_PRINTER_SETTINGS);
    this.setupState.set('NOT_CONFIGURED');
    this.isDirty.set(false);
  }

  /**
   * Proactively ensures printers are initialized and ready for printing.
   * If unconfigured or missing, prompts the setup workflow.
   */
  async ensurePrintersConfigured(): Promise<boolean> {
    if (this.isReceiptPrinterConfigured() && this.isBarcodePrinterConfigured()) {
      return true;
    }

    await this.initializeSetupWorkflow();
    return this.isReceiptPrinterConfigured() && this.isBarcodePrinterConfigured();
  }

  /**
   * Proactively ensures the receipt printer specifically is configured.
   * Operates independently of barcode printer configuration or availability.
   */
  async ensureReceiptPrinterConfigured(): Promise<boolean> {
    if (this.isReceiptPrinterConfigured()) {
      return true;
    }

    await this.initializeSetupWorkflow();
    return this.isReceiptPrinterConfigured();
  }

  /**
   * Proactively ensures the barcode printer specifically is configured.
   * Operates independently of receipt printer configuration or availability.
   */
  async ensureBarcodePrinterConfigured(): Promise<boolean> {
    if (this.isBarcodePrinterConfigured()) {
      return true;
    }

    await this.initializeSetupWorkflow();
    return this.isBarcodePrinterConfigured();
  }
}
