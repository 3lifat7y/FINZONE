import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { SettingsOverviewComponent } from './settings-overview.component';
import { SettingsService } from '../../core/services/settings.service';
import { InactivityLockService } from '../../core/services/inactivity-lock.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { UserProfileDto, AutoLockSettingDto } from '../../core/models/settings.models';
import { QzTrayService } from '../../core/services/qz-tray.service';
import { PrinterDiscoveryService } from '../../core/services/printer-discovery.service';
import { PrintingConfigurationService } from '../../core/services/printing-configuration.service';
import { SilentPrintingService } from '../../core/services/silent-printing.service';
import { DiscoveredPrinter, PrinterSettings, QzConnectionStatus } from '../../core/models/printing.models';

describe('SettingsOverviewComponent (Phase 03 Printer Management UI)', () => {
  let component: SettingsOverviewComponent;
  let fixture: ComponentFixture<SettingsOverviewComponent>;

  let mockSettingsService: {
    currentUser: ReturnType<typeof signal<UserProfileDto | null>>;
    getCurrentUser: jasmine.Spy;
    getAutoLockSetting: jasmine.Spy;
    updateAutoLockSetting: jasmine.Spy;
  };

  let mockInactivityLockService: {
    timeoutMinutes: ReturnType<typeof signal<number>>;
    updateDuration: jasmine.Spy;
  };

  let mockToastService: {
    showSuccess: jasmine.Spy;
    showError: jasmine.Spy;
    showWarning: jasmine.Spy;
  };

  let mockAuthService: {
    isAdmin: ReturnType<typeof signal<boolean>>;
  };

  let mockQzTrayService: {
    status: ReturnType<typeof signal<QzConnectionStatus>>;
    connect: jasmine.Spy;
    reconnect: jasmine.Spy;
  };

  let mockPrinterDiscoveryService: {
    printers: ReturnType<typeof signal<DiscoveredPrinter[]>>;
    isLoading: ReturnType<typeof signal<boolean>>;
    discoverPrinters: jasmine.Spy;
    refreshPrinters: jasmine.Spy;
    isVirtualPrinterName: jasmine.Spy;
  };

  let mockPrintingConfigService: {
    settings: ReturnType<typeof signal<PrinterSettings>>;
    saveSettings: jasmine.Spy;
    saveConfirmedConfiguration: jasmine.Spy;
    openSetupModal: jasmine.Spy;
    autoAssignDiscoveredPrinters: jasmine.Spy;
  };

  let mockSilentPrintingService: {
    testPrintReceipt: jasmine.Spy;
    testPrintBarcode: jasmine.Spy;
  };

  const sampleUser: UserProfileDto = {
    id: 1,
    username: 'System Cashier',
    role: 'Admin',
    isActive: true,
    createdAtUtc: '2026-11-05T01:00:00Z'
  };

  const sampleAutoLock: AutoLockSettingDto = {
    autoLockTimeoutMinutes: 15
  };

  const samplePrinters: DiscoveredPrinter[] = [
    { name: 'الفاتوره', suggestedRole: 'receipt', isVirtual: false },
    { name: 'Barcode', suggestedRole: 'barcode', isVirtual: false },
    { name: 'Microsoft Print to PDF', suggestedRole: 'virtual', isVirtual: true }
  ];

  const sampleSettings: PrinterSettings = {
    schemaVersion: 1,
    receiptPrinterName: 'الفاتوره',
    receiptPaperWidthMm: 80,
    receiptCopies: 1,
    barcodePrinterName: 'Barcode',
    barcodeRollSize: '38x25-double',
    barcodeCopies: 1,
    silentPrintingEnabled: true,
    isConfirmed: true,
    configuredAt: '2026-11-17T00:00:00Z',
    lastSavedAt: '2026-11-17T00:00:00Z'
  };

  beforeEach(async () => {
    mockSettingsService = {
      currentUser: signal<UserProfileDto | null>(sampleUser),
      getCurrentUser: jasmine.createSpy('getCurrentUser').and.returnValue(of(sampleUser)),
      getAutoLockSetting: jasmine.createSpy('getAutoLockSetting').and.returnValue(of(sampleAutoLock)),
      updateAutoLockSetting: jasmine.createSpy('updateAutoLockSetting').and.returnValue(of(sampleAutoLock))
    };

    mockInactivityLockService = {
      timeoutMinutes: signal<number>(10),
      updateDuration: jasmine.createSpy('updateDuration')
    };

    mockToastService = {
      showSuccess: jasmine.createSpy('showSuccess'),
      showError: jasmine.createSpy('showError'),
      showWarning: jasmine.createSpy('showWarning')
    };

    mockAuthService = {
      isAdmin: signal<boolean>(true)
    };

    mockQzTrayService = {
      status: signal<QzConnectionStatus>('connected'),
      connect: jasmine.createSpy('connect').and.returnValue(Promise.resolve(true)),
      reconnect: jasmine.createSpy('reconnect').and.returnValue(Promise.resolve(true))
    };

    mockPrinterDiscoveryService = {
      printers: signal<DiscoveredPrinter[]>(samplePrinters),
      isLoading: signal<boolean>(false),
      discoverPrinters: jasmine.createSpy('discoverPrinters').and.returnValue(Promise.resolve(samplePrinters)),
      refreshPrinters: jasmine.createSpy('refreshPrinters').and.returnValue(Promise.resolve(samplePrinters)),
      isVirtualPrinterName: jasmine.createSpy('isVirtualPrinterName').and.callFake((name: string) =>
        name.toLowerCase().includes('pdf')
      )
    };

    mockPrintingConfigService = {
      settings: signal<PrinterSettings>(sampleSettings),
      saveSettings: jasmine.createSpy('saveSettings').and.returnValue(true),
      saveConfirmedConfiguration: jasmine.createSpy('saveConfirmedConfiguration').and.returnValue(true),
      openSetupModal: jasmine.createSpy('openSetupModal'),
      autoAssignDiscoveredPrinters: jasmine.createSpy('autoAssignDiscoveredPrinters').and.returnValue(false)
    };

    mockSilentPrintingService = {
      testPrintReceipt: jasmine.createSpy('testPrintReceipt').and.returnValue(
        Promise.resolve({ success: true, printerName: 'الفاتوره', messageAr: 'تم إرسال مهمة الاختبار بنجاح' })
      ),
      testPrintBarcode: jasmine.createSpy('testPrintBarcode').and.returnValue(
        Promise.resolve({ success: true, printerName: 'Barcode', messageAr: 'تم إرسال ملصق الاختبار بنجاح' })
      )
    };

    await TestBed.configureTestingModule({
      imports: [SettingsOverviewComponent],
      providers: [
        provideRouter([]),
        { provide: SettingsService, useValue: mockSettingsService },
        { provide: InactivityLockService, useValue: mockInactivityLockService },
        { provide: ToastService, useValue: mockToastService },
        { provide: AuthService, useValue: mockAuthService },
        { provide: QzTrayService, useValue: mockQzTrayService },
        { provide: PrinterDiscoveryService, useValue: mockPrinterDiscoveryService },
        { provide: PrintingConfigurationService, useValue: mockPrintingConfigService },
        { provide: SilentPrintingService, useValue: mockSilentPrintingService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SettingsOverviewComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should initialize operator profile, auto-lock setting, and printer settings', () => {
    expect(component).toBeTruthy();
    expect(mockSettingsService.getCurrentUser).toHaveBeenCalled();
    expect(mockSettingsService.getAutoLockSetting).toHaveBeenCalled();
    expect(mockQzTrayService.connect).toHaveBeenCalled();
    expect(mockPrinterDiscoveryService.discoverPrinters).toHaveBeenCalled();

    expect(component.selectedReceiptPrinter()).toBe('الفاتوره');
    expect(component.selectedBarcodePrinter()).toBe('Barcode');
    expect(component.selectedReceiptCopies()).toBe(1);
    expect(component.selectedBarcodeCopies()).toBe(1);
  });

  it('should display QZ Tray connected badge and reconnect button', () => {
    mockQzTrayService.status.set('connected');
    fixture.detectChanges();

    const banner = fixture.nativeElement.textContent;
    expect(banner).toContain('خدمة الطباعة متصلة (QZ Tray)');

    const reconnectBtn = fixture.debugElement.query(By.css('#btn-reconnect-qz'));
    expect(reconnectBtn).toBeTruthy();
  });

  it('should display disconnected badge when QZ Tray is down and allow reconnect', async () => {
    mockQzTrayService.status.set('disconnected');
    fixture.detectChanges();

    const banner = fixture.nativeElement.textContent;
    expect(banner).toContain('خدمة الطباعة غير متصلة');

    await component.reconnectQz();
    expect(mockQzTrayService.reconnect).toHaveBeenCalled();
    expect(mockToastService.showSuccess).toHaveBeenCalledWith('تم الاتصال بخدمة QZ Tray بنجاح');
  });

  it('should refresh discovered printers when refresh button is clicked', async () => {
    await component.refreshPrinters();
    expect(mockPrinterDiscoveryService.refreshPrinters).toHaveBeenCalled();
    expect(mockToastService.showSuccess).toHaveBeenCalledWith(jasmine.stringMatching(/تم تحديث قائمة الطابعات/));
  });

  it('should update receipt printer and barcode printer selections', () => {
    const receiptEvent = { target: { value: 'Microsoft Print to PDF' } } as unknown as Event;
    component.onReceiptPrinterChange(receiptEvent);
    expect(component.selectedReceiptPrinter()).toBe('Microsoft Print to PDF');
    expect(component.isReceiptVirtual()).toBeTrue();

    const barcodeEvent = { target: { value: 'Barcode' } } as unknown as Event;
    component.onBarcodePrinterChange(barcodeEvent);
    expect(component.selectedBarcodePrinter()).toBe('Barcode');
    expect(component.isBarcodeVirtual()).toBeFalse();
  });

  it('should save printer configuration to workstation persistence', () => {
    component.selectedReceiptPrinter.set('الفاتوره');
    component.selectedBarcodePrinter.set('Barcode');
    component.selectedReceiptCopies.set(2);
    component.selectedBarcodeCopies.set(3);
    component.selectedBarcodeRollSize.set('38x25-single');

    component.savePrinterSettings();

    expect(mockPrintingConfigService.saveConfirmedConfiguration).toHaveBeenCalledWith({
      receiptPrinterName: 'الفاتوره',
      barcodePrinterName: 'Barcode',
      receiptPaperWidthMm: 80,
      receiptCopies: 2,
      barcodeRollSize: '38x25-single',
      barcodeCopies: 3
    });
    expect(mockToastService.showSuccess).toHaveBeenCalledWith('تم حفظ وتأكيد إعدادات الطابعات بنجاح على هذه المحطة');
    expect(component.lastSavedTime()).toBeTruthy();
  });

  it('should trigger test receipt print without creating transactions', async () => {
    await component.testReceiptPrint();
    expect(mockSilentPrintingService.testPrintReceipt).toHaveBeenCalledWith('الفاتوره', 80, 1);
    expect(mockToastService.showSuccess).toHaveBeenCalledWith('تم إرسال مهمة الاختبار بنجاح');
  });

  it('should trigger test barcode print without creating transactions', async () => {
    await component.testBarcodePrint();
    expect(mockSilentPrintingService.testPrintBarcode).toHaveBeenCalledWith('Barcode', '38x25-double', 1);
    expect(mockToastService.showSuccess).toHaveBeenCalledWith('تم إرسال ملصق الاختبار بنجاح');
  });

  it('should handle test printing when printer is not configured', async () => {
    component.selectedReceiptPrinter.set(null);
    await component.testReceiptPrint();
    expect(mockSilentPrintingService.testPrintReceipt).not.toHaveBeenCalled();
    expect(mockToastService.showError).toHaveBeenCalledWith('لم يتم تحديد طابعة الفواتير');
  });

  it('should allow selecting predefined durations for auto-lock', () => {
    component.selectPredefined(25);
    expect(component.selectedDuration()).toBe(25);
    expect(component.validationError()).toBeNull();
  });

  it('should validate and save custom auto-lock duration', () => {
    component.selectedDuration.set(45);
    component.saveAutoLockDuration();
    expect(mockSettingsService.updateAutoLockSetting).toHaveBeenCalledWith(45);
    expect(mockInactivityLockService.updateDuration).toHaveBeenCalledWith(15, true);
  });
});
