import { TestBed } from '@angular/core/testing';
import { Router, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { authGuard } from './auth.guard';
import { AuthService } from '../services/auth.service';
import { LockService } from '../services/lock.service';
import { SessionRestorationService } from '../services/session-restoration.service';

describe('authGuard', () => {
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let lockServiceSpy: jasmine.SpyObj<LockService>;
  let restorationSpy: jasmine.SpyObj<SessionRestorationService>;
  let routerSpy: jasmine.SpyObj<Router>;

  const mockRoute = {} as ActivatedRouteSnapshot;
  const mockState = { url: '/pos' } as RouterStateSnapshot;

  beforeEach(() => {
    authServiceSpy = jasmine.createSpyObj('AuthService', ['isAuthenticated']);
    lockServiceSpy = jasmine.createSpyObj('LockService', ['isLocked', 'lockReason']);
    restorationSpy = jasmine.createSpyObj('SessionRestorationService', ['saveSnapshot']);
    routerSpy = jasmine.createSpyObj('Router', ['createUrlTree']);

    routerSpy.createUrlTree.and.callFake((commands: string[], extras: unknown) => ({
      commands,
      extras
    }) as any);

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authServiceSpy },
        { provide: LockService, useValue: lockServiceSpy },
        { provide: SessionRestorationService, useValue: restorationSpy },
        { provide: Router, useValue: routerSpy }
      ]
    });
  });

  it('should allow activation when user is authenticated and terminal is NOT locked', () => {
    authServiceSpy.isAuthenticated.and.returnValue(true);
    lockServiceSpy.isLocked.and.returnValue(false);

    const result = TestBed.runInInjectionContext(() => authGuard(mockRoute, mockState));

    expect(result).toBeTrue();
    expect(restorationSpy.saveSnapshot).not.toHaveBeenCalled();
  });

  it('should redirect to /login with returnUrl when user is not authenticated', () => {
    authServiceSpy.isAuthenticated.and.returnValue(false);
    lockServiceSpy.isLocked.and.returnValue(false);

    const result = TestBed.runInInjectionContext(() => authGuard(mockRoute, mockState));

    expect(result).not.toBeTrue();
    expect(restorationSpy.saveSnapshot).toHaveBeenCalledWith('/pos');
    expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/pos', locked: undefined }
    });
  });

  it('should redirect to /login with locked=auto when terminal is locked due to inactivity', () => {
    authServiceSpy.isAuthenticated.and.returnValue(true);
    lockServiceSpy.isLocked.and.returnValue(true);
    lockServiceSpy.lockReason.and.returnValue('AutoLock');

    const result = TestBed.runInInjectionContext(() => authGuard(mockRoute, mockState));

    expect(result).not.toBeTrue();
    expect(restorationSpy.saveSnapshot).toHaveBeenCalledWith('/pos');
    expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/pos', locked: 'auto' }
    });
  });

  it('should redirect to /login with locked=manual when terminal is locked manually', () => {
    authServiceSpy.isAuthenticated.and.returnValue(true);
    lockServiceSpy.isLocked.and.returnValue(true);
    lockServiceSpy.lockReason.and.returnValue('Manual');

    const result = TestBed.runInInjectionContext(() => authGuard(mockRoute, mockState));

    expect(result).not.toBeTrue();
    expect(restorationSpy.saveSnapshot).toHaveBeenCalledWith('/pos');
    expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/pos', locked: 'manual' }
    });
  });
});
