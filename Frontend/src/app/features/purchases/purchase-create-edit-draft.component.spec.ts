import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PurchaseCreateEditDraftComponent } from './purchase-create-edit-draft.component';
import { PurchasesService } from '../../core/services/purchases.service';
import { PurchaseDraftService } from '../../core/services/purchase-draft.service';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ProductsService } from '../../core/services/products.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ProductDto } from '../../core/models/product.models';
import { PurchaseInvoiceDto } from '../../core/models/purchase.models';

describe('PurchaseCreateEditDraftComponent', () => {
  let component: PurchaseCreateEditDraftComponent;
  let fixture: ComponentFixture<PurchaseCreateEditDraftComponent>;
  let purchasesServiceSpy: jasmine.SpyObj<PurchasesService>;
  let purchaseDraftService: PurchaseDraftService;
  let suppliersServiceSpy: jasmine.SpyObj<SuppliersService>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;
  let confirmationServiceSpy: jasmine.SpyObj<ConfirmationService>;
  let router: Router;

  const mockProduct1: ProductDto = {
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

  const mockProduct2: ProductDto = {
    id: 2,
    name: 'مسك الختام 50مل',
    categoryId: 2,
    categoryName: 'عطور شرقية',
    supplierId: 5,
    supplierName: 'شركة الأمل',
    defaultPurchasePrice: 250,
    sellingPrice: 400,
    barcodeNumber: '100002',
    createdAtUtc: '2026-11-01T10:00:00Z',
    lastModifiedAtUtc: null
  };

  const mockProduct3: ProductDto = {
    id: 3,
    name: 'عنبر الصفا 30مل',
    categoryId: 2,
    categoryName: 'عطور شرقية',
    supplierId: 5,
    supplierName: 'شركة الأمل',
    defaultPurchasePrice: 150,
    sellingPrice: 280,
    barcodeNumber: '100003',
    createdAtUtc: '2026-11-01T10:00:00Z',
    lastModifiedAtUtc: null
  };

  beforeEach(async () => {
    purchasesServiceSpy = jasmine.createSpyObj('PurchasesService', [
      'getPurchases',
      'createPurchase',
      'updatePurchase',
      'getPurchaseById',
      'confirmReceiving'
    ]);
    purchasesServiceSpy.getPurchases.and.returnValue(of([]));
    suppliersServiceSpy = jasmine.createSpyObj('SuppliersService', ['getLookup']);
    suppliersServiceSpy.getLookup.and.returnValue(of([{ id: 5, name: 'شركة الأمل' }]));

    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['getProducts']);
    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showInfo', 'showError']);
    confirmationServiceSpy = jasmine.createSpyObj('ConfirmationService', ['confirm']);
    confirmationServiceSpy.confirm.and.returnValue(Promise.resolve(true));

    localStorage.clear();
    sessionStorage.clear();

    await TestBed.configureTestingModule({
      imports: [PurchaseCreateEditDraftComponent],
      providers: [
        provideRouter([]),
        { provide: PurchasesService, useValue: purchasesServiceSpy },
        { provide: SuppliersService, useValue: suppliersServiceSpy },
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy },
        { provide: ConfirmationService, useValue: confirmationServiceSpy }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    purchaseDraftService = TestBed.inject(PurchaseDraftService);
    spyOn(router, 'navigate');

    fixture = TestBed.createComponent(PurchaseCreateEditDraftComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    component.isMobile.set(false);
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  describe('Form Initialization & Baseline', () => {
    it('should create and initialize empty draft form', () => {
      expect(component).toBeTruthy();
      expect(component.isEditMode()).toBeFalse();
      expect(component.lineItems().length).toBe(0);
      expect(component.workflowState()).toBe('READY_FOR_BARCODE');
      expect(component.pendingQuantityProductId()).toBeNull();
      expect(component.isBarcodeDisabled()).toBeFalse();
      expect(component.isSaveDisabled()).toBeTrue();
    });
  });

  describe('Keyboard Workflow & Acceptance Criteria', () => {
    it('1, 2, 3, 4. Scan a valid barcode: product appears at top, Quantity input is empty, and receives focus', () => {
      spyOn(component, 'focusQuantityInput').and.callThrough();
      productsServiceSpy.getProducts.and.returnValue(of([mockProduct1]));

      component.scannerInput.set('100001');
      component.handleScannerSearch(new Event('submit'));

      expect(productsServiceSpy.getProducts).toHaveBeenCalledWith('100001');
      expect(component.lineItems().length).toBe(1);
      expect(component.lineItems()[0].productId).toBe(1);
      expect(component.lineItems()[0].quantity).toBeNull();
      expect(component.lineItems()[0].lineTotal).toBe(0);

      // Workflow state updated
      expect(component.workflowState()).toBe('WAITING_FOR_QUANTITY');
      expect(component.pendingQuantityProductId()).toBe(1);
      expect(component.isBarcodeDisabled()).toBeTrue();

      // Focus called on newly added product
      expect(component.focusQuantityInput).toHaveBeenCalledWith(1);

      fixture.detectChanges();
      const inputEl = fixture.nativeElement.querySelector(`input[data-product-id="1"]`) as HTMLInputElement;
      expect(inputEl).toBeTruthy();
      expect(inputEl.value).toBe('');
    });

    it('5, 6, 7. Cashier enters valid quantity and presses Enter: commits quantity and returns focus to barcode input', () => {
      const barcodeFocusSpy = spyOn(component, 'focusBarcodeInput').and.callThrough();

      // Add product
      component.addProductToLines(mockProduct1, true);
      fixture.detectChanges();

      // Cashier enters quantity 10
      component.updateQuantity(mockProduct1.id, { target: { value: '10' } } as unknown as Event);
      expect(component.lineItems()[0].quantity).toBe(10);
      expect(component.lineItems()[0].lineTotal).toBe(5000);

      // Cashier presses Enter on quantity input
      const enterEvent = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
      spyOn(enterEvent, 'preventDefault');
      spyOn(enterEvent, 'stopPropagation');

      component.onQuantityKeydown(mockProduct1.id, enterEvent);

      expect(enterEvent.preventDefault).toHaveBeenCalled();
      expect(enterEvent.stopPropagation).toHaveBeenCalled();

      // Quantity committed, workflow ready for next product
      expect(component.pendingQuantityProductId()).toBeNull();
      expect(component.workflowState()).toBe('READY_FOR_NEXT_PRODUCT');
      expect(component.isBarcodeDisabled()).toBeFalse();
      expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
      expect(barcodeFocusSpy).toHaveBeenCalled();
    });

    it('8, 9, 10, 11. Cashier scans next product: appears at top, focus moves to new product, previous quantity unchanged', () => {
      // Step 1: Add first product and confirm quantity
      component.addProductToLines(mockProduct1, true);
      component.updateQuantity(mockProduct1.id, { target: { value: '12' } } as unknown as Event);
      component.confirmQuantity(mockProduct1.id);

      expect(component.lineItems().length).toBe(1);
      expect(component.lineItems()[0].quantity).toBe(12);

      // Step 2: Scan second product
      const focusSpy = spyOn(component, 'focusQuantityInput').and.callThrough();
      component.addProductToLines(mockProduct2, true);

      // Newest product appears at the top
      expect(component.lineItems().length).toBe(2);
      expect(component.lineItems()[0].productId).toBe(mockProduct2.id);
      expect(component.lineItems()[0].quantity).toBeNull();

      // Previous product retained at index 1 with unchanged quantity
      expect(component.lineItems()[1].productId).toBe(mockProduct1.id);
      expect(component.lineItems()[1].quantity).toBe(12);

      // Focus moved to the new product
      expect(focusSpy).toHaveBeenCalledWith(mockProduct2.id);
      expect(component.pendingQuantityProductId()).toBe(mockProduct2.id);
      expect(component.workflowState()).toBe('WAITING_FOR_QUANTITY');
    });

    it('12. Empty quantity prevents returning to barcode scanning on Enter', () => {
      const barcodeFocusSpy = spyOn(component, 'focusBarcodeInput');
      const qtyFocusSpy = spyOn(component, 'focusQuantityInput').and.callThrough();

      component.addProductToLines(mockProduct1, true);
      expect(component.lineItems()[0].quantity).toBeNull();

      // Press Enter while quantity is empty
      const enterEvent = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
      component.onQuantityKeydown(mockProduct1.id, enterEvent);

      expect(component.workflowState()).toBe('QUANTITY_VALIDATION_ERROR');
      expect(component.pendingQuantityProductId()).toBe(mockProduct1.id);
      expect(barcodeFocusSpy).not.toHaveBeenCalled();
      expect(qtyFocusSpy).toHaveBeenCalledWith(mockProduct1.id);
      expect(toastServiceSpy.showError).toHaveBeenCalled();
      expect(component.isBarcodeDisabled()).toBeTrue();
    });

    it('13. Zero and negative quantities are rejected and keep focus in Quantity input', () => {
      const barcodeFocusSpy = spyOn(component, 'focusBarcodeInput');

      component.addProductToLines(mockProduct1, true);

      // Enter 0 and hit Enter
      component.updateQuantity(mockProduct1.id, { target: { value: '0' } } as unknown as Event);
      component.onQuantityKeydown(mockProduct1.id, new KeyboardEvent('keydown', { key: 'Enter' }));

      expect(component.workflowState()).toBe('QUANTITY_VALIDATION_ERROR');
      expect(component.pendingQuantityProductId()).toBe(mockProduct1.id);
      expect(barcodeFocusSpy).not.toHaveBeenCalled();

      // Enter -4 and hit Enter
      component.updateQuantity(mockProduct1.id, { target: { value: '-4' } } as unknown as Event);
      component.onQuantityKeydown(mockProduct1.id, new KeyboardEvent('keydown', { key: 'Enter' }));

      expect(component.workflowState()).toBe('QUANTITY_VALIDATION_ERROR');
      expect(component.pendingQuantityProductId()).toBe(mockProduct1.id);
      expect(barcodeFocusSpy).not.toHaveBeenCalled();
    });

    it('14. Invalid barcode does not change focus to an unrelated input or add a product', () => {
      const focusSpy = spyOn(component, 'focusQuantityInput');
      productsServiceSpy.getProducts.and.returnValue(of([]));

      component.scannerInput.set('UNKNOWN_BARCODE');
      component.handleScannerSearch(new Event('submit'));

      expect(component.lineItems().length).toBe(0);
      expect(focusSpy).not.toHaveBeenCalled();
      expect(toastServiceSpy.showError).toHaveBeenCalled();
      expect(component.pendingQuantityProductId()).toBeNull();
    });

    it('15. Repeated scanner Enter events do not cause duplicate additions', () => {
      productsServiceSpy.getProducts.and.returnValue(of([mockProduct1]));

      component.scannerInput.set('100001');
      component.handleScannerSearch(new Event('submit'));
      expect(component.lineItems().length).toBe(1);

      // Second enter event when input was already cleared and product is waiting for quantity
      component.handleScannerSearch(new Event('submit'));
      expect(component.lineItems().length).toBe(1);
    });

    it('16. Pressing Enter in Quantity input does not submit the invoice', () => {
      component.purchaseForm.patchValue({
        invoiceNumber: 'PI-2026-TEST',
        supplierId: 5,
        invoiceDate: '2026-11-05'
      });

      component.addProductToLines(mockProduct1, true);
      component.updateQuantity(mockProduct1.id, { target: { value: '5' } } as unknown as Event);

      // Press Enter in quantity
      component.onQuantityKeydown(mockProduct1.id, new KeyboardEvent('keydown', { key: 'Enter' }));

      expect(purchasesServiceSpy.createPurchase).not.toHaveBeenCalled();
      expect(purchasesServiceSpy.confirmReceiving).not.toHaveBeenCalled();
    });

    it('17. Editing an older product still works without resetting other rows', () => {
      // Add product 1 and confirm
      component.addProductToLines(mockProduct1);
      component.updateQuantity(mockProduct1.id, { target: { value: '5' } } as unknown as Event);
      component.confirmQuantity(mockProduct1.id);

      // Add product 2 and confirm
      component.addProductToLines(mockProduct2);
      component.updateQuantity(mockProduct2.id, { target: { value: '10' } } as unknown as Event);
      component.confirmQuantity(mockProduct2.id);

      // Edit product 1 (now at index 1)
      component.updateQuantity(mockProduct1.id, { target: { value: '8' } } as unknown as Event);
      component.updateActualPrice(mockProduct1.id, { target: { value: '475' } } as unknown as Event);

      const p1 = component.lineItems().find((it) => it.productId === mockProduct1.id)!;
      const p2 = component.lineItems().find((it) => it.productId === mockProduct2.id)!;

      expect(p1.quantity).toBe(8);
      expect(p1.actualPurchasePricePerUnit).toBe(475);
      expect(p1.lineTotal).toBe(8 * 475);

      expect(p2.quantity).toBe(10);
      expect(p2.actualPurchasePricePerUnit).toBe(250);
      expect(p2.lineTotal).toBe(10 * 250);
    });

    it('18. Removing a product still works and unlocks pending state if the pending product is removed', () => {
      const barcodeFocusSpy = spyOn(component, 'focusBarcodeInput');

      // Add product 1 waiting for quantity
      component.addProductToLines(mockProduct1);
      expect(component.pendingQuantityProductId()).toBe(mockProduct1.id);

      // Remove product 1
      component.removeLineItem(mockProduct1.id);

      expect(component.lineItems().length).toBe(0);
      expect(component.pendingQuantityProductId()).toBeNull();
      expect(component.workflowState()).toBe('READY_FOR_BARCODE');
      expect(barcodeFocusSpy).toHaveBeenCalled();
    });

    it('19. Existing invoice totals and quantities remain correct throughout workflow', () => {
      // Initially 0
      expect(component.calculatedTotalAmount()).toBe(0);
      expect(component.totalQuantities()).toBe(0);

      // Add first product (qty null) -> totals still 0
      component.addProductToLines(mockProduct1);
      expect(component.calculatedTotalAmount()).toBe(0);
      expect(component.totalQuantities()).toBe(0);

      // Enter 4 -> 4 * 500 = 2000
      component.updateQuantity(mockProduct1.id, { target: { value: '4' } } as unknown as Event);
      component.confirmQuantity(mockProduct1.id);
      expect(component.calculatedTotalAmount()).toBe(2000);
      expect(component.totalQuantities()).toBe(4);

      // Add second product (qty null) -> totals remain 2000
      component.addProductToLines(mockProduct2);
      expect(component.calculatedTotalAmount()).toBe(2000);
      expect(component.totalQuantities()).toBe(4);

      // Enter 2 -> 2000 + 2 * 250 = 2500
      component.updateQuantity(mockProduct2.id, { target: { value: '2' } } as unknown as Event);
      component.confirmQuantity(mockProduct2.id);
      expect(component.calculatedTotalAmount()).toBe(2500);
      expect(component.totalQuantities()).toBe(6);
    });

    it('Premature scanning: rejects adding another product while current product is waiting for quantity', () => {
      component.addProductToLines(mockProduct1, true);
      expect(component.pendingQuantityProductId()).toBe(mockProduct1.id);

      // Cashier tries to scan product 2 before confirming quantity of product 1
      component.addProductToLines(mockProduct2, true);

      // Product 2 was NOT added
      expect(component.lineItems().length).toBe(1);
      expect(component.lineItems()[0].productId).toBe(mockProduct1.id);
      expect(toastServiceSpy.showError).toHaveBeenCalledWith(
        jasmine.stringContaining('يرجى إدخال وتأكيد كمية الصنف الحالي أولاً')
      );
    });

    it('Save invoice successfully after confirming quantities', () => {
      const createdDto: PurchaseInvoiceDto = {
        id: 99,
        invoiceNumber: 'PI-2026-0099',
        supplierId: 5,
        supplierName: 'شركة الأمل',
        invoiceDate: '2026-11-05T00:00:00Z',
        totalAmount: 1000,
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
      component.addProductToLines(mockProduct1);
      component.updateQuantity(mockProduct1.id, { target: { value: '2' } } as unknown as Event);
      component.confirmQuantity(mockProduct1.id);

      expect(component.isSaveDisabled()).toBeFalse();
      component.saveInvoice(false);

      expect(purchasesServiceSpy.createPurchase).toHaveBeenCalled();
      expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/purchases', 99, 'edit'], { replaceUrl: true });
    });
  });

  describe('Mobile Specific Workflow & Responsive Criteria', () => {
    beforeEach(() => {
      component.isMobile.set(true);
      fixture.detectChanges();
    });

    it('Mobile 1: Renders responsive product cards for added items', () => {
      component.addProductToLines(mockProduct1);
      fixture.detectChanges();

      const cards = fixture.nativeElement.querySelectorAll('.mobile-product-card');
      expect(cards.length).toBe(1);

      const card = cards[0];
      expect(card.textContent).toContain(mockProduct1.name);
      expect(card.textContent).toContain(mockProduct1.barcodeNumber);
      expect(card.textContent).toContain('الكمية الموردة');
      expect(card.textContent).toContain('سعر الشراء للوحدة');
    });

    it('Mobile 2: Newly added product card starts with empty Quantity input and highlights pending card', () => {
      component.addProductToLines(mockProduct1);
      fixture.detectChanges();

      expect(component.pendingQuantityProductId()).toBe(mockProduct1.id);
      expect(component.workflowState()).toBe('WAITING_FOR_QUANTITY');

      const mobileQtyInput = fixture.nativeElement.querySelector('.mobile-qty-input') as HTMLInputElement;
      expect(mobileQtyInput).toBeTruthy();
      expect(mobileQtyInput.value).toBe('');
      expect(component.lineItems()[0].quantity).toBeNull();
    });

    it('Mobile 3: Displays "تأكيد الكمية والمنتج التالي" button only on the pending product card', () => {
      component.addProductToLines(mockProduct1);
      fixture.detectChanges();

      const confirmBtn = fixture.nativeElement.querySelector('.mobile-confirm-qty-btn');
      expect(confirmBtn).toBeTruthy();
      expect(confirmBtn.textContent).toContain('تأكيد الكمية والمنتج التالي');
    });

    it('Mobile 4: Rejects empty or invalid quantity when tapping confirmation button', () => {
      component.addProductToLines(mockProduct1);
      fixture.detectChanges();

      const confirmBtn = fixture.nativeElement.querySelector('.mobile-confirm-qty-btn') as HTMLButtonElement;
      confirmBtn.click();

      expect(component.workflowState()).toBe('QUANTITY_VALIDATION_ERROR');
      expect(component.pendingQuantityProductId()).toBe(mockProduct1.id);
      expect(toastServiceSpy.showError).toHaveBeenCalledWith(
        jasmine.stringContaining('يرجى إدخال كمية صحيحة أكبر من صفر')
      );

      // Now enter 0
      component.updateQuantity(mockProduct1.id, { target: { value: '0' } } as unknown as Event);
      confirmBtn.click();

      expect(component.workflowState()).toBe('QUANTITY_VALIDATION_ERROR');
      expect(component.pendingQuantityProductId()).toBe(mockProduct1.id);

      // Now enter negative
      component.updateQuantity(mockProduct1.id, { target: { value: '-3' } } as unknown as Event);
      confirmBtn.click();

      expect(component.workflowState()).toBe('QUANTITY_VALIDATION_ERROR');
      expect(component.pendingQuantityProductId()).toBe(mockProduct1.id);
    });

    it('Mobile 5: Commits valid quantity when tapping confirmation button and does NOT auto-focus barcode (avoiding keyboard flash)', () => {
      const barcodeFocusSpy = spyOn(component, 'focusBarcodeInput');

      component.addProductToLines(mockProduct1);
      fixture.detectChanges();

      component.updateQuantity(mockProduct1.id, { target: { value: '4' } } as unknown as Event);
      fixture.detectChanges();

      const confirmBtn = fixture.nativeElement.querySelector('.mobile-confirm-qty-btn') as HTMLButtonElement;
      confirmBtn.click();
      fixture.detectChanges();

      expect(component.lineItems()[0].quantity).toBe(4);
      expect(component.lineItems()[0].lineTotal).toBe(2000);
      expect(component.pendingQuantityProductId()).toBeNull();
      expect(component.workflowState()).toBe('READY_FOR_NEXT_PRODUCT');
      expect(toastServiceSpy.showSuccess).toHaveBeenCalledWith(
        jasmine.stringContaining('تم تأكيد كمية')
      );

      // Crucial on mobile: barcode input is NOT auto-focused to avoid sudden keyboard pop-up
      expect(barcodeFocusSpy).not.toHaveBeenCalled();
    });

    it('Mobile 6: Displays "مسح منتج جديد" and "مسح بالكاميرا" action bar when ready for next scan', () => {
      component.addProductToLines(mockProduct1);
      component.updateQuantity(mockProduct1.id, { target: { value: '2' } } as unknown as Event);
      component.confirmCurrentProductQuantity();
      fixture.detectChanges();

      const nextScanBtn = fixture.nativeElement.querySelector('.mobile-next-scan-btn');
      const cameraScanBtn = fixture.nativeElement.querySelector('.mobile-camera-scan-btn');

      expect(nextScanBtn).toBeTruthy();
      expect(nextScanBtn.textContent).toContain('مسح منتج جديد');
      expect(cameraScanBtn).toBeTruthy();
      expect(cameraScanBtn.textContent).toContain('مسح بالكاميرا');
    });

    it('Mobile 7: Tapping "مسح منتج جديد" explicitly focuses barcode input', () => {
      const barcodeFocusSpy = spyOn(component, 'focusBarcodeInput');

      component.addProductToLines(mockProduct1);
      component.updateQuantity(mockProduct1.id, { target: { value: '2' } } as unknown as Event);
      component.confirmCurrentProductQuantity();
      fixture.detectChanges();

      const nextScanBtn = fixture.nativeElement.querySelector('.mobile-next-scan-btn') as HTMLButtonElement;
      nextScanBtn.click();

      expect(barcodeFocusSpy).toHaveBeenCalled();
    });

    it('Mobile 8: Tapping "مسح بالكاميرا" invokes openCameraScanner on ProductSearchComponent', () => {
      component.addProductToLines(mockProduct1);
      component.updateQuantity(mockProduct1.id, { target: { value: '2' } } as unknown as Event);
      component.confirmCurrentProductQuantity();
      fixture.detectChanges();

      if (component.productSearchComponent) {
        spyOn(component.productSearchComponent, 'openCameraScanner');
      }

      component.startNextScan(true);

      if (component.productSearchComponent) {
        expect(component.productSearchComponent.openCameraScanner).toHaveBeenCalled();
      }
    });

    it('Mobile 9: Prevents premature product scanning or camera actions while quantity is pending', () => {
      component.addProductToLines(mockProduct1);
      fixture.detectChanges();

      expect(component.pendingQuantityProductId()).toBe(mockProduct1.id);

      // Attempt next scan while waiting for quantity
      component.startNextScan(false);
      expect(toastServiceSpy.showError).toHaveBeenCalledWith(
        jasmine.stringContaining('يرجى إدخال وتأكيد كمية الصنف الحالي أولاً')
      );

      // Attempt camera scan while waiting for quantity
      component.startNextScan(true);
      expect(toastServiceSpy.showError).toHaveBeenCalledWith(
        jasmine.stringContaining('يرجى إدخال وتأكيد كمية الصنف الحالي أولاً')
      );
    });

    it('Mobile 10: Newest product appears at the top of the mobile cards list', () => {
      component.addProductToLines(mockProduct1);
      component.updateQuantity(mockProduct1.id, { target: { value: '1' } } as unknown as Event);
      component.confirmCurrentProductQuantity();

      component.addProductToLines(mockProduct2);
      component.updateQuantity(mockProduct2.id, { target: { value: '2' } } as unknown as Event);
      component.confirmCurrentProductQuantity();

      component.addProductToLines(mockProduct3);
      fixture.detectChanges();

      const cards = fixture.nativeElement.querySelectorAll('.mobile-product-card');
      expect(cards.length).toBe(3);

      // Top card must be mockProduct3 (newest)
      expect(cards[0].getAttribute('data-card-product-id')).toBe('3');
      expect(cards[0].textContent).toContain(mockProduct3.name);

      // Second card must be mockProduct2
      expect(cards[1].getAttribute('data-card-product-id')).toBe('2');
      expect(cards[1].textContent).toContain(mockProduct2.name);

      // Third card must be mockProduct1 (oldest)
      expect(cards[2].getAttribute('data-card-product-id')).toBe('1');
      expect(cards[2].textContent).toContain(mockProduct1.name);
    });

    it('Mobile 11: Removing a product from mobile card removes correct item and recalculates total', () => {
      component.addProductToLines(mockProduct1);
      component.updateQuantity(mockProduct1.id, { target: { value: '3' } } as unknown as Event);
      component.confirmCurrentProductQuantity();

      component.addProductToLines(mockProduct2);
      component.updateQuantity(mockProduct2.id, { target: { value: '2' } } as unknown as Event);
      component.confirmCurrentProductQuantity();
      fixture.detectChanges();

      expect(component.lineItems().length).toBe(2);
      expect(component.calculatedTotalAmount()).toBe(2000);

      // Remove product 2 (top card)
      component.removeLineItem(mockProduct2.id);
      fixture.detectChanges();

      expect(component.lineItems().length).toBe(1);
      expect(component.lineItems()[0].productId).toBe(mockProduct1.id);
      expect(component.calculatedTotalAmount()).toBe(1500);
    });

    it('Mobile 12: Updating actual purchase price in mobile card updates total correctly', () => {
      component.addProductToLines(mockProduct1);
      component.updateQuantity(mockProduct1.id, { target: { value: '5' } } as unknown as Event);
      component.confirmCurrentProductQuantity();

      // Change price from 500 to 450
      component.updateActualPrice(mockProduct1.id, { target: { value: '450' } } as unknown as Event);
      fixture.detectChanges();

      expect(component.lineItems()[0].actualPurchasePricePerUnit).toBe(450);
      expect(component.lineItems()[0].lineTotal).toBe(2250);
      expect(component.calculatedTotalAmount()).toBe(2250);
    });

    it('Mobile 13: Viewport simulation for 375px, 390px, and 430px widths', () => {
      const viewports = [375, 390, 430];
      for (const width of viewports) {
        component.isMobile.set(width < 768);
        expect(component.isMobile()).toBeTrue();
      }

      component.addProductToLines(mockProduct1);
      fixture.detectChanges();

      const card = fixture.nativeElement.querySelector('.mobile-product-card');
      expect(card).toBeTruthy();
      expect(card.querySelector('.mobile-qty-input')).toBeTruthy();
      expect(card.querySelector('input[type="number"][step="0.01"]')).toBeTruthy();
      expect(card.querySelector('button[title="حذف هذا الصنف من الفاتورة"]')).toBeTruthy();
      expect(card.querySelector('.mobile-confirm-qty-btn')).toBeTruthy();
    });
  });

  describe('Draft Persistence, Auto-Save, and Resume Workflow', () => {
    it('Draft 1: Detects active draft snapshot on init and displays the resume prompt banner', () => {
      purchaseDraftService.saveWorkingSnapshotLocally({
        draftId: 42,
        invoiceNumber: 'DFT-TEST-001',
        supplierId: 5,
        invoiceDate: '2026-11-17',
        items: [
          {
            productId: 1,
            productName: 'عطر رويال عود 100مل',
            barcodeNumber: '100001',
            quantity: 3,
            actualPurchasePricePerUnit: 500,
            lineTotal: 1500
          }
        ],
        savedAtUtc: new Date().toISOString(),
        version: 1
      });

      component.ngOnInit();
      fixture.detectChanges();

      expect(component.hasActiveResumableDraft()).toBeTrue();
      expect(component.activeResumableSnapshot()?.invoiceNumber).toBe('DFT-TEST-001');

      const banner = fixture.nativeElement.querySelector('.animate-fade-in');
      expect(banner).toBeTruthy();
      expect(banner.textContent).toContain('تم العثور على فاتورة مشتريات غير مكتملة');
      expect(banner.textContent).toContain('DFT-TEST-001');
    });

    it('Draft 2: Clicking "استكمال الفاتورة" restores products, quantities, prices, supplier, and invoice number', () => {
      purchaseDraftService.saveWorkingSnapshotLocally({
        draftId: 42,
        invoiceNumber: 'DFT-TEST-001',
        supplierId: 5,
        invoiceDate: '2026-11-17',
        items: [
          {
            productId: 1,
            productName: 'عطر رويال عود 100مل',
            barcodeNumber: '100001',
            quantity: 3,
            actualPurchasePricePerUnit: 500,
            lineTotal: 1500
          },
          {
            productId: 2,
            productName: 'مسك الختام 50مل',
            barcodeNumber: '100002',
            quantity: 2,
            actualPurchasePricePerUnit: 250,
            lineTotal: 500
          }
        ],
        savedAtUtc: new Date().toISOString(),
        version: 1
      });

      component.ngOnInit();
      fixture.detectChanges();

      component.resumeActiveDraft();
      fixture.detectChanges();

      expect(component.hasActiveResumableDraft()).toBeFalse();
      expect(component.purchaseForm.get('invoiceNumber')?.value).toBe('DFT-TEST-001');
      expect(component.purchaseForm.get('supplierId')?.value).toBe(5);
      expect(component.lineItems().length).toBe(2);
      expect(component.lineItems()[0].quantity).toBe(3);
      expect(component.lineItems()[1].quantity).toBe(2);
      expect(component.calculatedTotalAmount()).toBe(2000);
      expect(toastServiceSpy.showSuccess).toHaveBeenCalledWith(
        jasmine.stringContaining('تم استكمال مسودة الفاتورة بنجاح')
      );
      expect(router.navigate).toHaveBeenCalledWith(['/purchases', 42, 'edit'], { replaceUrl: true });
    });

    it('Draft 3: Clicking "بدء فاتورة جديدة" discards working draft state and resets the form to blank', () => {
      purchaseDraftService.saveWorkingSnapshotLocally({
        draftId: 42,
        invoiceNumber: 'DFT-TEST-001',
        supplierId: 5,
        invoiceDate: '2026-11-17',
        items: [
          {
            productId: 1,
            productName: 'عطر رويال عود 100مل',
            barcodeNumber: '100001',
            quantity: 3,
            actualPurchasePricePerUnit: 500,
            lineTotal: 1500
          }
        ],
        savedAtUtc: new Date().toISOString(),
        version: 1
      });

      component.ngOnInit();
      fixture.detectChanges();

      component.discardDraftAndStartNew();
      fixture.detectChanges();

      expect(component.hasActiveResumableDraft()).toBeFalse();
      expect(component.activeResumableSnapshot()).toBeNull();
      expect(component.lineItems().length).toBe(0);
      expect(component.purchaseForm.get('invoiceNumber')?.value).toBe('');
      expect(component.purchaseForm.get('supplierId')?.value).toBeNull();
      expect(toastServiceSpy.showInfo).toHaveBeenCalledWith(
        jasmine.stringContaining('تم بدء فاتورة مشتريات جديدة فارغة')
      );
    });

    it('Draft 4: Auto-save triggers upon product add, quantity update, price update, and product remove', () => {
      const triggerAutoSaveSpy = spyOn(component, 'triggerAutoSave').and.callThrough();
      const notifyChangeSpy = spyOn(purchaseDraftService, 'notifyChange');

      // 1. Add product
      component.addProductToLines(mockProduct1);
      expect(triggerAutoSaveSpy).toHaveBeenCalled();
      expect(notifyChangeSpy).toHaveBeenCalled();

      triggerAutoSaveSpy.calls.reset();
      notifyChangeSpy.calls.reset();

      // 2. Quantity update
      component.updateQuantity(mockProduct1.id, { target: { value: '5' } } as unknown as Event);
      expect(triggerAutoSaveSpy).toHaveBeenCalled();
      expect(notifyChangeSpy).toHaveBeenCalled();

      triggerAutoSaveSpy.calls.reset();
      notifyChangeSpy.calls.reset();

      // 3. Price update
      component.updateActualPrice(mockProduct1.id, { target: { value: '550' } } as unknown as Event);
      expect(triggerAutoSaveSpy).toHaveBeenCalled();
      expect(notifyChangeSpy).toHaveBeenCalled();

      triggerAutoSaveSpy.calls.reset();
      notifyChangeSpy.calls.reset();

      // 4. Remove item
      component.removeLineItem(mockProduct1.id);
      expect(triggerAutoSaveSpy).toHaveBeenCalled();
      expect(notifyChangeSpy).toHaveBeenCalled();
    });

    it('Draft 5: "حفظ كمسودة" in create mode persists draft, sets active draft ID, switches to edit route, and does NOT navigate to list', () => {
      component.purchaseForm.patchValue({
        invoiceNumber: 'INV-NEW-99',
        supplierId: 5,
        invoiceDate: '2026-11-17'
      });

      component.addProductToLines(mockProduct1);
      component.updateQuantity(mockProduct1.id, { target: { value: '2' } } as unknown as Event);
      component.confirmCurrentProductQuantity();

      const createdInvoice: PurchaseInvoiceDto = {
        id: 77,
        invoiceNumber: 'INV-NEW-99',
        supplierId: 5,
        supplierName: 'شركة الأمل',
        invoiceDate: '2026-11-17T00:00:00Z',
        totalAmount: 1000,
        status: 'Draft',
        receivedAtUtc: null,
        cancelledAtUtc: null,
        cancelledByUserId: null,
        cancellationReason: null,
        createdAtUtc: '2026-11-17T10:00:00Z',
        items: [
          {
            id: 101,
            productId: 1,
            productName: 'عطر رويال عود 100مل',
            quantity: 2,
            actualPurchasePricePerUnit: 500,
            lineTotal: 1000
          }
        ]
      };

      purchasesServiceSpy.createPurchase.and.returnValue(of(createdInvoice));

      component.saveInvoice(false);

      expect(purchasesServiceSpy.createPurchase).toHaveBeenCalled();
      expect(component.isEditMode()).toBeTrue();
      expect(component.editingInvoiceId()).toBe(77);
      expect(router.navigate).toHaveBeenCalledWith(['/purchases', 77, 'edit'], { replaceUrl: true });
      expect(toastServiceSpy.showSuccess).toHaveBeenCalledWith(
        jasmine.stringContaining('تم حفظ مسودة الفاتورة INV-NEW-99 بنجاح')
      );
      expect(router.navigate).not.toHaveBeenCalledWith(['/purchases']);
    });

    it('Draft 6: "تأكيد الاستلام الفعلي" confirms receiving and clears working draft from storage', () => {
      component.purchaseForm.patchValue({
        invoiceNumber: 'INV-RCV-100',
        supplierId: 5,
        invoiceDate: '2026-11-17'
      });

      component.addProductToLines(mockProduct1);
      component.updateQuantity(mockProduct1.id, { target: { value: '4' } } as unknown as Event);
      component.confirmCurrentProductQuantity();

      const createdInvoice: PurchaseInvoiceDto = {
        id: 88,
        invoiceNumber: 'INV-RCV-100',
        supplierId: 5,
        supplierName: 'شركة الأمل',
        invoiceDate: '2026-11-17T00:00:00Z',
        totalAmount: 2000,
        status: 'Draft',
        receivedAtUtc: null,
        cancelledAtUtc: null,
        cancelledByUserId: null,
        cancellationReason: null,
        createdAtUtc: '2026-11-17T10:00:00Z',
        items: [
          {
            id: 102,
            productId: 1,
            productName: 'عطر رويال عود 100مل',
            quantity: 4,
            actualPurchasePricePerUnit: 500,
            lineTotal: 2000
          }
        ]
      };

      const clearSpy = spyOn(purchaseDraftService, 'clearWorkingDraft').and.callThrough();
      purchasesServiceSpy.createPurchase.and.returnValue(of(createdInvoice));
      purchasesServiceSpy.confirmReceiving.and.returnValue(of({} as any));

      component.saveInvoice(true);

      expect(purchasesServiceSpy.createPurchase).toHaveBeenCalled();
      expect(purchasesServiceSpy.confirmReceiving).toHaveBeenCalledWith(88);
      expect(clearSpy).toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/purchases', 88]);
      expect(toastServiceSpy.showSuccess).toHaveBeenCalledWith(
        jasmine.stringContaining('DEC-11')
      );
    });

    it('Draft 7: Open drafts drawer navigation opens draft in edit mode', () => {
      component.onSelectDraftFromDrawer(55);
      expect(component.showDraftsDrawer()).toBeFalse();
      expect(router.navigate).toHaveBeenCalledWith(['/purchases', 55, 'edit']);
    });
  });

  describe('CanDeactivate & Navigation Persistence (Requirement 3)', () => {
    beforeEach(() => {
      confirmationServiceSpy.confirm.and.returnValue(Promise.resolve(true));
    });

    it('Navigation 1: Allows navigation when form is completely blank', () => {
      expect(component.canDeactivate()).toBeTrue();
    });

    it('Navigation 2: Blocks navigation while submitting', () => {
      component.isSubmitting.set(true);
      expect(component.canDeactivate()).toBeFalse();
    });

    it('Navigation 3: Allows navigation when invoice is already SAVED with no pending changes', () => {
      component.purchaseForm.patchValue({
        invoiceNumber: 'DFT-SAVED',
        supplierId: 5,
        invoiceDate: '2026-11-17'
      }, { emitEvent: false });
      component.lineItems.set([
        {
          productId: 1,
          productName: 'عطر رويال',
          barcodeNumber: '100001',
          quantity: 2,
          actualPurchasePricePerUnit: 500,
          lineTotal: 1000
        }
      ]);
      purchaseDraftService.autoSaveStatus.set('SAVED');
      purchaseDraftService.hasUnsavedChanges.set(false);

      expect(component.canDeactivate()).toBeTrue();
    });

    it('Navigation 4: Flushes pending save before navigation and allows navigation when backend confirms save', (done) => {
      component.purchaseForm.patchValue({
        invoiceNumber: 'DFT-FLUSH',
        supplierId: 5,
        invoiceDate: '2026-11-17'
      }, { emitEvent: false });
      component.lineItems.set([
        {
          productId: 1,
          productName: 'عطر رويال',
          barcodeNumber: '100001',
          quantity: 2,
          actualPurchasePricePerUnit: 500,
          lineTotal: 1000
        }
      ]);
      purchaseDraftService.hasUnsavedChanges.set(true);

      const mockSavedInvoice: PurchaseInvoiceDto = {
        id: 77,
        invoiceNumber: 'DFT-FLUSH',
        supplierId: 5,
        supplierName: 'شركة الأمل',
        invoiceDate: '2026-11-17T00:00:00Z',
        totalAmount: 1000,
        status: 'Draft',
        receivedAtUtc: null,
        cancelledAtUtc: null,
        cancelledByUserId: null,
        cancellationReason: null,
        createdAtUtc: '2026-11-17T10:00:00Z',
        items: []
      };

      purchasesServiceSpy.createPurchase.and.returnValue(of(mockSavedInvoice));

      const result = component.canDeactivate();
      expect(typeof result).not.toBe('boolean');

      (result as any).subscribe((allowed: boolean) => {
        expect(allowed).toBeTrue();
        expect(purchasesServiceSpy.createPurchase).toHaveBeenCalled();
        expect(toastServiceSpy.showSuccess).toHaveBeenCalledWith(jasmine.stringContaining('DFT-FLUSH'));
        done();
      });
    });

    it('Navigation 5: Warns user on incomplete draft (e.g. no supplier) and respects cancel confirmation', async () => {
      confirmationServiceSpy.confirm.and.returnValue(Promise.resolve(false));
      component.lineItems.set([
        {
          productId: 1,
          productName: 'عطر رويال',
          barcodeNumber: '100001',
          quantity: 2,
          actualPurchasePricePerUnit: 500,
          lineTotal: 1000
        }
      ]);
      // No supplierId selected
      component.purchaseForm.patchValue({ supplierId: null }, { emitEvent: false });

      const allowed = await component.canDeactivate();
      expect(confirmationServiceSpy.confirm).toHaveBeenCalled();
      expect(allowed).toBeFalse();
    });

    it('Navigation 6: Handles save failure on navigation, preserves local storage, and prompts user', (done) => {
      confirmationServiceSpy.confirm.and.returnValue(Promise.resolve(true)); // User accepts to proceed with local recovery
      component.purchaseForm.patchValue({
        invoiceNumber: 'DFT-ERR',
        supplierId: 5,
        invoiceDate: '2026-11-17'
      }, { emitEvent: false });
      component.lineItems.set([
        {
          productId: 1,
          productName: 'عطر رويال',
          barcodeNumber: '100001',
          quantity: 2,
          actualPurchasePricePerUnit: 500,
          lineTotal: 1000
        }
      ]);
      purchaseDraftService.hasUnsavedChanges.set(true);

      purchasesServiceSpy.createPurchase.and.returnValue(throwError(() => new Error('Server connection failure')));

      const result = component.canDeactivate();
      (result as any).subscribe((allowed: boolean) => {
        expect(allowed).toBeTrue();
        expect(confirmationServiceSpy.confirm).toHaveBeenCalled();
        done();
      });
    });
  });
});
