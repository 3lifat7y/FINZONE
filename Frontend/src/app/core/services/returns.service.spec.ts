import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ReturnsService } from './returns.service';
import { ReturnableInvoiceLookupDto, ProcessSaleReturnRequest, SaleReturnResultDto, ReturnReceiptDto } from '../models/returns.models';
import { environment } from '../../../environments/environment';

describe('ReturnsService', () => {
  let service: ReturnsService;
  let httpMock: HttpTestingController;

  const mockLookupResponse: ReturnableInvoiceLookupDto = {
    salesInvoiceId: 101,
    invoiceNumber: 'INV-20261106-0001',
    invoiceDate: '2026-11-06T12:00:00Z',
    customerId: null,
    customerName: 'عميل نقدي',
    totalAmount: 1500.0,
    paidAmount: 1500.0,
    remainingAmount: 0.0,
    status: 'Completed',
    paymentStatus: 'Paid',
    items: [
      {
        salesInvoiceItemId: 1,
        productId: 10,
        productName: 'عطر مسك فاخر',
        quantitySold: 2,
        previouslyReturnedQuantity: 0,
        eligibleQuantity: 2,
        sellingPricePerUnit: 750.0,
        lineTotal: 1500.0
      }
    ]
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ReturnsService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(ReturnsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created and report backend ready', () => {
    expect(service).toBeTruthy();
    expect(service.isBackendReady()).toBeTrue();
    expect(service.selectedInvoice()).toBeNull();
  });

  it('should lookup original completed invoice via GET /api/v1/returns/lookup-invoice/:param', () => {
    service.lookupOriginalInvoice('INV-20261106-0001').subscribe((invoice) => {
      expect(invoice.salesInvoiceId).toBe(101);
      expect(invoice.invoiceNumber).toBe('INV-20261106-0001');
      expect(service.selectedInvoice()).not.toBeNull();
      expect(service.selectedInvoice()?.items.length).toBe(1);
    });

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/returns/lookup-invoice/INV-20261106-0001`);
    expect(req.request.method).toBe('GET');
    req.flush(mockLookupResponse);
  });

  it('should process return via POST /api/v1/returns', () => {
    const request: ProcessSaleReturnRequest = {
      salesInvoiceId: 101,
      reason: 'عيب تصنيع في العبوة',
      refundPaymentMethod: 'Cash',
      items: [{ salesInvoiceItemId: 1, quantityReturned: 1 }]
    };

    const mockResult: SaleReturnResultDto = {
      returnId: 5,
      returnNumber: 'RET-20261106-0001',
      salesInvoiceId: 101,
      salesInvoiceNumber: 'INV-20261106-0001',
      totalRefundAmount: 750,
      cashRefundAmount: 750,
      balanceReductionAmount: 0,
      refundPaymentMethod: 'Cash',
      returnDateUtc: '2026-11-06T12:30:00Z',
      restoredItemsCount: 1,
      reason: 'عيب تصنيع في العبوة'
    };

    service.processReturn(request).subscribe((res) => {
      expect(res.returnNumber).toBe('RET-20261106-0001');
      expect(service.lastReturnResult()).toEqual(mockResult);
    });

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/returns`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush(mockResult);
  });

  it('should get thermal receipt via GET /api/v1/returns/:id/receipt', () => {
    const mockReceipt: ReturnReceiptDto = {
      storeName: 'متجر تجريبي',
      storeSubtitle: 'للعطور ومستحضرات التجميل',
      receiptTitle: 'إيصال مرتجع مبيعات',
      returnNumber: 'RET-20261106-0001',
      originalInvoiceNumber: 'INV-20261106-0001',
      returnDateTimeCairo: '2026-11-06 02:30 PM',
      cashierName: 'admin',
      refundPaymentMethod: 'Cash',
      reason: 'طلب العميل',
      items: [
        {
          productName: 'عطر مسك فاخر',
          quantityReturned: 1,
          unitRefundPrice: 750,
          lineTotalRefund: 750
        }
      ],
      totalRefundAmount: 750,
      remainingInvoiceBalance: 0
    };

    service.getReceipt(5).subscribe((receipt) => {
      expect(receipt.returnNumber).toBe('RET-20261106-0001');
      expect(service.lastReceipt()).toEqual(mockReceipt);
    });

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/returns/5/receipt`);
    expect(req.request.method).toBe('GET');
    req.flush(mockReceipt);
  });

  it('should clear selection and reset state', () => {
    service.clearSelection();
    expect(service.selectedInvoice()).toBeNull();
    expect(service.lastReturnResult()).toBeNull();
    expect(service.lastReceipt()).toBeNull();
    expect(service.error()).toBeNull();
  });
});
