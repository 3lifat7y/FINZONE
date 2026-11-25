import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ProductDetailsComponent } from './product-details.component';
import { ProductsService } from '../../core/services/products.service';
import { ToastService } from '../../core/services/toast.service';
import { ProductDto, BarcodeLabelDto, ProductStockDto, BarcodeDto } from '../../core/models/product.models';

describe('ProductDetailsComponent', () => {
  let component: ProductDetailsComponent;
  let fixture: ComponentFixture<ProductDetailsComponent>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;

  const mockProduct: ProductDto = {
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
  };

  const mockStock: ProductStockDto = {
    productId: 1,
    productName: 'عطر رويال عود 100مل',
    availableQuantity: 18,
    lastUpdatedUtc: '2026-11-05T12:00:00Z'
  };

  const mockLabel: BarcodeLabelDto = {
    productName: 'عطر رويال عود 100مل',
    sellingPrice: 850,
    barcodeImageBase64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    barcodeNumber: '100001'
  };

  beforeEach(async () => {
    productsServiceSpy = jasmine.createSpyObj('ProductsService', [
      'getProductById',
      'getBarcodeLabel',
      'getProductStock',
      'generateBarcode'
    ]);
    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);

    productsServiceSpy.getProductById.and.returnValue(of(mockProduct));
    productsServiceSpy.getBarcodeLabel.and.returnValue(of(mockLabel));
    productsServiceSpy.getProductStock.and.returnValue(of(mockStock));

    await TestBed.configureTestingModule({
      imports: [ProductDetailsComponent],
      providers: [
        provideRouter([]),
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (key: string) => (key === 'id' ? '1' : null)
              }
            }
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ProductDetailsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load product details, physical stock, and barcode label on init', () => {
    expect(component).toBeTruthy();
    expect(productsServiceSpy.getProductById).toHaveBeenCalledWith(1);
    expect(productsServiceSpy.getProductStock).toHaveBeenCalledWith(1);
    expect(productsServiceSpy.getBarcodeLabel).toHaveBeenCalledWith(1);
    expect(component.product()).toEqual(mockProduct);
    expect(component.stock()).toEqual(mockStock);
  });

  it('should render valid Code 128 barcode image on product details page without duplicate data URI', () => {
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    const barcodeImg: HTMLImageElement | null = element.querySelector('img[alt="Code 128 Barcode"]');
    expect(barcodeImg).toBeTruthy();
    expect(barcodeImg?.src).toContain('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg');
    expect(barcodeImg?.src).not.toContain('data:image/png;base64,data:image/png;base64,');
  });

  it('should handle unreceived product stock (404) gracefully (DEC-11)', () => {
    productsServiceSpy.getProductStock.and.returnValue(throwError(() => ({ status: 404 })));

    component.loadPhysicalStock(1);

    expect(component.stock()).toBeNull();
  });

  it('should generate initial barcode if product has none', () => {
    const unassignedProduct = { ...mockProduct, barcodeNumber: null };
    component.product.set(unassignedProduct);

    const mockNewBarcode: BarcodeDto = {
      productId: 1,
      barcodeNumber: '100002',
      barcodeFormat: 'CODE_128',
      barcodeImageBase64: 'b64',
      isNewlyAssigned: true
    };
    productsServiceSpy.generateBarcode.and.returnValue(of(mockNewBarcode));

    component.generateInitialBarcode();

    expect(productsServiceSpy.generateBarcode).toHaveBeenCalledWith(1);
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
  });

  it('should manage print modal, replacement modal, and manual barcode modal opening', () => {
    component.openPrintModal();
    expect(component.isPrintModalOpen()).toBeTrue();

    component.openReplacementModal();
    expect(component.isReplacementModalOpen()).toBeTrue();

    component.openManualBarcodeModal();
    expect(component.isManualBarcodeModalOpen()).toBeTrue();
  });

  it('should reload product details when onBarcodeRegistered is called', () => {
    const mockManualBarcode: BarcodeDto = {
      productId: 1,
      barcodeNumber: '012345678905',
      barcodeFormat: 'UPC_A',
      barcodeImageBase64: 'b64',
      isNewlyAssigned: true,
      barcodeSource: 'Manual'
    };

    component.onBarcodeRegistered(mockManualBarcode);

    expect(productsServiceSpy.getProductById).toHaveBeenCalledWith(1);
  });

  it('should render specialized industry attributes card and DEC-11 exemption badge for MenuDish', () => {
    component.product.set({
      ...mockProduct,
      name: 'Double Cheeseburger',
      productKind: 'MenuDish',
      attributesJson: JSON.stringify({
        productKind: 'MenuDish',
        preparationStation: 'Grill',
        sizes: [{ name: 'جامبو', extraPrice: 35 }]
      })
    });
    component.stock.set(null);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="product-attributes-card"]')).toBeTruthy();
    expect(el.textContent).toContain('مشويات');
    expect(el.textContent).toContain('معفى من DEC-11');
  });
});
