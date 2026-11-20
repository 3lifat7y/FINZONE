import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PurchaseDraftsDrawerComponent } from './purchase-drafts-drawer.component';
import { PurchasesService } from '../../core/services/purchases.service';
import { PurchaseDraftService } from '../../core/services/purchase-draft.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { of, throwError } from 'rxjs';
import { PurchaseInvoiceSummaryDto } from '../../core/models/purchase.models';

describe('PurchaseDraftsDrawerComponent', () => {
  let component: PurchaseDraftsDrawerComponent;
  let fixture: ComponentFixture<PurchaseDraftsDrawerComponent>;
  let purchasesServiceSpy: jasmine.SpyObj<PurchasesService>;
  let purchaseDraftService: PurchaseDraftService;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;
  let confirmationServiceSpy: jasmine.SpyObj<ConfirmationService>;

  const mockDrafts: PurchaseInvoiceSummaryDto[] = [
    {
      id: 10,
      invoiceNumber: 'DFT-001',
      supplierId: 5,
      supplierName: 'شركة الأمل',
      invoiceDate: '2026-11-17T00:00:00Z',
      totalAmount: 1500,
      status: 'Draft',
      totalItemsCount: 3,
      createdAtUtc: '2026-11-17T10:00:00Z'
    },
    {
      id: 11,
      invoiceNumber: 'DFT-002',
      supplierId: 6,
      supplierName: 'مؤسسة النور',
      invoiceDate: '2026-11-17T00:00:00Z',
      totalAmount: 3200,
      status: 'Draft',
      totalItemsCount: 5,
      createdAtUtc: '2026-11-17T11:00:00Z'
    }
  ];

  beforeEach(async () => {
    purchasesServiceSpy = jasmine.createSpyObj('PurchasesService', [
      'getPurchases',
      'getPendingDrafts',
      'deletePurchase'
    ]);
    purchasesServiceSpy.getPurchases.and.returnValue(of(mockDrafts));
    purchasesServiceSpy.getPendingDrafts.and.returnValue(of(mockDrafts));
    purchasesServiceSpy.deletePurchase.and.returnValue(of(void 0));

    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError', 'showInfo']);
    confirmationServiceSpy = jasmine.createSpyObj('ConfirmationService', ['confirm']);
    confirmationServiceSpy.confirm.and.returnValue(Promise.resolve(true));

    localStorage.clear();
    sessionStorage.clear();

    await TestBed.configureTestingModule({
      imports: [PurchaseDraftsDrawerComponent],
      providers: [
        { provide: PurchasesService, useValue: purchasesServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy },
        { provide: ConfirmationService, useValue: confirmationServiceSpy }
      ]
    }).compileComponents();

    purchaseDraftService = TestBed.inject(PurchaseDraftService);
    fixture = TestBed.createComponent(PurchaseDraftsDrawerComponent);
    component = fixture.componentInstance;
  });

  it('Drawer 1: Should create component and initialize with empty drafts', () => {
    expect(component).toBeTruthy();
    expect(component.drafts().length).toBe(0);
  });

  it('Drawer 2: Loads drafts when drawer is opened', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    expect(purchasesServiceSpy.getPendingDrafts).toHaveBeenCalled();
    expect(component.drafts().length).toBe(2);
    expect(component.drafts()[0].invoiceNumber).toBe('DFT-001');
    expect(component.drafts()[1].invoiceNumber).toBe('DFT-002');
  });

  it('Drawer 3: Displays empty state when no drafts are found', () => {
    purchasesServiceSpy.getPendingDrafts.and.returnValue(of([]));
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    expect(component.drafts().length).toBe(0);
    const emptyState = fixture.nativeElement.querySelector('app-empty-state');
    expect(emptyState).toBeTruthy();
  });

  it('Drawer 4: Emits selectDraft and closes when clicking "استكمال الفاتورة"', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    spyOn(component.selectDraft, 'emit');
    spyOn(component.closed, 'emit');

    component.onSelectDraft(10);

    expect(component.selectDraft.emit).toHaveBeenCalledWith(10);
    expect(component.closed.emit).toHaveBeenCalled();
  });

  it('Drawer 5: Confirms and deletes draft, updating drafts list and notifying user', async () => {
    confirmationServiceSpy.confirm.and.returnValue(Promise.resolve(true));
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    expect(component.drafts().length).toBe(2);

    // Set active draft to 10
    purchaseDraftService.setActiveDraft(10, 'DFT-001');

    await component.deleteDraft(mockDrafts[0]);

    expect(confirmationServiceSpy.confirm).toHaveBeenCalled();
    expect(purchasesServiceSpy.deletePurchase).toHaveBeenCalledWith(10);
    expect(component.drafts().length).toBe(1);
    expect(component.drafts()[0].id).toBe(11);
    expect(toastServiceSpy.showSuccess).toHaveBeenCalledWith(
      jasmine.stringContaining('تم حذف مسودة الفاتورة "DFT-001" بنجاح')
    );
    // Active draft should be cleared since it was deleted
    expect(purchaseDraftService.activeDraftId()).toBeNull();
  });

  it('Drawer 6: Handles delete error gracefully', async () => {
    confirmationServiceSpy.confirm.and.returnValue(Promise.resolve(true));
    purchasesServiceSpy.deletePurchase.and.returnValue(
      throwError(() => ({ parsedError: { detail: 'فشل الحذف' } }))
    );

    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    await component.deleteDraft(mockDrafts[0]);

    expect(confirmationServiceSpy.confirm).toHaveBeenCalled();
    expect(toastServiceSpy.showError).toHaveBeenCalledWith('فشل الحذف');
    expect(component.drafts().length).toBe(2); // Not removed on error
  });
});
