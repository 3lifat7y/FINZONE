import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { errorInterceptor, parseProblemDetails } from './error.interceptor';
import { TokenStorageService } from '../services/token-storage.service';
import { HttpErrorResponse } from '@angular/common/http';

describe('errorInterceptor & parseProblemDetails', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let routerSpy: jasmine.SpyObj<Router>;
  let tokenStorage: TokenStorageService;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    routerSpy = jasmine.createSpyObj('Router', ['navigate'], { url: '/pos' });

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        TokenStorageService,
        { provide: Router, useValue: routerSpy }
      ]
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    tokenStorage = TestBed.inject(TokenStorageService);
    tokenStorage.setToken('active_token');
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
    localStorage.clear();
  });

  it('should parse RFC 7807 400 Bad Request problem details with field errors', () => {
    const rawProblem = {
      type: 'https://tools.ietf.org/html/rfc7231#section-6.5.1',
      title: 'One or more validation errors occurred.',
      status: 400,
      errors: {
        Pin: ['PIN must be strictly between 6 and 8 numeric digits.']
      }
    };

    const dummyError = new HttpErrorResponse({
      status: 400,
      statusText: 'Bad Request',
      error: rawProblem
    });

    const parsed = parseProblemDetails(dummyError);
    expect(parsed.status).toBe(400);
    expect(parsed.fieldErrors['pin']).toBe('PIN must be strictly between 6 and 8 numeric digits.');
  });

  it('should handle 401 Unauthorized by clearing token and navigating to /login', () => {
    http.get('/api/v1/protected').subscribe({
      next: () => fail('Should have failed with 401'),
      error: (err) => {
        expect(err.status).toBe(401);
      }
    });

    const req = httpMock.expectOne('/api/v1/protected');
    req.flush({ title: 'Unauthorized', status: 401 }, { status: 401, statusText: 'Unauthorized' });

    expect(tokenStorage.getToken()).toBeNull();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/pos' }
    });
  });

  it('should parse 409 Conflict error details', () => {
    const conflictError = new HttpErrorResponse({
      status: 409,
      statusText: 'Conflict',
      error: {
        title: 'Duplicate invoice number',
        detail: 'Invoice number PI-2026-001 already exists'
      }
    });

    const parsed = parseProblemDetails(conflictError);
    expect(parsed.status).toBe(409);
    expect(parsed.title).toBe('Duplicate invoice number');
    expect(parsed.detail).toContain('PI-2026-001');
  });

  it('should parse 429 Too Many Requests error details', () => {
    const rateLimitError = new HttpErrorResponse({
      status: 429,
      statusText: 'Too Many Requests',
      error: {
        title: 'Rate limit exceeded',
        detail: 'Too many PIN verification attempts from this IP'
      }
    });

    const parsed = parseProblemDetails(rateLimitError);
    expect(parsed.status).toBe(429);
    expect(parsed.detail).toContain('Too many PIN verification attempts');
  });

  it('should parse 500 Internal Server Error details with fallback', () => {
    const serverError = new HttpErrorResponse({
      status: 500,
      statusText: 'Internal Server Error',
      error: null
    });

    const parsed = parseProblemDetails(serverError);
    expect(parsed.status).toBe(500);
    expect(parsed.title).toContain('Internal Server Error');
    expect(parsed.detail).toContain('حدث خطأ غير متوقع في الخادم');
  });

  it('should parse 403 Forbidden with appropriate Arabic message', () => {
    const forbiddenError = new HttpErrorResponse({
      status: 403,
      statusText: 'Forbidden',
      error: null
    });

    const parsed = parseProblemDetails(forbiddenError);
    expect(parsed.status).toBe(403);
    expect(parsed.detail).toBe('ليس لديك صلاحية للوصول إلى هذا المورد أو العملية');
  });

  it('should parse status 0 Network Error with clear Arabic message', () => {
    const networkError = new HttpErrorResponse({
      status: 0,
      statusText: 'Unknown Error',
      error: null
    });

    const parsed = parseProblemDetails(networkError);
    expect(parsed.status).toBe(0);
    expect(parsed.detail).toContain('تعذر الاتصال بالخادم');
  });
});
