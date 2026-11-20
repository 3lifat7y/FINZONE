import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SuppliersService } from './suppliers.service';
import { environment } from '../../../environments/environment';
import { SupplierDto, CreateSupplierRequest, UpdateSupplierRequest } from '../models/supplier.models';
import { LookupDto } from '../models/lookup.model';

describe('SuppliersService', () => {
  let service: SuppliersService;
  let httpMock: HttpTestingController;
  const endpoint = `${environment.apiBaseUrl}/Suppliers`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        SuppliersService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(SuppliersService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created with initial empty signals', () => {
    expect(service).toBeTruthy();
    expect(service.suppliers()).toEqual([]);
    expect(service.lookupSuppliers()).toEqual([]);
    expect(service.isLoading()).toBeFalse();
    expect(service.error()).toBeNull();
  });

  it('should fetch suppliers list and update suppliers signal', () => {
    const mockSuppliers: SupplierDto[] = [
      {
        id: 1,
        name: 'شركة النبيل',
        contactPerson: 'محمد',
        phoneNumber: '01012345678',
        address: 'القاهرة',
        createdAtUtc: '2026-11-01T10:00:00Z',
        lastModifiedAtUtc: null
      }
    ];

    service.getSuppliers('النبيل').subscribe((data) => {
      expect(data).toEqual(mockSuppliers);
    });

    const req = httpMock.expectOne(`${endpoint}?searchTerm=%D8%A7%D9%84%D9%86%D8%A8%D9%8A%D9%84`);
    expect(req.request.method).toBe('GET');
    req.flush(mockSuppliers);

    expect(service.suppliers()).toEqual(mockSuppliers);
    expect(service.isLoading()).toBeFalse();
  });

  it('should fetch lookup projections for suppliers', () => {
    const mockLookup: LookupDto[] = [
      { id: 1, name: 'شركة النبيل' },
      { id: 2, name: 'لافندر' }
    ];

    service.getLookup().subscribe((res) => {
      expect(res).toEqual(mockLookup);
    });

    const req = httpMock.expectOne(`${endpoint}/lookup`);
    expect(req.request.method).toBe('GET');
    req.flush(mockLookup);

    expect(service.lookupSuppliers()).toEqual(mockLookup);
  });

  it('should create supplier and update signals', () => {
    const createReq: CreateSupplierRequest = {
      name: 'مورد جديد',
      phoneNumber: '01122334455'
    };

    const mockCreated: SupplierDto = {
      id: 5,
      name: createReq.name,
      contactPerson: null,
      phoneNumber: createReq.phoneNumber!,
      address: null,
      createdAtUtc: '2026-11-05T12:00:00Z',
      lastModifiedAtUtc: null
    };

    service.createSupplier(createReq).subscribe((res) => {
      expect(res).toEqual(mockCreated);
    });

    const postReq = httpMock.expectOne(endpoint);
    expect(postReq.request.method).toBe('POST');
    postReq.flush(mockCreated);

    const lookupReq = httpMock.expectOne(`${endpoint}/lookup`);
    lookupReq.flush([{ id: 5, name: 'مورد جديد' }]);

    expect(service.suppliers()).toContain(mockCreated);
  });

  it('should update supplier details', () => {
    const existing: SupplierDto = {
      id: 1,
      name: 'قديم',
      contactPerson: null,
      phoneNumber: null,
      address: null,
      createdAtUtc: '',
      lastModifiedAtUtc: null
    };
    service.suppliers.set([existing]);

    const updateReq: UpdateSupplierRequest = {
      name: 'محدث',
      address: 'الجيزة'
    };

    service.updateSupplier(1, updateReq).subscribe();

    const putReq = httpMock.expectOne(`${endpoint}/1`);
    expect(putReq.request.method).toBe('PUT');
    putReq.flush({ ...existing, name: 'محدث', address: 'الجيزة' });

    const lookupReq = httpMock.expectOne(`${endpoint}/lookup`);
    lookupReq.flush([{ id: 1, name: 'محدث' }]);

    expect(service.suppliers()[0].name).toBe('محدث');
  });

  it('should soft-delete supplier', () => {
    const s1: SupplierDto = { id: 1, name: 'S1', contactPerson: null, phoneNumber: null, address: null, createdAtUtc: '', lastModifiedAtUtc: null };
    service.suppliers.set([s1]);

    service.deleteSupplier(1).subscribe();

    const delReq = httpMock.expectOne(`${endpoint}/1`);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null, { status: 204, statusText: 'No Content' });

    const lookupReq = httpMock.expectOne(`${endpoint}/lookup`);
    lookupReq.flush([]);

    expect(service.suppliers().length).toBe(0);
  });
});
