import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { OutstandingPaymentCollectionComponent } from './outstanding-payment-collection.component';
import { SalesCreditService } from '../../core/services/sales-credit.service';
import { ToastService } from '../../core/services/toast.service';
import { SalesInvoiceDetailsDto } from '../../core/models/sales.models';
import { PaymentResultDto } from '../../core/models/sales-credit.models';
import { SimpleSalesReceiptDto } from '../../core/models/pos.models';

describe('OutstandingPaymentCollectionComponent', () => {
  let component: OutstandingPaymentCollectionComponent;
  let fixture: ComponentFixture<OutstandingPaymentCollectionComponent>;

  let mockCreditService: {
    isSubmittingPayment: ReturnType<typeof signal<boolean>>;
    getInvoiceDetails: jasmine.Spy;
    addPayment: jasmine.Spy;
    getSimpleReceipt: jasmine.Spy;
  };

  let mockToastService: {
    showSuccess: jasmine.Spy;
    showError: jasmine.Spy;
    showWarning: jasmine.Spy;
    showInfo: jasmine.Spy;
  };

  const sampleInvoice: SalesInvoiceDetailsDto = {
    id: 20,
    invoiceNumber: 'INV-20261102-0020',
    invoiceDateTimeLocal: '02/11/2026 04:30 م',
    totalAmount: 3500.00,
    paidAmount: 2000.00,
    remainingAmount: 1500.00,
    status: 'Completed',
    paymentStatus: 'PartiallyPaid',
    customerName: 'طارق محمد',
    items: []
  };

  const samplePaymentResult: PaymentResultDto = {
    paymentId: 99,
    invoiceId: 20,
    amount: 1500.00,
    paymentMethod: 'Cash',
    paidAmount: 3500.00,
    remainingAmount: 0.00,
    paymentStatus: 'Paid'
  };

  const sampleReceipt: SimpleSalesReceiptDto = {
    storeName: 'يونس للعطور ومستحضرات التجميل',
    invoiceNumber: 'INV-20261102-0020',
    dateTimeLocal: '02/11/2026 04:30 م',
    items: [],
    totalAmount: 3500.00,
    paidAmount: 3500.00,
    remainingAmount: 0.00
  };

  const setupTestBed = async (routeId: string | null) => {
    mockCreditService = {
      isSubmittingPayment: signal<boolean>(false),
      getInvoiceDetails: jasmine.createSpy('getInvoiceDetails').and.returnValue(of(sampleInvoice)),
      addPayment: jasmine.createSpy('addPayment').and.returnValue(of(samplePaymentResult)),
      getSimpleReceipt: jasmine.createSpy('getSimpleReceipt').and.returnValue(of(sampleReceipt))
    };

    mockToastService = {
      showSuccess: jasmine.createSpy('showSuccess'),
      showError: jasmine.createSpy('showError'),
      showWarning: jasmine.createSpy('showWarning'),
      showInfo: jasmine.createSpy('showInfo')
    };

    await TestBed.configureTestingModule({
      imports: [OutstandingPaymentCollectionComponent],
      providers: [
        provideRouter([]),
        { provide: SalesCreditService, useValue: mockCreditService },
        { provide: ToastService, useValue: mockToastService },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (key: string) => (key === 'id' ? routeId : null)
              }
            }
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(OutstandingPaymentCollectionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  describe('Successful Initialization & Collection', () => {
    beforeEach(async () => {
      await setupTestBed('20');
    });

    it('should initialize and load invoice by ID, prefilling remaining amount', () => {
      expect(component).toBeTruthy();
      expect(mockCreditService.getInvoiceDetails).toHaveBeenCalledWith(20);
      expect(component.invoice()).toEqual(sampleInvoice);
      expect(component.paymentAmount()).toBe(1500.00);
      expect(component.paymentMethod()).toBe('Cash');
      expect(component.isSubmitDisabled()).toBeFalse();
    });

    it('should prevent overpayment and disable submit when paymentAmount > remainingAmount', () => {
      component.onPaymentAmountChange(2000.00); // 2000 > 1500

      expect(component.isOverpayment()).toBeTrue();
      expect(component.isSubmitDisabled()).toBeTrue();
    });

    it('should disable submit when paymentAmount is zero or negative', () => {
      component.onPaymentAmountChange(0);
      expect(component.isSubmitDisabled()).toBeTrue();
    });

    it('should allow setting full remaining amount with shortcut button', () => {
      component.onPaymentAmountChange(500.00);
      expect(component.paymentAmount()).toBe(500.00);

      component.setFullRemaining();
      expect(component.paymentAmount()).toBe(1500.00);
      expect(component.isOverpayment()).toBeFalse();
    });

    it('should submit payment, display toast, and open updated receipt modal', () => {
      const event = new Event('submit');
      component.onSubmitPayment(event);

      expect(mockCreditService.addPayment).toHaveBeenCalledWith(20, {
        amount: 1500.00,
        paymentMethod: 'Cash'
      });
      expect(mockToastService.showSuccess).toHaveBeenCalled();
      expect(mockCreditService.getSimpleReceipt).toHaveBeenCalledWith(20);
      expect(component.receiptModalOpen()).toBeTrue();
      expect(component.activeReceipt()).toEqual(sampleReceipt);

      // Verify invoice state updated to Paid
      expect(component.invoice()?.remainingAmount).toBe(0.00);
      expect(component.invoice()?.paymentStatus).toBe('Paid');
    });

    it('should handle payment submission failure with error toast', () => {
      mockCreditService.addPayment.and.returnValue(
        throwError(() => ({ error: { detail: 'المبلغ يتجاوز الرصيد' } }))
      );

      const event = new Event('submit');
      component.onSubmitPayment(event);

      expect(mockToastService.showError).toHaveBeenCalledWith('المبلغ يتجاوز الرصيد');
      expect(component.receiptModalOpen()).toBeFalse();
    });
  });

  describe('Invalid Route Parameter Handling', () => {
    beforeEach(async () => {
      await setupTestBed('not-a-number');
    });

    it('should set error message for non-numeric invoice ID', () => {
      expect(component.errorMessage()).toBe('معرّف الفاتورة غير صحيح');
      expect(component.isLoading()).toBeFalse();
      expect(mockCreditService.getInvoiceDetails).not.toHaveBeenCalled();
    });
  });
});
