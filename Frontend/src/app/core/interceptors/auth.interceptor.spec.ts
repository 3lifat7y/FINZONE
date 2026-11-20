import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { authInterceptor } from './auth.interceptor';
import { TokenStorageService } from '../services/token-storage.service';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let tokenStorage: TokenStorageService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        TokenStorageService
      ]
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    tokenStorage = TestBed.inject(TokenStorageService);
    tokenStorage.clearToken();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should attach Authorization Bearer header when token exists', () => {
    tokenStorage.setToken('test_valid_jwt_token_123');

    http.get('/api/v1/auth/me').subscribe();

    const req = httpMock.expectOne('/api/v1/auth/me');
    expect(req.request.headers.has('Authorization')).toBeTrue();
    expect(req.request.headers.get('Authorization')).toBe('Bearer test_valid_jwt_token_123');
    req.flush({ username: 'System', role: 'Admin' });
  });

  it('should NOT attach Authorization header when token is absent', () => {
    tokenStorage.clearToken();

    http.get('/api/v1/health').subscribe();

    const req = httpMock.expectOne('/api/v1/health');
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush({ status: 'Healthy' });
  });
});
