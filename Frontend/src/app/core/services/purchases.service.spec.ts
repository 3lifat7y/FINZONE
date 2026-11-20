import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PurchasesService } from './purchases.service';
import { environment } from '../../../environments/environment';
import {
  PurchaseInvoiceDto,
  PurchaseInvoiceSummaryDto,
  CreatePurchaseInvoiceRequest,
  UpdatePurchaseInvoiceRequest,
  CancelPurchaseInvoiceRequest
} from '../models/purchase.models';

describe('PurchasesService', () => {
  let service: PurchasesService;
  let httpMock: HttpTestingController;
  const endpoint = `${environment.apiBaseUrl}/purchases`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        PurchasesService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(PurchasesService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created with initial empty signals', () => {
    expect(service).toBeTruthy();
    expect(service.purchases()).toEqual([]);
    expect(service.isLoading()).toBeFalse();
    expect(service.error()).toBeNull();
  });

  it('should fetch purchases with filters and update signal', () => {
    const mockSummaries: PurchaseInvoiceSummaryDto[] = [
      {
        id: 1,
        invoiceNumber: 'PI-2026-0001',
        supplierId: 2,
        supplierName: 'شركة الأمل',
        invoiceDate: '2026-11-05T00:00:00Z',
        totalAmount: 5000,
        status: 'Draft',
        totalItemsCount: 5,
        createdAtUtc: '2026-11-05T10:00:00Z'
      }
    ];

    service.getPurchases({ supplierId: 2, invoiceNumber: 'PI-2026', status: 'Draft' }).subscribe((res) => {
      expect(res).toEqual(mockSummaries);
      expect(service.purchases()).toEqual(mockSummaries);
    });

    const req = httpMock.expectOne((r) =>
      r.url === endpoint &&
      r.params.get('supplierId') === '2' &&
      r.params.get('invoiceNumber') === 'PI-2026' &&
      r.params.get('status') === 'Draft'
    );
    expect(req.request.method).toBe('GET');
    req.flush(mockSummaries);
  });

  it('should get single purchase details by ID', () => {
    const mockDetails: PurchaseInvoiceDto = {
      id: 1,
      invoiceNumber: 'PI-2026-0001',
      supplierId: 2,
      supplierName: 'شركة الأمل',
      invoiceDate: '2026-11-05T00:00:00Z',
      totalAmount: 5000,
      status: 'Draft',
      receivedAtUtc: null,
      cancelledAtUtc: null,
      cancelledByUserId: null,
      cancellationReason: null,
      createdAtUtc: '2026-11-05T10:00:00Z',
      items: [
        {
          id: 10,
          productId: 1,
          productName: 'عطر رويال عود',
          quantity: 10,
          actualPurchasePricePerUnit: 500,
          lineTotal: 5000
        }
      ]
    };

    service.getPurchaseById(1).subscribe((res) => {
      expect(res).toEqual(mockDetails);
    });

    const req = httpMock.expectOne(`${endpoint}/1`);
    expect(req.request.method).toBe('GET');
    req.flush(mockDetails);
  });

  it('should create purchase invoice and add summary to purchases signal', () => {
    const request: CreatePurchaseInvoiceRequest = {
      invoiceNumber: 'PI-2026-0002',
      supplierId: 2,
      invoiceDate: '2026-11-05T00:00:00Z',
      items: [{ productId: 1, quantity: 5, actualPurchasePricePerUnit: 400 }]
    };

    const createdDto: PurchaseInvoiceDto = {
      id: 2,
      invoiceNumber: 'PI-2026-0002',
      supplierId: 2,
      supplierName: 'شركة النور',
      invoiceDate: '2026-11-05T00:00:00Z',
      totalAmount: 2000,
      status: 'Draft',
      receivedAtUtc: null,
      cancelledAtUtc: null,
      cancelledByUserId: null,
      cancellationReason: null,
      createdAtUtc: '2026-11-05T12:00:00Z',
      items: [
        {
          id: 11,
          productId: 1,
          productName: 'مسك الختام',
          quantity: 5,
          actualPurchasePricePerUnit: 400,
          lineTotal: 2000
        }
      ]
    };

    service.createPurchase(request).subscribe((res) => {
      expect(res).toEqual(createdDto);
      expect(service.purchases().length).toBe(1);
      expect(service.purchases()[0].invoiceNumber).toBe('PI-2026-0002');
    });

    const req = httpMock.expectOne(endpoint);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush(createdDto);
  });

  it('should confirm receiving and update status in signal', () => {
    service.purchases.set([
      {
        id: 1,
        invoiceNumber: 'PI-2026-0001',
        supplierId: 2,
        supplierName: 'شركة الأمل',
        invoiceDate: '2026-11-05T00:00:00Z',
        totalAmount: 5000,
        status: 'Draft',
        totalItemsCount: 1,
        createdAtUtc: '2026-11-05T10:00:00Z'
      }
    ]);

    const receivedDto: PurchaseInvoiceDto = {
      id: 1,
      invoiceNumber: 'PI-2026-0001',
      supplierId: 2,
      supplierName: 'شركة الأمل',
      invoiceDate: '2026-11-05T00:00:00Z',
      totalAmount: 5000,
      status: 'Received',
      receivedAtUtc: '2026-11-05T11:00:00Z',
      cancelledAtUtc: null,
      cancelledByUserId: null,
      cancellationReason: null,
      createdAtUtc: '2026-11-05T10:00:00Z',
      items: []
    };

    service.confirmReceiving(1).subscribe((res) => {
      expect(res.status).toBe('Received');
      expect(service.purchases()[0].status).toBe('Received');
    });

    const req = httpMock.expectOne(`${endpoint}/1/confirm-receiving`);
    expect(req.request.method).toBe('POST');
    req.flush(receivedDto);
  });

  it('should cancel purchase and update status in signal', () => {
    service.purchases.set([
      {
        id: 1,
        invoiceNumber: 'PI-2026-0001',
        supplierId: 2,
        supplierName: 'شركة الأمل',
        invoiceDate: '2026-11-05T00:00:00Z',
        totalAmount: 5000,
        status: 'Received',
        totalItemsCount: 1,
        createdAtUtc: '2026-11-05T10:00:00Z'
      }
    ]);

    const cancelReq: CancelPurchaseInvoiceRequest = { cancellationReason: 'Defective shipment' };
    const cancelledDto: PurchaseInvoiceDto = {
      id: 1,
      invoiceNumber: 'PI-2026-0001',
      supplierId: 2,
      supplierName: 'شركة الأمل',
      invoiceDate: '2026-11-05T00:00:00Z',
      totalAmount: 5000,
      status: 'Cancelled',
      receivedAtUtc: '2026-11-05T11:00:00Z',
      cancelledAtUtc: '2026-11-05T12:00:00Z',
      cancelledByUserId: 1,
      cancellationReason: 'Defective shipment',
      createdAtUtc: '2026-11-05T10:00:00Z',
      items: []
    };

    service.cancelPurchase(1, cancelReq).subscribe((res) => {
      expect(res.status).toBe('Cancelled');
      expect(service.purchases()[0].status).toBe('Cancelled');
    });

    const req = httpMock.expectOne(`${endpoint}/1/cancel`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(cancelReq);
    req.flush(cancelledDto);
  });

  it('should delete draft purchase and remove from signal', () => {
    service.purchases.set([
      {
        id: 1,
        invoiceNumber: 'PI-2026-0001',
        supplierId: 2,
        supplierName: 'شركة الأمل',
        invoiceDate: '2026-11-05T00:00:00Z',
        totalAmount: 5000,
        status: 'Draft',
        totalItemsCount: 1,
        createdAtUtc: '2026-11-05T10:00:00Z'
      }
    ]);

    service.deletePurchase(1).subscribe(() => {
      expect(service.purchases().length).toBe(0);
    });

    const req = httpMock.expectOne(`${endpoint}/1`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });

  it('should fetch pending drafts and update pendingPurchaseDrafts without mutating purchases signal (Requirement 6)', () => {
    const existingMainInvoices: PurchaseInvoiceSummaryDto[] = [
      {
        id: 99,
        invoiceNumber: 'INV-MAIN-01',
        supplierId: 1,
        supplierName: 'Main Supplier',
        invoiceDate: '2026-11-17T00:00:00Z',
        totalAmount: 1000,
        status: 'Received',
        totalItemsCount: 2,
        createdAtUtc: '2026-11-17T10:00:00Z'
      }
    ];

    const mockDrafts: PurchaseInvoiceSummaryDto[] = [
      {
        id: 101,
        invoiceNumber: 'DFT-PENDING-01',
        supplierId: 2,
        supplierName: 'Draft Supplier',
        invoiceDate: '2026-11-17T00:00:00Z',
        totalAmount: 2500,
        status: 'Draft',
        totalItemsCount: 4,
        createdAtUtc: '2026-11-17T12:00:00Z'
      }
    ];

    // Seed main list
    service.purchases.set(existingMainInvoices);
    expect(service.purchases().length).toBe(1);

    // Call getPendingDrafts
    service.getPendingDrafts().subscribe((drafts) => {
      expect(drafts).toEqual(mockDrafts);
      expect(service.pendingPurchaseDrafts()).toEqual(mockDrafts);
      // Main purchases list must remain completely untouched!
      expect(service.purchases()).toEqual(existingMainInvoices);
      expect(service.purchases().length).toBe(1);
    });

    const req = httpMock.expectOne((r) => r.url === endpoint && r.params.get('status') === 'Draft');
    expect(req.request.method).toBe('GET');
    req.flush(mockDrafts);
  });
});
