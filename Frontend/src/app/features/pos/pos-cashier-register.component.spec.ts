import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { PosCashierRegisterComponent } from './pos-cashier-register.component';
import { PosService } from '../../core/services/pos.service';
import { ProductsService } from '../../core/services/products.service';
import { ToastService } from '../../core/services/toast.service';
import { SessionRestorationService } from '../../core/services/session-restoration.service';
import { InventoryService } from '../../core/services/inventory.service';
import { AuthService } from '../../core/services/auth.service';
import {
  BarcodeLookupDto,
  CustomerLookupDto,
  SalesInvoiceDraftSummaryDto,
  SalesInvoiceDraftDto,
  CompleteSaleResultDto,
  SimpleSalesReceiptDto
} from '../../core/models/pos.models';
import { ProductDto } from '../../core/models/product.models';
import { StoreIndustryProfileDto } from '../../core/models/industry-profile.models';
import { signal } from '@angular/core';

describe('PosCashierRegisterComponent', () => {
  let component: PosCashierRegisterComponent;
  let fixture: ComponentFixture<PosCashierRegisterComponent>;

  let mockPosService: {
    activeDrafts: ReturnType<typeof signal<SalesInvoiceDraftSummaryDto[]>>;
    activeDraftsCount: ReturnType<typeof signal<number>>;
    isCompletingSale: ReturnType<typeof signal<boolean>>;
    industryProfile: ReturnType<typeof signal<StoreIndustryProfileDto | null>>;
    catalog: ReturnType<typeof signal<any>>;
    getActiveDrafts: jasmine.Spy;
    getDraftById: jasmine.Spy;
    createDraft: jasmine.Spy;
    updateDraft: jasmine.Spy;
    deleteDraft: jasmine.Spy;
    completeSale: jasmine.Spy;
    lookupBarcode: jasmine.Spy;
    lookupCustomers: jasmine.Spy;
    getSimpleReceipt: jasmine.Spy;
    getStoreIndustryProfile: jasmine.Spy;
    getPosCatalog: jasmine.Spy;
  };

  let mockProductsService: {
    getProducts: jasmine.Spy;
  };

  let mockToastService: {
    showSuccess: jasmine.Spy;
    showError: jasmine.Spy;
    showWarning: jasmine.Spy;
    showInfo: jasmine.Spy;
  };

  let mockInventoryService: {
    getStockByProductId: jasmine.Spy;
  };

  let mockSessionRestoration: {
    activeDraftId: ReturnType<typeof signal<number | null>>;
    saveSnapshot: jasmine.Spy;
    saveTemporaryCart: jasmine.Spy;
    getTemporaryCart: jasmine.Spy;
    clearTemporaryCart: jasmine.Spy;
    clearActiveDraft: jasmine.Spy;
  };

  const sampleBarcode: BarcodeLookupDto = {
    barcodeNumber: '6221000111222',
    productId: 101,
    productName: 'Royal Oud Parfum 100ml',
    categoryId: 1,
    categoryName: 'Parfum',
    supplierId: 1,
    supplierName: 'Al-Rehab',
    sellingPrice: 450.00,
    defaultPurchasePrice: 280.00
  };

  const sampleProduct: ProductDto = {
    id: 102,
    name: 'Amber Musk EDP 50ml',
    categoryId: 1,
    categoryName: 'Eau De Parfum',
    supplierId: 1,
    supplierName: 'Al-Rehab Scents',
    defaultPurchasePrice: 150.00,
    sellingPrice: 300.00,
    barcodeNumber: '6221000333444',
    createdAtUtc: '2026-03-01T10:00:00Z',
    lastModifiedAtUtc: null
  };

  const sampleProduct2: ProductDto = {
    id: 103,
    name: 'Rose Damascena 100ml',
    categoryId: 1,
    categoryName: 'Parfum',
    supplierId: 1,
    supplierName: 'Al-Rehab Scents',
    defaultPurchasePrice: 200.00,
    sellingPrice: 500.00,
    barcodeNumber: '6221000555666',
    createdAtUtc: '2026-03-01T10:00:00Z',
    lastModifiedAtUtc: null
  };

  const sampleProduct3: ProductDto = {
    id: 104,
    name: 'Velvet Vanilla 250ml',
    categoryId: 2,
    categoryName: 'Splash',
    supplierId: 1,
    supplierName: 'Al-Rehab Scents',
    defaultPurchasePrice: 100.00,
    sellingPrice: 250.00,
    barcodeNumber: '6221000777888',
    createdAtUtc: '2026-03-01T10:00:00Z',
    lastModifiedAtUtc: null
  };

  const sampleCustomer: CustomerLookupDto = {
    id: 42,
    name: 'Ahmed Hassan',
    phoneNumber: '01012345678',
    outstandingBalance: 120.00
  };

  const sampleReceipt: SimpleSalesReceiptDto = {
    storeName: 'متجر تجريبي',
    invoiceNumber: 'INV-20260306-0001',
    dateTimeLocal: '06/03/2026, 02:00:00 PM',
    items: [
      {
        productName: 'Royal Oud Parfum 100ml',
        quantity: 2,
        unitSellingPrice: 450.00
      }
    ],
    totalAmount: 900.00,
    paidAmount: 900.00,
    remainingAmount: 0.00
  };

  const sampleDraft: SalesInvoiceDraftDto = {
    id: 7,
    invoiceNumber: 'DFT-0007',
    customerId: 42,
    customerName: 'Ahmed Hassan',
    totalAmount: 450.00,
    items: [
      {
        productId: 101,
        productName: 'Royal Oud Parfum 100ml',
        quantitySold: 1,
        sellingPricePerUnit: 450.00,
        lineTotal: 450.00
      }
    ],
    createdAtUtc: '2026-03-06T10:00:00Z'
  };

  const sampleSaleResult: CompleteSaleResultDto = {
    id: 99,
    invoiceNumber: 'INV-20260306-0001',
    totalAmount: 900.00,
    paidAmount: 900.00,
    remainingAmount: 0.00,
    status: 'Completed',
    paymentStatus: 'Paid',
    completedAtUtc: '2026-03-06T12:00:00Z'
  };

  const sampleIndustryProfile: StoreIndustryProfileDto = {
    tenantId: '11111111-1111-1111-1111-111111111111',
    storeName: 'متجر تجريبي',
    industryCode: 'RETAIL_GENERAL',
    industryNameAr: 'تجارة عامة وتجزئة',
    industryNameEn: 'General Retail',
    subtypeCode: 'RETAIL_CLOTHING',
    subtypeNameAr: 'ملابس وأزياء',
    subtypeNameEn: 'Clothing & Fashion',
    icon: 'tshirt',
    capabilities: ['BarcodeScanning', 'InventoryTracking', 'CustomerAccounts'],
    customConfigurationsJson: null,
    hasValidProfile: true
  };

  beforeEach(async () => {
    mockPosService = {
      activeDrafts: signal<SalesInvoiceDraftSummaryDto[]>([]),
      activeDraftsCount: signal<number>(0),
      isCompletingSale: signal<boolean>(false),
      industryProfile: signal<StoreIndustryProfileDto | null>(sampleIndustryProfile),
      catalog: signal<any>(null),
      getActiveDrafts: jasmine.createSpy('getActiveDrafts').and.returnValue(of([])),
      getDraftById: jasmine.createSpy('getDraftById').and.returnValue(of(sampleDraft)),
      getStoreIndustryProfile: jasmine.createSpy('getStoreIndustryProfile').and.returnValue(of(sampleIndustryProfile)),
      getPosCatalog: jasmine.createSpy('getPosCatalog').and.returnValue(of({
        industryCode: 'GENERAL_RETAIL',
        categories: [],
        products: [],
        activeDrafts: []
      })),
      createDraft: jasmine.createSpy('createDraft').and.returnValue(of({
        id: 8,
        invoiceNumber: 'DFT-0008',
        customerId: null,
        customerName: null,
        totalAmount: 450.00,
        items: [],
        createdAtUtc: '2026-03-06T10:00:00Z'
      })),
      updateDraft: jasmine.createSpy('updateDraft').and.returnValue(of({
        id: 8,
        invoiceNumber: 'DFT-0008',
        customerId: null,
        customerName: null,
        totalAmount: 450.00,
        items: [],
        createdAtUtc: '2026-03-06T10:00:00Z'
      })),
      deleteDraft: jasmine.createSpy('deleteDraft').and.returnValue(of(true)),
      completeSale: jasmine.createSpy('completeSale').and.returnValue(of(sampleSaleResult)),
      lookupBarcode: jasmine.createSpy('lookupBarcode').and.returnValue(of(sampleBarcode)),
      lookupCustomers: jasmine.createSpy('lookupCustomers').and.returnValue(of([sampleCustomer])),
      getSimpleReceipt: jasmine.createSpy('getSimpleReceipt').and.returnValue(of(sampleReceipt))
    };

    mockProductsService = {
      getProducts: jasmine.createSpy('getProducts').and.returnValue(of([sampleProduct]))
    };

    mockToastService = {
      showSuccess: jasmine.createSpy('showSuccess'),
      showError: jasmine.createSpy('showError'),
      showWarning: jasmine.createSpy('showWarning'),
      showInfo: jasmine.createSpy('showInfo')
    };

    mockSessionRestoration = {
      activeDraftId: signal<number | null>(null),
      saveSnapshot: jasmine.createSpy('saveSnapshot'),
      saveTemporaryCart: jasmine.createSpy('saveTemporaryCart'),
      getTemporaryCart: jasmine.createSpy('getTemporaryCart').and.returnValue(null),
      clearTemporaryCart: jasmine.createSpy('clearTemporaryCart'),
      clearActiveDraft: jasmine.createSpy('clearActiveDraft')
    };

    mockInventoryService = {
      getStockByProductId: jasmine.createSpy('getStockByProductId').and.returnValue(of({
        productId: 101,
        productName: 'Royal Oud Parfum 100ml',
        availableQuantity: 25,
        lastUpdatedUtc: '2026-03-01T10:00:00Z'
      }))
    };

    await TestBed.configureTestingModule({
      imports: [PosCashierRegisterComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: PosService, useValue: mockPosService },
        { provide: ProductsService, useValue: mockProductsService },
        { provide: InventoryService, useValue: mockInventoryService },
        { provide: ToastService, useValue: mockToastService },
        { provide: SessionRestorationService, useValue: mockSessionRestoration },
        { provide: AuthService, useValue: { hasSection: () => true, isAdmin: () => true, activeStore: signal({ storeName: 'FINZONE' }) } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(PosCashierRegisterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should initialize with empty cart and zero financial metrics', () => {
    expect(component).toBeTruthy();
    expect(component.cart().length).toBe(0);
    expect(component.grandTotal()).toBe(0);
    expect(component.paidAmount()).toBe(0);
    expect(component.remainingAmount()).toBe(0);
    expect(component.isOverpaid()).toBeFalse();
  });

  describe('Barcode Scanning & Line Aggregation (DEC-05)', () => {
    beforeEach(() => {
      component.startNewInvoice();
    });

    it('should add scanned barcode item as a new line item in cart', () => {
      component.scannerQuery.set('6221000111222');
      component.handleScannerSubmit();

      expect(mockPosService.lookupBarcode).toHaveBeenCalledWith('6221000111222');
      expect(component.cart().length).toBe(1);
      expect(component.cart()[0].productId).toBe(101);
      expect(component.cart()[0].quantity).toBe(1);
      expect(component.cart()[0].sellingPrice).toBe(450.00);
      expect(component.grandTotal()).toBe(450.00);
      expect(mockToastService.showSuccess).toHaveBeenCalled();
    });

    it('should aggregate quantity and update line total if scanned barcode already exists (DEC-05)', () => {
      // First scan
      component.scannerQuery.set('6221000111222');
      component.handleScannerSubmit();

      // Second scan of same barcode
      component.scannerQuery.set('6221000111222');
      component.handleScannerSubmit();

      expect(component.cart().length).toBe(1);
      expect(component.cart()[0].quantity).toBe(2);
      expect(component.cart()[0].lineTotal).toBe(900.00);
      expect(component.grandTotal()).toBe(900.00);
      expect(mockToastService.showInfo).toHaveBeenCalled();
    });

    it('should fallback to product catalog search if barcode lookup fails (404)', () => {
      mockPosService.lookupBarcode.and.returnValue(throwError(() => ({ status: 404 })));
      mockProductsService.getProducts.and.returnValue(of([sampleProduct]));

      component.scannerQuery.set('Amber Musk');
      component.handleScannerSubmit();

      expect(mockProductsService.getProducts).toHaveBeenCalledWith('Amber Musk');
      expect(component.cart().length).toBe(1);
      expect(component.cart()[0].productId).toBe(102);
      expect(component.cart()[0].productName).toBe('Amber Musk EDP 50ml');
      expect(component.cart()[0].sellingPrice).toBe(300.00);
      expect(component.grandTotal()).toBe(300.00);
    });
  });

  describe('Cart Item Quantity Modifications', () => {
    beforeEach(() => {
      component.addProductToCart(sampleProduct);
    });

    it('should increment item quantity', () => {
      expect(component.cart()[0].quantity).toBe(1);
      component.incrementItemQuantity(0);

      expect(component.cart()[0].quantity).toBe(2);
      expect(component.cart()[0].lineTotal).toBe(600.00);
      expect(component.grandTotal()).toBe(600.00);
    });

    it('should decrement item quantity and remove item when reaching 0', () => {
      component.incrementItemQuantity(0);
      expect(component.cart()[0].quantity).toBe(2);

      component.decrementItemQuantity(0);
      expect(component.cart()[0].quantity).toBe(1);

      component.decrementItemQuantity(0);
      expect(component.cart().length).toBe(0);
      expect(component.grandTotal()).toBe(0);
    });

    it('should remove item directly via removeCartItem', () => {
      expect(component.cart().length).toBe(1);
      component.removeCartItem(0);
      expect(component.cart().length).toBe(0);
    });

    it('should clear cart and reset financial inputs', () => {
      component.selectPaymentMode('Split');
      component.onSplitCashChange('300');
      component.clearCart();

      expect(component.cart().length).toBe(0);
      expect(component.cashAmount()).toBe(0);
      expect(component.walletAmount()).toBe(0);
      expect(component.grandTotal()).toBe(0);
      expect(mockSessionRestoration.clearTemporaryCart).toHaveBeenCalled();
    });
  });

  describe('Customer Association & Multi-Tender Payments', () => {
    beforeEach(() => {
      component.addProductToCart(sampleProduct); // 300.00
    });

    it('should select and clear customer', () => {
      component.selectCustomer(sampleCustomer);
      expect(component.selectedCustomer()).toEqual(sampleCustomer);

      component.clearCustomer();
      expect(component.selectedCustomer()).toBeNull();
    });

    it('should set full cash amount with setFullCash', () => {
      component.setFullCash();
      expect(component.cashAmount()).toBe(300.00);
      expect(component.walletAmount()).toBe(0);
      expect(component.paidAmount()).toBe(300.00);
      expect(component.remainingAmount()).toBe(0);
      expect(component.isOverpaid()).toBeFalse();
    });

    it('should set full wallet amount with setFullWallet', () => {
      component.setFullWallet();
      expect(component.walletAmount()).toBe(300.00);
      expect(component.cashAmount()).toBe(0);
      expect(component.paidAmount()).toBe(300.00);
      expect(component.remainingAmount()).toBe(0);
    });

    it('should correctly calculate split tender and remaining credit balance', () => {
      component.onCashAmountChange(100.00);
      component.onWalletAmountChange(100.00);

      expect(component.paidAmount()).toBe(200.00);
      expect(component.remainingAmount()).toBe(100.00); // 300 - 200
      expect(component.isOverpaid()).toBeFalse();
    });

    it('should flag overpayment when paidAmount exceeds grandTotal', () => {
      component.onCashAmountChange(400.00);
      expect(component.isOverpaid()).toBeTrue();
      expect(component.isCheckoutDisabled()).toBeTrue();
    });
  });

  describe('Draft Management (DEC-04)', () => {
    it('should save a new draft to server when no current draft id exists', () => {
      component.addProductToCart(sampleProduct);
      component.saveDraft();

      expect(mockPosService.createDraft).toHaveBeenCalledWith({
        customerId: undefined,
        items: [{ productId: 102, quantitySold: 1 }]
      });
      expect(component.currentDraftId()).toBe(8);
      expect(component.currentDraftInvoiceNumber()).toBe('DFT-0008');
      expect(mockToastService.showSuccess).toHaveBeenCalled();
    });

    it('should update existing draft on server when current draft id exists', () => {
      component.addProductToCart(sampleProduct);
      component.currentDraftId.set(8);
      component.saveDraft();

      expect(mockPosService.updateDraft).toHaveBeenCalledWith(8, {
        customerId: undefined,
        items: [{ productId: 102, quantitySold: 1 }]
      });
      expect(mockToastService.showSuccess).toHaveBeenCalled();
    });

    it('should resume existing draft and populate cart', () => {
      component.resumeDraft(7);

      expect(mockPosService.getDraftById).toHaveBeenCalledWith(7);
      expect(component.currentDraftId()).toBe(7);
      expect(component.cart().length).toBe(1);
      expect(component.cart()[0].productId).toBe(101);
      expect(component.cart()[0].quantity).toBe(1);
      expect(component.selectedCustomer()?.name).toBe('Ahmed Hassan');
      expect(mockToastService.showSuccess).toHaveBeenCalled();
    });
  });

  describe('Checkout Completion & Thermal Receipt (DEC-07)', () => {
    it('should complete sale, load 9-field receipt, and open receipt modal while preserving cart state', () => {
      component.addProductToCart(sampleProduct);
      component.setFullCash();
      component.completeCheckout();

      expect(mockPosService.createDraft).toHaveBeenCalled();
      expect(mockPosService.completeSale).toHaveBeenCalled();
      expect(mockPosService.getSimpleReceipt).toHaveBeenCalledWith(99);
      expect(component.receiptModalOpen()).toBeTrue();
      expect(component.completedReceipt()).toEqual(sampleReceipt);
      expect(component.isSaleCompleted()).toBeTrue();
      expect(component.cart().length).toBe(1); // Preserves cart and completed invoice state until new sale is started
    });

    it('should close receipt modal and preserve state without navigating away', () => {
      component.receiptModalOpen.set(true);
      component.completedReceipt.set(sampleReceipt);

      component.closeReceiptModal();

      expect(component.receiptModalOpen()).toBeFalse();
      expect(component.completedReceipt()).toEqual(sampleReceipt); // Receipt preserved
    });

    it('should print current receipt from cart without completing sale in backend', () => {
      component.addProductToCart(sampleProduct);
      component.printCurrentReceipt();

      expect(mockPosService.completeSale).not.toHaveBeenCalled();
      expect(component.receiptModalOpen()).toBeTrue();
      expect(component.completedReceipt()).toBeTruthy();
      expect(component.completedReceipt()?.items.length).toBe(1);
      expect(component.completedReceipt()?.totalAmount).toBe(300.00);
      expect(component.cart().length).toBe(1); // Cart preserved
    });

    it('should reset state only when startNewSaleTransaction is explicitly invoked', () => {
      component.addProductToCart(sampleProduct);
      component.completeCheckout();
      expect(component.cart().length).toBe(1);
      expect(component.isSaleCompleted()).toBeTrue();

      component.startNewSaleTransaction();

      expect(component.cart().length).toBe(0);
      expect(component.isSaleCompleted()).toBeFalse();
      expect(component.posMode()).toBe('Invoice');
      expect(component.receiptModalOpen()).toBeFalse();
      expect(component.completedReceipt()).toBeNull();
    });

    it('should prevent duplicate sale completion when sale is already completed', () => {
      component.addProductToCart(sampleProduct);
      component.completeCheckout();
      expect(mockPosService.completeSale).toHaveBeenCalledTimes(1);

      // Trigger completeCheckout again while isSaleCompleted is true
      component.completeCheckout();
      expect(mockPosService.completeSale).toHaveBeenCalledTimes(1); // Still 1, guarded against duplication
      expect(component.receiptModalOpen()).toBeTrue();
    });

    it('should checkout with 3 different products and retain all items in draft and receipt', () => {
      component.addProductToCart(sampleProduct);
      component.addProductToCart(sampleProduct2);
      component.addProductToCart(sampleProduct3);

      expect(component.cart().length).toBe(3);
      expect(component.grandTotal()).toBe(300 + 500 + 250);

      const threeItemsReceipt: SimpleSalesReceiptDto = {
        storeName: 'متجر تجريبي',
        invoiceNumber: 'INV-20261110-0031',
        dateTimeLocal: '10/11/2026, 06:00:00 AM',
        items: [
          { productName: sampleProduct.name, quantity: 1, unitSellingPrice: 300 },
          { productName: sampleProduct2.name, quantity: 1, unitSellingPrice: 500 },
          { productName: sampleProduct3.name, quantity: 1, unitSellingPrice: 250 }
        ],
        totalAmount: 1050,
        paidAmount: 1050,
        remainingAmount: 0
      };

      mockPosService.getSimpleReceipt.and.returnValue(of(threeItemsReceipt));
      component.setFullCash();
      component.completeCheckout();

      expect(mockPosService.createDraft).toHaveBeenCalledWith(jasmine.objectContaining({
        items: jasmine.arrayContaining([
          { productId: 102, quantitySold: 1 },
          { productId: 103, quantitySold: 1 },
          { productId: 104, quantitySold: 1 }
        ])
      }));
      expect(mockPosService.completeSale).toHaveBeenCalled();
      expect(component.isSaleCompleted()).toBeTrue();
      expect(component.completedReceipt()?.items.length).toBe(3);
      expect(component.completedReceipt()?.totalAmount).toBe(1050);
      expect(component.receiptModalOpen()).toBeTrue();
    });

    it('should aggregate repeated scans of the same product with increased quantity and checkout correctly', () => {
      component.addProductToCart(sampleProduct);
      component.addProductToCart(sampleProduct);
      component.addProductToCart(sampleProduct);

      expect(component.cart().length).toBe(1);
      expect(component.cart()[0].quantity).toBe(3);
      expect(component.cart()[0].lineTotal).toBe(900);
      expect(component.grandTotal()).toBe(900);

      const aggregatedReceipt: SimpleSalesReceiptDto = {
        storeName: 'متجر تجريبي',
        invoiceNumber: 'INV-20261110-0032',
        dateTimeLocal: '10/11/2026, 06:00:00 AM',
        items: [
          { productName: sampleProduct.name, quantity: 3, unitSellingPrice: 300 }
        ],
        totalAmount: 900,
        paidAmount: 900,
        remainingAmount: 0
      };

      mockPosService.getSimpleReceipt.and.returnValue(of(aggregatedReceipt));
      component.setFullCash();
      component.completeCheckout();

      expect(mockPosService.createDraft).toHaveBeenCalledWith(jasmine.objectContaining({
        items: [{ productId: 102, quantitySold: 3 }]
      }));
      expect(component.completedReceipt()?.items[0].quantity).toBe(3);
      expect(component.completedReceipt()?.totalAmount).toBe(900);
    });

    it('should checkout with different quantities and prices and verify line totals and grand total match', () => {
      component.addProductToCart(sampleProduct);
      component.incrementItemQuantity(0);
      component.addProductToCart(sampleProduct2);

      expect(component.cart().length).toBe(2);
      const item102 = component.cart().find((i) => i.productId === sampleProduct.id)!;
      const item103 = component.cart().find((i) => i.productId === sampleProduct2.id)!;
      expect(item102.quantity).toBe(2);
      expect(item102.lineTotal).toBe(600);
      expect(item103.quantity).toBe(1);
      expect(item103.lineTotal).toBe(500);
      expect(component.grandTotal()).toBe(1100);

      const multiQtyReceipt: SimpleSalesReceiptDto = {
        storeName: 'متجر تجريبي',
        invoiceNumber: 'INV-20261110-0033',
        dateTimeLocal: '10/11/2026, 06:00:00 AM',
        items: [
          { productName: sampleProduct.name, quantity: 2, unitSellingPrice: 300 },
          { productName: sampleProduct2.name, quantity: 1, unitSellingPrice: 500 }
        ],
        totalAmount: 1100,
        paidAmount: 1100,
        remainingAmount: 0
      };

      mockPosService.getSimpleReceipt.and.returnValue(of(multiQtyReceipt));
      component.setFullCash();
      component.completeCheckout();

      expect(mockPosService.createDraft).toHaveBeenCalledWith(jasmine.objectContaining({
        items: jasmine.arrayContaining([
          { productId: 102, quantitySold: 2 },
          { productId: 103, quantitySold: 1 }
        ])
      }));
      expect(component.completedReceipt()?.totalAmount).toBe(1100);
    });

    it('should automatically start new sale transaction when scanning product after previous sale completed', () => {
      // 1. Complete first sale with sampleProduct
      component.addProductToCart(sampleProduct);
      component.completeCheckout();
      expect(component.isSaleCompleted()).toBeTrue();
      expect(component.cart().length).toBe(1);

      // 2. Scan a new product for the next customer
      component.addProductToCart(sampleProduct2);

      // Verify old completed sale state was wiped clean and new sale has only the new product
      expect(component.isSaleCompleted()).toBeFalse();
      expect(component.completedReceipt()).toBeNull();
      expect(component.cart().length).toBe(1);
      expect(component.cart()[0].productId).toBe(103);
      expect(component.cart()[0].productName).toBe('Rose Damascena 100ml');

      // 3. Complete checkout for the new sale
      const nextReceipt: SimpleSalesReceiptDto = {
        storeName: 'متجر تجريبي',
        invoiceNumber: 'INV-20261110-0034',
        dateTimeLocal: '10/11/2026, 06:05:00 AM',
        items: [
          { productName: sampleProduct2.name, quantity: 1, unitSellingPrice: 500 }
        ],
        totalAmount: 500,
        paidAmount: 500,
        remainingAmount: 0
      };
      mockPosService.getSimpleReceipt.and.returnValue(of(nextReceipt));
      component.setFullCash();
      component.completeCheckout();

      expect(component.isSaleCompleted()).toBeTrue();
      expect(component.completedReceipt()?.invoiceNumber).toBe('INV-20261110-0034');
      expect(component.completedReceipt()?.items[0].productName).toBe('Rose Damascena 100ml');
    });

    it('should clear completed sale state and allow new checkout when clearCart is clicked', () => {
      // 1. Complete sale
      component.addProductToCart(sampleProduct);
      component.completeCheckout();
      expect(component.isSaleCompleted()).toBeTrue();

      // 2. Clear cart
      component.clearCart();
      expect(component.isSaleCompleted()).toBeFalse();
      expect(component.completedReceipt()).toBeNull();
      expect(component.cart().length).toBe(0);

      // 3. Add 3 different products
      component.addProductToCart(sampleProduct);
      component.addProductToCart(sampleProduct2);
      component.addProductToCart(sampleProduct3);
      expect(component.cart().length).toBe(3);
      expect(component.isSaleCompleted()).toBeFalse();
    });
  });

  describe('Keyboard Hotkeys Handling (F1-F10 + Escape)', () => {
    it('should trigger focusScannerInput on F1 keydown', () => {
      spyOn(component, 'focusScannerInput');
      const event = new KeyboardEvent('keydown', { key: 'F1', cancelable: true });
      window.dispatchEvent(event);

      expect(component.focusScannerInput).toHaveBeenCalled();
      expect(event.defaultPrevented).toBeTrue();
    });

    it('should toggle price lookup or start invoice on F2 keydown', () => {
      component.posMode.set('PriceLookup');
      spyOn(component, 'startNewInvoice');
      const event = new KeyboardEvent('keydown', { key: 'F2', cancelable: true });
      window.dispatchEvent(event);

      expect(component.startNewInvoice).toHaveBeenCalled();
      expect(event.defaultPrevented).toBeTrue();
    });

    it('should trigger focusCustomerInput on F3 keydown', () => {
      spyOn(component, 'focusCustomerInput');
      const event = new KeyboardEvent('keydown', { key: 'F3', cancelable: true });
      window.dispatchEvent(event);

      expect(component.focusCustomerInput).toHaveBeenCalled();
      expect(event.defaultPrevented).toBeTrue();
    });

    it('should select Cash payment mode on F4 keydown', () => {
      component.paymentMode.set('Split');
      const event = new KeyboardEvent('keydown', { key: 'F4', cancelable: true });
      window.dispatchEvent(event);

      expect(component.paymentMode()).toBe('Cash');
      expect(event.defaultPrevented).toBeTrue();
    });

    it('should select ElectronicWallet payment mode on F5 keydown and prevent browser reload', () => {
      component.paymentMode.set('Cash');
      const event = new KeyboardEvent('keydown', { key: 'F5', cancelable: true });
      window.dispatchEvent(event);

      expect(component.paymentMode()).toBe('ElectronicWallet');
      expect(event.defaultPrevented).toBeTrue();
    });

    it('should trigger saveDraft on F6 keydown', () => {
      spyOn(component, 'saveDraft');
      const event = new KeyboardEvent('keydown', { key: 'F6', cancelable: true });
      window.dispatchEvent(event);

      expect(component.saveDraft).toHaveBeenCalled();
      expect(event.defaultPrevented).toBeTrue();
    });

    it('should toggle drafts drawer on F7 keydown', () => {
      spyOn(component, 'toggleDraftsDrawer');
      const event = new KeyboardEvent('keydown', { key: 'F7', cancelable: true });
      window.dispatchEvent(event);

      expect(component.toggleDraftsDrawer).toHaveBeenCalled();
      expect(event.defaultPrevented).toBeTrue();
    });

    it('should trigger confirmClearCart on F8 keydown', () => {
      spyOn(component, 'confirmClearCart');
      const event = new KeyboardEvent('keydown', { key: 'F8', cancelable: true });
      window.dispatchEvent(event);

      expect(component.confirmClearCart).toHaveBeenCalled();
      expect(event.defaultPrevented).toBeTrue();
    });

    it('should trigger completeCheckout on F10 keydown', () => {
      spyOn(component, 'completeCheckout');
      const event = new KeyboardEvent('keydown', { key: 'F10', cancelable: true });
      window.dispatchEvent(event);

      expect(component.completeCheckout).toHaveBeenCalled();
      expect(event.defaultPrevented).toBeTrue();
    });

    it('should handle Escape keydown to close drawer or dismiss modals', () => {
      component.draftsDrawerOpen.set(true);
      const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
      window.dispatchEvent(event);

      expect(component.draftsDrawerOpen()).toBeFalse();
      expect(event.defaultPrevented).toBeTrue();
    });
  });

  describe('Streamlined POS UX & Industry Isolation', () => {
    it('should not render industry switcher toolbar, capabilities strip, or quick tender strip in DOM', () => {
      const hostText = fixture.nativeElement.textContent;
      expect(fixture.nativeElement.querySelector('app-industry-switcher-toolbar')).toBeNull();
      expect(fixture.nativeElement.querySelector('[data-testid="pos-capabilities-strip"]')).toBeNull();
      expect(hostText).not.toContain('تخصيص النشاط:');
      expect(hostText).not.toContain('إمكانيات القطاع المفعلة:');
      expect(hostText).not.toContain('فئات النقد السريع');
    });

    it('should restrict restaurant touch grid exclusively to RESTAURANT_CAFE profile', () => {
      component.storeProfile.set({
        ...sampleIndustryProfile,
        industryCode: 'RETAIL_FASHION',
        capabilities: []
      });
      fixture.detectChanges();
      expect(component.isRestaurantMenu()).toBeFalse();
      expect(fixture.nativeElement.querySelector('app-restaurant-touch-grid')).toBeNull();

      component.storeProfile.set({
        ...sampleIndustryProfile,
        industryCode: 'RESTAURANT_CAFE',
        capabilities: ['KitchenOrders']
      });
      fixture.detectChanges();
      expect(component.isRestaurantMenu()).toBeTrue();
      expect(fixture.nativeElement.querySelector('app-restaurant-touch-grid')).not.toBeNull();
    });

    it('should keep secondary invoice tools and shortcuts collapsed by default and toggle on click', () => {
      expect(component.isSecondaryToolsOpen()).toBeFalse();
      expect(component.isShortcutsBarOpen()).toBeFalse();
      expect(fixture.nativeElement.querySelector('[data-testid="secondary-tools-panel"]')).toBeNull();
      expect(fixture.nativeElement.querySelector('[data-testid="pos-shortcuts-bar"]')).toBeNull();

      const toggleToolsBtn = fixture.nativeElement.querySelector('[data-testid="toggle-secondary-tools-btn"]') as HTMLButtonElement;
      toggleToolsBtn.click();
      fixture.detectChanges();
      expect(component.isSecondaryToolsOpen()).toBeTrue();
      expect(fixture.nativeElement.querySelector('[data-testid="secondary-tools-panel"]')).not.toBeNull();

      const toggleShortcutsBtn = fixture.nativeElement.querySelector('[data-testid="toggle-shortcuts-btn"]') as HTMLButtonElement;
      toggleShortcutsBtn.click();
      fixture.detectChanges();
      expect(component.isShortcutsBarOpen()).toBeTrue();
      expect(fixture.nativeElement.querySelector('[data-testid="pos-shortcuts-bar"]')).not.toBeNull();
    });
  });

  describe('Payment UX Redesign & Mandatory 14 Test Cases (Section 3 & Section 12)', () => {
    beforeEach(() => {
      component.clearCart();
      mockPosService.createDraft.calls.reset();
      mockPosService.completeSale.calls.reset();
      component.addProductToCart({
        ...sampleProduct,
        id: 201,
        name: 'Luxury Velvet Perfume',
        sellingPrice: 850.00
      }); // Total = 850 EGP
    });

    it('1. Cash payment for a complete invoice without manual amount entry', () => {
      // Default mode is Cash
      expect(component.paymentMode()).toBe('Cash');
      expect(component.paidAmount()).toBe(850);
      expect(component.remainingAmount()).toBe(0);
      expect(component.isCheckoutDisabled()).toBeFalse();

      component.completeCheckout();

      expect(mockPosService.completeSale).toHaveBeenCalledWith(jasmine.any(Number), {
        payments: [{ amount: 850, paymentMethod: 'Cash' }]
      });
    });

    it('2. Vodafone Cash payment for a complete invoice without manual amount entry', () => {
      component.selectPaymentMode('ElectronicWallet');
      expect(component.paymentMode()).toBe('ElectronicWallet');
      expect(component.paidAmount()).toBe(850);
      expect(component.remainingAmount()).toBe(0);
      expect(component.isCheckoutDisabled()).toBeFalse();

      component.completeCheckout();

      expect(mockPosService.completeSale).toHaveBeenCalledWith(jasmine.any(Number), {
        payments: [{ amount: 850, paymentMethod: 'ElectronicWallet' }]
      });
    });

    it('3. Split payment using Cash and Vodafone Cash with manual amount entry', () => {
      component.selectPaymentMode('Split');
      component.onSplitCashChange('350');
      component.onSplitWalletChange('500');

      expect(component.paidAmount()).toBe(850);
      expect(component.remainingAmount()).toBe(0);
      expect(component.isOverpaid()).toBeFalse();
      expect(component.isCheckoutDisabled()).toBeFalse();

      component.completeCheckout();

      expect(mockPosService.completeSale).toHaveBeenCalledWith(jasmine.any(Number), {
        payments: [
          { amount: 350, paymentMethod: 'Cash' },
          { amount: 500, paymentMethod: 'ElectronicWallet' }
        ]
      });
    });

    it('4. Automatic payment calculates full invoice total in single mode', () => {
      expect(component.grandTotal()).toBe(850);
      component.selectPaymentMode('Cash');
      expect(component.paidAmount()).toBe(850);
      component.selectPaymentMode('ElectronicWallet');
      expect(component.paidAmount()).toBe(850);
    });

    it('5. Partial Cash payment in Split mode submits only positive cash payment', () => {
      component.selectPaymentMode('Split');
      component.onSplitCashChange('400');
      component.onSplitWalletChange('');

      expect(component.paidAmount()).toBe(400);
      expect(component.remainingAmount()).toBe(450);

      component.completeCheckout();

      expect(mockPosService.completeSale).toHaveBeenCalledWith(jasmine.any(Number), {
        payments: [{ amount: 400, paymentMethod: 'Cash' }]
      });
    });

    it('6. Partial Vodafone Cash payment in Split mode submits only positive wallet payment', () => {
      component.selectPaymentMode('Split');
      component.onSplitCashChange('');
      component.onSplitWalletChange('500');

      expect(component.paidAmount()).toBe(500);
      expect(component.remainingAmount()).toBe(350);

      component.completeCheckout();

      expect(mockPosService.completeSale).toHaveBeenCalledWith(jasmine.any(Number), {
        payments: [{ amount: 500, paymentMethod: 'ElectronicWallet' }]
      });
    });

    it('7. Split partial payment registers partial payments and calculates remaining debt', () => {
      component.selectPaymentMode('Split');
      component.onSplitCashChange('200');
      component.onSplitWalletChange('300');

      expect(component.paidAmount()).toBe(500);
      expect(component.remainingAmount()).toBe(350);
      expect(component.isCheckoutDisabled()).toBeFalse();

      component.completeCheckout();

      expect(mockPosService.completeSale).toHaveBeenCalledWith(jasmine.any(Number), {
        payments: [
          { amount: 200, paymentMethod: 'Cash' },
          { amount: 300, paymentMethod: 'ElectronicWallet' }
        ]
      });
    });

    it('8. Empty split-payment inputs are treated as zero', () => {
      component.selectPaymentMode('Split');
      component.onSplitCashChange('');
      component.onSplitWalletChange('');

      expect(component.splitCashAmount()).toBe(0);
      expect(component.splitWalletAmount()).toBe(0);
      expect(component.paidAmount()).toBe(0);
      expect(component.isCheckoutDisabled()).toBeTrue();
    });

    it('9. Both split-payment inputs equal to zero disables checkout', () => {
      component.selectPaymentMode('Split');
      component.onSplitCashChange('0');
      component.onSplitWalletChange('0');

      expect(component.paidAmount()).toBe(0);
      expect(component.isCheckoutDisabled()).toBeTrue();
    });

    it('10. Negative payment amount is filtered out and treated as zero', () => {
      component.selectPaymentMode('Split');
      component.onSplitCashChange('-100');
      expect(component.splitCashAmount()).toBe(0);
    });

    it('11. Combined payment exceeding the remaining invoice amount flags overpaid and disables checkout', () => {
      component.selectPaymentMode('Split');
      component.onSplitCashChange('500');
      component.onSplitWalletChange('500'); // Total 1000 > 850

      expect(component.isOverpaid()).toBeTrue();
      expect(component.isCheckoutDisabled()).toBeTrue();
    });

    it('12. Switching between payment methods without accidentally duplicating payments', () => {
      component.selectPaymentMode('Cash');
      expect(component.paymentMode()).toBe('Cash');

      component.selectPaymentMode('ElectronicWallet');
      expect(component.paymentMode()).toBe('ElectronicWallet');

      component.selectPaymentMode('Split');
      component.onSplitCashChange('850');

      component.completeCheckout();

      expect(mockPosService.completeSale).toHaveBeenCalledTimes(1);
      expect(mockPosService.completeSale).toHaveBeenCalledWith(jasmine.any(Number), {
        payments: [{ amount: 850, paymentMethod: 'Cash' }]
      });
    });

    it('13. Editing split-payment amounts before completing the sale', () => {
      component.selectPaymentMode('Split');
      component.onSplitCashChange('100');
      expect(component.paidAmount()).toBe(100);

      // Cashier changes mind to 400 Cash and 450 Wallet
      component.onSplitCashChange('400');
      component.onSplitWalletChange('450');
      expect(component.paidAmount()).toBe(850);

      component.completeCheckout();

      expect(mockPosService.completeSale).toHaveBeenCalledWith(jasmine.any(Number), {
        payments: [
          { amount: 400, paymentMethod: 'Cash' },
          { amount: 450, paymentMethod: 'ElectronicWallet' }
        ]
      });
    });

    it('14. Repeatedly clicking payment button while sale is processing does not create duplicate payment records', () => {
      // Simulate isCompletingSale is true
      mockPosService.isCompletingSale.set(true);

      expect(component.isCheckoutDisabled()).toBeTrue();
      component.completeCheckout();

      expect(mockPosService.completeSale).not.toHaveBeenCalled();
      mockPosService.isCompletingSale.set(false);
    });
  });

  describe('Smart Barcode Scanning & Two-Mode Workflow (Section 10 Scenarios)', () => {
    beforeEach(() => {
      component.clearCart();
      component.switchToPriceLookup();
      mockPosService.lookupBarcode.calls.reset();
      mockPosService.lookupBarcode.and.returnValue(of(sampleBarcode));
      mockProductsService.getProducts.calls.reset();
      mockProductsService.getProducts.and.returnValue(of([sampleProduct]));
      mockToastService.showError.calls.reset();
      mockToastService.showSuccess.calls.reset();
      mockToastService.showInfo.calls.reset();
    });

    it('1. POS opens in Price Lookup Mode by default', () => {
      expect(component.posMode()).toBe('PriceLookup');
      expect(component.scannedLookupItem()).toBeNull();
      expect(component.cart().length).toBe(0);
    });

    it('2. Scanning a product in lookup mode displays its price without adding it to an invoice', () => {
      component.scannerQuery.set('6221000111222');
      component.handleScannerSubmit();

      expect(mockPosService.lookupBarcode).toHaveBeenCalledWith('6221000111222');
      expect(component.scannedLookupItem()).toBeTruthy();
      expect(component.scannedLookupItem()?.productId).toBe(101);
      expect(component.scannedLookupItem()?.productName).toBe('Royal Oud Parfum 100ml');
      expect(component.scannedLookupItem()?.sellingPrice).toBe(450.00);

      // Invariant: Do NOT add to cart, do NOT create invoice
      expect(component.cart().length).toBe(0);
      expect(component.grandTotal()).toBe(0);
      expect(component.currentDraftId()).toBeNull();
    });

    it('3. Multiple consecutive price lookups work and update displayed product info', () => {
      // First lookup
      component.scannerQuery.set('6221000111222');
      component.handleScannerSubmit();
      expect(component.scannedLookupItem()?.productId).toBe(101);
      expect(component.cart().length).toBe(0);

      // Second lookup with fallback to catalog
      mockPosService.lookupBarcode.and.returnValue(throwError(() => ({ status: 404 })));
      mockProductsService.getProducts.and.returnValue(of([sampleProduct]));

      component.scannerQuery.set('Amber Musk');
      component.handleScannerSubmit();

      expect(component.scannedLookupItem()?.productId).toBe(102);
      expect(component.scannedLookupItem()?.productName).toBe('Amber Musk EDP 50ml');
      expect(component.scannedLookupItem()?.sellingPrice).toBe(300.00);
      expect(component.cart().length).toBe(0);
    });

    it('4. Clicking Start New Invoice switches to Invoice Mode', () => {
      expect(component.posMode()).toBe('PriceLookup');

      component.startNewInvoice();

      expect(component.posMode()).toBe('Invoice');
      expect(component.scannedLookupItem()).toBeNull();
      expect(mockToastService.showSuccess).toHaveBeenCalled();
    });

    it('5. First barcode scan in Invoice mode automatically adds the product', () => {
      component.startNewInvoice();
      expect(component.posMode()).toBe('Invoice');

      component.scannerQuery.set('6221000111222');
      component.handleScannerSubmit();

      expect(component.cart().length).toBe(1);
      expect(component.cart()[0].productId).toBe(101);
      expect(component.cart()[0].quantity).toBe(1);
      expect(component.cart()[0].sellingPrice).toBe(450.00);
      expect(component.grandTotal()).toBe(450.00);
    });

    it('6. Subsequent scans automatically add products to invoice', () => {
      component.startNewInvoice();

      // Scan Product A (101)
      component.scannerQuery.set('6221000111222');
      component.handleScannerSubmit();

      // Scan Product B (102)
      mockPosService.lookupBarcode.and.returnValue(of({
        productId: 102,
        productName: 'Amber Musk EDP 50ml',
        categoryId: 1,
        categoryName: 'Eau De Parfum',
        supplierId: 1,
        supplierName: 'Al-Rehab Scents',
        sellingPrice: 300.00,
        defaultPurchasePrice: 150.00,
        barcodeNumber: '6221000333444'
      }));
      component.scannerQuery.set('6221000333444');
      component.handleScannerSubmit();

      expect(component.cart().length).toBe(2);
      expect(component.cart().some(i => i.productId === 101)).toBeTrue();
      expect(component.cart().some(i => i.productId === 102)).toBeTrue();
      expect(component.grandTotal()).toBe(750.00); // 450 + 300
    });

    it('7. Scanning the same product in Invoice mode increases its quantity', () => {
      component.startNewInvoice();

      // Scan 1
      component.scannerQuery.set('6221000111222');
      component.handleScannerSubmit();
      expect(component.cart()[0].quantity).toBe(1);

      // Scan 2
      component.scannerQuery.set('6221000111222');
      component.handleScannerSubmit();
      expect(component.cart()[0].quantity).toBe(2);
      expect(component.cart()[0].lineTotal).toBe(900.00);
      expect(component.grandTotal()).toBe(900.00);
    });

    it('8. Unknown barcodes do not create products or invoice entries', () => {
      component.startNewInvoice();
      mockPosService.lookupBarcode.and.returnValue(throwError(() => ({ status: 404 })));
      mockProductsService.getProducts.and.returnValue(of([]));

      component.scannerQuery.set('9999999999999');
      component.handleScannerSubmit();

      expect(mockToastService.showError).toHaveBeenCalled();
      expect(component.cart().length).toBe(0);
      expect(component.grandTotal()).toBe(0);
    });

    it('9. Invoice totals update correctly', () => {
      component.startNewInvoice();

      component.scannerQuery.set('6221000111222');
      component.handleScannerSubmit();
      expect(component.grandTotal()).toBe(450.00);
      expect(component.paidAmount()).toBe(450.00);

      // Increment
      component.incrementItemQuantity(0);
      expect(component.grandTotal()).toBe(900.00);
      expect(component.paidAmount()).toBe(900.00);
    });

    it('10. Successful sale completion preserves invoice until starting new sale, which returns to Price Lookup Mode', () => {
      component.startNewInvoice();
      component.addProductToCart(sampleProduct);
      component.setFullCash();

      component.completeCheckout();

      expect(mockPosService.completeSale).toHaveBeenCalled();
      expect(component.isSaleCompleted()).toBeTrue();
      expect(component.cart().length).toBe(1);

      component.startNewSaleTransaction();
      expect(component.posMode()).toBe('Invoice');
    });

    it('11. No new invoice is created automatically after sale completion until explicitly requested', () => {
      component.startNewInvoice();
      component.addProductToCart(sampleProduct);
      component.setFullCash();

      component.completeCheckout();

      expect(component.isSaleCompleted()).toBeTrue();
      expect(component.cart().length).toBe(1);

      component.startNewSaleTransaction();
      expect(component.posMode()).toBe('Invoice');
      expect(component.cart().length).toBe(0);
      expect(component.currentDraftId()).toBeNull();
      expect(component.currentDraftInvoiceNumber()).toBeNull();
    });

    it('12. The next invoice starts only after explicitly clicking Start New Invoice', () => {
      // Initially in PriceLookup
      expect(component.posMode()).toBe('PriceLookup');

      // Cashier starts invoice
      component.startNewInvoice();
      expect(component.posMode()).toBe('Invoice');

      // Switch back or finish
      component.switchToPriceLookup();
      expect(component.posMode()).toBe('PriceLookup');

      // Starts next invoice
      component.startNewInvoice();
      expect(component.posMode()).toBe('Invoice');
    });

    it('13. Existing draft persistence and reopening still work', () => {
      component.resumeDraft(7);

      expect(mockPosService.getDraftById).toHaveBeenCalledWith(7);
      expect(component.posMode()).toBe('Invoice');
      expect(component.currentDraftId()).toBe(7);
      expect(component.cart().length).toBe(1);
    });
  });

  describe('Mobile Camera Barcode Scanner POS Integration', () => {
    it('should display product details when scanned via mobile camera in Price Lookup mode', () => {
      component.switchToPriceLookup();
      expect(component.posMode()).toBe('PriceLookup');

      // Product with leading zeros
      const scannedProduct: ProductDto = {
        id: 101,
        name: 'Royal Oud Parfum',
        categoryId: 1,
        categoryName: 'Perfume',
        supplierId: 1,
        supplierName: 'Global Supplier',
        sellingPrice: 450.00,
        defaultPurchasePrice: 200.00,
        barcodeNumber: '001234567890',
        createdAtUtc: '2026-01-01',
        lastModifiedAtUtc: null
      };

      component.selectLookupProduct(scannedProduct);

      expect(component.scannedLookupItem()?.productId).toBe(101);
      expect(component.scannedLookupItem()?.barcodeNumber).toBe('001234567890');
      expect(component.scannedLookupItem()?.sellingPrice).toBe(450.00);
      expect(component.cart().length).toBe(0); // Price lookup does not mutate cart
    });

    it('should automatically add product to cart when scanned via mobile camera in Invoice mode', () => {
      component.startNewInvoice();
      expect(component.posMode()).toBe('Invoice');

      const scannedProduct: ProductDto = {
        id: 101,
        name: 'Royal Oud Parfum',
        categoryId: 1,
        categoryName: 'Perfume',
        supplierId: 1,
        supplierName: 'Global Supplier',
        sellingPrice: 450.00,
        defaultPurchasePrice: 200.00,
        barcodeNumber: '001234567890',
        createdAtUtc: '2026-01-01',
        lastModifiedAtUtc: null
      };

      // Camera scanner detects barcode and emits productSelect
      component.addProductToCart(scannedProduct);

      expect(component.cart().length).toBe(1);
      expect(component.cart()[0].productId).toBe(101);
      expect(component.cart()[0].barcodeNumber).toBe('001234567890');
      expect(component.cart()[0].quantity).toBe(1);
      expect(component.grandTotal()).toBe(450.00);

      // Second scan of same item aggregates line quantity (DEC-05)
      component.addProductToCart(scannedProduct);
      expect(component.cart().length).toBe(1);
      expect(component.cart()[0].quantity).toBe(2);
      expect(component.grandTotal()).toBe(900.00);
    });

    it('should reject unknown mobile camera barcodes and never create or add product', () => {
      const initialCartLength = component.cart().length;
      component.onUnknownBarcode('009998887776');

      expect(component.cart().length).toBe(initialCartLength);
      expect(component.scannedLookupItem()).toBeNull();
    });
  });

  describe('Real-Time Available Stock and Expected Remaining Stock', () => {
    const prodStock25: ProductDto = {
      id: 201,
      name: 'بودرة خمس خمسات',
      categoryId: 1,
      categoryName: 'بودرة',
      supplierId: 1,
      supplierName: 'شركة التوريد',
      defaultPurchasePrice: 20,
      sellingPrice: 35,
      barcodeNumber: '622001',
      createdAtUtc: '2026-03-01',
      lastModifiedAtUtc: null
    };

    const prodStock5: ProductDto = {
      id: 202,
      name: 'عطر الورد',
      categoryId: 1,
      categoryName: 'عطور',
      supplierId: 1,
      supplierName: 'شركة التوريد',
      defaultPurchasePrice: 50,
      sellingPrice: 90,
      barcodeNumber: '622002',
      createdAtUtc: '2026-03-01',
      lastModifiedAtUtc: null
    };

    const prodStock0: ProductDto = {
      id: 203,
      name: 'مسك الطهارة',
      categoryId: 1,
      categoryName: 'عطور',
      supplierId: 1,
      supplierName: 'شركة التوريد',
      defaultPurchasePrice: 40,
      sellingPrice: 70,
      barcodeNumber: '622003',
      createdAtUtc: '2026-03-01',
      lastModifiedAtUtc: null
    };

    beforeEach(() => {
      component.startNewInvoice();
      mockInventoryService.getStockByProductId.and.callFake((id: number) => {
        if (id === 201) {
          return of({
            productId: 201,
            productName: 'بودرة خمس خمسات',
            availableQuantity: 25,
            lastUpdatedUtc: '2026-03-01T10:00:00Z'
          });
        }
        if (id === 202) {
          return of({
            productId: 202,
            productName: 'عطر الورد',
            availableQuantity: 5,
            lastUpdatedUtc: '2026-03-01T10:00:00Z'
          });
        }
        if (id === 203) {
          return of({
            productId: 203,
            productName: 'مسك الطهارة',
            availableQuantity: 0,
            lastUpdatedUtc: '2026-03-01T10:00:00Z'
          });
        }
        if (id === 101) {
          return of({
            productId: 101,
            productName: 'Royal Oud Parfum 100ml',
            availableQuantity: 25,
            lastUpdatedUtc: '2026-03-01T10:00:00Z'
          });
        }
        return throwError(() => ({ status: 404 }));
      });
    });

    it('1. Product with stock 25 and sale quantity 3 displays 22 remaining', () => {
      component.addProductToCart(prodStock25);
      component.onQuantityInputChange(0, { type: 'change', target: { value: '3' } } as unknown as Event);
      fixture.detectChanges();

      const item = component.cart()[0];
      expect(item.availableStock).toBe(25);
      expect(item.quantity).toBe(3);
      expect(component.getExpectedStock(item)).toBe(22);

      const tableEl: HTMLElement = fixture.nativeElement.querySelector('#pos-cart-table');
      expect(tableEl.textContent).toContain('المخزون الحالي:');
      expect(tableEl.textContent).toContain('25');
      expect(tableEl.textContent).toContain('كمية البيع:');
      expect(tableEl.textContent).toContain('3');
      expect(tableEl.textContent).toContain('المتبقي بعد البيع:');
      expect(tableEl.textContent).toContain('22');
    });

    it('2. Increasing quantity updates expected remaining immediately', () => {
      component.addProductToCart(prodStock25);
      component.onQuantityInputChange(0, { type: 'change', target: { value: '3' } } as unknown as Event);
      fixture.detectChanges();

      expect(component.getExpectedStock(component.cart()[0])).toBe(22);

      // Increment quantity (+ button)
      component.incrementItemQuantity(0);
      fixture.detectChanges();

      expect(component.cart()[0].quantity).toBe(4);
      expect(component.getExpectedStock(component.cart()[0])).toBe(21);

      // Increase to 10
      component.onQuantityInputChange(0, { type: 'change', target: { value: '10' } } as unknown as Event);
      fixture.detectChanges();

      expect(component.cart()[0].quantity).toBe(10);
      expect(component.getExpectedStock(component.cart()[0])).toBe(15);
    });

    it('3. Decreasing quantity updates expected remaining immediately', () => {
      component.addProductToCart(prodStock25);
      component.onQuantityInputChange(0, { type: 'change', target: { value: '10' } } as unknown as Event);
      fixture.detectChanges();

      expect(component.getExpectedStock(component.cart()[0])).toBe(15);

      // Decrement quantity (- button)
      component.decrementItemQuantity(0);
      fixture.detectChanges();

      expect(component.cart()[0].quantity).toBe(9);
      expect(component.getExpectedStock(component.cart()[0])).toBe(16);
    });

    it('4. Product with stock 5 and quantity 8 displays -3', () => {
      component.addProductToCart(prodStock5);
      component.onQuantityInputChange(0, { type: 'change', target: { value: '8' } } as unknown as Event);
      fixture.detectChanges();

      const item = component.cart()[0];
      expect(item.availableStock).toBe(5);
      expect(item.quantity).toBe(8);
      expect(component.getExpectedStock(item)).toBe(-3);
      expect(component.getShortageQuantity(item)).toBe(3);
    });

    it('5. Negative expected stock displays a clear warning', () => {
      component.addProductToCart(prodStock5);
      component.onQuantityInputChange(0, { type: 'change', target: { value: '8' } } as unknown as Event);
      fixture.detectChanges();

      const tableEl: HTMLElement = fixture.nativeElement.querySelector('#pos-cart-table');
      expect(tableEl.textContent).toContain('تحذير: الكمية المطلوبة أكبر من المخزون المتاح بـ 3 قطع.');
    });

    it('6. Sale remains allowed when expected stock is negative (critical business rule)', () => {
      component.addProductToCart(prodStock5);
      component.onQuantityInputChange(0, { type: 'change', target: { value: '8' } } as unknown as Event);
      fixture.detectChanges();

      expect(component.getExpectedStock(component.cart()[0])).toBe(-3);

      // Verify checkout is NOT disabled
      expect(component.isCheckoutDisabled()).toBeFalse();

      const completeBtn: HTMLButtonElement = fixture.nativeElement.querySelector('#complete-sale-btn');
      expect(completeBtn).toBeTruthy();
      expect(completeBtn.disabled).toBeFalse();
    });

    it('7. Product with zero stock can still be sold under existing business rule', () => {
      component.addProductToCart(prodStock0);
      component.onQuantityInputChange(0, { type: 'change', target: { value: '2' } } as unknown as Event);
      fixture.detectChanges();

      const item = component.cart()[0];
      expect(item.availableStock).toBe(0);
      expect(item.quantity).toBe(2);
      expect(component.getExpectedStock(item)).toBe(-2);
      expect(component.getShortageQuantity(item)).toBe(2);

      const tableEl: HTMLElement = fixture.nativeElement.querySelector('#pos-cart-table');
      expect(tableEl.textContent).toContain('تحذير: الكمية المطلوبة أكبر من المخزون المتاح بـ 2 قطع.');

      // Checkout is completely permitted
      expect(component.isCheckoutDisabled()).toBeFalse();
    });

    it('8. Scanning the same product again preserves correct total invoice quantity without double subtraction', () => {
      // First scan
      component.addProductToCart(prodStock5);
      fixture.detectChanges();

      expect(component.cart().length).toBe(1);
      expect(component.cart()[0].quantity).toBe(1);
      expect(component.cart()[0].availableStock).toBe(5);
      expect(component.getExpectedStock(component.cart()[0])).toBe(4);

      // Second scan of same product
      component.addProductToCart(prodStock5);
      fixture.detectChanges();

      expect(component.cart().length).toBe(1); // aggregated, not duplicated
      expect(component.cart()[0].quantity).toBe(2);
      expect(component.cart()[0].availableStock).toBe(5); // unchanged original stock
      expect(component.getExpectedStock(component.cart()[0])).toBe(3); // 5 - 2 = 3
    });

    it('9. Changing quantity does not modify database stock before completing the sale', () => {
      component.addProductToCart(prodStock25);
      component.incrementItemQuantity(0);
      component.onQuantityInputChange(0, { type: 'change', target: { value: '12' } } as unknown as Event);
      fixture.detectChanges();

      // Ensure no completion or stock mutation was sent
      expect(mockPosService.completeSale).not.toHaveBeenCalled();
      expect(component.isSaleCompleted()).toBeFalse();
    });

    it('10. Completing a sale deducts the full sold quantity through the existing transaction', () => {
      component.addProductToCart(prodStock5);
      component.onQuantityInputChange(0, { type: 'change', target: { value: '4' } } as unknown as Event);
      fixture.detectChanges();

      mockPosService.createDraft.and.returnValue(of({
        id: 55,
        invoiceNumber: 'DFT-0055',
        totalAmount: 360,
        items: [{ productId: 202, quantitySold: 4, sellingPricePerUnit: 90, lineTotal: 360 }]
      }));
      mockPosService.completeSale.and.returnValue(of(sampleSaleResult));

      component.completeCheckout();

      expect(mockPosService.completeSale).toHaveBeenCalledWith(55, jasmine.any(Object));
    });

    it('11. Removing a product removes its expected stock calculation', () => {
      component.addProductToCart(prodStock25);
      fixture.detectChanges();

      expect(component.cart().length).toBe(1);
      const tableBefore: HTMLElement = fixture.nativeElement.querySelector('#pos-cart-table');
      expect(tableBefore.textContent).toContain('المتبقي بعد البيع:');

      // Remove product
      component.removeCartItem(0);
      fixture.detectChanges();

      expect(component.cart().length).toBe(0);
      const tableAfter = fixture.nativeElement.querySelector('#pos-cart-table');
      expect(tableAfter).toBeNull();
    });

    it('12. Desktop layout remains functional with all columns and controls', () => {
      component.addProductToCart(prodStock25);
      fixture.detectChanges();

      const headers = fixture.nativeElement.querySelectorAll('#pos-cart-table thead th');
      expect(headers.length).toBe(6);
      expect(headers[1].textContent).toContain('الصنف والباركود');
      expect(headers[2].textContent).toContain('السعر');
      expect(headers[3].textContent).toContain('الكمية');
      expect(headers[4].textContent).toContain('الإجمالي');
      expect(headers[5].textContent).toContain('حذف');

      const qtyControls = fixture.nativeElement.querySelectorAll('#pos-cart-table button');
      expect(qtyControls.length).toBeGreaterThanOrEqual(2);
    });

    it('13. Mobile layout remains readable and responsive', () => {
      component.addProductToCart(prodStock25);
      fixture.detectChanges();

      const scrollContainer = fixture.nativeElement.querySelector('.overflow-x-auto');
      expect(scrollContainer).toBeTruthy();

      const stockBadges = fixture.nativeElement.querySelectorAll('#pos-cart-table .font-mono');
      expect(stockBadges.length).toBeGreaterThanOrEqual(3);
    });

    it('14. Resuming draft restores line items and triggers stock retrieval', () => {
      component.resumeDraft(7);
      fixture.detectChanges();

      expect(mockPosService.getDraftById).toHaveBeenCalledWith(7);
      expect(mockInventoryService.getStockByProductId).toHaveBeenCalledWith(101);
      expect(component.cart().length).toBe(1);
    });

    it('15. Dedicated mobile product cards render all required details and touch controls', () => {
      component.addProductToCart(prodStock25);
      fixture.detectChanges();

      const mobileCardsContainer = fixture.nativeElement.querySelector('#pos-cart-mobile-cards');
      expect(mobileCardsContainer).toBeTruthy();

      const mobileCard = fixture.nativeElement.querySelector('.pos-mobile-card');
      expect(mobileCard).toBeTruthy();
      expect(mobileCard.textContent).toContain('بودرة خمس خمسات');
      expect(mobileCard.textContent).toContain('622001');
      expect(mobileCard.textContent).toContain('المخزون الحالي:');
      expect(mobileCard.textContent).toContain('25');
      expect(mobileCard.textContent).toContain('المتبقي بعد البيع:');
      expect(mobileCard.textContent).toContain('سعر الوحدة:');
      expect(mobileCard.textContent).toContain('35.00');
      expect(mobileCard.textContent).toContain('الإجمالي:');

      // Verify touch controls
      const decBtn = mobileCard.querySelector('.mobile-qty-dec');
      const incBtn = mobileCard.querySelector('.mobile-qty-inc');
      const removeBtn = mobileCard.querySelector('.mobile-remove-btn');
      const qtyInput = mobileCard.querySelector('.mobile-qty-input');

      expect(decBtn).toBeTruthy();
      expect(incBtn).toBeTruthy();
      expect(removeBtn).toBeTruthy();
      expect(qtyInput).toBeTruthy();
    });

    it('16. Mobile card quantity increment and decrement buttons update totals immediately', () => {
      component.addProductToCart(prodStock25);
      fixture.detectChanges();

      const mobileCard = fixture.nativeElement.querySelector('.pos-mobile-card');
      const incBtn: HTMLButtonElement = mobileCard.querySelector('.mobile-qty-inc');
      const decBtn: HTMLButtonElement = mobileCard.querySelector('.mobile-qty-dec');

      // Tap + button
      incBtn.click();
      fixture.detectChanges();

      expect(component.cart()[0].quantity).toBe(2);
      expect(component.cart()[0].lineTotal).toBe(70);
      expect(component.grandTotal()).toBe(70);

      // Tap - button
      decBtn.click();
      fixture.detectChanges();

      expect(component.cart()[0].quantity).toBe(1);
      expect(component.cart()[0].lineTotal).toBe(35);
      expect(component.grandTotal()).toBe(35);
    });

    it('17. Mobile card remove button removes the item from the cart', () => {
      component.addProductToCart(prodStock25);
      fixture.detectChanges();

      expect(component.cart().length).toBe(1);
      const removeBtn: HTMLButtonElement = fixture.nativeElement.querySelector('.pos-mobile-card .mobile-remove-btn');
      expect(removeBtn).toBeTruthy();

      removeBtn.click();
      fixture.detectChanges();

      expect(component.cart().length).toBe(0);
      expect(fixture.nativeElement.querySelector('.pos-mobile-card')).toBeNull();
    });

    it('18. Mobile card renders negative stock shortage warning when expected stock < 0', () => {
      component.addProductToCart(prodStock5);
      component.onQuantityInputChange(0, { type: 'change', target: { value: '8' } } as unknown as Event);
      fixture.detectChanges();

      const mobileCard = fixture.nativeElement.querySelector('.pos-mobile-card');
      expect(mobileCard.textContent).toContain('تحذير: الكمية المطلوبة أكبر من المخزون المتاح بـ 3 قطع.');
    });

    it('19. Decimal fractional quantity updates cart item and recalculates exact line total and grand total', () => {
      component.addProductToCart(prodStock25); // sellingPrice = 35
      component.onQuantityInputChange(0, { type: 'input', target: { value: '1.250' } } as unknown as Event);
      fixture.detectChanges();

      expect(component.cart()[0].quantity).toBe(1.25);
      expect(component.cart()[0].lineTotal).toBe(43.75); // 1.25 * 35 = 43.75
      expect(component.grandTotal()).toBe(43.75);
    });

    it('20. addProductByBarcode with scale barcode scanned quantity sets fractional weight in kilograms', () => {
      component.addProductByBarcode({
        productId: 102,
        productName: 'جبنة بيضاء بالوزن',
        barcodeNumber: '2000102007505',
        sellingPrice: 120,
        defaultPurchasePrice: 90,
        categoryId: null,
        categoryName: null,
        supplierId: null,
        supplierName: null,
        scannedQuantity: 0.75,
        isScaleBarcode: true
      });
      fixture.detectChanges();

      expect(component.cart().length).toBe(1);
      expect(component.cart()[0].quantity).toBe(0.75);
      expect(component.cart()[0].lineTotal).toBe(90); // 0.75 * 120 = 90
      expect(component.grandTotal()).toBe(90);
      expect(component.cart()[0].isScaleItem).toBeTrue();
    });
  });

  describe('Phase 07.4: Industry-Specific Experiences & Restaurant Order Types', () => {
    it('1. should compute isRestaurant correctly based on industryCode or capabilities', () => {
      // Default sample profile is RETAIL_GENERAL
      expect(component.isRestaurant()).toBeFalse();

      // Change to RESTAURANT_CAFE
      component.storeProfile.set({
        ...sampleIndustryProfile,
        industryCode: 'RESTAURANT_CAFE',
        industryNameAr: 'المطاعم والمقاهي',
        subtypeCode: 'REST_CAFE',
        subtypeNameAr: 'مقهى وكافيه',
        capabilities: ['KitchenOrders', 'DeliveryOrders']
      });
      expect(component.isRestaurant()).toBeTrue();

      // Retail store with DeliveryOrders capability
      component.storeProfile.set({
        ...sampleIndustryProfile,
        industryCode: 'FOOD_GROCERY',
        capabilities: ['DeliveryOrders']
      });
      expect(component.isRestaurant()).toBeTrue();
    });

    it('2. should adapt invoice search placeholder dynamically per industry', () => {
      // Restaurant
      component.storeProfile.set({
        ...sampleIndustryProfile,
        industryCode: 'RESTAURANT_CAFE',
        subtypeNameAr: 'مطعم كاجوال'
      });
      expect(component.invoiceSearchPlaceholder()).toContain('الوجبة أو المشروب');

      // Grocery
      component.storeProfile.set({
        ...sampleIndustryProfile,
        industryCode: 'FOOD_GROCERY',
        subtypeNameAr: 'سوبرماركت'
      });
      expect(component.invoiceSearchPlaceholder()).toContain('يدعم الوزن');

      // Fashion
      component.storeProfile.set({
        ...sampleIndustryProfile,
        industryCode: 'RETAIL_FASHION',
        subtypeNameAr: 'أزياء'
      });
      expect(component.invoiceSearchPlaceholder()).toContain('الموديل');

      // Pharmacy
      component.storeProfile.set({
        ...sampleIndustryProfile,
        industryCode: 'HEALTHCARE_PHARMACY',
        subtypeNameAr: 'صيدلية'
      });
      expect(component.invoiceSearchPlaceholder()).toContain('الدواء');

      // Electronics
      component.storeProfile.set({
        ...sampleIndustryProfile,
        industryCode: 'ELECTRONICS',
        subtypeNameAr: 'هواتف'
      });
      expect(component.invoiceSearchPlaceholder()).toContain('الجهاز');
    });

    it('3. should update orderType and orderNotes', () => {
      component.setOrderType('DineIn');
      expect(component.selectedOrderType()).toBe('DineIn');

      component.setOrderType('Delivery');
      expect(component.selectedOrderType()).toBe('Delivery');

      component.onOrderNotesChange({ target: { value: 'طاولة رقم 3 - بدون بصل' } } as unknown as Event);
      expect(component.orderNotes()).toBe('طاولة رقم 3 - بدون بصل');
    });

    it('4. should include orderType and notes in draft creation when store is restaurant', () => {
      component.storeProfile.set({
        ...sampleIndustryProfile,
        industryCode: 'RESTAURANT_CAFE',
        capabilities: ['KitchenOrders', 'DeliveryOrders']
      });

      component.addProductToCart(sampleProduct);
      component.setOrderType('DineIn');
      component.orderNotes.set('طاولة رقم 5');

      component.saveDraft();

      expect(mockPosService.createDraft).toHaveBeenCalledWith(jasmine.objectContaining({
        orderType: 'DineIn',
        notes: 'طاولة رقم 5'
      }));
    });

    it('5. should restore orderType and notes when resuming a saved draft', () => {
      mockPosService.getDraftById.and.returnValue(of({
        ...sampleDraft,
        orderType: 'Delivery',
        notes: 'شارع المعز - عمارة 4 شقة 7'
      }));

      component.resumeDraft(7);

      expect(component.selectedOrderType()).toBe('Delivery');
      expect(component.orderNotes()).toBe('شارع المعز - عمارة 4 شقة 7');
    });

    it('6. should format product attributes JSON into readable text', () => {
      const json = JSON.stringify({ Size: '42', Material: 'Leather' });
      expect(component.formatAttributes(json)).toBe('Size: 42 | Material: Leather');
      expect(component.formatAttributes(null)).toBe('');
    });
  });

  describe('Phase 3: Real DB Catalog, Serial Guard, Open Price & Fashion Integers', () => {
    it('should load real POS catalog on init without crashing when catalog is present', () => {
      expect(mockPosService.getPosCatalog).toHaveBeenCalled();
    });

    it('should block checkout if any cart item has requiresSerial without a recorded serialNumber', () => {
      component.cart.set([
        {
          productId: 601,
          productName: 'آيفون 16',
          sellingPrice: 55000,
          quantity: 1,
          lineTotal: 55000,
          requiresSerial: true,
          attributesJson: JSON.stringify({ requiresSerial: true })
        }
      ]);
      fixture.detectChanges();

      expect(component.hasMissingSerialItem()).toBeTrue();
      expect(component.isCheckoutDisabled()).toBeTrue();

      component.cart.set([
        {
          productId: 601,
          productName: 'آيفون 16',
          sellingPrice: 55000,
          quantity: 1,
          lineTotal: 55000,
          requiresSerial: true,
          attributesJson: JSON.stringify({ requiresSerial: true, serialNumber: 'SN-12345' })
        }
      ]);
      fixture.detectChanges();

      expect(component.hasMissingSerialItem()).toBeFalse();
      expect(component.isCheckoutDisabled()).toBeFalse();
    });

    it('should enforce integer quantities in Fashion store mode', () => {
      component.storeProfile.set({
        ...sampleIndustryProfile,
        industryCode: 'RETAIL_FASHION'
      });

      component.addProductToCart(sampleProduct);
      component.onQuantityInputChange(0, { type: 'input', target: { value: '2.6' } } as unknown as Event);

      expect(component.cart()[0].quantity).toBe(3);
    });

    it('should open open-price prompt modal for AllowOpenPrice products and add with custom price', () => {
      const openPriceProd: ProductDto = {
        ...sampleProduct,
        id: 505,
        name: 'خدمة تغليف هدايا',
        sellingPrice: 0,
        productKind: 'Service',
        allowOpenPrice: true,
        attributesJson: JSON.stringify({ productKind: 'Service', isService: true, allowOpenPrice: true })
      };

      component.addProductToCart(openPriceProd);
      fixture.detectChanges();

      expect(component.isOpenPriceModalOpen()).toBeTrue();
      component.openPriceValue.set(45);
      component.confirmOpenPricePrompt();
      fixture.detectChanges();

      expect(component.isOpenPriceModalOpen()).toBeFalse();
      expect(component.cart()[0].sellingPrice).toBe(45);
      expect(component.cart()[0].isStockExempt).toBeTrue();
    });

    it('should support pharmacy inline strip fraction toggle directly on cart row', () => {
      component.storeProfile.set({
        ...sampleIndustryProfile,
        industryCode: 'HEALTHCARE_PHARMACY'
      });

      const drug: ProductDto = {
        ...sampleProduct,
        id: 707,
        name: 'بنادول أدفانس',
        sellingPrice: 60,
        attributesJson: JSON.stringify({ stripsPerBox: 3, tabsPerStrip: 8 })
      };

      component.addProductToCart(drug);
      component.setCartItemPharmacyFraction(0, 'strip');

      expect(component.cart()[0].quantity).toBeCloseTo(0.333, 2);
      expect(component.cart()[0].attributesJson).toContain('شريط');
    });
  });
});
