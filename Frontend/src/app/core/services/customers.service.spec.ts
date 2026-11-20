import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { CustomersService } from './customers.service';
import {
  CustomerDto,
  CustomerBalanceAdjustmentDto,
  CreateCustomerRequest,
  UpdateCustomerRequest,
  AdjustCustomerBalanceRequest
} from '../models/customer.models';
import { environment } from '../../../environments/environment';

describe('CustomersService', () => {
  let service: CustomersService;
  let httpMock: HttpTestingController;

  const mockCustomers: CustomerDto[] = [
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
    }
  ];

  const mockAdjustment: CustomerBalanceAdjustmentDto = {
    id: 101,
    customerId: 2,
    balanceBefore: 1200.00,
    adjustmentAmount: -300.00,
    balanceAfter: 900.00,
    reason: 'سداد دفعة نقدية مباشرة',
    adjustedAtUtc: '2026-11-06T10:00:00Z',
    adjustedByUserId: 1
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        CustomersService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(CustomersService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created with initial signals', () => {
    expect(service).toBeTruthy();
    expect(service.customers().length).toBe(0);
    expect(service.selectedCustomer()).toBeNull();
    expect(service.balanceHistory().length).toBe(0);
    expect(service.isLoading()).toBeFalse();
  });

  describe('getCustomers', () => {
    it('should retrieve customers list and populate signal', () => {
      service.getCustomers('طارق').subscribe((data) => {
        expect(data).toEqual(mockCustomers);
      });

      const req = httpMock.expectOne((r) =>
        r.url === `${environment.apiBaseUrl}/customers` &&
        r.params.get('searchTerm') === 'طارق'
      );
      expect(req.request.method).toBe('GET');
      req.flush(mockCustomers);

      expect(service.customers()).toEqual(mockCustomers);
      expect(service.isLoading()).toBeFalse();
    });
  });

  describe('getCustomerById', () => {
    it('should retrieve single customer and update selectedCustomer signal', () => {
      service.getCustomerById(2).subscribe((c) => {
        expect(c).toEqual(mockCustomers[1]);
      });

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/customers/2`);
      expect(req.request.method).toBe('GET');
      req.flush(mockCustomers[1]);

      expect(service.selectedCustomer()).toEqual(mockCustomers[1]);
    });
  });

  describe('createCustomer', () => {
    it('should post new customer and prepend to customers signal', () => {
      const payload: CreateCustomerRequest = {
        name: 'سارة محمود',
        phoneNumber: '01299887766',
        initialBalance: 0
      };

      const createdCustomer: CustomerDto = {
        id: 3,
        name: payload.name,
        phoneNumber: payload.phoneNumber,
        outstandingBalance: 0,
        createdAtUtc: '2026-11-06T11:00:00Z',
        lastModifiedAtUtc: null
      };

      service.createCustomer(payload).subscribe((res) => {
        expect(res).toEqual(createdCustomer);
      });

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/customers`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(payload);
      req.flush(createdCustomer);

      expect(service.customers()[0]).toEqual(createdCustomer);
      expect(service.isSubmitting()).toBeFalse();
    });
  });

  describe('updateCustomer', () => {
    it('should update customer contact details and refresh signals', () => {
      service.customers.set([...mockCustomers]);
      service.selectedCustomer.set(mockCustomers[1]);

      const payload: UpdateCustomerRequest = {
        name: 'طارق محمد المعدل',
        phoneNumber: '01122334499'
      };

      const updatedDto: CustomerDto = {
        ...mockCustomers[1],
        name: payload.name,
        phoneNumber: payload.phoneNumber
      };

      service.updateCustomer(2, payload).subscribe((res) => {
        expect(res).toEqual(updatedDto);
      });

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/customers/2`);
      expect(req.request.method).toBe('PUT');
      req.flush(updatedDto);

      expect(service.customers().find((c) => c.id === 2)?.name).toBe('طارق محمد المعدل');
      expect(service.selectedCustomer()?.name).toBe('طارق محمد المعدل');
    });
  });

  describe('deleteCustomer', () => {
    it('should delete customer and remove from signal list', () => {
      service.customers.set([...mockCustomers]);

      service.deleteCustomer(1).subscribe();

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/customers/1`);
      expect(req.request.method).toBe('DELETE');
      req.flush(null);

      expect(service.customers().length).toBe(1);
      expect(service.customers()[0].id).toBe(2);
    });
  });

  describe('adjustBalance (DEC-08)', () => {
    it('should post balance adjustment and update balanceAfter on customer', () => {
      service.customers.set([...mockCustomers]);
      service.selectedCustomer.set(mockCustomers[1]);

      const payload: AdjustCustomerBalanceRequest = {
        adjustmentAmount: -300.00,
        reason: 'سداد دفعة نقدية مباشرة'
      };

      service.adjustBalance(2, payload).subscribe((res) => {
        expect(res).toEqual(mockAdjustment);
      });

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/customers/2/balance-adjustment`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(payload);
      req.flush(mockAdjustment);

      expect(service.customers().find((c) => c.id === 2)?.outstandingBalance).toBe(900.00);
      expect(service.selectedCustomer()?.outstandingBalance).toBe(900.00);
      expect(service.balanceHistory()[0]).toEqual(mockAdjustment);
    });
  });
});
