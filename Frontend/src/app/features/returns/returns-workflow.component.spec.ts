import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ReturnsWorkflowComponent } from './returns-workflow.component';
import { ReturnsService } from '../../core/services/returns.service';
import { ToastService } from '../../core/services/toast.service';
import { of } from 'rxjs';
import { ReturnableInvoiceLookupDto, SaleReturnResultDto } from '../../core/models/returns.models';

describe('ReturnsWorkflowComponent', () => {
  let component: ReturnsWorkflowComponent;
  let fixture: ComponentFixture<ReturnsWorkflowComponent>;
  let returnsServiceSpy: any;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;
  let router: Router;
  let selectedInvoiceSignal: any;

  const mockInvoice: ReturnableInvoiceLookupDto = {
    salesInvoiceId: 101,
    invoiceNumber: 'INV-20261106-0001',
    invoiceDate: '2026-11-06T12:00:00Z',
    customerId: null,
    customerName: 'عميل نقدي',
    totalAmount: 1700.0,
    paidAmount: 1700.0,
    remainingAmount: 0.0,
    status: 'Completed',
    paymentStatus: 'Paid',
    items: [
      {
        salesInvoiceItemId: 1,
        productId: 10,
        productName: 'منتج تجريبي 1',
        quantitySold: 2,
        previouslyReturnedQuantity: 0,
        eligibleQuantity: 2,
        sellingPricePerUnit: 850.0,
        lineTotal: 1700.0,
        returnQuantity: 1,
        selected: false
      }
    ]
  };

  const mockReturnResult: SaleReturnResultDto = {
    returnId: 12,
    returnNumber: 'RET-20261106-0001',
    salesInvoiceId: 101,
    salesInvoiceNumber: 'INV-20261106-0001',
    totalRefundAmount: 850,
    cashRefundAmount: 850,
    balanceReductionAmount: 0,
    refundPaymentMethod: 'Cash',
    returnDateUtc: '2026-11-06T12:30:00Z',
    restoredItemsCount: 1,
    reason: 'منتج معيب أو به تلف مصنعي'
  };

  beforeEach(async () => {
    selectedInvoiceSignal = signal<ReturnableInvoiceLookupDto | null>({
      ...mockInvoice,
      items: [{ ...mockInvoice.items[0], selected: false, returnQuantity: 1 }]
    });

    returnsServiceSpy = jasmine.createSpyObj(
      'ReturnsService',
      ['lookupOriginalInvoice', 'processReturn', 'getReceipt', 'clearSelection']
    );
    returnsServiceSpy.isBackendReady = signal<boolean>(true);
    returnsServiceSpy.selectedInvoice = selectedInvoiceSignal;
    returnsServiceSpy.lastReturnResult = signal<SaleReturnResultDto | null>(null);
    returnsServiceSpy.lastReceipt = signal<any>(null);
    returnsServiceSpy.isLoading = signal<boolean>(false);
    returnsServiceSpy.error = signal<string | null>(null);

    returnsServiceSpy.lookupOriginalInvoice.and.returnValue(of(mockInvoice));
    returnsServiceSpy.processReturn.and.returnValue(of(mockReturnResult));
    returnsServiceSpy.getReceipt.and.returnValue(of({} as any));

    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError', 'showWarning', 'showInfo']);

    await TestBed.configureTestingModule({
      imports: [ReturnsWorkflowComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ReturnsService, useValue: returnsServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ReturnsWorkflowComponent);
    component = fixture.componentInstance;
    router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl');
    fixture.detectChanges();
  });

  it('should create component and render screen header without GAP-01 lockdown', () => {
    expect(component).toBeTruthy();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('مرتجعات المبيعات واسترداد المبالغ');
    expect(compiled.textContent).toContain('النظام متصل وجاهز');
    expect(compiled.textContent).not.toContain('واجهات السيرفر معلقة (GAP-01)');
  });

  it('should lookup original invoice via search query', () => {
    component.searchInvoiceQuery = 'INV-20261106-0001';
    component.lookupInvoice();

    expect(returnsServiceSpy.lookupOriginalInvoice).toHaveBeenCalledWith('INV-20261106-0001');
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
  });

  it('should calculate refund total and enable submission when item selected', () => {
    const item = selectedInvoiceSignal().items[0];
    expect(component.selectedCount()).toBe(0);
    expect(component.totalReturnValue()).toBe(0);

    item.selected = true;
    component.onItemToggle(item);
    expect(component.selectedCount()).toBe(1);
    expect(component.totalReturnValue()).toBe(850);

    component.increaseQty(item);
    expect(item.returnQuantity).toBe(2);
    expect(component.totalReturnValue()).toBe(1700);

    // Clamped to eligible quantity (2)
    component.increaseQty(item);
    expect(item.returnQuantity).toBe(2);
  });

  it('should open confirmation modal and execute return successfully', () => {
    const item = selectedInvoiceSignal().items[0];
    item.selected = true;
    item.returnQuantity = 1;
    component.onItemToggle(item);

    component.openConfirmationModal();
    expect(component.showConfirmModal).toBeTrue();

    component.executeReturn();
    expect(returnsServiceSpy.processReturn).toHaveBeenCalled();
    expect(toastServiceSpy.showSuccess).toHaveBeenCalledWith(jasmine.stringMatching(/RET-20261106-0001/));
    expect(component.showConfirmModal).toBeFalse();
  });
});
