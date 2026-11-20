import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { SalesService } from './sales.service';
import {
  SalesInvoicesListResponse,
  SalesInvoiceDetailsDto
} from '../models/sales.models';
import { SimpleSalesReceiptDto } from '../models/pos.models';
import { environment } from '../../../environments/environment';

describe('SalesService', () => {
  let service: SalesService;
  let httpMock: HttpTestingController;

  const mockListResponse: SalesInvoicesListResponse = {
    totalCount: 2,
    periodTotalAmount: 1850.00,
    invoices: [
      {
        id: 1,
        invoiceNumber: 'INV-20261105-0001',
        invoiceDateTimeLocal: '05/11/2026 01:30 م',
        totalAmount: 1250.00,
        paidAmount: 1250.00,
        remainingAmount: 0.00,
        paymentStatus: 'Paid',
        customerName: 'أحمد علي'
      },
      {
        id: 2,
        invoiceNumber: 'INV-20261105-0002',
        invoiceDateTimeLocal: '05/11/2026 02:45 م',
        totalAmount: 600.00,
        paidAmount: 400.00,
        remainingAmount: 200.00,
        paymentStatus: 'PartiallyPaid',
        customerName: null
      }
    ]
  };

  const mockDetailsDto: SalesInvoiceDetailsDto = {
    id: 1,
    invoiceNumber: 'INV-20261105-0001',
    invoiceDateTimeLocal: '05/11/2026 01:30 م',
    totalAmount: 1250.00,
    paidAmount: 1250.00,
    remainingAmount: 0.00,
    status: 'Completed',
    paymentStatus: 'Paid',
    customerName: 'أحمد علي',
    items: [
      {
        productId: 10,
        productName: 'Royal Oud Parfum 100ml',
        quantitySold: 1,
        sellingPricePerUnit: 850.00,
        lineTotal: 850.00
      },
      {
        productId: 12,
        productName: 'Amber Musk EDP 50ml',
        quantitySold: 1,
        sellingPricePerUnit: 400.00,
        lineTotal: 400.00
      }
    ]
  };

  const mockReceipt: SimpleSalesReceiptDto = {
    storeName: 'يونس للعطور ومستحضرات التجميل',
    invoiceNumber: 'INV-20261105-0001',
    dateTimeLocal: '05/11/2026 01:30 م',
    items: [
      {
        productName: 'Royal Oud Parfum 100ml',
        quantity: 1,
        unitSellingPrice: 850.00
      }
    ],
    totalAmount: 850.00,
    paidAmount: 850.00,
    remainingAmount: 0.00
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        SalesService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(SalesService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created with initial empty signals', () => {
    expect(service).toBeTruthy();
    expect(service.invoices().length).toBe(0);
    expect(service.periodTotalAmount()).toBe(0);
    expect(service.totalCount()).toBe(0);
    expect(service.isLoading()).toBeFalse();
    expect(service.error()).toBeNull();
  });

  describe('getSalesInvoices', () => {
    it('should send GET request with query params and update signals', () => {
      service.getSalesInvoices({
        period: 'daily',
        date: '2026-11-05',
        page: 1,
        pageSize: 20
      }).subscribe((res) => {
        expect(res).toEqual(mockListResponse);
      });

      const req = httpMock.expectOne((r) =>
        r.url === `${environment.apiBaseUrl}/sales` &&
        r.params.get('period') === 'daily' &&
        r.params.get('date') === '2026-11-05' &&
        r.params.get('page') === '1' &&
        r.params.get('pageSize') === '20'
      );
      expect(req.request.method).toBe('GET');
      req.flush(mockListResponse);

      expect(service.invoices().length).toBe(2);
      expect(service.periodTotalAmount()).toBe(1850.00);
      expect(service.totalCount()).toBe(2);
      expect(service.isLoading()).toBeFalse();
      expect(service.error()).toBeNull();
    });

    it('should handle custom date range query params', () => {
      service.getSalesInvoices({
        period: 'custom',
        startDate: '2026-11-01',
        endDate: '2026-11-05'
      }).subscribe();

      const req = httpMock.expectOne((r) =>
        r.url === `${environment.apiBaseUrl}/sales` &&
        r.params.get('period') === 'custom' &&
        r.params.get('startDate') === '2026-11-01' &&
        r.params.get('endDate') === '2026-11-05'
      );
      expect(req.request.method).toBe('GET');
      req.flush(mockListResponse);
    });

    it('should include invoiceNumber query param when provided', () => {
      service.getSalesInvoices({
        period: 'monthly',
        year: 2026,
        month: 11,
        invoiceNumber: 'INV-20261105-0001'
      }).subscribe();

      const req = httpMock.expectOne((r) =>
        r.url === `${environment.apiBaseUrl}/sales` &&
        r.params.get('period') === 'monthly' &&
        r.params.get('year') === '2026' &&
        r.params.get('month') === '11' &&
        r.params.get('invoiceNumber') === 'INV-20261105-0001'
      );
      expect(req.request.method).toBe('GET');
      req.flush(mockListResponse);
    });

    it('should set error signal on failure', () => {
      service.getSalesInvoices({ period: 'daily' }).subscribe({
        next: () => fail('Should have failed'),
        error: (err) => {
          expect(err).toBeTruthy();
        }
      });

      const req = httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/sales`);
      req.flush({ detail: 'تاريخ غير صالح' }, { status: 400, statusText: 'Bad Request' });

      expect(service.error()).toBe('تاريخ غير صالح');
      expect(service.isLoading()).toBeFalse();
    });
  });

  describe('getSalesInvoiceDetails', () => {
    it('should fetch single invoice frozen snapshot', () => {
      service.getSalesInvoiceDetails(1).subscribe((details) => {
        expect(details).toEqual(mockDetailsDto);
      });

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/sales/1/details`);
      expect(req.request.method).toBe('GET');
      req.flush(mockDetailsDto);
    });
  });

  describe('printSalesReceipt', () => {
    it('should fetch 9-field thermal receipt payload', () => {
      service.printSalesReceipt(1).subscribe((receipt) => {
        expect(receipt).toEqual(mockReceipt);
      });

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/sales/1/print`);
      expect(req.request.method).toBe('GET');
      req.flush(mockReceipt);
    });
  });
});
