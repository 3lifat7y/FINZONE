import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PurchaseCancelModalComponent } from './purchase-cancel-modal.component';
import { PurchasesService } from '../../core/services/purchases.service';
import { ToastService } from '../../core/services/toast.service';
import { of, throwError } from 'rxjs';
import { PurchaseInvoiceSummaryDto, PurchaseInvoiceDto } from '../../core/models/purchase.models';

describe('PurchaseCancelModalComponent', () => {
  let component: PurchaseCancelModalComponent;
  let fixture: ComponentFixture<PurchaseCancelModalComponent>;
  let purchasesServiceSpy: jasmine.SpyObj<PurchasesService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;

  const mockInvoice: PurchaseInvoiceSummaryDto = {
    id: 10,
    invoiceNumber: 'PI-2026-0010',
    supplierId: 5,
    supplierName: 'شركة النور',
    invoiceDate: '2026-11-05T00:00:00Z',
    totalAmount: 12000,
    status: 'Received',
    totalItemsCount: 4,
    createdAtUtc: '2026-11-05T10:00:00Z'
  };

  beforeEach(async () => {
    purchasesServiceSpy = jasmine.createSpyObj('PurchasesService', ['cancelPurchase']);
    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);

    await TestBed.configureTestingModule({
      imports: [PurchaseCancelModalComponent],
      providers: [
        { provide: PurchasesService, useValue: purchasesServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(PurchaseCancelModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('invoice', mockInvoice);
    fixture.detectChanges();
  });

  it('should create and initialize form as invalid', () => {
    expect(component).toBeTruthy();
    expect(component.cancelForm.valid).toBeFalse();
  });

  it('should enable form validation only when reason is provided and acknowledged is checked', () => {
    component.cancelForm.patchValue({
      cancellationReason: 'Damaged bottles delivered',
      acknowledged: false
    });
    expect(component.cancelForm.valid).toBeFalse();

    component.cancelForm.patchValue({
      acknowledged: true
    });
    expect(component.cancelForm.valid).toBeTrue();
  });

  it('should call cancelPurchase and emit cancelled event on successful confirmation', () => {
    const cancelledDto: PurchaseInvoiceDto = {
      ...mockInvoice,
      status: 'Cancelled',
      cancelledAtUtc: '2026-11-05T12:00:00Z',
      cancelledByUserId: 1,
      cancellationReason: 'Damaged goods',
      items: []
    };
    purchasesServiceSpy.cancelPurchase.and.returnValue(of(cancelledDto));
    spyOn(component.cancelled, 'emit');

    component.cancelForm.patchValue({
      cancellationReason: 'Damaged goods',
      acknowledged: true
    });

    component.confirmCancellation();

    expect(purchasesServiceSpy.cancelPurchase).toHaveBeenCalledWith(10, {
      cancellationReason: 'Damaged goods'
    });
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
    expect(component.cancelled.emit).toHaveBeenCalledWith(cancelledDto);
  });

  it('should display error message when cancellation fails due to negative inventory', () => {
    const errorResponse = {
      parsedError: {
        detail: 'Cannot cancel purchase invoice because product would have negative inventory'
      }
    };
    purchasesServiceSpy.cancelPurchase.and.returnValue(throwError(() => errorResponse));

    component.cancelForm.patchValue({
      cancellationReason: 'Defective batch',
      acknowledged: true
    });

    component.confirmCancellation();

    expect(component.errorMessage()).toContain('negative inventory');
    expect(component.isSubmitting()).toBeFalse();
  });
});
