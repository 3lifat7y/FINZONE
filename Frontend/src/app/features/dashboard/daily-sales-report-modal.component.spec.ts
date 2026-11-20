import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DailySalesReportModalComponent } from './daily-sales-report-modal.component';
import { DailySalesSummaryDto, TodaySalesInvoiceSummaryDto } from '../../core/models/dashboard.models';

describe('DailySalesReportModalComponent', () => {
  let component: DailySalesReportModalComponent;
  let fixture: ComponentFixture<DailySalesReportModalComponent>;

  const mockSummary: DailySalesSummaryDto = {
    dateLocal: '2026-11-06',
    totalSalesAmount: 24850.0,
    totalPaidAmount: 23850.0,
    totalRemainingAmount: 1000.0,
    totalInvoicesCount: 42,
    cashPaymentsTotal: 18200.0,
    electronicWalletPaymentsTotal: 5650.0
  };

  const mockInvoices: TodaySalesInvoiceSummaryDto[] = [
    {
      id: 1,
      invoiceNumber: 'INV-20261106-0001',
      invoiceDateUtc: '2026-11-06T08:00:00Z',
      dateTimeLocal: '2026-11-06 10:00:00',
      totalAmount: 1500,
      paidAmount: 1500,
      remainingAmount: 0,
      status: 'Completed',
      paymentStatus: 'Paid',
      cashierName: 'Admin',
      customerName: 'أحمد محمود'
    }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DailySalesReportModalComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(DailySalesReportModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('summary', mockSummary);
    fixture.componentRef.setInput('invoices', mockInvoices);
    fixture.detectChanges();
  });

  it('should create and display daily sales report preview', () => {
    expect(component).toBeTruthy();
    expect(component.summary()).toEqual(mockSummary);
    expect(component.invoices().length).toBe(1);
  });

  it('should trigger print on printDailyReport click', () => {
    spyOn(window, 'print');
    component.printDailyReport();
    expect(window.print).toHaveBeenCalled();
  });

  it('should emit closed event on onClose', () => {
    spyOn(component.closed, 'emit');
    component.onClose();
    expect(component.closed.emit).toHaveBeenCalled();
  });
});
