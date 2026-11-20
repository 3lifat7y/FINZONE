import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { tenantInterceptor } from './tenant.interceptor';
import { TenantStateService } from '../services/tenant-state.service';
import { TokenStorageService } from '../services/token-storage.service';

describe('tenantInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let tenantState: TenantStateService;
  let tokenStorage: TokenStorageService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([tenantInterceptor])),
        provideHttpClientTesting(),
        TenantStateService,
        TokenStorageService
      ]
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    tenantState = TestBed.inject(TenantStateService);
    tokenStorage = TestBed.inject(TokenStorageService);

    tenantState.clearTenant();
    tokenStorage.clearToken();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should NOT attach X-Tenant-ID header when authenticated with JWT token', () => {
    tokenStorage.setToken('valid_authenticated_jwt');
    tenantState.setTenant('11111111-2222-3333-4444-555555555555');

    http.get('/api/v1/pos/products', {
      headers: { Authorization: 'Bearer valid_authenticated_jwt' }
    }).subscribe();

    const req = httpMock.expectOne('/api/v1/pos/products');
    expect(req.request.headers.has('X-Tenant-ID')).toBeFalse();
    req.flush([]);
  });

  it('should attach X-Tenant-ID header strictly for unauthenticated requests when tenant is resolved', () => {
    tokenStorage.clearToken();
    tenantState.setTenant('11111111-2222-3333-4444-555555555555');

    http.get('/api/v1/stores/lookup').subscribe();

    const req = httpMock.expectOne('/api/v1/stores/lookup');
    expect(req.request.headers.has('X-Tenant-ID')).toBeTrue();
    expect(req.request.headers.get('X-Tenant-ID')).toBe('11111111-2222-3333-4444-555555555555');
    req.flush({});
  });

  it('should NOT attach X-Tenant-ID header when tenant is unresolved', () => {
    tokenStorage.clearToken();
    tenantState.clearTenant();

    http.get('/api/v1/health').subscribe();

    const req = httpMock.expectOne('/api/v1/health');
    expect(req.request.headers.has('X-Tenant-ID')).toBeFalse();
    req.flush({ status: 'Healthy' });
  });

  it('should preserve explicit pre-existing X-Tenant-ID header', () => {
    http.get('/api/v1/stores/lookup', {
      headers: { 'X-Tenant-ID': '99999999-9999-9999-9999-999999999999' }
    }).subscribe();

    const req = httpMock.expectOne('/api/v1/stores/lookup');
    expect(req.request.headers.get('X-Tenant-ID')).toBe('99999999-9999-9999-9999-999999999999');
    req.flush({});
  });
});
