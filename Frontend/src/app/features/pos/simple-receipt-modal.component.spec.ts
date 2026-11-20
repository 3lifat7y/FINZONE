import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { SimpleReceiptModalComponent } from './simple-receipt-modal.component';
import { SimpleSalesReceiptDto } from '../../core/models/pos.models';
import { SilentPrintingService } from '../../core/services/silent-printing.service';
import { PrintingConfigurationService } from '../../core/services/printing-configuration.service';
import { PrintManagerService } from '../../core/services/print-manager.service';
import { ToastService } from '../../core/services/toast.service';

describe('SimpleReceiptModalComponent (Phase 05 Direct Invoice Printing)', () => {
  let component: SimpleReceiptModalComponent;
  let fixture: ComponentFixture<SimpleReceiptModalComponent>;

  let mockSilentPrinting: {
    printThermalReceipt: jasmine.Spy;
  };
  let mockConfigService: {
    isReceiptPrinterConfigured: jasmine.Spy;
    silentPrintingEnabled: jasmine.Spy;
    receiptPrinterName: jasmine.Spy;
    ensurePrintersConfigured: jasmine.Spy;
    openSetupModal: jasmine.Spy;
  };
  let mockPrintManager: {
    printThermalReceipt: jasmine.Spy;
  };
  let mockToast: {
    showSuccess: jasmine.Spy;
    showWarning: jasmine.Spy;
    showError: jasmine.Spy;
  };

  const mockReceipt: SimpleSalesReceiptDto = {
    storeName: 'يونس للعطور ومستحضرات التجميل',
    invoiceNumber: 'INV-20261106-001',
    dateTimeLocal: '06/11/2026 00:10',
    items: [
      { productName: 'عطر رويال عود 100مل', quantity: 2, unitSellingPrice: 850 },
      { productName: 'مسك الختام 50مل', quantity: 1, unitSellingPrice: 450 }
    ],
    totalAmount: 2150,
    paidAmount: 2000,
    remainingAmount: 150
  };

  beforeEach(async () => {
    mockSilentPrinting = {
      printThermalReceipt: jasmine.createSpy('printThermalReceipt').and.returnValue(
        Promise.resolve({ success: true, printerName: 'الفاتوره', messageAr: 'تمت طباعة الفاتورة بنجاح' })
      )
    };

    mockConfigService = {
      isReceiptPrinterConfigured: jasmine.createSpy('isReceiptPrinterConfigured').and.returnValue(true),
      silentPrintingEnabled: jasmine.createSpy('silentPrintingEnabled').and.returnValue(true),
      receiptPrinterName: jasmine.createSpy('receiptPrinterName').and.returnValue('الفاتوره'),
      ensurePrintersConfigured: jasmine.createSpy('ensurePrintersConfigured').and.returnValue(Promise.resolve(true)),
      openSetupModal: jasmine.createSpy('openSetupModal')
    };

    mockPrintManager = {
      printThermalReceipt: jasmine.createSpy('printThermalReceipt')
    };

    mockToast = {
      showSuccess: jasmine.createSpy('showSuccess'),
      showWarning: jasmine.createSpy('showWarning'),
      showError: jasmine.createSpy('showError')
    };

    await TestBed.configureTestingModule({
      imports: [SimpleReceiptModalComponent],
      providers: [
        { provide: SilentPrintingService, useValue: mockSilentPrinting },
        { provide: PrintingConfigurationService, useValue: mockConfigService },
        { provide: PrintManagerService, useValue: mockPrintManager },
        { provide: ToastService, useValue: mockToast }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SimpleReceiptModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('receipt', mockReceipt);
    fixture.detectChanges();
  });

  it('should create and display 9-field thermal receipt', () => {
    expect(component).toBeTruthy();
    expect(component.receipt()).toEqual(mockReceipt);
    expect(component.receipt()?.storeName).toBe('يونس للعطور ومستحضرات التجميل');
    expect(component.receipt()?.items.length).toBe(2);
    expect(component.receipt()?.totalAmount).toBe(2150);
  });

  it('should print silently via SilentPrintingService when receipt printer is configured', async () => {
    await component.printReceipt();

    expect(mockSilentPrinting.printThermalReceipt).toHaveBeenCalledWith(mockReceipt);
    expect(mockToast.showSuccess).toHaveBeenCalledWith('تمت طباعة الفاتورة بنجاح');
    expect(mockPrintManager.printThermalReceipt).not.toHaveBeenCalled();
    expect(component.isPrinting()).toBeFalse();
  });

  it('should warn and stop without PrintManagerService when silent print fails', async () => {
    mockSilentPrinting.printThermalReceipt.and.returnValue(
      Promise.resolve({ success: false, printerName: 'الفاتوره', messageAr: 'خدمة الطباعة غير متصلة' })
    );

    await component.printReceipt();

    expect(mockSilentPrinting.printThermalReceipt).toHaveBeenCalled();
    expect(mockToast.showWarning).toHaveBeenCalled();
    // Invariant: printThermalReceipt must NEVER be triggered automatically from primary print button
    expect(mockPrintManager.printThermalReceipt).not.toHaveBeenCalled();
    expect(component.isPrinting()).toBeFalse();
  });

  it('should attempt ensurePrintersConfigured and warn without PrintManagerService when silent printer is not configured', async () => {
    mockConfigService.isReceiptPrinterConfigured.and.returnValue(false);
    mockConfigService.ensurePrintersConfigured.and.returnValue(Promise.resolve(false));

    await component.printReceipt();

    expect(mockConfigService.ensurePrintersConfigured).toHaveBeenCalled();
    expect(mockSilentPrinting.printThermalReceipt).not.toHaveBeenCalled();
    expect(mockToast.showWarning).toHaveBeenCalled();
    // Invariant: printThermalReceipt must NEVER be triggered automatically from primary print button
    expect(mockPrintManager.printThermalReceipt).not.toHaveBeenCalled();
  });

  it('should execute manual browser print on manualBrowserPrint()', () => {
    component.manualBrowserPrint();
    expect(mockPrintManager.printThermalReceipt).toHaveBeenCalledWith('thermal-receipt-isolated-container');
  });

  it('should emit closed event on onClose', () => {
    spyOn(component.closed, 'emit');
    component.onClose();
    expect(component.closed.emit).toHaveBeenCalled();
  });

  it('should emit newSale event on onNewSale', () => {
    spyOn(component.newSale, 'emit');
    component.onNewSale();
    expect(component.newSale.emit).toHaveBeenCalled();
  });

  it('should render "معاملة بيع جديدة" when isCompletedSale is true', () => {
    fixture.componentRef.setInput('isCompletedSale', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('معاملة بيع جديدة');
  });

  it('should ignore duplicate clicks while print job is actively in progress', async () => {
    let resolvePrint!: (value: any) => void;
    const printPromise = new Promise((resolve) => {
      resolvePrint = resolve;
    });
    mockSilentPrinting.printThermalReceipt.and.returnValue(printPromise);

    const call1 = component.printReceipt();
    const call2 = component.printReceipt(); // Immediate second click while in flight

    expect(component.isPrinting()).toBeTrue();
    expect(mockSilentPrinting.printThermalReceipt).toHaveBeenCalledTimes(1);

    resolvePrint({ success: true, printerName: 'الفاتوره', messageAr: 'تمت الطباعة' });
    await Promise.all([call1, call2]);

    expect(component.isPrinting()).toBeFalse();
  });

  it('should reset isPrinting and warn without PrintManagerService on unexpected print rejection', async () => {
    mockSilentPrinting.printThermalReceipt.and.returnValue(Promise.reject(new Error('Fatal driver crash')));

    await component.printReceipt();

    expect(component.isPrinting()).toBeFalse();
    expect(mockToast.showError).toHaveBeenCalled();
    expect(mockPrintManager.printThermalReceipt).not.toHaveBeenCalled();
  });

  it('should render "العودة للفاتورة" when isCompletedSale is false', () => {
    fixture.componentRef.setInput('isCompletedSale', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('العودة للفاتورة');
  });
});
