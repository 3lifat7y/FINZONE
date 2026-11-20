import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { OutstandingInvoicesListComponent } from './outstanding-invoices-list.component';
import { SalesCreditService } from '../../core/services/sales-credit.service';
import { HistoricalSalesInvoiceDto } from '../../core/models/sales.models';

describe('OutstandingInvoicesListComponent', () => {
  let component: OutstandingInvoicesListComponent;
  let fixture: ComponentFixture<OutstandingInvoicesListComponent>;

  let mockCreditService: {
    outstandingInvoices: ReturnType<typeof signal<HistoricalSalesInvoiceDto[]>>;
    totalOutstandingAmount: ReturnType<typeof signal<number>>;
    outstandingCount: ReturnType<typeof signal<number>>;
    isLoading: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string | null>>;
    getOutstandingInvoices: jasmine.Spy;
  };

  const sampleCreditInvoices: HistoricalSalesInvoiceDto[] = [
    {
      id: 20,
      invoiceNumber: 'INV-20261102-0020',
      invoiceDateTimeLocal: '02/11/2026 04:30 م',
      totalAmount: 3500.00,
      paidAmount: 2000.00,
      remainingAmount: 1500.00,
      paymentStatus: 'PartiallyPaid',
      customerName: 'طارق محمد'
    },
    {
      id: 21,
      invoiceNumber: 'INV-20261103-0021',
      invoiceDateTimeLocal: '03/11/2026 08:15 م',
      totalAmount: 1200.00,
      paidAmount: 0.00,
      remainingAmount: 1200.00,
      paymentStatus: 'Unpaid',
      customerName: null
    }
  ];

  beforeEach(async () => {
    mockCreditService = {
      outstandingInvoices: signal<HistoricalSalesInvoiceDto[]>(sampleCreditInvoices),
      totalOutstandingAmount: signal<number>(2700.00),
      outstandingCount: signal<number>(2),
      isLoading: signal<boolean>(false),
      error: signal<string | null>(null),
      getOutstandingInvoices: jasmine.createSpy('getOutstandingInvoices').and.returnValue(of(sampleCreditInvoices))
    };

    await TestBed.configureTestingModule({
      imports: [OutstandingInvoicesListComponent],
      providers: [
        provideRouter([]),
        { provide: SalesCreditService, useValue: mockCreditService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(OutstandingInvoicesListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should initialize and load outstanding invoices', () => {
    expect(component).toBeTruthy();
    expect(mockCreditService.getOutstandingInvoices).toHaveBeenCalledWith('', 'all');
    expect(component.outstandingCount()).toBe(2);
    expect(component.totalOutstandingAmount()).toBe(2700.00);
  });

  it('should trigger search query change and reload', () => {
    mockCreditService.getOutstandingInvoices.calls.reset();
    component.onSearchQueryChange('طارق');

    expect(component.searchQuery()).toBe('طارق');
    expect(mockCreditService.getOutstandingInvoices).toHaveBeenCalledWith('طارق', 'all');
  });

  it('should filter by payment status and reload', () => {
    mockCreditService.getOutstandingInvoices.calls.reset();
    component.onStatusFilterChange('PartiallyPaid');

    expect(component.statusFilter()).toBe('PartiallyPaid');
    expect(mockCreditService.getOutstandingInvoices).toHaveBeenCalledWith('', 'PartiallyPaid');
  });

  it('should reload invoices when loadInvoices is called', () => {
    mockCreditService.getOutstandingInvoices.calls.reset();
    component.loadInvoices();

    expect(mockCreditService.getOutstandingInvoices).toHaveBeenCalled();
  });
});
