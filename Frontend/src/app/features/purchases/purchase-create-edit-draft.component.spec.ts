import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PurchaseCreateEditDraftComponent } from './purchase-create-edit-draft.component';
import { PurchasesService } from '../../core/services/purchases.service';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ProductsService } from '../../core/services/products.service';
import { ToastService } from '../../core/services/toast.service';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ProductDto } from '../../core/models/product.models';
import { PurchaseInvoiceDto } from '../../core/models/purchase.models';

describe('PurchaseCreateEditDraftComponent', () => {
  let component: PurchaseCreateEditDraftComponent;
  let fixture: ComponentFixture<PurchaseCreateEditDraftComponent>;
  let purchasesServiceSpy: jasmine.SpyObj<PurchasesService>;
  let suppliersServiceSpy: jasmine.SpyObj<SuppliersService>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;
  let router: Router;

  const mockProduct: ProductDto = {
    id: 1,
    name: 'عطر رويال عود 100مل',
    categoryId: 2,
    categoryName: 'عطور شرقية',
    supplierId: 5,
    supplierName: 'شركة الأمل',
    defaultPurchasePrice: 500,
    sellingPrice: 850,
    barcodeNumber: '100001',
    createdAtUtc: '2026-11-01T10:00:00Z',
    lastModifiedAtUtc: null
  };

  beforeEach(async () => {
    purchasesServiceSpy = jasmine.createSpyObj('PurchasesService', [
      'createPurchase',
      'updatePurchase',
      'getPurchaseById',
      'confirmReceiving'
    ]);
    suppliersServiceSpy = jasmine.createSpyObj('SuppliersService', ['getLookup']);
    suppliersServiceSpy.getLookup.and.returnValue(of([{ id: 5, name: 'شركة الأمل' }]));

    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['getProducts']);
    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showInfo', 'showError']);

    await TestBed.configureTestingModule({
      imports: [PurchaseCreateEditDraftComponent],
      providers: [
        provideRouter([]),
        { provide: PurchasesService, useValue: purchasesServiceSpy },
        { provide: SuppliersService, useValue: suppliersServiceSpy },
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    fixture = TestBed.createComponent(PurchaseCreateEditDraftComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and initialize empty draft form', () => {
    expect(component).toBeTruthy();
    expect(component.isEditMode()).toBeFalse();
    expect(component.lineItems().length).toBe(0);
    expect(component.isSaveDisabled()).toBeTrue();
  });

  it('should add scanned product to line items and calculate line total', () => {
    productsServiceSpy.getProducts.and.returnValue(of([mockProduct]));

    component.scannerInput.set('100001');
    component.handleScannerSearch(new Event('submit'));

    expect(productsServiceSpy.getProducts).toHaveBeenCalledWith('100001');
    expect(component.lineItems().length).toBe(1);
    expect(component.lineItems()[0].productId).toBe(1);
    expect(component.lineItems()[0].quantity).toBe(1);
    expect(component.lineItems()[0].actualPurchasePricePerUnit).toBe(500);
    expect(component.lineItems()[0].lineTotal).toBe(500);
    expect(component.calculatedTotalAmount()).toBe(500);
  });

  it('should aggregate quantity when adding existing product again', () => {
    component.addProductToLines(mockProduct);
    expect(component.lineItems()[0].quantity).toBe(1);

    component.addProductToLines(mockProduct);
    expect(component.lineItems()[0].quantity).toBe(2);
    expect(component.lineItems()[0].lineTotal).toBe(1000);
    expect(component.calculatedTotalAmount()).toBe(1000);
  });

  it('should save draft successfully and navigate to /purchases', () => {
    const createdDto: PurchaseInvoiceDto = {
      id: 99,
      invoiceNumber: 'PI-2026-0099',
      supplierId: 5,
      supplierName: 'شركة الأمل',
      invoiceDate: '2026-11-05T00:00:00Z',
      totalAmount: 500,
      status: 'Draft',
      receivedAtUtc: null,
      cancelledAtUtc: null,
      cancelledByUserId: null,
      cancellationReason: null,
      createdAtUtc: '2026-11-05T10:00:00Z',
      items: []
    };
    purchasesServiceSpy.createPurchase.and.returnValue(of(createdDto));

    component.purchaseForm.patchValue({
      invoiceNumber: 'PI-2026-0099',
      supplierId: 5,
      invoiceDate: '2026-11-05'
    });
    component.addProductToLines(mockProduct);

    component.saveInvoice(false);

    expect(purchasesServiceSpy.createPurchase).toHaveBeenCalled();
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/purchases']);
  });

  it('should save and confirm receiving immediately (DEC-11)', () => {
    const createdDto: PurchaseInvoiceDto = {
      id: 99,
      invoiceNumber: 'PI-2026-0099',
      supplierId: 5,
      supplierName: 'شركة الأمل',
      invoiceDate: '2026-11-05T00:00:00Z',
      totalAmount: 500,
      status: 'Draft',
      receivedAtUtc: null,
      cancelledAtUtc: null,
      cancelledByUserId: null,
      cancellationReason: null,
      createdAtUtc: '2026-11-05T10:00:00Z',
      items: []
    };
    purchasesServiceSpy.createPurchase.and.returnValue(of(createdDto));
    purchasesServiceSpy.confirmReceiving.and.returnValue(of({
      ...createdDto,
      status: 'Received',
      receivedAtUtc: '2026-11-05T11:00:00Z'
    }));

    component.purchaseForm.patchValue({
      invoiceNumber: 'PI-2026-0099',
      supplierId: 5,
      invoiceDate: '2026-11-05'
    });
    component.addProductToLines(mockProduct);

    component.saveInvoice(true);

    expect(purchasesServiceSpy.createPurchase).toHaveBeenCalled();
    expect(purchasesServiceSpy.confirmReceiving).toHaveBeenCalledWith(99);
    expect(router.navigate).toHaveBeenCalledWith(['/purchases', 99]);
  });

  it('should handle 409 conflict when invoice number already exists (DEC-05)', () => {
    purchasesServiceSpy.createPurchase.and.returnValue(
      throwError(() => ({
        status: 409,
        parsedError: { detail: 'Invoice number already exists across suppliers' }
      }))
    );

    component.purchaseForm.patchValue({
      invoiceNumber: 'DUPLICATE-001',
      supplierId: 5,
      invoiceDate: '2026-11-05'
    });
    component.addProductToLines(mockProduct);

    component.saveInvoice(false);

    expect(component.conflictError()).toContain('already exists');
    expect(toastServiceSpy.showError).toHaveBeenCalled();
  });
});
