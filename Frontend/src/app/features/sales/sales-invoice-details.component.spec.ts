import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { SalesInvoiceDetailsComponent } from './sales-invoice-details.component';
import { SalesService } from '../../core/services/sales.service';
import { ToastService } from '../../core/services/toast.service';
import { SalesInvoiceDetailsDto } from '../../core/models/sales.models';
import { SimpleSalesReceiptDto } from '../../core/models/pos.models';

describe('SalesInvoiceDetailsComponent', () => {
  let component: SalesInvoiceDetailsComponent;
  let fixture: ComponentFixture<SalesInvoiceDetailsComponent>;

  let mockSalesService: {
    getSalesInvoiceDetails: jasmine.Spy;
    printSalesReceipt: jasmine.Spy;
  };

  let mockToastService: {
    showSuccess: jasmine.Spy;
    showError: jasmine.Spy;
    showWarning: jasmine.Spy;
    showInfo: jasmine.Spy;
  };

  const sampleDetails: SalesInvoiceDetailsDto = {
    id: 10,
    invoiceNumber: 'INV-20261105-0010',
    invoiceDateTimeLocal: '05/11/2026 10:30 ص',
    totalAmount: 1500.00,
    paidAmount: 1000.00,
    remainingAmount: 500.00,
    status: 'Completed',
    paymentStatus: 'PartiallyPaid',
    customerName: 'طارق محمود',
    totalProfit: 500.00,
    hasUndeterminedCost: false,
    items: [
      {
        productId: 1,
        productName: 'Royal Oud Parfum 100ml',
        quantitySold: 2,
        sellingPricePerUnit: 750.00,
        unitPurchaseCost: 500.00,
        lineTotal: 1500.00,
        lineProfit: 500.00,
        quantityReturned: 0,
        netQuantity: 2
      }
    ]
  };

  const sampleReceipt: SimpleSalesReceiptDto = {
    storeName: 'يونس للعطور ومستحضرات التجميل',
    invoiceNumber: 'INV-20261105-0010',
    dateTimeLocal: '05/11/2026 10:30 ص',
    items: [
      {
        productName: 'Royal Oud Parfum 100ml',
        quantity: 2,
        unitSellingPrice: 750.00
      }
    ],
    totalAmount: 1500.00,
    paidAmount: 1000.00,
    remainingAmount: 500.00
  };

  const createTestBed = async (routeParamId: string | null) => {
    mockSalesService = {
      getSalesInvoiceDetails: jasmine.createSpy('getSalesInvoiceDetails').and.returnValue(of(sampleDetails)),
      printSalesReceipt: jasmine.createSpy('printSalesReceipt').and.returnValue(of(sampleReceipt))
    };

    mockToastService = {
      showSuccess: jasmine.createSpy('showSuccess'),
      showError: jasmine.createSpy('showError'),
      showWarning: jasmine.createSpy('showWarning'),
      showInfo: jasmine.createSpy('showInfo')
    };

    await TestBed.configureTestingModule({
      imports: [SalesInvoiceDetailsComponent],
      providers: [
        provideRouter([]),
        { provide: SalesService, useValue: mockSalesService },
        { provide: ToastService, useValue: mockToastService },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (key: string) => (key === 'id' ? routeParamId : null)
              }
            }
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SalesInvoiceDetailsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  describe('Successful Initialization & Frozen Snapshot Display (DEC-09)', () => {
    beforeEach(async () => {
      await createTestBed('10');
    });

    it('should initialize and load invoice details by ID', () => {
      expect(component).toBeTruthy();
      expect(mockSalesService.getSalesInvoiceDetails).toHaveBeenCalledWith(10);
      expect(component.invoice()).toEqual(sampleDetails);
      expect(component.isLoading()).toBeFalse();
      expect(component.errorMessage()).toBeNull();
    });

    it('should display frozen line items and compute financial details', () => {
      const inv = component.invoice();
      expect(inv?.items.length).toBe(1);
      expect(inv?.items[0].productName).toBe('Royal Oud Parfum 100ml');
      expect(inv?.items[0].sellingPricePerUnit).toBe(750.00);
      expect(inv?.items[0].unitPurchaseCost).toBe(500.00);
      expect(inv?.items[0].lineProfit).toBe(500.00);
      expect(inv?.totalAmount).toBe(1500.00);
      expect(inv?.remainingAmount).toBe(500.00);
      expect(inv?.totalProfit).toBe(500.00);

      const text = fixture.nativeElement.textContent;
      expect(text).toContain('+500.00');
    });

    it('should render both desktop table view and mobile cards view for responsive layout', () => {
      const el: HTMLElement = fixture.nativeElement;
      const desktopTable = el.querySelector('[data-testid="invoice-items-table"]');
      const mobileCards = el.querySelector('[data-testid="invoice-items-mobile-cards"]');

      expect(desktopTable).toBeTruthy();
      expect(desktopTable?.classList.contains('hidden')).toBeTrue();
      expect(desktopTable?.classList.contains('md:block')).toBeTrue();

      expect(mobileCards).toBeTruthy();
      expect(mobileCards?.classList.contains('block')).toBeTrue();
      expect(mobileCards?.classList.contains('md:hidden')).toBeTrue();

      // Check content inside mobile card
      expect(mobileCards?.textContent).toContain('Royal Oud Parfum 100ml');
      expect(mobileCards?.textContent).toContain('750.00');
      expect(mobileCards?.textContent).toContain('500.00');
      expect(mobileCards?.textContent).toContain('1,500.00');
      expect(mobileCards?.textContent).toContain('سعر البيع للوحدة');
      expect(mobileCards?.textContent).toContain('تكلفة الشراء للوحدة');
      expect(mobileCards?.textContent).toContain('الكمية المباعة');
      expect(mobileCards?.textContent).toContain('إجمالي البند');
    });

    it('should display creator name when present and fallback to unknown when absent', () => {
      const el: HTMLElement = fixture.nativeElement;
      const recordedByEl = el.querySelector('#invoiceRecordedBy');
      expect(recordedByEl?.textContent?.trim()).toBe('غير معروف');

      component.invoice.set({
        ...sampleDetails,
        recordedByUserName: 'أحمد محمود (كاشير الفرع)'
      });
      fixture.detectChanges();

      const updatedRecordedByEl = el.querySelector('#invoiceRecordedBy');
      expect(updatedRecordedByEl?.textContent?.trim()).toBe('أحمد محمود (كاشير الفرع)');
    });

    it('should reprint thermal receipt and open modal', () => {
      component.reprintReceipt();

      expect(mockSalesService.printSalesReceipt).toHaveBeenCalledWith(10);
      expect(component.activeReceipt()).toEqual(sampleReceipt);
      expect(component.receiptModalOpen()).toBeTrue();
    });

    it('should handle reprint failure gracefully', () => {
      mockSalesService.printSalesReceipt.and.returnValue(throwError(() => new Error('Print error')));
      component.reprintReceipt();

      expect(mockToastService.showError).toHaveBeenCalledWith('فشل في جلب بيانات الإيصال لإعادة الطباعة');
      expect(component.receiptModalOpen()).toBeFalse();
    });

    it('should close receipt modal', () => {
      component.receiptModalOpen.set(true);
      component.activeReceipt.set(sampleReceipt);

      component.closeReceiptModal();

      expect(component.receiptModalOpen()).toBeFalse();
      expect(component.activeReceipt()).toBeNull();
    });
  });

  describe('Invalid ID Handling', () => {
    beforeEach(async () => {
      await createTestBed('invalid-id');
    });

    it('should set error message for non-numeric invoice ID', () => {
      expect(component.errorMessage()).toBe('معرّف الفاتورة غير صحيح');
      expect(component.isLoading()).toBeFalse();
      expect(mockSalesService.getSalesInvoiceDetails).not.toHaveBeenCalled();
    });
  });

  describe('404 Not Found Handling', () => {
    beforeEach(async () => {
      mockSalesService = {
        getSalesInvoiceDetails: jasmine.createSpy('getSalesInvoiceDetails').and.returnValue(
          throwError(() => ({ status: 404 }))
        ),
        printSalesReceipt: jasmine.createSpy('printSalesReceipt').and.returnValue(of(sampleReceipt))
      };

      mockToastService = {
        showSuccess: jasmine.createSpy('showSuccess'),
        showError: jasmine.createSpy('showError'),
        showWarning: jasmine.createSpy('showWarning'),
        showInfo: jasmine.createSpy('showInfo')
      };

      await TestBed.configureTestingModule({
        imports: [SalesInvoiceDetailsComponent],
        providers: [
          provideRouter([]),
          { provide: SalesService, useValue: mockSalesService },
          { provide: ToastService, useValue: mockToastService },
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                paramMap: {
                  get: (key: string) => (key === 'id' ? '999' : null)
                }
              }
            }
          }
        ]
      }).compileComponents();

      fixture = TestBed.createComponent(SalesInvoiceDetailsComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
    });

    it('should display friendly 404 message when invoice does not exist', () => {
      expect(component.errorMessage()).toBe('الفاتورة المطلوبة غير موجودة');
      expect(component.isLoading()).toBeFalse();
    });
  });
});
