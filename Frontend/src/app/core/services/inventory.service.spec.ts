import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { InventoryService } from './inventory.service';
import { environment } from '../../../environments/environment';
import { InventoryItemDto, ProductStockDto } from '../models/inventory.models';

describe('InventoryService', () => {
  let service: InventoryService;
  let httpMock: HttpTestingController;
  const endpoint = `${environment.apiBaseUrl}/inventory`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        InventoryService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(InventoryService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created with initial empty signals', () => {
    expect(service).toBeTruthy();
    expect(service.inventory()).toEqual([]);
    expect(service.isLoading()).toBeFalse();
    expect(service.error()).toBeNull();
  });

  it('should fetch physical inventory items with query filters and update signal', () => {
    const mockInventory: InventoryItemDto[] = [
      {
        id: 1,
        productId: 4,
        productName: 'عطر رويال عود 100مل',
        barcodeNumber: '100001',
        categoryId: 2,
        categoryName: 'عطور شرقية',
        supplierId: 5,
        supplierName: 'شركة الأمل للعطور',
        sellingPrice: 850,
        availableQuantity: 18,
        lastUpdatedUtc: '2026-11-05T13:15:00Z'
      }
    ];

    service.getInventory({
      barcode: '100001',
      productName: 'رويال',
      categoryId: 2,
      supplierId: 5
    }).subscribe((res) => {
      expect(res).toEqual(mockInventory);
      expect(service.inventory()).toEqual(mockInventory);
    });

    const req = httpMock.expectOne((r) =>
      r.url === endpoint &&
      r.params.get('barcode') === '100001' &&
      r.params.get('productName') === 'رويال' &&
      r.params.get('categoryId') === '2' &&
      r.params.get('supplierId') === '5'
    );
    expect(req.request.method).toBe('GET');
    req.flush(mockInventory);
  });

  it('should fetch single product stock level by product ID', () => {
    const mockStock: ProductStockDto = {
      productId: 4,
      productName: 'عطر رويال عود 100مل',
      availableQuantity: 18,
      lastUpdatedUtc: '2026-11-05T13:15:00Z'
    };

    service.getStockByProductId(4).subscribe((res) => {
      expect(res).toEqual(mockStock);
    });

    const req = httpMock.expectOne(`${endpoint}/by-product/4`);
    expect(req.request.method).toBe('GET');
    req.flush(mockStock);
  });

  it('should propagate 404 error when product has not yet been received (DEC-11)', () => {
    service.getStockByProductId(99).subscribe({
      next: () => fail('Expected 404 error'),
      error: (err) => {
        expect(err.status).toBe(404);
      }
    });

    const req = httpMock.expectOne(`${endpoint}/by-product/99`);
    expect(req.request.method).toBe('GET');
    req.flush({ title: 'Not Found', detail: 'Entity not found' }, { status: 404, statusText: 'Not Found' });
  });
});
