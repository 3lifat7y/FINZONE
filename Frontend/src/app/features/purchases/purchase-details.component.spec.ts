import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PurchaseDetailsComponent } from './purchase-details.component';
import { PurchasesService } from '../../core/services/purchases.service';
import { CairoDateService } from '../../core/services/cairo-date.service';
import { ToastService } from '../../core/services/toast.service';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { PurchaseInvoiceDto } from '../../core/models/purchase.models';

describe('PurchaseDetailsComponent', () => {
  let component: PurchaseDetailsComponent;
  let fixture: ComponentFixture<PurchaseDetailsComponent>;
  let purchasesServiceSpy: jasmine.SpyObj<PurchasesService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;
  let router: Router;

  const mockInvoice: PurchaseInvoiceDto = {
    id: 1,
    invoiceNumber: 'PI-2026-0001',
    supplierId: 5,
    supplierName: 'شركة الأمل للعطور',
    invoiceDate: '2026-11-04T00:00:00Z',
    totalAmount: 18500,
    status: 'Draft',
    receivedAtUtc: null,
    cancelledAtUtc: null,
    cancelledByUserId: null,
    cancellationReason: null,
    createdAtUtc: '2026-11-04T12:00:00Z',
    items: [
      {
        id: 101,
        productId: 4,
        productName: 'عطر رويال عود 100مل',
        quantity: 20,
        actualPurchasePricePerUnit: 520,
        lineTotal: 10400
      }
    ]
  };

  beforeEach(async () => {
    purchasesServiceSpy = jasmine.createSpyObj('PurchasesService', [
      'getPurchaseById',
      'confirmReceiving',
      'deletePurchase'
    ]);
    purchasesServiceSpy.getPurchaseById.and.returnValue(of(mockInvoice));

    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);

    await TestBed.configureTestingModule({
      imports: [PurchaseDetailsComponent],
      providers: [
        provideRouter([]),
        { provide: PurchasesService, useValue: purchasesServiceSpy },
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

    fixture = TestBed.createComponent(PurchaseDetailsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load purchase details on init', () => {
    expect(component).toBeTruthy();
    expect(purchasesServiceSpy.getPurchaseById).toHaveBeenCalledWith(1);
    expect(component.invoice()).toEqual(mockInvoice);
  });

  it('should confirm receiving on user action (DEC-11)', () => {
    spyOn(window, 'confirm').and.returnValue(true);
    const receivedDto: PurchaseInvoiceDto = {
      ...mockInvoice,
      status: 'Received',
      receivedAtUtc: '2026-11-05T10:00:00Z'
    };
    purchasesServiceSpy.confirmReceiving.and.returnValue(of(receivedDto));

    component.confirmReceiving();

    expect(purchasesServiceSpy.confirmReceiving).toHaveBeenCalledWith(1);
    expect(component.invoice()?.status).toBe('Received');
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
  });

  it('should delete draft invoice and navigate to /purchases', () => {
    spyOn(window, 'confirm').and.returnValue(true);
    purchasesServiceSpy.deletePurchase.and.returnValue(of(undefined as unknown as void));

    component.deleteDraft();

    expect(purchasesServiceSpy.deletePurchase).toHaveBeenCalledWith(1);
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/purchases']);
  });

  it('should open and close cancellation modal', () => {
    component.openCancelModal();
    expect(component.cancelModalOpen()).toBeTrue();

    component.closeCancelModal();
    expect(component.cancelModalOpen()).toBeFalse();
  });
});
