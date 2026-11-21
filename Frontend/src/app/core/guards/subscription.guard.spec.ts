import { TestBed } from '@angular/core/testing';
import { Router, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { subscriptionOperationalGuard, subscriptionFeatureGuard } from './subscription.guard';
import { SubscriptionService } from '../services/subscription.service';

describe('Subscription Guards', () => {
  let subServiceSpy: jasmine.SpyObj<SubscriptionService>;
  let routerSpy: jasmine.SpyObj<Router>;

  const mockRoute = {} as ActivatedRouteSnapshot;
  const mockState = { url: '/purchases' } as RouterStateSnapshot;

  beforeEach(() => {
    subServiceSpy = jasmine.createSpyObj('SubscriptionService', ['isSubscriptionOperational', 'hasFeature']);
    routerSpy = jasmine.createSpyObj('Router', ['createUrlTree']);

    routerSpy.createUrlTree.and.callFake((commands: string[], extras: unknown) => ({
      commands,
      extras
    }) as any);

    TestBed.configureTestingModule({
      providers: [
        { provide: SubscriptionService, useValue: subServiceSpy },
        { provide: Router, useValue: routerSpy }
      ]
    });
  });

  describe('subscriptionOperationalGuard', () => {
    it('should allow navigation when subscription is operational', () => {
      subServiceSpy.isSubscriptionOperational.and.returnValue(true);

      const result = TestBed.runInInjectionContext(() => subscriptionOperationalGuard(mockRoute, mockState));
      expect(result).toBeTrue();
    });

    it('should redirect to /settings when subscription is not operational', () => {
      subServiceSpy.isSubscriptionOperational.and.returnValue(false);

      const result = TestBed.runInInjectionContext(() => subscriptionOperationalGuard(mockRoute, mockState));
      expect(result).not.toBeTrue();
      expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/settings'], jasmine.any(Object));
    });
  });

  describe('subscriptionFeatureGuard', () => {
    it('should allow access when tenant is entitled to feature', () => {
      subServiceSpy.hasFeature.and.callFake(code => code === 'ai.invoice_ocr');

      const guard = subscriptionFeatureGuard('ai.invoice_ocr');
      const result = TestBed.runInInjectionContext(() => guard(mockRoute, mockState));

      expect(result).toBeTrue();
    });

    it('should redirect to /settings with upgrade notice when feature is not entitled', () => {
      subServiceSpy.hasFeature.and.returnValue(false);

      const guard = subscriptionFeatureGuard('ai.invoice_ocr');
      const result = TestBed.runInInjectionContext(() => guard(mockRoute, mockState));

      expect(result).not.toBeTrue();
      expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/settings'], jasmine.any(Object));
    });
  });
});
