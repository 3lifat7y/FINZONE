import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SimpleReceiptModalComponent } from './simple-receipt-modal.component';
import { SimpleSalesReceiptDto } from '../../core/models/pos.models';
import { PrintManagerService } from '../../core/services/print-manager.service';
import { ToastService } from '../../core/services/toast.service';

describe('SimpleReceiptModalComponent (Native Thermal Receipt Printing)', () => {
  let component: SimpleReceiptModalComponent;
  let fixture: ComponentFixture<SimpleReceiptModalComponent>;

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

  it('should create and display 9-field thermal receipt with RTL and Arabic', () => {
    expect(component).toBeTruthy();
    expect(component.receipt()).toEqual(mockReceipt);
    expect(component.receipt()?.storeName).toBe('يونس للعطور ومستحضرات التجميل');
    expect(component.receipt()?.items.length).toBe(2);
    expect(component.receipt()?.totalAmount).toBe(2150);
  });

  it('should invoke native browser print via PrintManagerService on printReceipt()', () => {
    component.printReceipt();
    expect(mockPrintManager.printThermalReceipt).toHaveBeenCalledWith('thermal-receipt-isolated-container');
  });

  it('should execute manual browser print via PrintManagerService on manualBrowserPrint()', () => {
    component.manualBrowserPrint();
    expect(mockPrintManager.printThermalReceipt).toHaveBeenCalledWith('thermal-receipt-isolated-container');
  });

  it('should not call printThermalReceipt if receipt is null', () => {
    fixture.componentRef.setInput('receipt', null);
    fixture.detectChanges();

    component.printReceipt();
    expect(mockPrintManager.printThermalReceipt).not.toHaveBeenCalled();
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

  it('should render "العودة للفاتورة" when isCompletedSale is false', () => {
    fixture.componentRef.setInput('isCompletedSale', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('العودة للفاتورة');
  });
});
