import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { signal as ngSignal } from '@angular/core';
import { ProductsListComponent } from './products-list.component';
import { ProductsService } from '../../core/services/products.service';
import { CategoriesService } from '../../core/services/categories.service';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ToastService } from '../../core/services/toast.service';
import { ProductDto } from '../../core/models/product.models';

describe('ProductsListComponent Mobile Camera Scanner Responsiveness & Workflows', () => {
  let component: ProductsListComponent;
  let fixture: ComponentFixture<ProductsListComponent>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let categoriesServiceSpy: jasmine.SpyObj<CategoriesService>;
  let suppliersServiceSpy: jasmine.SpyObj<SuppliersService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;

  const mockProducts: ProductDto[] = [
    {
      id: 10,
      name: 'عطر مسك الهيل فاخر',
      categoryId: 1,
      categoryName: 'عطور شرقية',
      supplierId: 2,
      supplierName: 'مورد العطور الفاخرة',
      defaultPurchasePrice: 400,
      sellingPrice: 700,
      barcodeNumber: '001234567890',
      createdAtUtc: '2026-11-01T10:00:00Z',
      lastModifiedAtUtc: null
    }
  ];

  beforeEach(async () => {
    productsServiceSpy = jasmine.createSpyObj('ProductsService', [
      'getProducts',
      'generateBarcode',
      'deleteProduct'
    ], {
      products: ngSignal(mockProducts),
      isLoading: ngSignal(false)
    });

    categoriesServiceSpy = jasmine.createSpyObj('CategoriesService', ['getLookup'], {
      lookupCategories: ngSignal([{ id: 1, name: 'عطور شرقية' }])
    });

    suppliersServiceSpy = jasmine.createSpyObj('SuppliersService', ['getLookup'], {
      lookupSuppliers: ngSignal([{ id: 2, name: 'مورد العطور الفاخرة' }])
    });

    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);

    productsServiceSpy.getProducts.and.returnValue(of(mockProducts));
    categoriesServiceSpy.getLookup.and.returnValue(of([{ id: 1, name: 'عطور شرقية' }]));
    suppliersServiceSpy.getLookup.and.returnValue(of([{ id: 2, name: 'مورد العطور الفاخرة' }]));

    await TestBed.configureTestingModule({
      imports: [ProductsListComponent],
      providers: [
        provideRouter([]),
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: CategoriesService, useValue: categoriesServiceSpy },
        { provide: SuppliersService, useValue: suppliersServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ProductsListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('Mobile Viewport Screen Widths (320px, 375px, 390px, 430px)', () => {
    const viewports = [
      { name: 'Ultra Compact Mobile (iPhone SE 1st gen)', width: 320 },
      { name: 'Standard Compact Mobile (iPhone 8 / SE 2nd gen)', width: 375 },
      { name: 'Modern Standard Mobile (iPhone 12/13/14/15)', width: 390 },
      { name: 'Large Mobile Viewport (iPhone 14/15 Pro Max)', width: 430 }
    ];

    viewports.forEach(({ name, width }) => {
      it(`should maintain intact search input and camera button layout at ${width}px (${name})`, () => {
        const rootContainer = fixture.nativeElement as HTMLElement;
        const searchWrapper = rootContainer.querySelector('.sm\\:col-span-6') as HTMLElement;
        const cameraBtn = rootContainer.querySelector('.camera-scanner-btn') as HTMLButtonElement;
        const inputEl = rootContainer.querySelector('input[type="text"]') as HTMLInputElement;

        expect(searchWrapper).toBeTruthy();
        expect(cameraBtn).toBeTruthy();
        expect(inputEl).toBeTruthy();

        // Must have flex layout with gap and flex-1 input so it fits precisely into narrow screens
        expect(searchWrapper.classList.contains('flex')).toBeTrue();
        expect(searchWrapper.classList.contains('items-center')).toBeTrue();
        expect(searchWrapper.classList.contains('gap-2')).toBeTrue();

        // Button must have flex-shrink-0 to never distort on narrow viewports like 320px
        expect(cameraBtn.classList.contains('flex-shrink-0')).toBeTrue();
        expect(cameraBtn.classList.contains('md:hidden')).toBeTrue();
      });
    });
  });

  describe('Desktop Layout Invariance', () => {
    it('should have md:hidden on the camera button ensuring display: none on screens >= 768px', () => {
      const cameraBtn = fixture.nativeElement.querySelector('.camera-scanner-btn') as HTMLButtonElement;
      expect(cameraBtn).toBeTruthy();
      expect(cameraBtn.classList.contains('md:hidden')).toBeTrue();
    });
  });

  describe('Camera Scanning & Products Lookup Workflow', () => {
    it('should open camera scanner modal when camera button is clicked', () => {
      expect(component.isCameraScannerOpen()).toBeFalse();

      const cameraBtn = fixture.nativeElement.querySelector('.camera-scanner-btn') as HTMLButtonElement;
      cameraBtn.click();
      fixture.detectChanges();

      expect(component.isCameraScannerOpen()).toBeTrue();
      const modal = fixture.nativeElement.querySelector('app-camera-barcode-scanner-modal');
      expect(modal).toBeTruthy();
    });

    it('should preserve leading zeros when scanning a product barcode', () => {
      component.openCameraScanner();
      expect(component.isCameraScannerOpen()).toBeTrue();

      // Scanned Code 128 / UPC barcode with leading zeros
      component.onCameraBarcodeDetected('001234567890');

      expect(component.isCameraScannerOpen()).toBeFalse();
      expect(component.searchTerm()).toBe('001234567890');
      expect(productsServiceSpy.getProducts).toHaveBeenCalledWith('001234567890', null, null);
      expect(toastServiceSpy.showSuccess).toHaveBeenCalledWith(jasmine.stringMatching(/001234567890/));
    });

    it('should preserve active category and supplier filters during camera barcode scan', () => {
      component.selectedCategoryId.set(1);
      component.selectedSupplierId.set(2);

      component.onCameraBarcodeDetected('009988776655');

      expect(component.searchTerm()).toBe('009988776655');
      expect(component.selectedCategoryId()).toBe(1);
      expect(component.selectedSupplierId()).toBe(2);
      expect(productsServiceSpy.getProducts).toHaveBeenCalledWith('009988776655', 1, 2);
    });

    it('should allow user to close camera scanner without modifying current search or filters', () => {
      component.searchTerm.set('عود');
      component.selectedCategoryId.set(1);

      component.openCameraScanner();
      expect(component.isCameraScannerOpen()).toBeTrue();

      component.closeCameraScanner();
      expect(component.isCameraScannerOpen()).toBeFalse();
      expect(component.searchTerm()).toBe('عود');
      expect(component.selectedCategoryId()).toBe(1);
    });
  });
});
