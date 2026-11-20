import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { PrinterSetupModalComponent } from './printer-setup-modal.component';
import { PrintingConfigurationService } from '../../core/services/printing-configuration.service';
import { PrinterDiscoveryService } from '../../core/services/printer-discovery.service';
import { QzTrayService } from '../../core/services/qz-tray.service';
import { ToastService } from '../../core/services/toast.service';
import { DiscoveredPrinter, DEFAULT_PRINTER_SETTINGS, PrinterSetupState, MissingPrinterRole } from '../../core/models/printing.models';

describe('PrinterSetupModalComponent (First-Time Setup UI Workflow)', () => {
  let component: PrinterSetupModalComponent;
  let fixture: ComponentFixture<PrinterSetupModalComponent>;

  let mockConfigService: any;
  let mockDiscoveryService: any;
  let mockQzTrayService: any;
  let mockToastService: any;

  const mockPrintersSignal = signal<DiscoveredPrinter[]>([
    { name: 'الفاتوره', suggestedRole: 'receipt', isVirtual: false },
    { name: 'Barcode', suggestedRole: 'barcode', isVirtual: false },
    { name: 'Microsoft Print to PDF', suggestedRole: 'virtual', isVirtual: true }
  ]);

  const setupStateSignal = signal<PrinterSetupState>('AWAITING_CONFIRMATION');
  const missingRoleSignal = signal<MissingPrinterRole | null>(null);
  const missingDetailsSignal = signal<{ receiptName?: string; barcodeName?: string }>({});
  const qzStatusSignal = signal<'disconnected' | 'connecting' | 'connected' | 'error'>('connected');

  beforeEach(async () => {
    mockConfigService = {
      settings: signal(DEFAULT_PRINTER_SETTINGS),
      setupState: setupStateSignal,
      missingPrinterRole: missingRoleSignal,
      missingPrinterDetails: missingDetailsSignal,
      isSetupModalOpen: signal(true),
      saveConfirmedConfiguration: jasmine.createSpy('saveConfirmedConfiguration').and.returnValue(true),
      initializeSetupWorkflow: jasmine.createSpy('initializeSetupWorkflow').and.returnValue(Promise.resolve('CONFIGURED')),
      closeSetupModal: jasmine.createSpy('closeSetupModal')
    };

    mockDiscoveryService = {
      printers: mockPrintersSignal,
      isLoading: signal(false),
      isPrinterAvailable: jasmine.createSpy('isPrinterAvailable').and.callFake((name: string | null) => {
        if (!name) return false;
        return mockPrintersSignal().some(p => p.name === name);
      }),
      isVirtualPrinterName: jasmine.createSpy('isVirtualPrinterName').and.callFake((name: string) => name.toLowerCase().includes('pdf')),
      refreshPrinters: jasmine.createSpy('refreshPrinters').and.returnValue(Promise.resolve(mockPrintersSignal()))
    };

    mockQzTrayService = {
      status: qzStatusSignal,
      statusMessage: signal('خدمة الطباعة متصلة'),
      reconnect: jasmine.createSpy('reconnect').and.returnValue(Promise.resolve(true))
    };

    mockToastService = {
      showSuccess: jasmine.createSpy('showSuccess'),
      showWarning: jasmine.createSpy('showWarning'),
      showError: jasmine.createSpy('showError')
    };

    await TestBed.configureTestingModule({
      imports: [PrinterSetupModalComponent],
      providers: [
        { provide: PrintingConfigurationService, useValue: mockConfigService },
        { provide: PrinterDiscoveryService, useValue: mockDiscoveryService },
        { provide: QzTrayService, useValue: mockQzTrayService },
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(PrinterSetupModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();
  });

  // Scenario 4: Setup modal appears
  it('Scenario 4: should create the setup modal and render printer options when open', () => {
    expect(component).toBeTruthy();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('إعداد الطابعات');
    expect(element.textContent).toContain('طابعة الفواتير');
    expect(element.textContent).toContain('طابعة الباركود');
  });

  // Scenario 5: Selecting receipt printer
  it('Scenario 5: should allow selecting receipt printer and update state', () => {
    const selectEvent = { target: { value: 'الفاتوره' } } as unknown as Event;
    component.onReceiptChange(selectEvent);

    expect(component.selectedReceiptPrinter()).toBe('الفاتوره');
  });

  // Scenario 6: Selecting barcode printer
  it('Scenario 6: should allow selecting barcode printer and update state', () => {
    const selectEvent = { target: { value: 'Barcode' } } as unknown as Event;
    component.onBarcodeChange(selectEvent);

    expect(component.selectedBarcodePrinter()).toBe('Barcode');
  });

  // Scenario 7: Same printer explicitly selected for both roles
  it('Scenario 7: should allow same printer explicitly selected for both roles with notice', () => {
    component.selectedReceiptPrinter.set('Microsoft Print to PDF');
    component.selectedBarcodePrinter.set('Microsoft Print to PDF');
    fixture.detectChanges();

    expect(component.canSave()).toBeTrue();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('تنبيه: تم اختيار نفس الطابعة لكلا الدورين');
  });

  // Scenario 8: Saving valid configuration
  it('Scenario 8: should call saveConfirmedConfiguration and emit confirmed on valid save', () => {
    spyOn(component.confirmed, 'emit');
    spyOn(component.closed, 'emit');

    component.selectedReceiptPrinter.set('الفاتوره');
    component.selectedBarcodePrinter.set('Barcode');

    component.onSave();

    expect(mockConfigService.saveConfirmedConfiguration).toHaveBeenCalledWith(jasmine.objectContaining({
      receiptPrinterName: 'الفاتوره',
      barcodePrinterName: 'Barcode'
    }));
    expect(mockToastService.showSuccess).toHaveBeenCalled();
    expect(component.confirmed.emit).toHaveBeenCalled();
    expect(component.closed.emit).toHaveBeenCalled();
  });

  // Scenario 9: Saving blocked when either printer is not selected
  it('Scenario 9: should disable save button when either printer role is unselected', () => {
    component.selectedReceiptPrinter.set(null);
    component.selectedBarcodePrinter.set('Barcode');
    fixture.detectChanges();

    expect(component.canSave()).toBeFalse();

    const saveBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('#btn-confirm-save-printers');
    expect(saveBtn?.disabled).toBeTrue();
  });

  // Scenario 14: Missing receipt printer alert
  it('Scenario 14: should render missing receipt printer alert when setupState is PRINTER_MISSING', () => {
    setupStateSignal.set('PRINTER_MISSING');
    missingRoleSignal.set('receipt');
    missingDetailsSignal.set({ receiptName: 'LostReceiptXP80' });
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('طابعة مثبتة مسبقاً غير متصلة');
    expect(element.textContent).toContain('LostReceiptXP80');
    expect(element.textContent).toContain('طابعة بديلة للفواتير');
  });

  // Scenario 15: Missing barcode printer alert
  it('Scenario 15: should render missing barcode printer alert when barcode printer is missing', () => {
    setupStateSignal.set('PRINTER_MISSING');
    missingRoleSignal.set('barcode');
    missingDetailsSignal.set({ barcodeName: 'LostBarcodeEML200' });
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('طابعة مثبتة مسبقاً غير متصلة');
    expect(element.textContent).toContain('LostBarcodeEML200');
    expect(element.textContent).toContain('طابعة بديلة للباركود');
  });

  // Scenario 18: QZ Tray offline warning and retry button
  it('Scenario 18: should render QZ Tray offline alert and retry button when state is DISCOVERY_ERROR', async () => {
    setupStateSignal.set('DISCOVERY_ERROR');
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('برنامج QZ Tray غير متصل');

    const retryBtn: HTMLButtonElement | null = element.querySelector('#btn-retry-qz-connection');
    expect(retryBtn).toBeTruthy();

    await component.onRetryConnection();
    expect(mockQzTrayService.reconnect).toHaveBeenCalled();
    expect(mockConfigService.initializeSetupWorkflow).toHaveBeenCalledWith(true);
  });

  // Scenario 19: No printers found empty state
  it('Scenario 19: should render no printers detected alert when state is NO_PRINTERS_FOUND', () => {
    setupStateSignal.set('NO_PRINTERS_FOUND');
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('لم يتم العثور على أي طابعات مثبتة');

    const refreshBtn: HTMLButtonElement | null = element.querySelector('#btn-refresh-no-printers');
    expect(refreshBtn).toBeTruthy();
  });

  it('should preserve saved printer name when offline and display (غير متصلة حالياً) without defaulting to PDF', () => {
    mockConfigService.settings.set({
      receiptPrinterName: 'OfflineReceiptPrinter',
      barcodePrinterName: 'OfflineBarcodePrinter',
      receiptPaperWidthMm: 80,
      receiptCopies: 1,
      barcodeRollSize: '38x25-double',
      barcodeCopies: 1,
      configuredAt: '2026-11-20T00:00:00Z',
      lastSavedAt: '2026-11-20T00:00:00Z'
    });

    (component as any).initializeSelections();
    fixture.detectChanges();

    expect(component.selectedReceiptPrinter()).toBe('OfflineReceiptPrinter');
    expect(component.selectedBarcodePrinter()).toBe('OfflineBarcodePrinter');

    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('OfflineReceiptPrinter (غير متصلة حالياً)');
    expect(element.textContent).toContain('OfflineBarcodePrinter (غير متصلة حالياً)');
  });
});
