import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SimpleReceiptModalComponent } from './simple-receipt-modal.component';
import { SimpleSalesReceiptDto } from '../../core/models/pos.models';

describe('SimpleReceiptModalComponent', () => {
  let component: SimpleReceiptModalComponent;
  let fixture: ComponentFixture<SimpleReceiptModalComponent>;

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
    await TestBed.configureTestingModule({
      imports: [SimpleReceiptModalComponent]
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

  it('should trigger print on print button click', () => {
    spyOn(window, 'print');
    component.printReceipt();
    expect(window.print).toHaveBeenCalled();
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
