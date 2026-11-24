import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { TokenStorageService } from './token-storage.service';
import { environment } from '../../../environments/environment';
import { LoginResponseDto } from '../models/auth.models';

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  let tokenStorage: TokenStorageService;
  let router: jasmine.SpyObj<Router>;

  beforeEach(() => {
    const routerSpy = jasmine.createSpyObj('Router', ['navigate']);

    TestBed.configureTestingModule({
      providers: [
        AuthService,
        TokenStorageService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: routerSpy }
      ]
    });

    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
    tokenStorage = TestBed.inject(TokenStorageService);
    router = TestBed.inject(Router) as jasmine.SpyObj<Router>;

    tokenStorage.clearToken();
    sessionStorage.clear();
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should authenticate with PIN, store token and session claims', () => {
    const mockResponse: LoginResponseDto = {
      token: 'jwt-pos-token-12345',
      userId: 1,
      fullName: 'مدير النظام',
      phoneNumber: '01004799796',
      username: 'System',
      role: 'Admin',
      assignedSections: ['Sales', 'Products', 'Dashboard'],
      expiresAtUtc: '2026-11-05T20:00:00Z'
    };

    service.loginWithPin('123456').subscribe((res) => {
      expect(res).toEqual(mockResponse);
    });

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/login`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ pin: '123456' });

    req.flush(mockResponse);

    expect(tokenStorage.getToken()).toBe('jwt-pos-token-12345');
    expect(service.userRole()).toBe('Admin');
    expect(service.username()).toBe('System');
    expect(service.fullName()).toBe('مدير النظام');
    expect(service.phoneNumber()).toBe('01004799796');
    expect(service.hasSection('Sales')).toBeTrue();
    expect(service.expiresAtUtc()).toBe('2026-11-05T20:00:00Z');
    expect(service.isAuthenticated()).toBeTrue();
  });

  it('should authenticate with Phone and Password, storing user claims and sections', () => {
    const mockResponse: LoginResponseDto = {
      token: 'jwt-pos-token-phone',
      userId: 2,
      fullName: 'كاشير الفرع',
      phoneNumber: '01011223344',
      role: 'User',
      assignedSections: ['Sales'],
      expiresAtUtc: '2026-11-05T20:00:00Z'
    };

    service.loginWithPhone('01011223344', 'Password123').subscribe((res) => {
      expect(res).toEqual(mockResponse);
    });

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/login`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ phoneNumber: '01011223344', password: 'Password123' });

    req.flush(mockResponse);

    expect(tokenStorage.getToken()).toBe('jwt-pos-token-phone');
    expect(service.userRole()).toBe('User');
    expect(service.isAdmin()).toBeFalse();
    expect(service.hasSection('Sales')).toBeTrue();
    expect(service.hasSection('Settings')).toBeFalse();
  });

  it('should call GET /api/v1/auth/me on getCurrentUser()', () => {
    const mockProfile = {
      id: 1,
      fullName: 'المدير العام',
      phoneNumber: '01004799796',
      role: 'Admin',
      isActive: true,
      assignedSections: ['Sales', 'Products'],
      createdAtUtc: '2026-11-01T10:00:00Z'
    };

    service.getCurrentUser().subscribe((res) => {
      expect(res).toEqual(mockProfile);
    });

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/me`);
    expect(req.request.method).toBe('GET');

    req.flush(mockProfile);
  });

  it('should clear token and session claims on clearSession()', () => {
    tokenStorage.setToken('jwt-pos-token-12345');
    service.userRole.set('Admin');
    service.username.set('System');

    service.clearSession();

    expect(tokenStorage.getToken()).toBeNull();
    expect(service.userRole()).toBeNull();
    expect(service.username()).toBeNull();
    expect(service.expiresAtUtc()).toBeNull();
    expect(service.isAuthenticated()).toBeFalse();
  });

  it('should clear session, revoke server session and navigate to /login on logout()', () => {
    tokenStorage.setToken('jwt-pos-token-12345');
    service.sessionId.set('55555555-5555-5555-5555-555555555555');
    service.logout();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/revoke-session`);
    expect(req.request.method).toBe('POST');
    req.flush(null);

    expect(tokenStorage.getToken()).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });

  it('should send active sessionId and pin on unlockTerminal()', () => {
    service.sessionId.set('55555555-5555-5555-5555-555555555555');

    service.unlockTerminal('654987').subscribe();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/unlock-terminal`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      sessionId: '55555555-5555-5555-5555-555555555555',
      pin: '654987'
    });
    req.flush(null);

    expect(service.isLocked()).toBeFalse();
  });

  it('should send active sessionId on lockTerminal()', () => {
    service.sessionId.set('55555555-5555-5555-5555-555555555555');

    service.lockTerminal().subscribe();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/lock-terminal`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      sessionId: '55555555-5555-5555-5555-555555555555'
    });
    req.flush(null);

    expect(service.isLocked()).toBeTrue();
  });

  it('should send recoveryChallenge on switchStore()', () => {
    const targetTenantId = '66666666-6666-6666-6666-666666666666';
    const challenge = 'custom-challenge-123';

    service.switchStore(targetTenantId, challenge).subscribe();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/switch-store`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.targetTenantId).toBe(targetTenantId);
    expect(req.request.body.recoveryChallenge).toBe(challenge);
    expect(req.request.body.operationId).toBeDefined();

    req.flush({
      accessToken: 'new-jwt-token',
      targetTenantId,
      targetSessionId: '77777777-7777-7777-7777-777777777777',
      expiresAtUtc: '2026-11-22T20:00:00Z'
    });

    expect(tokenStorage.getToken()).toBe('new-jwt-token');
    expect(service.tenantId()).toBe(targetTenantId);
    expect(service.sessionId()).toBe('77777777-7777-7777-7777-777777777777');
  });

  it('should send membershipId and pin on enrollPin()', () => {
    service.membershipId.set('88888888-8888-8888-8888-888888888888');

    service.enrollPin('654987').subscribe();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/enroll-pin`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      membershipId: '88888888-8888-8888-8888-888888888888',
      pin: '654987'
    });
    req.flush(null);

    expect(service.requiresPinEnrollment()).toBeFalse();
  });

  it('should send active sessionId and password on unlockTerminalWithPassword()', () => {
    service.sessionId.set('55555555-5555-5555-5555-555555555555');

    service.unlockTerminalWithPassword('SecretPassword123').subscribe();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/unlock-terminal-with-password`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      sessionId: '55555555-5555-5555-5555-555555555555',
      password: 'SecretPassword123'
    });
    req.flush(null);

    expect(service.isLocked()).toBeFalse();
  });

  it('should send ChangePersonalPinRequest on changePersonalPin()', () => {
    const changePinReq = {
      currentPin: '654987',
      newPin: '159357',
      confirmNewPin: '159357'
    };

    service.changePersonalPin(changePinReq).subscribe();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/change-pin`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(changePinReq);
    req.flush(null);
  });
});
