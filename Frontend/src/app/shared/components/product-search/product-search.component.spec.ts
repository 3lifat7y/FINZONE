import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ProductSearchComponent } from './product-search.component';
import { ProductsService } from '../../../core/services/products.service';
import { BarcodeScannerService } from '../../../core/services/barcode-scanner.service';
import { ToastService } from '../../../core/services/toast.service';
import { ProductDto } from '../../../core/models/product.models';
import { BarcodeLookupDto } from '../../../core/models/pos.models';

describe('ProductSearchComponent', () => {
  let component: ProductSearchComponent;
  let fixture: ComponentFixture<ProductSearchComponent>;

  let mockProductsService: jasmine.SpyObj<ProductsService>;
  let mockToastService: jasmine.SpyObj<ToastService>;
  let barcodeScannerService: BarcodeScannerService;

  const sampleProducts: ProductDto[] = [
    {
      id: 1,
      name: 'عطر عود ملكي فاخر',
      categoryId: 1,
      categoryName: 'عطور شرقية',
      supplierId: 1,
      supplierName: 'شركة العطور الفرنسية',
      defaultPurchasePrice: 150,
      sellingPrice: 250,
      barcodeNumber: '100000000001',
      createdAtUtc: '2026-01-01',
      lastModifiedAtUtc: null
    },
    {
      id: 2,
      name: 'عطر عنبر ملكي خاص',
      categoryId: 1,
      categoryName: 'عطور شرقية',
      supplierId: 1,
      supplierName: 'شركة العطور الفرنسية',
      defaultPurchasePrice: 180,
      sellingPrice: 300,
      barcodeNumber: '100000000002',
      createdAtUtc: '2026-01-01',
      lastModifiedAtUtc: null
    }
  ];

  const sampleBarcodeLookup: BarcodeLookupDto = {
    productId: 1,
    productName: 'عطر عود ملكي فاخر',
    categoryId: 1,
    categoryName: 'عطور شرقية',
    supplierId: 1,
    supplierName: 'شركة العطور الفرنسية',
    sellingPrice: 250,
    defaultPurchasePrice: 150,
    barcodeNumber: '100000000001'
  };

  beforeEach(async () => {
    mockProductsService = jasmine.createSpyObj('ProductsService', ['getProducts', 'lookupBarcode']);
    mockToastService = jasmine.createSpyObj('ToastService', ['showError', 'showSuccess']);

    await TestBed.configureTestingModule({
      imports: [ProductSearchComponent],
      providers: [
        { provide: ProductsService, useValue: mockProductsService },
        { provide: ToastService, useValue: mockToastService },
        BarcodeScannerService
      ]
    }).compileComponents();

    barcodeScannerService = TestBed.inject(BarcodeScannerService);
    fixture = TestBed.createComponent(ProductSearchComponent);
    component = fixture.componentInstance;
    component.playAudioFeedback = false; // Disable audio in tests
    fixture.detectChanges();
  });

  it('should create the product search component', () => {
    expect(component).toBeTruthy();
  });

  describe('Product Name Search & Autocomplete', () => {
    it('should trigger debounced search and display results when user types 2 or more characters', fakeAsync(() => {
      mockProductsService.getProducts.and.returnValue(of(sampleProducts));

      component.onInputChange({ target: { value: 'عطر' } } as unknown as Event);
      expect(component.searchQuery()).toBe('عطر');

      // Before debounce time, no API call
      tick(100);
      expect(mockProductsService.getProducts).not.toHaveBeenCalled();

      // After debounce time (220ms)
      tick(150);
      expect(mockProductsService.getProducts).toHaveBeenCalledWith('عطر');
      expect(component.searchResults().length).toBe(2);
      expect(component.isOpen()).toBeTrue();
      expect(component.activeIndex()).toBe(0);
    }));

    it('should close dropdown and clear results if query is less than 2 characters', fakeAsync(() => {
      component.onInputChange({ target: { value: 'ع' } } as unknown as Event);
      tick(300);

      expect(mockProductsService.getProducts).not.toHaveBeenCalled();
      expect(component.searchResults().length).toBe(0);
      expect(component.isOpen()).toBeFalse();
    }));

    it('should allow user to navigate dropdown results using ArrowDown and ArrowUp keys', fakeAsync(() => {
      mockProductsService.getProducts.and.returnValue(of(sampleProducts));
      component.onInputChange({ target: { value: 'عطر' } } as unknown as Event);
      tick(300);

      expect(component.activeIndex()).toBe(0);

      // Press ArrowDown
      component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      expect(component.activeIndex()).toBe(1);

      // Press ArrowDown again (loops back to 0)
      component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      expect(component.activeIndex()).toBe(0);

      // Press ArrowUp (loops to last)
      component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
      expect(component.activeIndex()).toBe(1);
    }));

    it('should select active product when pressing Enter', fakeAsync(() => {
      spyOn(component.productSelect, 'emit');
      mockProductsService.getProducts.and.returnValue(of(sampleProducts));

      component.onInputChange({ target: { value: 'عطر' } } as unknown as Event);
      tick(300);

      component.activeIndex.set(1); // Point to second product
      component.onKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));

      expect(component.productSelect.emit).toHaveBeenCalledWith(sampleProducts[1]);
      // Should auto clear
      expect(component.searchQuery()).toBe('');
      expect(component.isOpen()).toBeFalse();
    }));
  });

  describe('Barcode Scanning', () => {
    it('should immediately lookup product when hardware scanner emits barcode', fakeAsync(() => {
      spyOn(component.productSelect, 'emit');
      mockProductsService.lookupBarcode.and.returnValue(of(sampleBarcodeLookup));

      barcodeScannerService.simulateScan('100000000001');
      tick();

      expect(mockProductsService.lookupBarcode).toHaveBeenCalledWith('100000000001');
      expect(component.productSelect.emit).toHaveBeenCalledWith(jasmine.objectContaining({
        id: 1,
        name: 'عطر عود ملكي فاخر',
        sellingPrice: 250,
        barcodeNumber: '100000000001'
      }));
      // Cleared for next consecutive scan
      expect(component.searchQuery()).toBe('');
    }));

    it('should support consecutive barcode scans without manual clicks', fakeAsync(() => {
      spyOn(component.productSelect, 'emit');
      mockProductsService.lookupBarcode.and.returnValue(of(sampleBarcodeLookup));

      // Scan 1
      barcodeScannerService.simulateScan('100000000001');
      tick();
      expect(component.productSelect.emit).toHaveBeenCalledTimes(1);
      expect(component.searchQuery()).toBe('');

      // Scan 2
      barcodeScannerService.simulateScan('100000000001');
      tick();
      expect(component.productSelect.emit).toHaveBeenCalledTimes(2);
      expect(component.searchQuery()).toBe('');
    }));

    it('should never create a new product when an unknown barcode is scanned', fakeAsync(() => {
      spyOn(component.productSelect, 'emit');
      spyOn(component.unknownBarcode, 'emit');
      mockProductsService.lookupBarcode.and.returnValue(throwError(() => ({ status: 404 })));
      mockProductsService.getProducts.and.returnValue(of([])); // Not found in products either

      barcodeScannerService.simulateScan('999999999999');
      tick();

      expect(component.productSelect.emit).not.toHaveBeenCalled();
      expect(component.unknownBarcode.emit).toHaveBeenCalledWith('999999999999');
      expect(mockToastService.showError).toHaveBeenCalledWith('الباركود [999999999999] غير مسجل في دليل المنتجات');
      expect(component.unknownBarcodeError()).toBe('999999999999');
    }));
  });

  describe('Mobile Camera Barcode Scanner Feature', () => {
    it('should render camera button with md:hidden to keep it invisible on desktop layouts', () => {
      const button = fixture.nativeElement.querySelector('.camera-scanner-btn') as HTMLButtonElement;
      expect(button).toBeTruthy();
      expect(button.classList.contains('md:hidden')).toBeTrue();
      expect(button.getAttribute('title')).toContain('مسح الباركود');
    });

    it('should not display camera button when enableMobileCamera is set to false', () => {
      component.enableMobileCamera = false;
      fixture.detectChanges();

      const button = fixture.nativeElement.querySelector('.camera-scanner-btn');
      expect(button).toBeNull();
    });

    it('should disable camera button when component is disabled', () => {
      component.disabled = true;
      fixture.detectChanges();

      const button = fixture.nativeElement.querySelector('.camera-scanner-btn') as HTMLButtonElement;
      expect(button.disabled).toBeTrue();
    });

    it('should open camera scanner modal when camera button is clicked', () => {
      spyOn(component.cameraScanStarted, 'emit');
      const button = fixture.nativeElement.querySelector('.camera-scanner-btn') as HTMLButtonElement;

      button.click();
      fixture.detectChanges();

      expect(component.isCameraScannerOpen()).toBeTrue();
      expect(component.cameraScanStarted.emit).toHaveBeenCalled();

      const modal = fixture.nativeElement.querySelector('app-camera-barcode-scanner-modal');
      expect(modal).toBeTruthy();
    });

    it('should close camera scanner modal on closeCameraScanner()', () => {
      component.openCameraScanner();
      expect(component.isCameraScannerOpen()).toBeTrue();

      component.closeCameraScanner();
      expect(component.isCameraScannerOpen()).toBeFalse();
    });

    it('should handle camera barcode detection, preserve leading zeros, and trigger existing lookup workflow', fakeAsync(() => {
      spyOn(component.productSelect, 'emit');
      spyOn(component.searchQueryChange, 'emit');
      spyOn(component.cameraScanCompleted, 'emit');

      mockProductsService.lookupBarcode.and.returnValue(of(sampleBarcodeLookup));

      // Barcode with leading zero: Code 128 / UPC-A format
      const rawBarcode = '001234567890';
      component.openCameraScanner();
      expect(component.isCameraScannerOpen()).toBeTrue();

      component.onCameraBarcodeDetected(rawBarcode);

      expect(component.isCameraScannerOpen()).toBeFalse();
      expect(component.cameraScanCompleted.emit).toHaveBeenCalledWith('001234567890');
      expect(component.searchQueryChange.emit).toHaveBeenCalledWith('001234567890');
      expect(mockProductsService.lookupBarcode).toHaveBeenCalledWith('001234567890');

      tick();

      expect(component.productSelect.emit).toHaveBeenCalledWith(jasmine.objectContaining({
        id: 1,
        name: 'عطر عود ملكي فاخر',
        sellingPrice: 250
      }));
    }));

    it('should handle unknown camera barcode gracefully by displaying error banner', fakeAsync(() => {
      spyOn(component.unknownBarcode, 'emit');
      mockProductsService.lookupBarcode.and.returnValue(throwError(() => ({ status: 404 })));
      mockProductsService.getProducts.and.returnValue(of([]));

      component.openCameraScanner();
      component.onCameraBarcodeDetected('999000111222');

      tick();

      expect(component.unknownBarcode.emit).toHaveBeenCalledWith('999000111222');
      expect(mockToastService.showError).toHaveBeenCalledWith('الباركود [999000111222] غير مسجل في دليل المنتجات');
      expect(component.unknownBarcodeError()).toBe('999000111222');
    }));
  });

  describe('Phase 3.6: *Qty Multiplier Engine', () => {
    it('should store pendingMultiplier when *10 + Enter is submitted and apply to next product scan', fakeAsync(() => {
      let emittedQty: { product: ProductDto; quantity: number } | null = null;
      component.productSelectWithQty.subscribe((ev) => {
        emittedQty = { product: ev.product, quantity: ev.quantity };
      });
      mockProductsService.lookupBarcode.and.returnValue(of(sampleBarcodeLookup));

      component.searchQuery.set('*10');
      component.handleEnterSubmit();
      fixture.detectChanges();

      expect(component.pendingMultiplier()).toBe(10);
      expect(fixture.nativeElement.querySelector('[data-testid="qty-multiplier-badge"]')?.textContent).toContain('×10');

      component.searchQuery.set('100000000001');
      component.handleEnterSubmit();
      tick();

      expect(emittedQty).toBeTruthy();
      expect(emittedQty!.quantity).toBe(10);
      expect(component.pendingMultiplier()).toBe(1);
    }));

    it('should parse inline *Qty syntax (*5 100000000001) and reset multiplier immediately', fakeAsync(() => {
      let emittedQty = 0;
      component.productSelectWithQty.subscribe((ev) => {
        emittedQty = ev.quantity;
      });
      mockProductsService.lookupBarcode.and.returnValue(of(sampleBarcodeLookup));

      component.searchQuery.set('*5 100000000001');
      component.handleEnterSubmit();
      tick();

      expect(mockProductsService.lookupBarcode).toHaveBeenCalledWith('100000000001');
      expect(emittedQty).toBe(5);
      expect(component.pendingMultiplier()).toBe(1);
    }));
  });
});
