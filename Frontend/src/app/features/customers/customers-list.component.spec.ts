import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { CustomersListComponent } from './customers-list.component';
import { CustomersService } from '../../core/services/customers.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { CustomerDto } from '../../core/models/customer.models';

describe('CustomersListComponent', () => {
  let component: CustomersListComponent;
  let fixture: ComponentFixture<CustomersListComponent>;

  let mockCustomersService: {
    customers: ReturnType<typeof signal<CustomerDto[]>>;
    isLoading: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string | null>>;
    isSubmitting: ReturnType<typeof signal<boolean>>;
    getCustomers: jasmine.Spy;
    deleteCustomer: jasmine.Spy;
  };

  let mockToastService: {
    showSuccess: jasmine.Spy;
    showError: jasmine.Spy;
  };
  let mockConfirmationService: {
    confirm: jasmine.Spy;
  };

  const sampleCustomers: CustomerDto[] = [
    {
      id: 1,
      name: 'أحمد علي حسن',
      phoneNumber: '01012345678',
      outstandingBalance: 0.00,
      createdAtUtc: '2026-11-01T10:00:00Z',
      lastModifiedAtUtc: null
    },
    {
      id: 2,
      name: 'طارق محمد إبراهيم',
      phoneNumber: '01122334455',
      outstandingBalance: 1200.00,
      createdAtUtc: '2026-10-28T10:00:00Z',
      lastModifiedAtUtc: null
    },
    {
      id: 3,
      name: 'سارة محمود',
      phoneNumber: '01299887766',
      outstandingBalance: -150.00,
      createdAtUtc: '2026-10-15T10:00:00Z',
      lastModifiedAtUtc: null
    }
  ];

  beforeEach(async () => {
    mockCustomersService = {
      customers: signal<CustomerDto[]>(sampleCustomers),
      isLoading: signal<boolean>(false),
      error: signal<string | null>(null),
      isSubmitting: signal<boolean>(false),
      getCustomers: jasmine.createSpy('getCustomers').and.returnValue(of(sampleCustomers)),
      deleteCustomer: jasmine.createSpy('deleteCustomer').and.returnValue(of(void 0))
    };

    mockToastService = {
      showSuccess: jasmine.createSpy('showSuccess'),
      showError: jasmine.createSpy('showError')
    };

    mockConfirmationService = {
      confirm: jasmine.createSpy('confirm').and.returnValue(Promise.resolve(true))
    };

    await TestBed.configureTestingModule({
      imports: [CustomersListComponent],
      providers: [
        provideRouter([]),
        { provide: CustomersService, useValue: mockCustomersService },
        { provide: ToastService, useValue: mockToastService },
        { provide: ConfirmationService, useValue: mockConfirmationService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CustomersListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should initialize, load customers, and compute balance metrics', () => {
    expect(component).toBeTruthy();
    expect(mockCustomersService.getCustomers).toHaveBeenCalledWith('');
    expect(component.totalCustomersCount()).toBe(3);
    expect(component.totalDebitBalance()).toBe(1200.00);
    expect(component.totalCreditBalance()).toBe(150.00);
  });

  it('should trigger search filter on term change', () => {
    mockCustomersService.getCustomers.calls.reset();
    component.onSearchTermChange('طارق');

    expect(component.searchTerm()).toBe('طارق');
    expect(mockCustomersService.getCustomers).toHaveBeenCalledWith('طارق');
  });

  it('should manage modal open/close states', () => {
    expect(component.createEditModalOpen()).toBeFalse();
    component.openCreateModal();
    expect(component.createEditModalOpen()).toBeTrue();
    expect(component.selectedCustomerForEdit()).toBeNull();

    component.openEditModal(sampleCustomers[1]);
    expect(component.selectedCustomerForEdit()).toEqual(sampleCustomers[1]);

    component.closeCreateEditModal();
    expect(component.createEditModalOpen()).toBeFalse();

    expect(component.adjustModalOpen()).toBeFalse();
    component.openAdjustModal(sampleCustomers[1]);
    expect(component.adjustModalOpen()).toBeTrue();
    expect(component.selectedCustomerForAdjust()).toEqual(sampleCustomers[1]);

    component.closeAdjustModal();
    expect(component.adjustModalOpen()).toBeFalse();
  });

  it('should delete customer when confirmed via ConfirmationService', async () => {
    mockConfirmationService.confirm.and.returnValue(Promise.resolve(true));
    await component.deleteCustomer(sampleCustomers[0]);

    expect(mockConfirmationService.confirm).toHaveBeenCalled();
    expect(mockCustomersService.deleteCustomer).toHaveBeenCalledWith(1);
    expect(mockToastService.showSuccess).toHaveBeenCalled();
  });

  it('should not delete customer when confirmation is rejected', async () => {
    mockConfirmationService.confirm.and.returnValue(Promise.resolve(false));
    await component.deleteCustomer(sampleCustomers[0]);

    expect(mockConfirmationService.confirm).toHaveBeenCalled();
    expect(mockCustomersService.deleteCustomer).not.toHaveBeenCalled();
  });
});
