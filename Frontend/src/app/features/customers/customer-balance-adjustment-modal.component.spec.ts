import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { signal, Component } from '@angular/core';
import { CustomerBalanceAdjustmentModalComponent } from './customer-balance-adjustment-modal.component';
import { CustomersService } from '../../core/services/customers.service';
import { ToastService } from '../../core/services/toast.service';
import { CustomerDto, CustomerBalanceAdjustmentDto } from '../../core/models/customer.models';

@Component({
  standalone: true,
  imports: [CustomerBalanceAdjustmentModalComponent],
  template: `
    <app-customer-balance-adjustment-modal
      [isOpen]="isOpen"
      [customer]="customer"
      (closed)="onClosed()"
      (adjusted)="onAdjusted($event)"
    />
  `
})
class TestHostComponent {
  isOpen = true;
  customer: CustomerDto | null = {
    id: 12,
    name: 'طارق محمد',
    phoneNumber: '01122334455',
    outstandingBalance: 1200.00,
    createdAtUtc: '2026-10-28T10:00:00Z',
    lastModifiedAtUtc: null
  };
  onClosed(): void {}
  onAdjusted(_adj: CustomerBalanceAdjustmentDto): void {}
}

describe('CustomerBalanceAdjustmentModalComponent', () => {
  let hostFixture: ComponentFixture<TestHostComponent>;
  let modalComponent: CustomerBalanceAdjustmentModalComponent;

  let mockCustomersService: {
    isSubmitting: ReturnType<typeof signal<boolean>>;
    adjustBalance: jasmine.Spy;
  };

  let mockToastService: {
    showSuccess: jasmine.Spy;
    showError: jasmine.Spy;
  };

  const sampleAdjustmentResult: CustomerBalanceAdjustmentDto = {
    id: 50,
    customerId: 12,
    balanceBefore: 1200.00,
    adjustmentAmount: -300.00,
    balanceAfter: 900.00,
    reason: 'استلام دفعة نقدية لتسوية الحساب',
    adjustedAtUtc: '2026-11-06T10:00:00Z',
    adjustedByUserId: 1
  };

  beforeEach(async () => {
    mockCustomersService = {
      isSubmitting: signal<boolean>(false),
      adjustBalance: jasmine.createSpy('adjustBalance').and.returnValue(of(sampleAdjustmentResult))
    };

    mockToastService = {
      showSuccess: jasmine.createSpy('showSuccess'),
      showError: jasmine.createSpy('showError')
    };

    await TestBed.configureTestingModule({
      imports: [TestHostComponent, CustomerBalanceAdjustmentModalComponent],
      providers: [
        { provide: CustomersService, useValue: mockCustomersService },
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();

    hostFixture = TestBed.createComponent(TestHostComponent);
    hostFixture.detectChanges();
    modalComponent = hostFixture.debugElement.children[0].componentInstance;
  });

  it('should initialize with customer data and calculate live balance projections (DEC-08)', () => {
    expect(modalComponent).toBeTruthy();
    expect(modalComponent.customer()?.outstandingBalance).toBe(1200.00);

    // Direction: decrease (-), amount: 300 => net: -300, projected: 900
    modalComponent.direction.set('decrease');
    modalComponent.amount.set(300);
    expect(modalComponent.effectiveAdjustmentAmount()).toBe(-300);
    expect(modalComponent.projectedBalance()).toBe(900);

    // Direction: increase (+), amount: 500 => net: +500, projected: 1700
    modalComponent.direction.set('increase');
    modalComponent.amount.set(500);
    expect(modalComponent.effectiveAdjustmentAmount()).toBe(500);
    expect(modalComponent.projectedBalance()).toBe(1700);
  });

  it('should enforce mandatory audit reason', () => {
    modalComponent.amount.set(300);
    modalComponent.reason.set('');
    expect(modalComponent.isFormInvalid()).toBeTrue();

    modalComponent.reason.set('سداد نقدي مباشر');
    expect(modalComponent.isFormInvalid()).toBeFalse();
  });

  it('should submit adjustment and emit event on success', () => {
    modalComponent.direction.set('decrease');
    modalComponent.amount.set(300);
    modalComponent.reason.set('سداد دفعة نقدية لتسوية الحساب');

    spyOn(modalComponent.adjusted, 'emit');
    const event = new Event('submit');
    modalComponent.onSubmit(event);

    expect(mockCustomersService.adjustBalance).toHaveBeenCalledWith(12, {
      adjustmentAmount: -300,
      reason: 'سداد دفعة نقدية لتسوية الحساب'
    });
    expect(mockToastService.showSuccess).toHaveBeenCalled();
    expect(modalComponent.adjusted.emit).toHaveBeenCalledWith(sampleAdjustmentResult);
  });

  it('should handle submission failure', () => {
    mockCustomersService.adjustBalance.and.returnValue(
      throwError(() => ({ error: { detail: 'خطأ في التسوية' } }))
    );

    modalComponent.amount.set(300);
    modalComponent.reason.set('سداد نقدي');

    const event = new Event('submit');
    modalComponent.onSubmit(event);

    expect(modalComponent.errorMessage()).toBe('خطأ في التسوية');
  });
});
