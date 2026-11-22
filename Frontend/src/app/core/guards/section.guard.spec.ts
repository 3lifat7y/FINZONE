import { TestBed } from '@angular/core/testing';
import { Router, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { sectionGuard, adminGuard } from './section.guard';
import { AuthService } from '../services/auth.service';

describe('sectionGuard', () => {
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let routerSpy: jasmine.SpyObj<Router>;

  const mockRoute = {} as ActivatedRouteSnapshot;
  const mockState = { url: '/purchases' } as RouterStateSnapshot;

  beforeEach(() => {
    authServiceSpy = jasmine.createSpyObj('AuthService', ['isAuthenticated', 'hasSection', 'isAdmin']);
    routerSpy = jasmine.createSpyObj('Router', ['createUrlTree']);

    routerSpy.createUrlTree.and.callFake((commands: string[], extras?: unknown) => ({
      commands,
      extras
    }) as any);

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authServiceSpy },
        { provide: Router, useValue: routerSpy }
      ]
    });
  });

  it('should redirect unauthenticated user to /login with returnUrl', () => {
    authServiceSpy.isAuthenticated.and.returnValue(false);

    const guard = sectionGuard('Purchases');
    TestBed.runInInjectionContext(() => guard(mockRoute, mockState));

    expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/purchases' } });
  });

  it('should allow access when user has the required section', () => {
    authServiceSpy.isAuthenticated.and.returnValue(true);
    authServiceSpy.hasSection.and.callFake(key => key === 'Purchases');

    const guard = sectionGuard('Purchases');
    const result = TestBed.runInInjectionContext(() => guard(mockRoute, mockState));

    expect(result).toBeTrue();
  });

  it('should redirect to /dashboard as primary fallback when access is denied and user has Dashboard section', () => {
    authServiceSpy.isAuthenticated.and.returnValue(true);
    // User does NOT have Purchases, but has Dashboard and Sales
    authServiceSpy.hasSection.and.callFake(key => key === 'Dashboard' || key === 'Sales');

    const guard = sectionGuard('Purchases');
    TestBed.runInInjectionContext(() => guard(mockRoute, mockState));

    expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/dashboard']);
  });

  it('should redirect to /pos as fallback when access is denied and user has Sales but NOT Dashboard', () => {
    authServiceSpy.isAuthenticated.and.returnValue(true);
    // User has Sales ONLY
    authServiceSpy.hasSection.and.callFake(key => key === 'Sales');

    const guard = sectionGuard('Purchases');
    TestBed.runInInjectionContext(() => guard(mockRoute, mockState));

    expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/pos']);
  });
});
