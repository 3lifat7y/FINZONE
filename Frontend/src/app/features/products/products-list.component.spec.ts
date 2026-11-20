import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { signal as ngSignal } from '@angular/core';
import { ProductsListComponent } from './products-list.component';
import { ProductsService } from '../../core/services/products.service';
import { CategoriesService } from '../../core/services/categories.service';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ToastService } from '../../core/services/toast.service';
import { ProductDto } from '../../core/models/product.models';

describe('ProductsListComponent', () => {
  let component: ProductsListComponent;
  let fixture: ComponentFixture<ProductsListComponent>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let categoriesServiceSpy: jasmine.SpyObj<CategoriesService>;
  let suppliersServiceSpy: jasmine.SpyObj<SuppliersService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;

  const mockProducts: ProductDto[] = [
    {
      id: 1,
      name: 'عطر رويال عود 100مل',
      categoryId: 1,
      categoryName: 'عطور شرقية',
      supplierId: 2,
      supplierName: 'شركة الأمل',
      defaultPurchasePrice: 550,
      sellingPrice: 850,
      barcodeNumber: '100001',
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
      lookupSuppliers: ngSignal([{ id: 2, name: 'شركة الأمل' }])
    });

    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);

    productsServiceSpy.getProducts.and.returnValue(of(mockProducts));
    categoriesServiceSpy.getLookup.and.returnValue(of([{ id: 1, name: 'عطور شرقية' }]));
    suppliersServiceSpy.getLookup.and.returnValue(of([{ id: 2, name: 'شركة الأمل' }]));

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

  it('should create the component and fetch products on init', () => {
    expect(component).toBeTruthy();
    expect(productsServiceSpy.getProducts).toHaveBeenCalled();
    expect(component.products().length).toBe(1);
  });

  it('should trigger debounced search on input change', fakeAsync(() => {
    component.onSearchChange('عود');
    expect(component.searchTerm()).toBe('عود');

    tick(350);
    expect(productsServiceSpy.getProducts).toHaveBeenCalledWith('عود', null, null);
  }));

  it('should filter by category and supplier', () => {
    component.onCategoryChange(1);
    expect(component.selectedCategoryId()).toBe(1);
    expect(productsServiceSpy.getProducts).toHaveBeenCalledWith('', 1, null);

    component.onSupplierChange(2);
    expect(component.selectedSupplierId()).toBe(2);
    expect(productsServiceSpy.getProducts).toHaveBeenCalledWith('', 1, 2);
  });

  it('should clear all filters', () => {
    component.searchTerm.set('عود');
    component.selectedCategoryId.set(1);
    component.selectedSupplierId.set(2);

    component.clearFilters();

    expect(component.searchTerm()).toBe('');
    expect(component.selectedCategoryId()).toBeNull();
    expect(component.selectedSupplierId()).toBeNull();
  });

  it('should open print label modal with selected product ID', () => {
    component.openPrintModal(42);

    expect(component.selectedPrintProductId()).toBe(42);
    expect(component.isPrintModalOpen()).toBeTrue();
  });

  it('should confirm and execute soft delete on product', () => {
    productsServiceSpy.deleteProduct.and.returnValue(of(undefined));

    component.confirmDelete(mockProducts[0]);
    expect(component.isDeleteModalOpen()).toBeTrue();
    expect(component.productToDelete()).toEqual(mockProducts[0]);

    component.executeDelete();

    expect(productsServiceSpy.deleteProduct).toHaveBeenCalledWith(1);
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
    expect(component.isDeleteModalOpen()).toBeFalse();
  });

  describe('Mobile Camera Barcode Scanner Integration (Products Page)', () => {
    it('should render camera button with md:hidden to keep it invisible on desktop layouts', () => {
      const button = fixture.nativeElement.querySelector('.camera-scanner-btn') as HTMLButtonElement;
      expect(button).toBeTruthy();
      expect(button.classList.contains('md:hidden')).toBeTrue();
      expect(button.getAttribute('title')).toContain('مسح الباركود');
    });

    it('should open camera scanner modal when camera button is clicked', () => {
      const button = fixture.nativeElement.querySelector('.camera-scanner-btn') as HTMLButtonElement;
      button.click();
      fixture.detectChanges();

      expect(component.isCameraScannerOpen()).toBeTrue();
      const modal = fixture.nativeElement.querySelector('app-camera-barcode-scanner-modal');
      expect(modal).toBeTruthy();
    });

    it('should close camera scanner modal on closeCameraScanner()', () => {
      component.openCameraScanner();
      expect(component.isCameraScannerOpen()).toBeTrue();

      component.closeCameraScanner();
      expect(component.isCameraScannerOpen()).toBeFalse();
    });

    it('should handle camera barcode detection, preserve leading zeros, and trigger product search', () => {
      component.openCameraScanner();
      expect(component.isCameraScannerOpen()).toBeTrue();

      // Barcode with leading zero: Code 128 / UPC-A format
      const rawBarcode = '001234567890';
      component.onCameraBarcodeDetected(rawBarcode);

      expect(component.isCameraScannerOpen()).toBeFalse();
      expect(component.searchTerm()).toBe('001234567890');
      expect(productsServiceSpy.getProducts).toHaveBeenCalledWith('001234567890', null, null);
      expect(toastServiceSpy.showSuccess).toHaveBeenCalledWith(jasmine.stringMatching(/001234567890/));
    });

    it('should preserve active category and supplier filters when camera barcode is scanned', () => {
      component.selectedCategoryId.set(1);
      component.selectedSupplierId.set(2);

      component.onCameraBarcodeDetected('6221000111222');

      expect(component.searchTerm()).toBe('6221000111222');
      expect(component.selectedCategoryId()).toBe(1);
      expect(component.selectedSupplierId()).toBe(2);
      expect(productsServiceSpy.getProducts).toHaveBeenCalledWith('6221000111222', 1, 2);
    });

    it('should clear search term and refresh product list when clearSearchTerm is called', () => {
      component.searchTerm.set('6221000111222');
      component.clearSearchTerm();

      expect(component.searchTerm()).toBe('');
      expect(productsServiceSpy.getProducts).toHaveBeenCalledWith('', null, null);
    });
  });
});
