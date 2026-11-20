import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { SettingsService } from './settings.service';
import { UserProfileDto, SystemHealthDto, AutoLockSettingDto } from '../models/settings.models';
import { environment } from '../../../environments/environment';

describe('SettingsService', () => {
  let service: SettingsService;
  let httpMock: HttpTestingController;

  const mockUser: UserProfileDto = {
    id: 1,
    username: 'System',
    role: 'Admin',
    isActive: true,
    createdAtUtc: '2026-11-05T01:00:00Z'
  };

  const mockHealth: SystemHealthDto = {
    status: 'Healthy',
    framework: '.NET 10.0',
    timestamp: '2026-11-06T02:00:00Z',
    version: '1.0.0'
  };

  const mockAutoLock: AutoLockSettingDto = {
    autoLockTimeoutMinutes: 15
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        SettingsService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(SettingsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created with initial signals', () => {
    expect(service).toBeTruthy();
    expect(service.currentUser()).toBeNull();
    expect(service.systemHealth()).toBeNull();
    expect(service.isLoading()).toBeFalse();
  });

  describe('changePin', () => {
    it('should send PUT request to /api/v1/settings/pin with payload', () => {
      service.changePin('123456', '654321').subscribe();

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/settings/pin`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ currentPin: '123456', newPin: '654321' });
      req.flush(null);
    });
  });

  describe('getAutoLockSetting', () => {
    it('should send GET request to /api/v1/settings/auto-lock', () => {
      service.getAutoLockSetting().subscribe((res) => {
        expect(res).toEqual(mockAutoLock);
      });

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/settings/auto-lock`);
      expect(req.request.method).toBe('GET');
      req.flush(mockAutoLock);
    });
  });

  describe('updateAutoLockSetting', () => {
    it('should send PUT request to /api/v1/settings/auto-lock with payload', () => {
      service.updateAutoLockSetting(20).subscribe((res) => {
        expect(res.autoLockTimeoutMinutes).toBe(20);
      });

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/settings/auto-lock`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ autoLockTimeoutMinutes: 20 });
      req.flush({ autoLockTimeoutMinutes: 20 });
    });
  });

  describe('getCurrentUser', () => {
    it('should fetch user profile and update currentUser signal', () => {
      service.getCurrentUser().subscribe((user) => {
        expect(user).toEqual(mockUser);
      });

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/auth/me`);
      expect(req.request.method).toBe('GET');
      req.flush(mockUser);

      expect(service.currentUser()).toEqual(mockUser);
      expect(service.isLoading()).toBeFalse();
    });
  });

  describe('getHealth', () => {
    it('should fetch health diagnostics and update systemHealth signal', () => {
      service.getHealth().subscribe((health) => {
        expect(health).toEqual(mockHealth);
      });

      const healthUrl = environment.apiBaseUrl.replace('/api/v1', '/api/health');
      const req = httpMock.expectOne(healthUrl);
      expect(req.request.method).toBe('GET');
      req.flush(mockHealth);

      expect(service.systemHealth()).toEqual(mockHealth);
    });
  });
});
