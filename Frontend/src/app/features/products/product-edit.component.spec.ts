import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { signal } from '@angular/core';
import { ProductEditComponent } from './product-edit.component';
import { ProductsService } from '../../core/services/products.service';
import { CategoriesService } from '../../core/services/categories.service';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ToastService } from '../../core/services/toast.service';
import { ProductDto } from '../../core/models/product.models';

describe('ProductEditComponent', () => {
  let component: ProductEditComponent;
  let fixture: ComponentFixture<ProductEditComponent>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let categoriesServiceSpy: jasmine.SpyObj<CategoriesService>;
  let suppliersServiceSpy: jasmine.SpyObj<SuppliersService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;
  let router: Router;

  const mockProduct: ProductDto = {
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
  };

  beforeEach(async () => {
    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['getProductById', 'updateProduct']);
    categoriesServiceSpy = jasmine.createSpyObj('CategoriesService', ['getLookup'], {
      lookupCategories: signal([{ id: 1, name: 'عطور شرقية' }])
    });
    suppliersServiceSpy = jasmine.createSpyObj('SuppliersService', ['getLookup'], {
      lookupSuppliers: signal([{ id: 2, name: 'شركة الأمل' }])
    });
    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);

    productsServiceSpy.getProductById.and.returnValue(of(mockProduct));
    productsServiceSpy.updateProduct.and.returnValue(of({ ...mockProduct, sellingPrice: 890 }));
    categoriesServiceSpy.getLookup.and.returnValue(of([{ id: 1, name: 'عطور شرقية' }]));
    suppliersServiceSpy.getLookup.and.returnValue(of([{ id: 2, name: 'شركة الأمل' }]));

    await TestBed.configureTestingModule({
      imports: [ProductEditComponent],
      providers: [
        provideRouter([]),
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: CategoriesService, useValue: categoriesServiceSpy },
        { provide: SuppliersService, useValue: suppliersServiceSpy },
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

    router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    fixture = TestBed.createComponent(ProductEditComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load existing product data on init and prefill form', () => {
    expect(component).toBeTruthy();
    expect(productsServiceSpy.getProductById).toHaveBeenCalledWith(1);
    expect(component.product()).toEqual(mockProduct);
    expect(component.form.get('name')?.value).toBe('عطر رويال عود 100مل');
    expect(component.form.get('sellingPrice')?.value).toBe(850);
  });

  it('should submit updated commercial attributes and navigate back', () => {
    component.form.patchValue({
      sellingPrice: 890
    });

    component.onSubmit();

    expect(productsServiceSpy.updateProduct).toHaveBeenCalledWith(1, {
      name: 'عطر رويال عود 100مل',
      categoryId: 1,
      supplierId: 2,
      defaultPurchasePrice: 550,
      sellingPrice: 890
    });
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/products', 1]);
  });

  it('should submit updated product with cleared category and supplier', () => {
    component.form.patchValue({
      categoryId: null,
      supplierId: null
    });

    component.onSubmit();

    expect(productsServiceSpy.updateProduct).toHaveBeenCalledWith(1, {
      name: 'عطر رويال عود 100مل',
      categoryId: null,
      supplierId: null,
      defaultPurchasePrice: 550,
      sellingPrice: 850
    });
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
  });
});
