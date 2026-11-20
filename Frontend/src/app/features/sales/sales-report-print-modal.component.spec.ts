import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { SalesReportPrintModalComponent } from './sales-report-print-modal.component';
import { SalesReportDto } from '../../core/models/sales.models';

describe('SalesReportPrintModalComponent', () => {
  let component: SalesReportPrintModalComponent;
  let fixture: ComponentFixture<SalesReportPrintModalComponent>;

  const mockReport: SalesReportDto = {
    period: 'daily',
    periodLabel: 'اليومي: 2026-11-06',
    startDateCairo: '06/11/2026',
    endDateCairo: '06/11/2026',
    generatedAtCairo: '06/11/2026 02:30:00 م',
    totalInvoicesCount: 2,
    totalItemsCount: 3,
    totalUnitsSold: 3,
    totalSalesAmount: 2500.00,
    totalCollectedAmount: 2000.00,
    totalOutstandingAmount: 500.00,
    totalProfit: 850.00,
    invoicesWithMissingCostCount: 1,
    hasAnyUndeterminedCost: true,
    profitStatusMessage: 'تنبيه الشفافية المحاسبية: يوجد 1 فاتورة تفتقر لسعر التكلفة التاريخي.',
    invoices: [
      {
        id: 101,
        invoiceNumber: 'INV-20261106-0001',
        invoiceDateTimeLocal: '06/11/2026 10:00 ص',
        customerName: 'أحمد علي',
        itemsCount: 1,
        totalQuantitySold: 2,
        totalQuantityReturned: 0,
        netQuantitySold: 2,
        invoiceTotal: 1500.00,
        paidAmount: 1500.00,
        remainingAmount: 0.00,
        paymentStatus: 'Paid',
        profit: 600.00,
        hasUndeterminedCost: false,
        hasReturns: false,
        totalRefundAmount: 0,
        items: [
          {
            productId: 1,
            productName: 'Sauvage Dior Parfum 100ml',
            quantitySold: 2,
            quantityReturned: 0,
            netQuantity: 2,
            sellingPricePerUnit: 750.00,
            unitPurchaseCost: 450.00,
            lineTotal: 1500.00,
            lineProfit: 600.00,
            hasUndeterminedCost: false
          }
        ]
      },
      {
        id: 102,
        invoiceNumber: 'INV-20261106-0002',
        invoiceDateTimeLocal: '06/11/2026 11:30 ص',
        customerName: null,
        itemsCount: 1,
        totalQuantitySold: 1,
        totalQuantityReturned: 0,
        netQuantitySold: 1,
        invoiceTotal: 1000.00,
        paidAmount: 500.00,
        remainingAmount: 500.00,
        paymentStatus: 'PartiallyPaid',
        profit: null,
        hasUndeterminedCost: true,
        hasReturns: false,
        totalRefundAmount: 0,
        items: [
          {
            productId: 2,
            productName: 'Legacy Amber Perfume',
            quantitySold: 1,
            quantityReturned: 0,
            netQuantity: 1,
            sellingPricePerUnit: 1000.00,
            unitPurchaseCost: null,
            lineTotal: 1000.00,
            lineProfit: null,
            hasUndeterminedCost: true
          }
        ]
      }
    ]
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SalesReportPrintModalComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(SalesReportPrintModalComponent);
    component = fixture.componentInstance;
  });

  it('should create component', () => {
    expect(component).toBeTruthy();
  });

  it('should render empty state when no report or zero invoices', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('report', null);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('لا توجد فواتير مبيعات مكتملة في الفترة المحددة');
  });

  it('should display store branding and 4 financial cards when report is present', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('report', mockReport);
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('يونس للعطور ومستحضرات التجميل');
    expect(element.textContent).toContain('تقرير سجل المبيعات والأرباح');
    expect(element.textContent).toContain('2,500.00'); // Total sales
    expect(element.textContent).toContain('2,000.00'); // Total collected
    expect(element.textContent).toContain('500.00'); // Total remaining
    expect(element.textContent).toContain('850.00'); // Total profit
  });

  it('should flag invoices with undetermined cost snapshot with asterisk and warning banner', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('report', mockReport);
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('غير محدد*');
    expect(element.textContent).toContain('تنبيه الشفافية المحاسبية');
  });

  it('should trigger print layout and add printing class during printReport', fakeAsync(() => {
    spyOn(window, 'print');
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('report', mockReport);
    fixture.detectChanges();

    component.printReport();
    expect(document.body.classList.contains('printing-sales-history-report')).toBeTrue();
    expect(window.print).toHaveBeenCalled();

    window.dispatchEvent(new Event('afterprint'));
    tick();
    expect(document.body.classList.contains('printing-sales-history-report')).toBeFalse();
  }));

  it('should emit closed output when onClose is called', () => {
    let closedFired = false;
    component.closed.subscribe(() => (closedFired = true));

    component.onClose();
    expect(closedFired).toBeTrue();
  });
});
