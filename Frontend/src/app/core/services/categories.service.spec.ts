import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CategoriesService } from './categories.service';
import { environment } from '../../../environments/environment';
import { CategoryDto, CreateCategoryRequest, UpdateCategoryRequest } from '../models/category.models';
import { LookupDto } from '../models/lookup.model';

describe('CategoriesService', () => {
  let service: CategoriesService;
  let httpMock: HttpTestingController;
  const endpoint = `${environment.apiBaseUrl}/categories`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        CategoriesService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(CategoriesService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created with initial empty signals', () => {
    expect(service).toBeTruthy();
    expect(service.categories()).toEqual([]);
    expect(service.lookupCategories()).toEqual([]);
    expect(service.isLoading()).toBeFalse();
    expect(service.error()).toBeNull();
  });

  it('should fetch categories list and update categories signal', () => {
    const mockCategories: CategoryDto[] = [
      {
        id: 1,
        name: 'عطور شرقية',
        description: 'دهن العود والمسك',
        createdAtUtc: '2026-11-01T10:00:00Z',
        lastModifiedAtUtc: null
      },
      {
        id: 2,
        name: 'مستحضرات تجميل',
        description: 'سيروم وعناية',
        createdAtUtc: '2026-11-02T10:00:00Z',
        lastModifiedAtUtc: null
      }
    ];

    service.getCategories('عطور').subscribe((data) => {
      expect(data).toEqual(mockCategories);
    });

    const req = httpMock.expectOne(`${endpoint}?searchTerm=%D8%B9%D8%B7%D9%88%D8%B1`);
    expect(req.request.method).toBe('GET');
    req.flush(mockCategories);

    expect(service.categories()).toEqual(mockCategories);
    expect(service.isLoading()).toBeFalse();
  });

  it('should handle error when fetching categories fails', () => {
    service.getCategories().subscribe({
      next: () => fail('should have failed with 500'),
      error: (err) => {
        expect(err.status).toBe(500);
      }
    });

    const req = httpMock.expectOne(endpoint);
    req.flush({ detail: 'Internal Server Error' }, { status: 500, statusText: 'Server Error' });

    expect(service.error()).toBeTruthy();
    expect(service.isLoading()).toBeFalse();
  });

  it('should fetch lightweight dynamic lookup and update lookupCategories signal', () => {
    const mockLookup: LookupDto[] = [
      { id: 1, name: 'عطور شرقية' },
      { id: 2, name: 'عطور نسائية' }
    ];

    service.getLookup().subscribe((lookup) => {
      expect(lookup).toEqual(mockLookup);
    });

    const req = httpMock.expectOne(`${endpoint}/lookup`);
    expect(req.request.method).toBe('GET');
    req.flush(mockLookup);

    expect(service.lookupCategories()).toEqual(mockLookup);
  });

  it('should create a new category and refresh lookup cache', () => {
    const newReq: CreateCategoryRequest = {
      name: 'معطرات جو فاخرة',
      description: 'بخاخات منزلية'
    };

    const mockCreated: CategoryDto = {
      id: 3,
      name: newReq.name,
      description: newReq.description!,
      createdAtUtc: '2026-11-05T12:00:00Z',
      lastModifiedAtUtc: null
    };

    service.createCategory(newReq).subscribe((created) => {
      expect(created).toEqual(mockCreated);
    });

    const postReq = httpMock.expectOne(endpoint);
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual(newReq);
    postReq.flush(mockCreated);

    // Auto-refresh lookup triggered
    const lookupReq = httpMock.expectOne(`${endpoint}/lookup`);
    expect(lookupReq.request.method).toBe('GET');
    lookupReq.flush([{ id: 3, name: 'معطرات جو فاخرة' }]);

    expect(service.categories()).toContain(mockCreated);
  });

  it('should update an existing category and refresh signals', () => {
    const existingCategory: CategoryDto = {
      id: 1,
      name: 'عطور قديمة',
      description: 'وصف قديم',
      createdAtUtc: '2026-11-01T10:00:00Z',
      lastModifiedAtUtc: null
    };
    service.categories.set([existingCategory]);

    const updateReq: UpdateCategoryRequest = {
      name: 'عطور شرقية مطورة',
      description: 'وصف محدث'
    };

    const updatedCategory: CategoryDto = {
      ...existingCategory,
      name: updateReq.name,
      description: updateReq.description!,
      lastModifiedAtUtc: '2026-11-05T14:00:00Z'
    };

    service.updateCategory(1, updateReq).subscribe((res) => {
      expect(res).toEqual(updatedCategory);
    });

    const putReq = httpMock.expectOne(`${endpoint}/1`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(updateReq);
    putReq.flush(updatedCategory);

    // Auto-refresh lookup triggered
    const lookupReq = httpMock.expectOne(`${endpoint}/lookup`);
    lookupReq.flush([{ id: 1, name: 'عطور شرقية مطورة' }]);

    expect(service.categories()[0].name).toBe('عطور شرقية مطورة');
  });

  it('should soft-delete category and remove from local categories signal', () => {
    const cat1: CategoryDto = { id: 1, name: 'Cat 1', description: null, createdAtUtc: '', lastModifiedAtUtc: null };
    const cat2: CategoryDto = { id: 2, name: 'Cat 2', description: null, createdAtUtc: '', lastModifiedAtUtc: null };
    service.categories.set([cat1, cat2]);

    service.deleteCategory(1).subscribe();

    const delReq = httpMock.expectOne(`${endpoint}/1`);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null, { status: 204, statusText: 'No Content' });

    // Auto-refresh lookup triggered
    const lookupReq = httpMock.expectOne(`${endpoint}/lookup`);
    lookupReq.flush([{ id: 2, name: 'Cat 2' }]);

    expect(service.categories().length).toBe(1);
    expect(service.categories()[0].id).toBe(2);
  });
});
