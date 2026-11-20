import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { PrintingConfigurationService } from './printing-configuration.service';
import { PrinterDiscoveryService } from './printer-discovery.service';
import { QzTrayService } from './qz-tray.service';
import { DEFAULT_PRINTER_SETTINGS, DiscoveredPrinter } from '../models/printing.models';

describe('PrintingConfigurationService (First-Time Discovery & Confirmation Workflow)', () => {
  let service: PrintingConfigurationService;
  let mockDiscoveryService: any;
  let mockQzTrayService: any;
  const mockPrintersSignal = signal<DiscoveredPrinter[]>([]);

  beforeEach(() => {
    localStorage.clear();
    mockPrintersSignal.set([
      { name: 'الفاتوره', suggestedRole: 'receipt', isVirtual: false },
      { name: 'Barcode', suggestedRole: 'barcode', isVirtual: false },
      { name: 'Microsoft Print to PDF', suggestedRole: 'virtual', isVirtual: true }
    ]);

    mockQzTrayService = {
      connect: jasmine.createSpy('connect').and.returnValue(Promise.resolve(true)),
      reconnect: jasmine.createSpy('reconnect').and.returnValue(Promise.resolve(true)),
      disconnect: jasmine.createSpy('disconnect').and.returnValue(Promise.resolve()),
      isActive: jasmine.createSpy('isActive').and.returnValue(true),
      status: signal('connected'),
      connectionState: signal({ status: 'connected', messageAr: 'متصل' })
    };

    mockDiscoveryService = {
      printers: mockPrintersSignal,
      discoverPrinters: jasmine.createSpy('discoverPrinters').and.callFake(() => Promise.resolve(mockPrintersSignal())),
      refreshPrinters: jasmine.createSpy('refreshPrinters').and.callFake(() => Promise.resolve(mockPrintersSignal())),
      isPrinterAvailable: jasmine.createSpy('isPrinterAvailable').and.callFake((name: string | null) => {
        if (!name) return false;
        return mockPrintersSignal().some(p => p.name === name);
      }),
      isVirtualPrinterName: jasmine.createSpy('isVirtualPrinterName').and.callFake((name: string) => name.toLowerCase().includes('pdf')),
      validatePrinter: jasmine.createSpy('validatePrinter').and.returnValue({ valid: true })
    };

    TestBed.configureTestingModule({
      providers: [
        PrintingConfigurationService,
        { provide: PrinterDiscoveryService, useValue: mockDiscoveryService },
        { provide: QzTrayService, useValue: mockQzTrayService }
      ]
    });

    service = TestBed.inject(PrintingConfigurationService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  // Scenario 1: First visit with no localStorage configuration
  it('Scenario 1: should initialize with unconfirmed default state when localStorage is empty', () => {
    expect(service.settings()).toEqual(DEFAULT_PRINTER_SETTINGS);
    expect(service.setupState()).toBe('NOT_CONFIGURED');
    expect(service.isReceiptPrinterConfigured()).toBeFalse();
    expect(service.isBarcodePrinterConfigured()).toBeFalse();
    expect(service.settings().isConfirmed).toBeFalse();
  });

  // Scenario 2, 3, 4: First visit workflow triggers connection, discovery, and opens setup modal
  it('Scenario 4: should connect to QZ Tray, discover printers, and enter AWAITING_CONFIRMATION on first visit', async () => {
    const state = await service.initializeSetupWorkflow();

    expect(state).toBe('AWAITING_CONFIRMATION');
    expect(service.setupState()).toBe('AWAITING_CONFIRMATION');
    expect(mockQzTrayService.connect).toHaveBeenCalled();
    expect(mockDiscoveryService.discoverPrinters).toHaveBeenCalledWith(true);
    expect(service.isSetupModalOpen()).toBeTrue();
  });

  // Scenario 8: Saving a valid configuration
  it('Scenario 8: should save confirmed configuration, update signals, and close setup modal', () => {
    service.openSetupModal();
    expect(service.isSetupModalOpen()).toBeTrue();

    const saved = service.saveConfirmedConfiguration({
      receiptPrinterName: 'الفاتوره',
      barcodePrinterName: 'Barcode',
      receiptPaperWidthMm: 80,
      receiptCopies: 2,
      barcodeRollSize: '38x25-double',
      barcodeCopies: 3
    });

    expect(saved).toBeTrue();
    expect(service.setupState()).toBe('CONFIGURED');
    expect(service.isReceiptPrinterConfigured()).toBeTrue();
    expect(service.isBarcodePrinterConfigured()).toBeTrue();
    expect(service.settings().isConfirmed).toBeTrue();
    expect(service.settings().configuredAt).toBeTruthy();
    expect(service.isSetupModalOpen()).toBeFalse();

    // Verify localStorage has persisted JSON
    const storedRaw = localStorage.getItem('unes_pos_printer_config');
    expect(storedRaw).toBeTruthy();
    const stored = JSON.parse(storedRaw!);
    expect(stored.schemaVersion).toBe(1);
    expect(stored.isConfirmed).toBeTrue();
    expect(stored.receiptPrinterName).toBe('الفاتوره');
    expect(stored.barcodePrinterName).toBe('Barcode');
    expect(stored.receiptCopies).toBe(2);
    expect(stored.barcodeCopies).toBe(3);
  });

  // Scenario 9: Saving blocked when either printer is not selected
  it('Scenario 9: should reject saving when either printer is empty or not in discovered list', () => {
    const saveEmptyReceipt = service.saveConfirmedConfiguration({
      receiptPrinterName: '',
      barcodePrinterName: 'Barcode'
    });
    expect(saveEmptyReceipt).toBeFalse();

    const saveNonExistent = service.saveConfirmedConfiguration({
      receiptPrinterName: 'NonExistentPrinter123',
      barcodePrinterName: 'Barcode'
    });
    expect(saveNonExistent).toBeFalse();
  });

  // Scenario 10 & 11: Subsequent visits with valid configuration
  it('Scenario 10 & 11: should load valid configuration and keep setup modal closed on subsequent visit', async () => {
    const savedConfig = {
      schemaVersion: 1,
      receiptPrinterName: 'الفاتوره',
      receiptPaperWidthMm: 80,
      receiptCopies: 1,
      barcodePrinterName: 'Barcode',
      barcodeRollSize: '38x25-double',
      barcodeCopies: 1,
      silentPrintingEnabled: true,
      isConfirmed: true,
      configuredAt: new Date().toISOString()
    };
    localStorage.setItem('unes_pos_printer_config', JSON.stringify(savedConfig));

    const reloadedService = TestBed.runInInjectionContext(() => new PrintingConfigurationService());
    reloadedService.loadSettings();

    expect(reloadedService.isReceiptPrinterConfigured()).toBeTrue();
    expect(reloadedService.isBarcodePrinterConfigured()).toBeTrue();

    const state = await reloadedService.initializeSetupWorkflow();
    expect(state).toBe('CONFIGURED');
    expect(reloadedService.setupState()).toBe('CONFIGURED');
    expect(reloadedService.isSetupModalOpen()).toBeFalse();
  });

  // Scenario 12: Corrupted localStorage data
  it('Scenario 12: should handle corrupted JSON in localStorage gracefully without crashing', () => {
    localStorage.setItem('unes_pos_printer_config', 'MALFORMED_GARBAGE_{{{');

    const loaded = service.loadSettings();
    expect(loaded).toEqual(DEFAULT_PRINTER_SETTINGS);
    expect(service.setupState()).toBe('NOT_CONFIGURED');
    expect(service.isReceiptPrinterConfigured()).toBeFalse();
  });

  // Scenario 13: Unsupported configuration schema version
  it('Scenario 13: should treat unsupported schema version as unconfigured', () => {
    const outdatedConfig = {
      schemaVersion: 999, // unsupported future/invalid version
      receiptPrinterName: 'الفاتوره',
      barcodePrinterName: 'Barcode',
      isConfirmed: true
    };
    localStorage.setItem('unes_pos_printer_config', JSON.stringify(outdatedConfig));

    const loaded = service.loadSettings();
    expect(loaded).toEqual(DEFAULT_PRINTER_SETTINGS);
    expect(service.setupState()).toBe('NOT_CONFIGURED');
    expect(service.isReceiptPrinterConfigured()).toBeFalse();
  });

  // Scenario 14: Saved receipt printer missing
  it('Scenario 14: should detect missing receipt printer, enter PRINTER_MISSING, and open modal', async () => {
    const savedConfig = {
      schemaVersion: 1,
      receiptPrinterName: 'DisconnectedReceiptPrinter',
      barcodePrinterName: 'Barcode',
      isConfirmed: true,
      configuredAt: new Date().toISOString()
    };
    localStorage.setItem('unes_pos_printer_config', JSON.stringify(savedConfig));

    service.loadSettings();
    const state = await service.initializeSetupWorkflow();

    expect(state).toBe('PRINTER_MISSING');
    expect(service.setupState()).toBe('PRINTER_MISSING');
    expect(service.missingPrinterRole()).toBe('receipt');
    expect(service.missingPrinterDetails().receiptName).toBe('DisconnectedReceiptPrinter');
    expect(service.isSetupModalOpen()).toBeTrue();
  });

  // Scenario 15: Saved barcode printer missing
  it('Scenario 15: should detect missing barcode printer, enter PRINTER_MISSING, and open modal', async () => {
    const savedConfig = {
      schemaVersion: 1,
      receiptPrinterName: 'الفاتوره',
      barcodePrinterName: 'DisconnectedBarcodePrinter',
      isConfirmed: true,
      configuredAt: new Date().toISOString()
    };
    localStorage.setItem('unes_pos_printer_config', JSON.stringify(savedConfig));

    service.loadSettings();
    const state = await service.initializeSetupWorkflow();

    expect(state).toBe('PRINTER_MISSING');
    expect(service.setupState()).toBe('PRINTER_MISSING');
    expect(service.missingPrinterRole()).toBe('barcode');
    expect(service.missingPrinterDetails().barcodeName).toBe('DisconnectedBarcodePrinter');
    expect(service.isSetupModalOpen()).toBeTrue();
  });

  // Scenario 16 & 17: Replacing only the missing printer preserves the other printer
  it('Scenario 16: should allow replacing missing receipt printer while preserving barcode printer', () => {
    const savedConfig = {
      schemaVersion: 1,
      receiptPrinterName: 'OldReceiptPrinter',
      barcodePrinterName: 'Barcode',
      isConfirmed: true,
      configuredAt: new Date().toISOString()
    };
    localStorage.setItem('unes_pos_printer_config', JSON.stringify(savedConfig));
    service.loadSettings();

    // User selects replacement for receipt printer: 'الفاتوره'
    const success = service.saveConfirmedConfiguration({
      receiptPrinterName: 'الفاتوره',
      barcodePrinterName: service.settings().barcodePrinterName!
    });

    expect(success).toBeTrue();
    expect(service.receiptPrinterName()).toBe('الفاتوره');
    expect(service.barcodePrinterName()).toBe('Barcode');
    expect(service.setupState()).toBe('CONFIGURED');
  });

  // Scenario 18: QZ Tray unavailable
  it('Scenario 18: should enter DISCOVERY_ERROR when QZ Tray fails to connect without clearing localStorage', async () => {
    const savedConfig = {
      schemaVersion: 1,
      receiptPrinterName: 'الفاتوره',
      barcodePrinterName: 'Barcode',
      isConfirmed: true,
      configuredAt: new Date().toISOString()
    };
    localStorage.setItem('unes_pos_printer_config', JSON.stringify(savedConfig));
    service.loadSettings();

    mockQzTrayService.connect.and.returnValue(Promise.resolve(false));

    const state = await service.initializeSetupWorkflow();

    expect(state).toBe('DISCOVERY_ERROR');
    expect(service.setupState()).toBe('DISCOVERY_ERROR');
    // Invariant: Existing configuration MUST NOT be deleted due to temporary connection failure
    expect(localStorage.getItem('unes_pos_printer_config')).toBeTruthy();
  });

  // Scenario 19: No printers discovered
  it('Scenario 19: should enter NO_PRINTERS_FOUND when Windows Spooler returns 0 printers', async () => {
    mockPrintersSignal.set([]);
    mockDiscoveryService.discoverPrinters.and.returnValue(Promise.resolve([]));

    const state = await service.initializeSetupWorkflow();

    expect(state).toBe('NO_PRINTERS_FOUND');
    expect(service.setupState()).toBe('NO_PRINTERS_FOUND');
    expect(service.isSetupModalOpen()).toBeTrue();
  });

  // Scenario 20: Idempotent initialization
  it('Scenario 20: should deduplicate simultaneous initializeSetupWorkflow calls', async () => {
    const call1 = service.initializeSetupWorkflow();
    const call2 = service.initializeSetupWorkflow();

    const [res1, res2] = await Promise.all([call1, call2]);

    expect(res1).toBe('AWAITING_CONFIRMATION');
    expect(res2).toBe('AWAITING_CONFIRMATION');
    expect(mockQzTrayService.connect).toHaveBeenCalledTimes(1);
    expect(mockDiscoveryService.discoverPrinters).toHaveBeenCalledTimes(1);
  });

  it('should validate receipt printer independently from barcode printer', async () => {
    // Unconfigured state
    expect(service.isReceiptPrinterConfigured()).toBeFalse();
    const beforeConfig = await service.ensureReceiptPrinterConfigured();
    expect(beforeConfig).toBeFalse();

    // Configure receipt printer
    service.saveConfirmedConfiguration({
      receiptPrinterName: 'الفاتوره',
      barcodePrinterName: 'Barcode'
    });

    expect(service.isReceiptPrinterConfigured()).toBeTrue();
    const afterConfig = await service.ensureReceiptPrinterConfigured();
    expect(afterConfig).toBeTrue();
  });

  it('should validate barcode printer independently from receipt printer', async () => {
    // Unconfigured state
    expect(service.isBarcodePrinterConfigured()).toBeFalse();
    const beforeConfig = await service.ensureBarcodePrinterConfigured();
    expect(beforeConfig).toBeFalse();

    // Configure barcode printer
    service.saveConfirmedConfiguration({
      receiptPrinterName: 'الفاتوره',
      barcodePrinterName: 'Barcode'
    });

    expect(service.isBarcodePrinterConfigured()).toBeTrue();
    const afterConfig = await service.ensureBarcodePrinterConfigured();
    expect(afterConfig).toBeTrue();
  });
});
