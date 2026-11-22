import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { SalesHistoryListComponent } from './sales-history-list.component';
import { SalesService } from '../../core/services/sales.service';
import { ToastService } from '../../core/services/toast.service';
import {
  HistoricalSalesInvoiceDto,
  SalesInvoicesListResponse,
  SalesReportDto
} from '../../core/models/sales.models';
import { SimpleSalesReceiptDto } from '../../core/models/pos.models';

describe('SalesHistoryListComponent', () => {
  let component: SalesHistoryListComponent;
  let fixture: ComponentFixture<SalesHistoryListComponent>;

  let mockSalesService: {
    invoices: ReturnType<typeof signal<HistoricalSalesInvoiceDto[]>>;
    periodTotalAmount: ReturnType<typeof signal<number>>;
    periodTotalProfit: ReturnType<typeof signal<number>>;
    totalCount: ReturnType<typeof signal<number>>;
    invoicesWithMissingCostCount: ReturnType<typeof signal<number>>;
    hasAnyUndeterminedCost: ReturnType<typeof signal<boolean>>;
    isLoading: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string | null>>;
    getSalesInvoices: jasmine.Spy;
    printSalesReceipt: jasmine.Spy;
    getSalesReport: jasmine.Spy;
  };

  let mockToastService: {
    showSuccess: jasmine.Spy;
    showError: jasmine.Spy;
    showWarning: jasmine.Spy;
    showInfo: jasmine.Spy;
  };

  const sampleInvoices: HistoricalSalesInvoiceDto[] = [
    {
      id: 10,
      invoiceNumber: 'INV-20261105-0010',
      invoiceDateTimeLocal: '05/11/2026 10:30 ص',
      totalAmount: 1500.00,
      paidAmount: 1500.00,
      remainingAmount: 0.00,
      paymentStatus: 'Paid',
      customerName: 'طارق محمود',
      profit: 500.00,
      hasUndeterminedCost: false
    },
    {
      id: 11,
      invoiceNumber: 'INV-20261105-0011',
      invoiceDateTimeLocal: '05/11/2026 11:15 ص',
      totalAmount: 900.00,
      paidAmount: 500.00,
      remainingAmount: 400.00,
      paymentStatus: 'PartiallyPaid',
      customerName: null,
      profit: -150.00,
      hasUndeterminedCost: false
    }
  ];

  const sampleListResponse: SalesInvoicesListResponse = {
    totalCount: 2,
    periodTotalAmount: 2400.00,
    periodTotalProfit: 350.00,
    invoicesWithMissingCostCount: 0,
    hasAnyUndeterminedCost: false,
    invoices: sampleInvoices
  };

  const sampleReceipt: SimpleSalesReceiptDto = {
    storeName: 'متجر تجريبي',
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
    paidAmount: 1500.00,
    remainingAmount: 0.00
  };

  const sampleReport: SalesReportDto = {
    period: 'daily',
    periodLabel: 'اليومي: 2026-11-05',
    startDateCairo: '05/11/2026',
    endDateCairo: '05/11/2026',
    generatedAtCairo: '05/11/2026 12:00:00 م',
    totalInvoicesCount: 2,
    totalItemsCount: 2,
    totalUnitsSold: 2,
    totalSalesAmount: 2400.00,
    totalCollectedAmount: 2000.00,
    totalOutstandingAmount: 400.00,
    totalProfit: 800.00,
    invoicesWithMissingCostCount: 0,
    hasAnyUndeterminedCost: false,
    profitStatusMessage: 'جميع الفواتير تحتوي على تكلفة شراء تاريخية موثقة.',
    invoices: [
      {
        id: 10,
        invoiceNumber: 'INV-20261105-0010',
        invoiceDateTimeLocal: '05/11/2026 10:30 ص',
        customerName: 'طارق محمود',
        itemsCount: 1,
        totalQuantitySold: 2,
        totalQuantityReturned: 0,
        netQuantitySold: 2,
        invoiceTotal: 1500.00,
        paidAmount: 1500.00,
        remainingAmount: 0.00,
        paymentStatus: 'Paid',
        profit: 500.00,
        hasUndeterminedCost: false,
        hasReturns: false,
        totalRefundAmount: 0,
        items: [
          {
            productId: 1,
            productName: 'Royal Oud Parfum 100ml',
            quantitySold: 2,
            quantityReturned: 0,
            netQuantity: 2,
            sellingPricePerUnit: 750.00,
            unitPurchaseCost: 500.00,
            lineTotal: 1500.00,
            lineProfit: 500.00,
            hasUndeterminedCost: false
          }
        ]
      }
    ]
  };

  beforeEach(async () => {
    mockSalesService = {
      invoices: signal<HistoricalSalesInvoiceDto[]>(sampleInvoices),
      periodTotalAmount: signal<number>(2400.00),
      periodTotalProfit: signal<number>(350.00),
      totalCount: signal<number>(2),
      invoicesWithMissingCostCount: signal<number>(0),
      hasAnyUndeterminedCost: signal<boolean>(false),
      isLoading: signal<boolean>(false),
      error: signal<string | null>(null),
      getSalesInvoices: jasmine.createSpy('getSalesInvoices').and.returnValue(of(sampleListResponse)),
      printSalesReceipt: jasmine.createSpy('printSalesReceipt').and.returnValue(of(sampleReceipt)),
      getSalesReport: jasmine.createSpy('getSalesReport').and.returnValue(of(sampleReport))
    };

    mockToastService = {
      showSuccess: jasmine.createSpy('showSuccess'),
      showError: jasmine.createSpy('showError'),
      showWarning: jasmine.createSpy('showWarning'),
      showInfo: jasmine.createSpy('showInfo')
    };

    await TestBed.configureTestingModule({
      imports: [SalesHistoryListComponent],
      providers: [
        provideRouter([]),
        { provide: SalesService, useValue: mockSalesService },
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SalesHistoryListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should initialize and load daily invoices by default', () => {
    expect(component).toBeTruthy();
    expect(mockSalesService.getSalesInvoices).toHaveBeenCalled();
    expect(component.activePeriod()).toBe('daily');
    expect(component.totalCount()).toBe(2);
    expect(component.periodTotalAmount()).toBe(2400.00);
    expect(component.averageInvoiceAmount()).toBe(1200.00); // 2400 / 2
  });

  describe('Period Filter Tab Transitions', () => {
    it('should switch to weekly filter and reload invoices', () => {
      mockSalesService.getSalesInvoices.calls.reset();
      component.selectPeriod('weekly');

      expect(component.activePeriod()).toBe('weekly');
      expect(component.currentPage()).toBe(1);
      expect(mockSalesService.getSalesInvoices).toHaveBeenCalledWith(
        jasmine.objectContaining({ period: 'weekly' })
      );
    });

    it('should switch to monthly filter and reload invoices', () => {
      mockSalesService.getSalesInvoices.calls.reset();
      component.selectPeriod('monthly');

      expect(component.activePeriod()).toBe('monthly');
      expect(component.currentPage()).toBe(1);
      expect(mockSalesService.getSalesInvoices).toHaveBeenCalledWith(
        jasmine.objectContaining({ period: 'monthly' })
      );
    });

    it('should switch to custom filter', () => {
      mockSalesService.getSalesInvoices.calls.reset();
      component.selectPeriod('custom');

      expect(component.activePeriod()).toBe('custom');
      expect(component.currentPage()).toBe(1);
      expect(mockSalesService.getSalesInvoices).toHaveBeenCalledWith(
        jasmine.objectContaining({ period: 'custom' })
      );
    });
  });

  describe('Custom Range Validation', () => {
    it('should show error and prevent load when startDate > endDate', () => {
      component.customStartDate.set('2026-11-10');
      component.customEndDate.set('2026-11-05');

      mockSalesService.getSalesInvoices.calls.reset();
      component.applyCustomFilter();

      expect(component.dateRangeError()).toBe('تاريخ البداية يجب أن يكون قبل أو يساوي تاريخ النهاية');
      expect(mockSalesService.getSalesInvoices).not.toHaveBeenCalled();
    });

    it('should reload when custom dates are valid', () => {
      component.customStartDate.set('2026-11-01');
      component.customEndDate.set('2026-11-05');

      mockSalesService.getSalesInvoices.calls.reset();
      component.applyCustomFilter();

      expect(component.dateRangeError()).toBeNull();
      expect(mockSalesService.getSalesInvoices).toHaveBeenCalledWith(
        jasmine.objectContaining({
          period: 'custom',
          startDate: '2026-11-01',
          endDate: '2026-11-05'
        })
      );
    });
  });

  describe('Pagination', () => {
    it('should calculate totalPages correctly', () => {
      mockSalesService.totalCount.set(45);
      component.pageSize.set(20);

      expect(component.totalPages()).toBe(3); // ceil(45/20) = 3
    });

    it('should navigate to page within bounds', () => {
      mockSalesService.totalCount.set(45);
      component.pageSize.set(20);

      mockSalesService.getSalesInvoices.calls.reset();
      component.goToPage(2);

      expect(component.currentPage()).toBe(2);
      expect(mockSalesService.getSalesInvoices).toHaveBeenCalledWith(
        jasmine.objectContaining({ page: 2 })
      );
    });

    it('should reset page when page size changes', () => {
      component.currentPage.set(3);
      component.onPageSizeChange(50);

      expect(component.pageSize()).toBe(50);
      expect(component.currentPage()).toBe(1);
    });
  });

  describe('Thermal Receipt Reprinting (DEC-07)', () => {
    it('should fetch receipt and open modal when reprintReceipt is called', () => {
      component.reprintReceipt(10);

      expect(mockSalesService.printSalesReceipt).toHaveBeenCalledWith(10);
      expect(component.activeReceipt()).toEqual(sampleReceipt);
      expect(component.receiptModalOpen()).toBeTrue();
    });

    it('should show error toast if receipt reprint fails', () => {
      mockSalesService.printSalesReceipt.and.returnValue(throwError(() => new Error('Error')));
      component.reprintReceipt(10);

      expect(mockToastService.showError).toHaveBeenCalledWith('فشل في جلب بيانات الإيصال لإعادة الطباعة');
      expect(component.receiptModalOpen()).toBeFalse();
    });

    it('should close receipt modal and clear active receipt', () => {
      component.receiptModalOpen.set(true);
      component.activeReceipt.set(sampleReceipt);

      component.closeReceiptModal();

      expect(component.receiptModalOpen()).toBeFalse();
      expect(component.activeReceipt()).toBeNull();
    });
  });

  describe('Printable Sales & Profit Report (DEC-08)', () => {
    it('should open sales report modal and request report for current daily filter', () => {
      component.openSalesReportModal();

      expect(component.reportModalOpen()).toBeTrue();
      expect(mockSalesService.getSalesReport).toHaveBeenCalledWith(
        jasmine.objectContaining({
          period: 'daily',
          date: component.dailyDate()
        })
      );
      expect(component.salesReport()).toEqual(sampleReport);
      expect(component.isReportLoading()).toBeFalse();
    });

    it('should handle error when loading sales report fails', () => {
      mockSalesService.getSalesReport.and.returnValue(throwError(() => new Error('Server Error')));

      component.openSalesReportModal();

      expect(component.reportModalOpen()).toBeTrue();
      expect(component.isReportLoading()).toBeFalse();
      expect(mockToastService.showError).toHaveBeenCalledWith('فشل في جلب تقرير سجل المبيعات والأرباح');
    });

    it('should close sales report modal', () => {
      component.reportModalOpen.set(true);
      component.closeSalesReportModal();
      expect(component.reportModalOpen()).toBeFalse();
    });

    it('should reload report when period changes and report modal is open', () => {
      component.reportModalOpen.set(true);
      mockSalesService.getSalesReport.calls.reset();

      component.selectPeriod('monthly');

      expect(mockSalesService.getSalesReport).toHaveBeenCalledWith(
        jasmine.objectContaining({
          period: 'monthly',
          year: component.monthlyYear(),
          month: component.monthlyMonth()
        })
      );
    });

    it('should render the "طباعة سجل المبيعات" button in the DOM', () => {
      const printBtn = fixture.nativeElement.querySelector('#print-sales-history-report-btn');
      expect(printBtn).toBeTruthy();
      expect(printBtn.textContent).toContain('طباعة سجل المبيعات');
    });
  });

  describe('Invoice Number Search & One-Click Copy', () => {
    it('should include invoiceNumber in filter params when search query is set', () => {
      component.searchInvoiceQuery.set('INV-20261105-0010');
      component.loadInvoices();

      expect(mockSalesService.getSalesInvoices).toHaveBeenCalledWith(
        jasmine.objectContaining({
          period: 'daily',
          invoiceNumber: 'INV-20261105-0010'
        })
      );
    });

    it('should debounce search input changes before calling loadInvoices', (done) => {
      mockSalesService.getSalesInvoices.calls.reset();
      component.onInvoiceSearchChange('0011');

      expect(component.searchInvoiceQuery()).toBe('0011');
      // Immediately after change, debounce has not fired yet
      expect(mockSalesService.getSalesInvoices).not.toHaveBeenCalled();

      // After debounce time (350ms), loadInvoices should be called with reset page
      setTimeout(() => {
        expect(component.currentPage()).toBe(1);
        expect(mockSalesService.getSalesInvoices).toHaveBeenCalledWith(
          jasmine.objectContaining({
            invoiceNumber: '0011'
          })
        );
        done();
      }, 400);
    });

    it('should clear invoice search and reset to page 1', () => {
      component.searchInvoiceQuery.set('INV');
      component.currentPage.set(3);
      mockSalesService.getSalesInvoices.calls.reset();

      component.clearInvoiceSearch();

      expect(component.searchInvoiceQuery()).toBe('');
      expect(component.currentPage()).toBe(1);
      expect(mockSalesService.getSalesInvoices).toHaveBeenCalledWith(
        jasmine.objectContaining({
          page: 1
        })
      );
    });

    it('should render copy button in table for each invoice', () => {
      fixture.detectChanges();
      const tableCopyButtons = fixture.nativeElement.querySelectorAll('table app-copy-invoice-button');
      expect(tableCopyButtons.length).toBe(2);
    });

    it('should render search clear button when searchInvoiceQuery has value', () => {
      component.searchInvoiceQuery.set('INV-001');
      fixture.detectChanges();

      const clearBtn = fixture.nativeElement.querySelector('#clearInvoiceSearchBtn');
      expect(clearBtn).toBeTruthy();

      clearBtn.click();
      expect(component.searchInvoiceQuery()).toBe('');
    });
  });

  describe('Profit and Loss Calculations & Total Profit Summary Card', () => {
    it('should display the Total Profit summary card with correct positive profit formatting', () => {
      mockSalesService.periodTotalProfit.set(350.00);
      mockSalesService.invoicesWithMissingCostCount.set(0);
      fixture.detectChanges();

      const profitCardEl = fixture.nativeElement.querySelector('#periodTotalProfitAmount') as HTMLElement;
      expect(profitCardEl).toBeTruthy();
      expect(profitCardEl.textContent).toContain('+350.00');
      expect(profitCardEl.classList.contains('text-emerald-700')).toBeTrue();
    });

    it('should display negative profit (net loss) with error color and negative sign', () => {
      mockSalesService.periodTotalProfit.set(-150.00);
      fixture.detectChanges();

      const profitCardEl = fixture.nativeElement.querySelector('#periodTotalProfitAmount') as HTMLElement;
      expect(profitCardEl).toBeTruthy();
      expect(profitCardEl.textContent).toContain('-150.00');
      expect(profitCardEl.classList.contains('text-red-700')).toBeTrue();
    });

    it('should show notice when there are historical invoices with undetermined cost', () => {
      mockSalesService.invoicesWithMissingCostCount.set(3);
      fixture.detectChanges();

      const card = fixture.nativeElement;
      expect(card.textContent).toContain('مستبعد 3 فاتورة لغياب التكلفة');
    });

    it('should not display Paid Amount, Remaining Amount, or Profit in the main desktop table to prioritize invoice actions', () => {
      fixture.detectChanges();

      const headers = Array.from(fixture.nativeElement.querySelectorAll('table th')) as HTMLElement[];
      const remainingHeader = headers.find(th => th.textContent?.includes('المتبقي'));
      const paidHeader = headers.find(th => th.textContent?.includes('المدفوع'));
      const profitHeader = headers.find(th => th.textContent?.includes('ربح الفاتورة'));
      expect(remainingHeader).toBeFalsy();
      expect(paidHeader).toBeFalsy();
      expect(profitHeader).toBeFalsy();

      const actionHeader = headers.find(th => th.textContent?.includes('الإجراءات'));
      expect(actionHeader).toBeTruthy();
    });

    it('should display prominent View Invoice and Print Receipt action buttons for every row', () => {
      fixture.detectChanges();

      const rows = fixture.nativeElement.querySelectorAll('table tbody tr');
      expect(rows.length).toBe(2);

      const firstRow = rows[0];
      const viewBtn = firstRow.querySelector('a[title="عرض تفاصيل الفاتورة"]');
      const printBtn = firstRow.querySelector('button[title*="طباعة"]');

      expect(viewBtn).toBeTruthy();
      expect(viewBtn.textContent).toContain('عرض');
      expect(viewBtn.getAttribute('href')).toContain('/sales/10');

      expect(printBtn).toBeTruthy();
      expect(printBtn.textContent).toContain('طباعة');
    });

    it('should call reprintReceipt when Print Receipt button is clicked in desktop table', () => {
      fixture.detectChanges();

      const printBtn = fixture.nativeElement.querySelector('table tbody tr button[title*="طباعة"]');
      expect(printBtn).toBeTruthy();

      spyOn(component, 'reprintReceipt').and.callThrough();
      printBtn.click();

      expect(component.reprintReceipt).toHaveBeenCalledWith(10);
      expect(mockSalesService.printSalesReceipt).toHaveBeenCalledWith(10);
    });

    it('should render invoice profit in the responsive mobile card view', () => {
      fixture.detectChanges();

      const mobileCards = fixture.nativeElement.querySelectorAll('.block.md\\:hidden .p-4.rounded-xl');
      expect(mobileCards.length).toBe(2);
      expect(mobileCards[0].textContent).toContain('ربح الفاتورة');
      expect(mobileCards[0].textContent).toContain('+500.00');
      expect(mobileCards[1].textContent).toContain('-150.00');
    });
  });
});
