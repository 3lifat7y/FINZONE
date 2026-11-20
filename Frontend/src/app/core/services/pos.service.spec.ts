import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PosService } from './pos.service';
import { environment } from '../../../environments/environment';
import {
  SalesInvoiceDraftDto,
  SalesInvoiceDraftSummaryDto,
  CompleteSaleResultDto,
  SimpleSalesReceiptDto,
  BarcodeLookupDto,
  CustomerLookupDto
} from '../models/pos.models';

describe('PosService', () => {
  let service: PosService;
  let httpMock: HttpTestingController;
  const endpoint = `${environment.apiBaseUrl}/pos`;
  const barcodesEndpoint = `${environment.apiBaseUrl}/barcodes`;
  const customersEndpoint = `${environment.apiBaseUrl}/customers`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        PosService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(PosService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created with initial state', () => {
    expect(service).toBeTruthy();
    expect(service.activeDrafts()).toEqual([]);
    expect(service.activeDraftsCount()).toBe(0);
    expect(service.isLoading()).toBeFalse();
  });

  it('should create sales draft (DEC-04) and trigger background drafts refresh', () => {
    const mockDraft: SalesInvoiceDraftDto = {
      id: 104,
      invoiceNumber: 'INV-20261106-001',
      customerId: null,
      customerName: null,
      totalAmount: 1200,
      items: [
        {
          productId: 1,
          productName: 'عطر رويال عود',
          quantitySold: 2,
          sellingPricePerUnit: 600,
          lineTotal: 1200
        }
      ],
      createdAtUtc: '2026-11-06T00:00:00Z'
    };

    service.createDraft({ items: [{ productId: 1, quantitySold: 2 }] }).subscribe((res) => {
      expect(res).toEqual(mockDraft);
    });

    const createReq = httpMock.expectOne(`${endpoint}/drafts`);
    expect(createReq.request.method).toBe('POST');
    createReq.flush(mockDraft);

    // Background refresh
    const refreshReq = httpMock.expectOne(`${endpoint}/drafts`);
    expect(refreshReq.request.method).toBe('GET');
    refreshReq.flush([]);
  });

  it('should fetch active drafts and update count signal', () => {
    const mockDrafts: SalesInvoiceDraftSummaryDto[] = [
      {
        id: 104,
        invoiceNumber: 'INV-20261106-001',
        customerId: null,
        customerName: null,
        totalAmount: 1200,
        totalItems: 1,
        createdAtUtc: '2026-11-06T00:00:00Z'
      }
    ];

    service.getActiveDrafts().subscribe((res) => {
      expect(res).toEqual(mockDrafts);
      expect(service.activeDrafts()).toEqual(mockDrafts);
      expect(service.activeDraftsCount()).toBe(1);
    });

    const req = httpMock.expectOne(`${endpoint}/drafts`);
    expect(req.request.method).toBe('GET');
    req.flush(mockDrafts);
  });

  it('should complete sale with multi-tender payments and trigger refresh', () => {
    const completeResult: CompleteSaleResultDto = {
      id: 104,
      invoiceNumber: 'INV-20261106-001',
      totalAmount: 1200,
      paidAmount: 1200,
      remainingAmount: 0,
      status: 'Completed',
      paymentStatus: 'Paid',
      completedAtUtc: '2026-11-06T00:10:00Z'
    };

    service.completeSale(104, {
      payments: [
        { amount: 1000, paymentMethod: 'Cash' },
        { amount: 200, paymentMethod: 'ElectronicWallet' }
      ]
    }).subscribe((res) => {
      expect(res).toEqual(completeResult);
    });

    const completeReq = httpMock.expectOne(`${endpoint}/drafts/104/complete`);
    expect(completeReq.request.method).toBe('POST');
    completeReq.flush(completeResult);

    // Background refresh
    const refreshReq = httpMock.expectOne(`${endpoint}/drafts`);
    expect(refreshReq.request.method).toBe('GET');
    refreshReq.flush([]);
  });

  it('should fetch strictly 9-field simple thermal receipt (DEC-07)', () => {
    const mockReceipt: SimpleSalesReceiptDto = {
      storeName: 'يونس للعطور ومستحضرات التجميل',
      invoiceNumber: 'INV-20261106-001',
      dateTimeLocal: '06/11/2026 00:10',
      items: [
        { productName: 'عطر رويال عود', quantity: 2, unitSellingPrice: 600 }
      ],
      totalAmount: 1200,
      paidAmount: 1200,
      remainingAmount: 0
    };

    service.getSimpleReceipt(104).subscribe((res) => {
      expect(res).toEqual(mockReceipt);
      expect(res.storeName).toBe('يونس للعطور ومستحضرات التجميل');
    });

    const req = httpMock.expectOne(`${endpoint}/invoices/104/receipt`);
    expect(req.request.method).toBe('GET');
    req.flush(mockReceipt);
  });

  it('should lookup product by barcode number', () => {
    const mockLookup: BarcodeLookupDto = {
      productId: 1,
      productName: 'عطر رويال عود',
      categoryId: 2,
      categoryName: 'عطور شرقية',
      supplierId: 5,
      supplierName: 'شركة الأمل',
      sellingPrice: 850,
      defaultPurchasePrice: 500,
      barcodeNumber: '100001'
    };

    service.lookupBarcode('100001').subscribe((res) => {
      expect(res).toEqual(mockLookup);
    });

    const req = httpMock.expectOne(`${barcodesEndpoint}/lookup/100001`);
    expect(req.request.method).toBe('GET');
    req.flush(mockLookup);
  });

  it('should lookup customers with query string', () => {
    const mockCustomers: CustomerLookupDto[] = [
      { id: 12, name: 'أحمد محمود', phoneNumber: '01012345678', outstandingBalance: 0 }
    ];

    service.lookupCustomers('أحمد').subscribe((res) => {
      expect(res).toEqual(mockCustomers);
    });

    const req = httpMock.expectOne(`${customersEndpoint}/lookup?query=%D8%A3%D8%AD%D9%85%D8%AF`);
    expect(req.request.method).toBe('GET');
    req.flush(mockCustomers);
  });
});
