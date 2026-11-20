import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { signal } from '@angular/core';
import { CustomerCreateEditModalComponent } from './customer-create-edit-modal.component';
import { CustomersService } from '../../core/services/customers.service';
import { ToastService } from '../../core/services/toast.service';
import { CustomerDto } from '../../core/models/customer.models';

describe('CustomerCreateEditModalComponent', () => {
  let component: CustomerCreateEditModalComponent;
  let fixture: ComponentFixture<CustomerCreateEditModalComponent>;

  let mockCustomersService: {
    isSubmitting: ReturnType<typeof signal<boolean>>;
    createCustomer: jasmine.Spy;
    updateCustomer: jasmine.Spy;
  };

  let mockToastService: {
    showSuccess: jasmine.Spy;
    showError: jasmine.Spy;
  };

  const sampleCustomer: CustomerDto = {
    id: 10,
    name: 'أحمد علي',
    phoneNumber: '01012345678',
    outstandingBalance: 0,
    createdAtUtc: '2026-11-01T10:00:00Z',
    lastModifiedAtUtc: null
  };

  beforeEach(async () => {
    mockCustomersService = {
      isSubmitting: signal<boolean>(false),
      createCustomer: jasmine.createSpy('createCustomer').and.returnValue(of(sampleCustomer)),
      updateCustomer: jasmine.createSpy('updateCustomer').and.returnValue(of(sampleCustomer))
    };

    mockToastService = {
      showSuccess: jasmine.createSpy('showSuccess'),
      showError: jasmine.createSpy('showError')
    };

    await TestBed.configureTestingModule({
      imports: [CustomerCreateEditModalComponent],
      providers: [
        { provide: CustomersService, useValue: mockCustomersService },
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CustomerCreateEditModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should initialize and validate form fields', () => {
    expect(component).toBeTruthy();
    expect(component.isFormInvalid()).toBeTrue();

    component.name.set('أحمد');
    component.phoneNumber.set('010');
    expect(component.isFormInvalid()).toBeFalse();
  });

  it('should submit new customer in create mode', () => {
    component.name.set('أحمد علي');
    component.phoneNumber.set('01012345678');
    component.initialBalance.set(100);

    const event = new Event('submit');
    component.onSubmit(event);

    expect(mockCustomersService.createCustomer).toHaveBeenCalledWith({
      name: 'أحمد علي',
      phoneNumber: '01012345678',
      initialBalance: 100
    });
    expect(mockToastService.showSuccess).toHaveBeenCalled();
  });

  it('should handle 409 duplicate phone conflict', () => {
    mockCustomersService.createCustomer.and.returnValue(
      throwError(() => ({ status: 409 }))
    );

    component.name.set('أحمد علي');
    component.phoneNumber.set('01012345678');

    const event = new Event('submit');
    component.onSubmit(event);

    expect(component.errorMessage()).toBe('رقم الهاتف مسجل بالفعل لعميل آخر');
  });

  it('should emit closed event when close() is called', () => {
    spyOn(component.closed, 'emit');
    component.close();
    expect(component.closed.emit).toHaveBeenCalled();
  });
});
