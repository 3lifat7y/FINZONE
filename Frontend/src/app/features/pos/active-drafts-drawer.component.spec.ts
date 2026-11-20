import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActiveDraftsDrawerComponent } from './active-drafts-drawer.component';
import { PosService } from '../../core/services/pos.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { AuthService } from '../../core/services/auth.service';
import { of, throwError } from 'rxjs';
import { SalesInvoiceDraftSummaryDto } from '../../core/models/pos.models';

describe('ActiveDraftsDrawerComponent', () => {
  let component: ActiveDraftsDrawerComponent;
  let fixture: ComponentFixture<ActiveDraftsDrawerComponent>;
  let posServiceSpy: jasmine.SpyObj<PosService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;
  let confirmationServiceSpy: jasmine.SpyObj<ConfirmationService>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;

  const mockDrafts: SalesInvoiceDraftSummaryDto[] = [
    {
      id: 104,
      invoiceNumber: 'INV-20261106-001',
      customerId: null,
      customerName: null,
      totalAmount: 1200,
      totalItems: 2,
      createdAtUtc: '2026-11-06T00:00:00Z'
    }
  ];

  beforeEach(async () => {
    posServiceSpy = jasmine.createSpyObj('PosService', ['getActiveDrafts', 'deleteDraft']);
    posServiceSpy.getActiveDrafts.and.returnValue(of(mockDrafts));

    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);
    confirmationServiceSpy = jasmine.createSpyObj('ConfirmationService', ['confirm']);
    confirmationServiceSpy.confirm.and.returnValue(Promise.resolve(true));
    authServiceSpy = jasmine.createSpyObj('AuthService', ['hasSection']);
    authServiceSpy.hasSection.and.callFake((section: string) => section === 'Sales');

    await TestBed.configureTestingModule({
      imports: [ActiveDraftsDrawerComponent],
      providers: [
        { provide: PosService, useValue: posServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy },
        { provide: ConfirmationService, useValue: confirmationServiceSpy },
        { provide: AuthService, useValue: authServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ActiveDraftsDrawerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();
  });

  it('should load active drafts when opened and user has Sales section', () => {
    expect(component).toBeTruthy();
    expect(posServiceSpy.getActiveDrafts).toHaveBeenCalled();
    expect(component.drafts().length).toBe(1);
    expect(component.drafts()[0].invoiceNumber).toBe('INV-20261106-001');
  });

  it('should not load active drafts when user lacks Sales section', () => {
    posServiceSpy.getActiveDrafts.calls.reset();
    authServiceSpy.hasSection.and.returnValue(false);

    component.loadDrafts();

    expect(posServiceSpy.getActiveDrafts).not.toHaveBeenCalled();
  });

  it('should suppress error toast on HTTP 403 Forbidden', () => {
    authServiceSpy.hasSection.and.returnValue(true);
    posServiceSpy.getActiveDrafts.and.returnValue(throwError(() => ({ status: 403 })));

    component.loadDrafts();

    expect(toastServiceSpy.showError).not.toHaveBeenCalled();
  });

  it('should show error toast on genuine server/network failure (e.g. 500)', () => {
    authServiceSpy.hasSection.and.returnValue(true);
    posServiceSpy.getActiveDrafts.and.returnValue(throwError(() => ({ status: 500 })));

    component.loadDrafts();

    expect(toastServiceSpy.showError).toHaveBeenCalledWith('فشل في استرجاع قائمة المسودات');
  });

  it('should emit selectDraft on draft selection', () => {
    spyOn(component.selectDraft, 'emit');
    spyOn(component.closed, 'emit');

    component.onSelectDraft(104);

    expect(component.selectDraft.emit).toHaveBeenCalledWith(104);
    expect(component.closed.emit).toHaveBeenCalled();
  });

  it('should delete draft on confirmation', async () => {
    confirmationServiceSpy.confirm.and.returnValue(Promise.resolve(true));
    posServiceSpy.deleteDraft.and.returnValue(of(undefined as unknown as void));

    await component.deleteDraft(mockDrafts[0]);

    expect(confirmationServiceSpy.confirm).toHaveBeenCalled();
    expect(posServiceSpy.deleteDraft).toHaveBeenCalledWith(104);
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
  });

  it('should not delete draft when confirmation is rejected', async () => {
    confirmationServiceSpy.confirm.and.returnValue(Promise.resolve(false));

    await component.deleteDraft(mockDrafts[0]);

    expect(confirmationServiceSpy.confirm).toHaveBeenCalled();
    expect(posServiceSpy.deleteDraft).not.toHaveBeenCalled();
  });
});
