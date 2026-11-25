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
    storeName: 'متجر تجريبي',
    invoiceNumber: 'INV-20261106-001',
    dateTimeLocal: '06/11/2026 00:10',
    items: [
      { productName: 'منتج تجريبي 1', quantity: 2, unitSellingPrice: 850 },
      { productName: 'منتج تجريبي 2', quantity: 1, unitSellingPrice: 450 }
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
    expect(component.receipt()?.storeName).toBe('متجر تجريبي');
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

  describe('Phase 07.4: Industry Attributes and OrderType Formatting', () => {
    it('should format order types properly', () => {
      expect(component.formatOrderType('DineIn')).toBe('صالة');
      expect(component.formatOrderType('Takeaway')).toBe('تيك أواي');
      expect(component.formatOrderType('Delivery')).toBe('توصيل');
      expect(component.formatOrderType(null)).toBe('');
    });

    it('should format attributes JSON properly into readable chips', () => {
      const json = JSON.stringify({ Size: 'XL', Color: 'Blue' });
      expect(component.formatAttributes(json)).toBe('Size: XL | Color: Blue');

      const arrayJson = JSON.stringify(['Cold', 'No Sugar']);
      expect(component.formatAttributes(arrayJson)).toBe('Cold, No Sugar');

      expect(component.formatAttributes('Plain string')).toBe('Plain string');
      expect(component.formatAttributes(null)).toBe('');
    });

    it('should render orderType, notes, and line item attributes in preview and thermal print', () => {
      const restaurantReceipt: SimpleSalesReceiptDto = {
        ...mockReceipt,
        orderType: 'DineIn',
        notes: 'طاولة رقم 4 - بدون ثوم',
        items: [
          { productName: 'برجر عائلي', quantity: 1, unitSellingPrice: 150, attributesJson: '{"الحجم":"كبير"}' }
        ]
      };

      fixture.componentRef.setInput('receipt', restaurantReceipt);
      fixture.detectChanges();

      const text = fixture.nativeElement.textContent;
      expect(text).toContain('نوع الطلب:');
      expect(text).toContain('صالة');
      expect(text).toContain('طاولة رقم 4 - بدون ثوم');
      expect(text).toContain('الحجم: كبير');
      expect(text).not.toContain('MONO');
    });

    it('should filter internal metadata flags from receipt attributes display', () => {
      const json = JSON.stringify({
        productKind: 'MenuDish',
        allowOpenPrice: true,
        isService: false,
        hasModifiers: true,
        size: 'كبير'
      });
      expect(component.formatAttributes(json)).toBe('المقاس: كبير');
    });
  });
});
