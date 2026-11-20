import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ProductsService } from './products.service';
import { environment } from '../../../environments/environment';
import {
  ProductDto,
  CreateProductRequest,
  UpdateProductRequest,
  BarcodeDto,
  BarcodeLabelDto,
  ProductStockDto
} from '../models/product.models';

describe('ProductsService', () => {
  let service: ProductsService;
  let httpMock: HttpTestingController;
  const endpoint = `${environment.apiBaseUrl}/products`;
  const inventoryEndpoint = `${environment.apiBaseUrl}/inventory`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ProductsService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(ProductsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created with initial empty signals', () => {
    expect(service).toBeTruthy();
    expect(service.products()).toEqual([]);
    expect(service.isLoading()).toBeFalse();
    expect(service.error()).toBeNull();
  });

  it('should fetch products with optional query parameters and update signal', () => {
    const mockProducts: ProductDto[] = [
      {
        id: 1,
        name: 'عطر رويال عود 100مل',
        categoryId: 2,
        categoryName: 'عطور شرقية',
        supplierId: 5,
        supplierName: 'شركة الأمل',
        defaultPurchasePrice: 550,
        sellingPrice: 850,
        barcodeNumber: '100001',
        createdAtUtc: '2026-11-01T10:00:00Z',
        lastModifiedAtUtc: null
      }
    ];

    service.getProducts('رويال', 2, 5).subscribe((data) => {
      expect(data).toEqual(mockProducts);
    });

    const req = httpMock.expectOne(
      `${endpoint}?searchTerm=%D8%B1%D9%88%D9%8A%D8%A7%D9%84&categoryId=2&supplierId=5`
    );
    expect(req.request.method).toBe('GET');
    req.flush(mockProducts);

    expect(service.products()).toEqual(mockProducts);
    expect(service.isLoading()).toBeFalse();
  });

  it('should create product without initial stock or barcode (DEC-11)', () => {
    const createReq: CreateProductRequest = {
      name: 'عطر مسك أبيض',
      categoryId: 1,
      supplierId: 3,
      defaultPurchasePrice: 200,
      sellingPrice: 350
    };

    const mockCreated: ProductDto = {
      id: 10,
      ...createReq,
      categoryName: 'عطور',
      supplierName: 'الشركة',
      barcodeNumber: null,
      createdAtUtc: '2026-11-05T12:00:00Z',
      lastModifiedAtUtc: null
    };

    service.createProduct(createReq).subscribe((created) => {
      expect(created).toEqual(mockCreated);
    });

    const postReq = httpMock.expectOne(endpoint);
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual(createReq);
    postReq.flush(mockCreated);

    expect(service.products()).toContain(mockCreated);
  });

  it('should update product commercial attributes', () => {
    const existing: ProductDto = {
      id: 1,
      name: 'عطر قديم',
      categoryId: 1,
      categoryName: 'عطور',
      supplierId: 2,
      supplierName: 'مورد',
      defaultPurchasePrice: 100,
      sellingPrice: 150,
      barcodeNumber: '100001',
      createdAtUtc: '',
      lastModifiedAtUtc: null
    };
    service.products.set([existing]);

    const updateReq: UpdateProductRequest = {
      name: 'عطر محدث',
      categoryId: 1,
      supplierId: 2,
      defaultPurchasePrice: 120,
      sellingPrice: 180
    };

    service.updateProduct(1, updateReq).subscribe();

    const putReq = httpMock.expectOne(`${endpoint}/1`);
    expect(putReq.request.method).toBe('PUT');
    putReq.flush({ ...existing, ...updateReq });

    expect(service.products()[0].name).toBe('عطر محدث');
    expect(service.products()[0].sellingPrice).toBe(180);
  });

  it('should soft-delete product and remove from list', () => {
    const p1: ProductDto = { id: 1, name: 'P1', categoryId: 1, categoryName: '', supplierId: 1, supplierName: '', defaultPurchasePrice: 0, sellingPrice: 10, barcodeNumber: null, createdAtUtc: '', lastModifiedAtUtc: null };
    service.products.set([p1]);

    service.deleteProduct(1).subscribe();

    const delReq = httpMock.expectOne(`${endpoint}/1`);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null, { status: 204, statusText: 'No Content' });

    expect(service.products().length).toBe(0);
  });

  it('should generate barcode and update local barcodeNumber', () => {
    const p1: ProductDto = { id: 1, name: 'P1', categoryId: 1, categoryName: '', supplierId: 1, supplierName: '', defaultPurchasePrice: 0, sellingPrice: 10, barcodeNumber: null, createdAtUtc: '', lastModifiedAtUtc: null };
    service.products.set([p1]);

    const mockBarcode: BarcodeDto = {
      productId: 1,
      barcodeNumber: '100045',
      barcodeFormat: 'CODE_128',
      barcodeImageBase64: 'base64str',
      isNewlyAssigned: true
    };

    service.generateBarcode(1, { confirmReplacement: true, replacementReason: 'تلف' }).subscribe((res) => {
      expect(res).toEqual(mockBarcode);
    });

    const postReq = httpMock.expectOne(`${endpoint}/1/barcode`);
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual({ confirmReplacement: true, replacementReason: 'تلف' });
    postReq.flush(mockBarcode);

    expect(service.products()[0].barcodeNumber).toBe('100045');
  });

  it('should fetch barcode label data strictly for printing', () => {
    const mockLabel: BarcodeLabelDto = {
      productName: 'عطر رويال عود',
      sellingPrice: 850,
      barcodeImageBase64: 'base64img',
      barcodeNumber: '100001'
    };

    service.getBarcodeLabel(1).subscribe((lbl) => {
      expect(lbl).toEqual(mockLabel);
    });

    const req = httpMock.expectOne(`${endpoint}/1/barcode/label`);
    expect(req.request.method).toBe('GET');
    req.flush(mockLabel);
  });

  it('should fetch physical stock availability', () => {
    const mockStock: ProductStockDto = {
      productId: 1,
      productName: 'عطر رويال عود',
      availableQuantity: 18,
      lastUpdatedUtc: '2026-11-05T12:00:00Z'
    };

    service.getProductStock(1).subscribe((stk) => {
      expect(stk).toEqual(mockStock);
    });

    const req = httpMock.expectOne(`${inventoryEndpoint}/by-product/1`);
    expect(req.request.method).toBe('GET');
    req.flush(mockStock);
  });

  it('should register manual barcode and update local product signals', () => {
    const p1: ProductDto = { id: 1, name: 'P1', categoryId: 1, categoryName: '', supplierId: 1, supplierName: '', defaultPurchasePrice: 0, sellingPrice: 10, barcodeNumber: null, createdAtUtc: '', lastModifiedAtUtc: null };
    service.products.set([p1]);

    const mockManualBarcode: BarcodeDto = {
      productId: 1,
      barcodeNumber: '012345678905',
      barcodeFormat: 'UPC_A',
      barcodeImageBase64: 'base64str',
      isNewlyAssigned: true,
      barcodeSource: 'Manual'
    };

    service.registerManualBarcode(1, { barcodeNumber: '012345678905', replacementReason: 'باركود مصنع' }).subscribe((res) => {
      expect(res).toEqual(mockManualBarcode);
    });

    const postReq = httpMock.expectOne(`${endpoint}/1/barcode/manual`);
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual({ barcodeNumber: '012345678905', replacementReason: 'باركود مصنع' });
    postReq.flush(mockManualBarcode);

    expect(service.products()[0].barcodeNumber).toBe('012345678905');
    expect(service.products()[0].barcodeFormat).toBe('UPC_A');
    expect(service.products()[0].barcodeSource).toBe('Manual');
  });
});
