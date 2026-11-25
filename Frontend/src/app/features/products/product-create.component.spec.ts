import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { signal } from '@angular/core';
import { ProductCreateComponent } from './product-create.component';
import { ProductsService } from '../../core/services/products.service';
import { CategoriesService } from '../../core/services/categories.service';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ToastService } from '../../core/services/toast.service';
import { IndustryContextService } from '../../core/services/industry-context.service';
import { ProductDto } from '../../core/models/product.models';

describe('ProductCreateComponent', () => {
  let component: ProductCreateComponent;
  let fixture: ComponentFixture<ProductCreateComponent>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let categoriesServiceSpy: jasmine.SpyObj<CategoriesService>;
  let suppliersServiceSpy: jasmine.SpyObj<SuppliersService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;
  let router: Router;

  beforeEach(async () => {
    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['createProduct']);
    categoriesServiceSpy = jasmine.createSpyObj('CategoriesService', ['getLookup'], {
      lookupCategories: signal([{ id: 1, name: 'عطور شرقية' }])
    });
    suppliersServiceSpy = jasmine.createSpyObj('SuppliersService', ['getLookup'], {
      lookupSuppliers: signal([{ id: 2, name: 'شركة الأمل' }])
    });
    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);

    categoriesServiceSpy.getLookup.and.returnValue(of([{ id: 1, name: 'عطور شرقية' }]));
    suppliersServiceSpy.getLookup.and.returnValue(of([{ id: 2, name: 'شركة الأمل' }]));

    await TestBed.configureTestingModule({
      imports: [ProductCreateComponent],
      providers: [
        provideRouter([]),
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: CategoriesService, useValue: categoriesServiceSpy },
        { provide: SuppliersService, useValue: suppliersServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    fixture = TestBed.createComponent(ProductCreateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the component with initial invalid form', () => {
    expect(component).toBeTruthy();
    expect(component.form.valid).toBeFalse();
  });

  it('should strictly exclude stock quantity and barcode inputs from form (DEC-03 & DEC-11)', () => {
    expect(component.form.contains('stockQuantity')).toBeFalse();
    expect(component.form.contains('availableQuantity')).toBeFalse();
    expect(component.form.contains('initialStock')).toBeFalse();
    expect(component.form.contains('barcode')).toBeFalse();
    expect(component.form.contains('barcodeNumber')).toBeFalse();
  });

  it('should validate required fields and commercial price rules while keeping category and supplier optional', () => {
    component.form.patchValue({
      name: '',
      categoryId: null,
      supplierId: null,
      defaultPurchasePrice: -10,
      sellingPrice: 0
    });

    expect(component.form.valid).toBeFalse();

    // Valid without category or supplier
    component.form.patchValue({
      name: 'عطر بدون مورد وتصنيف',
      categoryId: null,
      supplierId: null,
      defaultPurchasePrice: 150,
      sellingPrice: 250
    });

    expect(component.form.valid).toBeTrue();

    // Valid with both
    component.form.patchValue({
      name: 'عطر لافندر 100مل',
      categoryId: 1,
      supplierId: 2,
      defaultPurchasePrice: 200,
      sellingPrice: 350
    });

    expect(component.form.valid).toBeTrue();
  });

  it('should submit product without category or supplier', () => {
    const mockCreated: ProductDto = {
      id: 100,
      name: 'عطر مستقل',
      categoryId: null,
      categoryName: null,
      supplierId: null,
      supplierName: null,
      defaultPurchasePrice: 100,
      sellingPrice: 200,
      barcodeNumber: null,
      createdAtUtc: '2026-11-05T12:00:00Z',
      lastModifiedAtUtc: null
    };

    productsServiceSpy.createProduct.and.returnValue(of(mockCreated));

    component.form.setValue({
      name: 'عطر مستقل',
      categoryId: null,
      supplierId: null,
      defaultPurchasePrice: 100,
      sellingPrice: 200
    });

    component.onSubmit();

    expect(productsServiceSpy.createProduct).toHaveBeenCalledWith({
      name: 'عطر مستقل',
      categoryId: null,
      supplierId: null,
      defaultPurchasePrice: 100,
      sellingPrice: 200
    });
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/products', 100]);
  });

  it('should submit valid product and navigate to product details', () => {
    const mockCreated: ProductDto = {
      id: 99,
      name: 'عطر لافندر 100مل',
      categoryId: 1,
      categoryName: 'عطور شرقية',
      supplierId: 2,
      supplierName: 'شركة الأمل',
      defaultPurchasePrice: 200,
      sellingPrice: 350,
      barcodeNumber: null,
      createdAtUtc: '2026-11-05T12:00:00Z',
      lastModifiedAtUtc: null
    };

    productsServiceSpy.createProduct.and.returnValue(of(mockCreated));

    component.form.setValue({
      name: 'عطر لافندر 100مل',
      categoryId: 1,
      supplierId: 2,
      defaultPurchasePrice: 200,
      sellingPrice: 350
    });

    component.onSubmit();

    expect(productsServiceSpy.createProduct).toHaveBeenCalledWith({
      name: 'عطر لافندر 100مل',
      categoryId: 1,
      supplierId: 2,
      defaultPurchasePrice: 200,
      sellingPrice: 350
    });
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/products', 99]);
  });

  it('should handle 409 Conflict duplicate name error', () => {
    productsServiceSpy.createProduct.and.returnValue(
      throwError(() => ({ status: 409, parsedError: { detail: 'Product exists' } }))
    );

    component.form.setValue({
      name: 'عطر مكرر',
      categoryId: 1,
      supplierId: 2,
      defaultPurchasePrice: 100,
      sellingPrice: 200
    });

    component.onSubmit();

    expect(component.nameConflictError()).toContain('يوجد منتج آخر مسجل بالفعل بنفس الاسم');
  });

  it('should include industry attributesJson, productKind, allowOpenPrice, and externalBarcode when active', () => {
    productsServiceSpy.createProduct.and.returnValue(of({
      id: 205,
      name: 'تغليف هدايا',
      categoryId: null,
      categoryName: null,
      supplierId: null,
      supplierName: null,
      defaultPurchasePrice: 0,
      sellingPrice: 0,
      barcodeNumber: null,
      createdAtUtc: '2026-11-24T12:00:00Z',
      lastModifiedAtUtc: null,
      productKind: 'Service',
      allowOpenPrice: true
    }));

    component.onAttributesChange({
      attributesJson: '{"productKind":"Service","isService":true,"allowOpenPrice":true}',
      productKind: 'Service',
      allowOpenPrice: true,
      externalBarcode: null
    });

    component.form.setValue({
      name: 'تغليف هدايا',
      categoryId: null,
      supplierId: null,
      defaultPurchasePrice: 0,
      sellingPrice: 0
    });

    expect(component.form.valid).toBeTrue();
    component.onSubmit();

    expect(productsServiceSpy.createProduct).toHaveBeenCalledWith({
      name: 'تغليف هدايا',
      categoryId: null,
      supplierId: null,
      defaultPurchasePrice: 0,
      sellingPrice: 0,
      attributesJson: '{"productKind":"Service","isService":true,"allowOpenPrice":true}',
      productKind: 'Service',
      allowOpenPrice: true
    });
  });
});
