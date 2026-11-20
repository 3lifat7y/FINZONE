import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { CustomerDetailsComponent } from './customer-details.component';
import { CustomersService } from '../../core/services/customers.service';
import { CustomerDto, CustomerBalanceAdjustmentDto } from '../../core/models/customer.models';

describe('CustomerDetailsComponent', () => {
  let component: CustomerDetailsComponent;
  let fixture: ComponentFixture<CustomerDetailsComponent>;

  let mockCustomersService: {
    selectedCustomer: ReturnType<typeof signal<CustomerDto | null>>;
    balanceHistory: ReturnType<typeof signal<CustomerBalanceAdjustmentDto[]>>;
    isLoading: ReturnType<typeof signal<boolean>>;
    isSubmitting: ReturnType<typeof signal<boolean>>;
    getCustomerById: jasmine.Spy;
    getBalanceHistory: jasmine.Spy;
  };

  const sampleCustomer: CustomerDto = {
    id: 2,
    name: 'طارق محمد إبراهيم',
    phoneNumber: '01122334455',
    outstandingBalance: 1200.00,
    createdAtUtc: '2026-10-28T10:00:00Z',
    lastModifiedAtUtc: null
  };

  const sampleHistory: CustomerBalanceAdjustmentDto[] = [
    {
      id: 50,
      customerId: 2,
      balanceBefore: 1500.00,
      adjustmentAmount: -300.00,
      balanceAfter: 1200.00,
      reason: 'سداد دفعة نقدية بالحساب المباشر',
      adjustedAtUtc: '2026-11-05T09:30:00Z',
      adjustedByUserId: 1
    }
  ];

  const setupTestBed = async (routeId: string | null) => {
    mockCustomersService = {
      selectedCustomer: signal<CustomerDto | null>(sampleCustomer),
      balanceHistory: signal<CustomerBalanceAdjustmentDto[]>(sampleHistory),
      isLoading: signal<boolean>(false),
      isSubmitting: signal<boolean>(false),
      getCustomerById: jasmine.createSpy('getCustomerById').and.returnValue(of(sampleCustomer)),
      getBalanceHistory: jasmine.createSpy('getBalanceHistory').and.returnValue(of(sampleHistory))
    };

    await TestBed.configureTestingModule({
      imports: [CustomerDetailsComponent],
      providers: [
        provideRouter([]),
        { provide: CustomersService, useValue: mockCustomersService },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (key: string) => (key === 'id' ? routeId : null)
              }
            }
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CustomerDetailsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  describe('Successful Initialization & Audit Trail Display (DEC-08)', () => {
    beforeEach(async () => {
      await setupTestBed('2');
    });

    it('should initialize and load customer profile and balance history', () => {
      expect(component).toBeTruthy();
      expect(mockCustomersService.getCustomerById).toHaveBeenCalledWith(2);
      expect(mockCustomersService.getBalanceHistory).toHaveBeenCalledWith(2);
      expect(component.customer()).toEqual(sampleCustomer);
      expect(component.balanceHistory().length).toBe(1);
    });

    it('should manage modal open/close states', () => {
      expect(component.editModalOpen()).toBeFalse();
      component.openEditModal();
      expect(component.editModalOpen()).toBeTrue();
      component.closeEditModal();
      expect(component.editModalOpen()).toBeFalse();

      expect(component.adjustModalOpen()).toBeFalse();
      component.openAdjustModal();
      expect(component.adjustModalOpen()).toBeTrue();
      component.closeAdjustModal();
      expect(component.adjustModalOpen()).toBeFalse();
    });

    it('should update local customer balance when balance adjusted', () => {
      component.onBalanceAdjusted(sampleHistory[0]);
      expect(mockCustomersService.selectedCustomer()?.outstandingBalance).toBe(1200.00);
    });
  });

  describe('Invalid Route Parameter Handling', () => {
    beforeEach(async () => {
      await setupTestBed('not-valid');
    });

    it('should set error message for non-numeric customer ID', () => {
      expect(component.errorMessage()).toBe('معرّف العميل غير صحيح');
      expect(mockCustomersService.getCustomerById).not.toHaveBeenCalled();
    });
  });

  describe('404 Not Found Handling', () => {
    beforeEach(async () => {
      mockCustomersService = {
        selectedCustomer: signal<CustomerDto | null>(null),
        balanceHistory: signal<CustomerBalanceAdjustmentDto[]>([]),
        isLoading: signal<boolean>(false),
        isSubmitting: signal<boolean>(false),
        getCustomerById: jasmine.createSpy('getCustomerById').and.returnValue(
          throwError(() => ({ status: 404 }))
        ),
        getBalanceHistory: jasmine.createSpy('getBalanceHistory').and.returnValue(of([]))
      };

      await TestBed.configureTestingModule({
        imports: [CustomerDetailsComponent],
        providers: [
          provideRouter([]),
          { provide: CustomersService, useValue: mockCustomersService },
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                paramMap: {
                  get: (key: string) => (key === 'id' ? '999' : null)
                }
              }
            }
          }
        ]
      }).compileComponents();

      fixture = TestBed.createComponent(CustomerDetailsComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
    });

    it('should display friendly 404 error when customer does not exist', () => {
      expect(component.errorMessage()).toBe('العميل المطلوب غير موجود');
    });
  });
});
