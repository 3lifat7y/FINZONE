import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PurchasesListComponent } from './purchases-list.component';
import { PurchasesService } from '../../core/services/purchases.service';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { signal } from '@angular/core';
import { PurchaseInvoiceSummaryDto } from '../../core/models/purchase.models';

describe('PurchasesListComponent', () => {
  let component: PurchasesListComponent;
  let fixture: ComponentFixture<PurchasesListComponent>;
  let purchasesServiceSpy: jasmine.SpyObj<PurchasesService>;
  let suppliersServiceSpy: jasmine.SpyObj<SuppliersService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;
  let confirmationServiceSpy: jasmine.SpyObj<ConfirmationService>;

  const mockPurchases: PurchaseInvoiceSummaryDto[] = [
    {
      id: 1,
      invoiceNumber: 'PI-2026-0001',
      supplierId: 5,
      supplierName: 'شركة الأمل',
      invoiceDate: '2026-11-04T00:00:00Z',
      totalAmount: 18500,
      status: 'Draft',
      totalItemsCount: 12,
      createdAtUtc: '2026-11-04T12:00:00Z'
    },
    {
      id: 2,
      invoiceNumber: 'PI-2026-0002',
      supplierId: 6,
      supplierName: 'شركة النور',
      invoiceDate: '2026-11-01T00:00:00Z',
      totalAmount: 32400,
      status: 'Received',
      totalItemsCount: 25,
      createdAtUtc: '2026-11-01T12:00:00Z'
    }
  ];

  beforeEach(async () => {
    purchasesServiceSpy = jasmine.createSpyObj('PurchasesService', [
      'getPurchases',
      'confirmReceiving',
      'deletePurchase'
    ], {
      purchases: signal(mockPurchases),
      isLoading: signal(false),
      error: signal(null)
    });
    purchasesServiceSpy.getPurchases.and.returnValue(of(mockPurchases));

    suppliersServiceSpy = jasmine.createSpyObj('SuppliersService', ['getLookup']);
    suppliersServiceSpy.getLookup.and.returnValue(of([{ id: 5, name: 'شركة الأمل' }]));

    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);
    confirmationServiceSpy = jasmine.createSpyObj('ConfirmationService', ['confirm']);
    confirmationServiceSpy.confirm.and.returnValue(Promise.resolve(true));

    await TestBed.configureTestingModule({
      imports: [PurchasesListComponent],
      providers: [
        provideRouter([]),
        { provide: PurchasesService, useValue: purchasesServiceSpy },
        { provide: SuppliersService, useValue: suppliersServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy },
        { provide: ConfirmationService, useValue: confirmationServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(PurchasesListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and load suppliers and purchases on init', () => {
    expect(component).toBeTruthy();
    expect(suppliersServiceSpy.getLookup).toHaveBeenCalled();
    expect(purchasesServiceSpy.getPurchases).toHaveBeenCalled();
    expect(component.suppliersLookup().length).toBe(1);
    expect(component.purchases().length).toBe(2);
  });

  it('should update filters and reload purchases on filter changes', () => {
    purchasesServiceSpy.getPurchases.calls.reset();
    component.onInvoiceNumberChange('PI-2026');

    expect(component.invoiceNumberQuery()).toBe('PI-2026');
    expect(purchasesServiceSpy.getPurchases).toHaveBeenCalledWith(jasmine.objectContaining({
      invoiceNumber: 'PI-2026'
    }));
  });

  it('should clear all filters and reload purchases', () => {
    component.invoiceNumberQuery.set('PI-2026');
    component.selectedSupplierId.set(5);
    component.selectedStatus.set('Draft');

    purchasesServiceSpy.getPurchases.calls.reset();
    component.clearFilters();

    expect(component.invoiceNumberQuery()).toBe('');
    expect(component.selectedSupplierId()).toBeNull();
    expect(component.selectedStatus()).toBe('');
    expect(purchasesServiceSpy.getPurchases).toHaveBeenCalled();
  });

  it('should open cancellation modal for received invoice', () => {
    const receivedInvoice = mockPurchases[1];
    component.openCancelModal(receivedInvoice);

    expect(component.cancelModalOpen()).toBeTrue();
    expect(component.selectedInvoiceForCancel()).toEqual(receivedInvoice);
  });

  it('should confirm receiving draft invoice on confirmation', async () => {
    confirmationServiceSpy.confirm.and.returnValue(Promise.resolve(true));
    const draftInvoice = mockPurchases[0];
    purchasesServiceSpy.confirmReceiving.and.returnValue(of({
      ...draftInvoice,
      status: 'Received',
      receivedAtUtc: '2026-11-05T12:00:00Z',
      cancelledAtUtc: null,
      cancelledByUserId: null,
      cancellationReason: null,
      items: []
    }));

    await component.confirmReceiving(draftInvoice);

    expect(confirmationServiceSpy.confirm).toHaveBeenCalled();
    expect(purchasesServiceSpy.confirmReceiving).toHaveBeenCalledWith(1);
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
  });

  it('should delete draft invoice on confirmation', async () => {
    confirmationServiceSpy.confirm.and.returnValue(Promise.resolve(true));
    const draftInvoice = mockPurchases[0];
    purchasesServiceSpy.deletePurchase.and.returnValue(of(undefined as unknown as void));

    await component.deleteDraft(draftInvoice);

    expect(confirmationServiceSpy.confirm).toHaveBeenCalled();
    expect(purchasesServiceSpy.deletePurchase).toHaveBeenCalledWith(1);
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
  });

  it('Scenario D: Opening and closing the Resume Invoices drawer does not mutate or clear the main purchases list', () => {
    expect(component.purchases().length).toBe(2);
    expect(component.showDraftsDrawer()).toBeFalse();

    // Open drawer
    component.showDraftsDrawer.set(true);
    fixture.detectChanges();
    expect(component.showDraftsDrawer()).toBeTrue();
    expect(component.purchases().length).toBe(2);

    // Close drawer without selecting anything
    component.showDraftsDrawer.set(false);
    fixture.detectChanges();
    expect(component.showDraftsDrawer()).toBeFalse();
    // Main list remains unchanged and fully visible!
    expect(component.purchases().length).toBe(2);
  });
});
