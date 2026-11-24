import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { InactivityLockService } from './inactivity-lock.service';
import { AuthService } from './auth.service';
import { LockService } from './lock.service';
import { SessionRestorationService } from './session-restoration.service';
import { CairoDateService } from './cairo-date.service';
import { ToastService } from './toast.service';
import { SettingsService } from './settings.service';

describe('InactivityLockService', () => {
  let service: InactivityLockService;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let lockServiceSpy: jasmine.SpyObj<LockService>;
  let restorationSpy: jasmine.SpyObj<SessionRestorationService>;
  let routerSpy: jasmine.SpyObj<Router>;
  let toastSpy: jasmine.SpyObj<ToastService>;
  let cairoDateSpy: jasmine.SpyObj<CairoDateService>;
  let settingsServiceSpy: jasmine.SpyObj<SettingsService>;

  beforeEach(() => {
    try {
      localStorage.removeItem('finzone_pos_auto_lock_duration');
      localStorage.removeItem('younes_pos_auto_lock_duration');
    } catch {
      // ignore
    }
    authServiceSpy = jasmine.createSpyObj('AuthService', ['isAuthenticated', 'clearSession', 'setLocked', 'lockTerminal'], {
      sessionId: () => 'test-session-id'
    });
    authServiceSpy.lockTerminal.and.returnValue(of(void 0));
    lockServiceSpy = jasmine.createSpyObj('LockService', ['lockTerminal']);
    restorationSpy = jasmine.createSpyObj('SessionRestorationService', ['saveSnapshot']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate'], { url: '/pos' });
    toastSpy = jasmine.createSpyObj('ToastService', ['showWarning']);
    cairoDateSpy = jasmine.createSpyObj('CairoDateService', ['formatCurrentTime']);
    settingsServiceSpy = jasmine.createSpyObj('SettingsService', ['getAutoLockSetting']);

    cairoDateSpy.formatCurrentTime.and.returnValue('04:30:00 م');
    settingsServiceSpy.getAutoLockSetting.and.returnValue(of({ autoLockTimeoutMinutes: 10 }));

    TestBed.configureTestingModule({
      providers: [
        InactivityLockService,
        { provide: AuthService, useValue: authServiceSpy },
        { provide: LockService, useValue: lockServiceSpy },
        { provide: SessionRestorationService, useValue: restorationSpy },
        { provide: Router, useValue: routerSpy },
        { provide: ToastService, useValue: toastSpy },
        { provide: CairoDateService, useValue: cairoDateSpy },
        { provide: SettingsService, useValue: settingsServiceSpy }
      ]
    });

    service = TestBed.inject(InactivityLockService);
  });

  afterEach(() => {
    service.ngOnDestroy();
    try {
      localStorage.removeItem('finzone_pos_auto_lock_duration');
      localStorage.removeItem('younes_pos_auto_lock_duration');
    } catch {
      // ignore
    }
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
    expect(service.getDurationMinutes()).toBe(10);
  });

  it('should update duration dynamically and persist locally', () => {
    service.updateDuration(25, true);
    expect(service.getDurationMinutes()).toBe(25);
    expect(service.timeoutMinutes()).toBe(25);
  });

  it('should reject invalid duration updates outside 1-180 range', () => {
    service.updateDuration(0, true);
    expect(service.getDurationMinutes()).toBe(10);

    service.updateDuration(200, true);
    expect(service.getDurationMinutes()).toBe(10);
  });

  it('should do nothing on executeLock if user is not authenticated', () => {
    authServiceSpy.isAuthenticated.and.returnValue(false);

    service.executeLock('AutoLock');

    expect(restorationSpy.saveSnapshot).not.toHaveBeenCalled();
    expect(lockServiceSpy.lockTerminal).not.toHaveBeenCalled();
    expect(authServiceSpy.clearSession).not.toHaveBeenCalled();
    expect(routerSpy.navigate).not.toHaveBeenCalled();
  });

  it('should execute AutoLock workflow with configured duration in toast when authenticated', () => {
    authServiceSpy.isAuthenticated.and.returnValue(true);
    service.updateDuration(15, false);

    service.executeLock('AutoLock');

    expect(restorationSpy.saveSnapshot).toHaveBeenCalledWith('/pos');
    expect(lockServiceSpy.lockTerminal).toHaveBeenCalledWith('AutoLock', '04:30:00 م');
    expect(authServiceSpy.setLocked).toHaveBeenCalledWith(true);
    expect(authServiceSpy.clearSession).not.toHaveBeenCalled();
    expect(toastSpy.showWarning).toHaveBeenCalledWith('تم قفل نقطة البيع تلقائياً لعدم النشاط (15 دقيقة)');
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: { locked: 'auto' }
    });
  });

  it('should execute Manual lock workflow when authenticated without clearing session', () => {
    authServiceSpy.isAuthenticated.and.returnValue(true);

    service.executeLock('Manual');

    expect(restorationSpy.saveSnapshot).toHaveBeenCalledWith('/pos');
    expect(lockServiceSpy.lockTerminal).toHaveBeenCalledWith('Manual', '04:30:00 م');
    expect(authServiceSpy.setLocked).toHaveBeenCalledWith(true);
    expect(authServiceSpy.clearSession).not.toHaveBeenCalled();
    expect(toastSpy.showWarning).toHaveBeenCalledWith('تم قفل نقطة البيع يدوياً');
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: { locked: 'manual' }
    });
  });

  it('should record activity without error', () => {
    expect(() => service.recordActivity()).not.toThrow();
  });
});
