import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { SalesCreditService } from './sales-credit.service';
import {
  AddPaymentRequest,
  PaymentResultDto
} from '../models/sales-credit.models';
import {
  HistoricalSalesInvoiceDto,
  SalesInvoicesListResponse,
  SalesInvoiceDetailsDto
} from '../models/sales.models';
import { SimpleSalesReceiptDto } from '../models/pos.models';
import { environment } from '../../../environments/environment';

describe('SalesCreditService', () => {
  let service: SalesCreditService;
  let httpMock: HttpTestingController;

  const mockInvoices: HistoricalSalesInvoiceDto[] = [
    {
      id: 1,
      invoiceNumber: 'INV-20261101-0001',
      invoiceDateTimeLocal: '01/11/2026 10:00 ص',
      totalAmount: 1000.00,
      paidAmount: 1000.00,
      remainingAmount: 0.00,
      paymentStatus: 'Paid',
      customerName: 'سعيد حسن'
    },
    {
      id: 2,
      invoiceNumber: 'INV-20261102-0002',
      invoiceDateTimeLocal: '02/11/2026 11:30 ص',
      totalAmount: 2500.00,
      paidAmount: 1500.00,
      remainingAmount: 1000.00,
      paymentStatus: 'PartiallyPaid',
      customerName: 'طارق محمد'
    },
    {
      id: 3,
      invoiceNumber: 'INV-20261103-0003',
      invoiceDateTimeLocal: '03/11/2026 01:15 م',
      totalAmount: 800.00,
      paidAmount: 0.00,
      remainingAmount: 800.00,
      paymentStatus: 'Unpaid',
      customerName: null
    }
  ];

  const mockListResponse: SalesInvoicesListResponse = {
    totalCount: 3,
    periodTotalAmount: 4300.00,
    invoices: mockInvoices
  };

  const mockPaymentResult: PaymentResultDto = {
    paymentId: 44,
    invoiceId: 2,
    amount: 500.00,
    paymentMethod: 'Cash',
    paidAmount: 2000.00,
    remainingAmount: 500.00,
    paymentStatus: 'PartiallyPaid'
  };

  const mockReceipt: SimpleSalesReceiptDto = {
    storeName: 'يونس للعطور ومستحضرات التجميل',
    invoiceNumber: 'INV-20261102-0002',
    dateTimeLocal: '02/11/2026 11:30 ص',
    items: [],
    totalAmount: 2500.00,
    paidAmount: 2000.00,
    remainingAmount: 500.00
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        SalesCreditService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(SalesCreditService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created with initial zero signals', () => {
    expect(service).toBeTruthy();
    expect(service.outstandingInvoices().length).toBe(0);
    expect(service.totalOutstandingAmount()).toBe(0);
    expect(service.outstandingCount()).toBe(0);
    expect(service.isLoading()).toBeFalse();
  });

  describe('getOutstandingInvoices', () => {
    it('should filter out fully paid invoices and calculate outstanding total', () => {
      service.getOutstandingInvoices().subscribe((results) => {
        expect(results.length).toBe(2); // Only invoices 2 and 3 have remainingAmount > 0
        expect(results[0].id).toBe(2);
        expect(results[1].id).toBe(3);
      });

      const req = httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/sales`);
      expect(req.request.method).toBe('GET');
      req.flush(mockListResponse);

      expect(service.outstandingInvoices().length).toBe(2);
      expect(service.outstandingCount()).toBe(2);
      expect(service.totalOutstandingAmount()).toBe(1800.00); // 1000 + 800
      expect(service.isLoading()).toBeFalse();
    });

    it('should filter by search query on invoice number or customer name', () => {
      service.getOutstandingInvoices('طارق').subscribe((results) => {
        expect(results.length).toBe(1);
        expect(results[0].customerName).toBe('طارق محمد');
      });

      const req = httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/sales`);
      req.flush(mockListResponse);

      expect(service.outstandingCount()).toBe(1);
      expect(service.totalOutstandingAmount()).toBe(1000.00);
    });

    it('should filter by paymentStatus', () => {
      service.getOutstandingInvoices('', 'Unpaid').subscribe((results) => {
        expect(results.length).toBe(1);
        expect(results[0].paymentStatus).toBe('Unpaid');
      });

      const req = httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/sales`);
      req.flush(mockListResponse);

      expect(service.outstandingCount()).toBe(1);
      expect(service.totalOutstandingAmount()).toBe(800.00);
    });
  });

  describe('addPayment', () => {
    it('should POST payment to /pos/invoices/{id}/payments and return result', () => {
      const payload: AddPaymentRequest = { amount: 500.00, paymentMethod: 'Cash' };

      service.addPayment(2, payload).subscribe((result) => {
        expect(result).toEqual(mockPaymentResult);
      });

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/pos/invoices/2/payments`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(payload);
      req.flush(mockPaymentResult);

      expect(service.isSubmittingPayment()).toBeFalse();
    });
  });

  describe('getSimpleReceipt', () => {
    it('should fetch 9-field thermal receipt for the invoice', () => {
      service.getSimpleReceipt(2).subscribe((receipt) => {
        expect(receipt).toEqual(mockReceipt);
      });

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/pos/invoices/2/receipt`);
      expect(req.request.method).toBe('GET');
      req.flush(mockReceipt);
    });
  });
});
