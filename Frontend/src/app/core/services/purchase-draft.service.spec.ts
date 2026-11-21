import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { PurchaseDraftService } from './purchase-draft.service';
import { PurchasesService } from './purchases.service';
import { of, throwError } from 'rxjs';
import { PurchaseInvoiceDto } from '../models/purchase.models';

describe('PurchaseDraftService', () => {
  let service: PurchaseDraftService;
  let purchasesServiceSpy: jasmine.SpyObj<PurchasesService>;

  const mockCreatedDraft: PurchaseInvoiceDto = {
    id: 101,
    invoiceNumber: 'DFT-100001',
    supplierId: 5,
    supplierName: 'شركة الأمل',
    invoiceDate: '2026-11-17T00:00:00.000Z',
    totalAmount: 1500,
    status: 'Draft',
    receivedAtUtc: null,
    cancelledAtUtc: null,
    cancelledByUserId: null,
    cancellationReason: null,
    createdAtUtc: '2026-11-17T10:00:00Z',
    items: [
      {
        id: 1,
        productId: 10,
        productName: 'عطر رويال',
        quantity: 3,
        actualPurchasePricePerUnit: 500,
        lineTotal: 1500
      }
    ]
  };

  const mockUpdatedDraft: PurchaseInvoiceDto = {
    ...mockCreatedDraft,
    totalAmount: 2500,
    items: [
      {
        id: 1,
        productId: 10,
        productName: 'عطر رويال',
        quantity: 5,
        actualPurchasePricePerUnit: 500,
        lineTotal: 2500
      }
    ]
  };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();

    purchasesServiceSpy = jasmine.createSpyObj('PurchasesService', [
      'createPurchase',
      'updatePurchase',
      'getPurchases',
      'getPurchaseById'
    ]);
    purchasesServiceSpy.createPurchase.and.returnValue(of(mockCreatedDraft));
    purchasesServiceSpy.updatePurchase.and.returnValue(of(mockUpdatedDraft));
    purchasesServiceSpy.getPurchases.and.returnValue(of([]));

    TestBed.configureTestingModule({
      providers: [
        PurchaseDraftService,
        { provide: PurchasesService, useValue: purchasesServiceSpy }
      ]
    });

    service = TestBed.inject(PurchaseDraftService);
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('should initialize with default signals and empty state', () => {
    expect(service).toBeTruthy();
    expect(service.activeDraftId()).toBeNull();
    expect(service.isAutoSaving()).toBeFalse();
    expect(service.autoSaveStatus()).toBe('IDLE');
    expect(service.hasResumableDraft()).toBeFalse();
  });

  it('should immediately save working snapshot locally upon notifyChange (Zero Data Loss)', () => {
    service.notifyChange(null, 'PI-2026-001', 5, '2026-11-17', [
      {
        productId: 10,
        productName: 'عطر رويال',
        barcodeNumber: '10001',
        quantity: 2,
        actualPurchasePricePerUnit: 500,
        lineTotal: 1000
      }
    ]);

    expect(service.hasResumableDraft()).toBeTrue();
    const snapshot = service.getWorkingSnapshot();
    expect(snapshot).toBeTruthy();
    expect(snapshot!.invoiceNumber).toBe('PI-2026-001');
    expect(snapshot!.supplierId).toBe(5);
    expect(snapshot!.items.length).toBe(1);
    expect(snapshot!.items[0].quantity).toBe(2);

    // Verify localStorage has the raw JSON
    const stored = localStorage.getItem('finzone_purchase_draft_snapshot');
    expect(stored).toBeTruthy();
    expect(stored).toContain('PI-2026-001');
  });

  it('should mark LOCAL_ONLY when minimum backend requirements (supplier) are missing', fakeAsync(() => {
    // Notify change with items but no supplier
    service.notifyChange(null, '', null, '2026-11-17', [
      {
        productId: 10,
        productName: 'عطر رويال',
        barcodeNumber: '10001',
        quantity: 1,
        actualPurchasePricePerUnit: 500,
        lineTotal: 500
      }
    ]);

    tick(1000); // Pass debounce

    expect(service.autoSaveStatus()).toBe('LOCAL_ONLY');
    expect(purchasesServiceSpy.createPurchase).not.toHaveBeenCalled();
    expect(service.hasResumableDraft()).toBeTrue();
  }));

  it('should execute debounced createPurchase on backend once supplier and items are present', fakeAsync(() => {
    let createdCallbackInvoked = false;
    service.setOnDraftCreated((draft) => {
      createdCallbackInvoked = true;
      expect(draft.id).toBe(101);
    });

    service.notifyChange(null, 'PI-2026-AUTO', 5, '2026-11-17', [
      {
        productId: 10,
        productName: 'عطر رويال',
        barcodeNumber: '10001',
        quantity: 3,
        actualPurchasePricePerUnit: 500,
        lineTotal: 1500
      }
    ]);

    // Before debounce passes
    expect(purchasesServiceSpy.createPurchase).not.toHaveBeenCalled();

    tick(850); // Debounce passes

    expect(purchasesServiceSpy.createPurchase).toHaveBeenCalled();
    expect(service.autoSaveStatus()).toBe('SAVED');
    expect(service.activeDraftId()).toBe(101);
    expect(service.lastSavedAt()).toBeTruthy();
    expect(createdCallbackInvoked).toBeTrue();

    // Local snapshot should be updated with stable draft ID
    const snap = service.getWorkingSnapshot();
    expect(snap!.draftId).toBe(101);
  }));

  it('should execute updatePurchase for subsequent changes using the stable draft ID without duplicates', fakeAsync(() => {
    // First save
    service.notifyChange(null, 'PI-2026-AUTO', 5, '2026-11-17', [
      {
        productId: 10,
        productName: 'عطر رويال',
        barcodeNumber: '10001',
        quantity: 3,
        actualPurchasePricePerUnit: 500,
        lineTotal: 1500
      }
    ]);
    tick(850);
    expect(purchasesServiceSpy.createPurchase).toHaveBeenCalledTimes(1);

    // Second change: quantity changed from 3 to 5
    service.notifyChange(101, 'PI-2026-AUTO', 5, '2026-11-17', [
      {
        productId: 10,
        productName: 'عطر رويال',
        barcodeNumber: '10001',
        quantity: 5,
        actualPurchasePricePerUnit: 500,
        lineTotal: 2500
      }
    ]);
    tick(850);

    // Should call updatePurchase, NOT createPurchase again
    expect(purchasesServiceSpy.createPurchase).toHaveBeenCalledTimes(1);
    expect(purchasesServiceSpy.updatePurchase).toHaveBeenCalledTimes(1);
    expect(purchasesServiceSpy.updatePurchase).toHaveBeenCalledWith(
      101,
      jasmine.objectContaining({
        supplierId: 5,
        items: [jasmine.objectContaining({ quantity: 5 })]
      })
    );
    expect(service.autoSaveStatus()).toBe('SAVED');
  }));

  it('should handle backend errors safely without losing local state', fakeAsync(() => {
    purchasesServiceSpy.createPurchase.and.returnValue(
      throwError(() => ({ parsedError: { detail: 'خطأ في الاتصال بالسيرفر' } }))
    );

    service.notifyChange(null, 'PI-FAIL', 5, '2026-11-17', [
      {
        productId: 10,
        productName: 'عطر رويال',
        barcodeNumber: '10001',
        quantity: 2,
        actualPurchasePricePerUnit: 500,
        lineTotal: 1000
      }
    ]);

    tick(850);

    expect(['SAVE_FAILED', 'ERROR']).toContain(service.autoSaveStatus());
    expect(service.saveError()).toBe('خطأ في الاتصال بالسيرفر');
    expect(service.isAutoSaving()).toBeFalse();

    // Local snapshot must remain completely intact!
    const snap = service.getWorkingSnapshot();
    expect(snap).toBeTruthy();
    expect(snap!.invoiceNumber).toBe('PI-FAIL');
    expect(snap!.items.length).toBe(1);
  }));

  it('should clear snapshot and reset state when clearWorkingDraft is called', () => {
    service.notifyChange(101, 'PI-2026-DONE', 5, '2026-11-17', [
      {
        productId: 10,
        productName: 'عطر رويال',
        barcodeNumber: '10001',
        quantity: 2,
        actualPurchasePricePerUnit: 500,
        lineTotal: 1000
      }
    ]);
    expect(service.hasResumableDraft()).toBeTrue();

    service.clearWorkingDraft();

    expect(service.hasResumableDraft()).toBeFalse();
    expect(service.activeDraftId()).toBeNull();
    expect(service.getWorkingSnapshot()).toBeNull();
    expect(localStorage.getItem('finzone_purchase_draft_snapshot')).toBeNull();
  });
});
