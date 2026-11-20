import { TestBed } from '@angular/core/testing';
import { purchaseDraftDeactivateGuard, CanComponentDeactivate } from './purchase-draft-deactivate.guard';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { of } from 'rxjs';

describe('purchaseDraftDeactivateGuard', () => {
  const dummyRoute = {} as ActivatedRouteSnapshot;
  const dummyState = {} as RouterStateSnapshot;

  it('should allow navigation if component does not implement canDeactivate', () => {
    TestBed.runInInjectionContext(() => {
      const result = purchaseDraftDeactivateGuard({} as any, dummyRoute, dummyState, dummyState);
      expect(result).toBeTrue();
    });
  });

  it('should call canDeactivate on component and return its result (boolean)', () => {
    TestBed.runInInjectionContext(() => {
      const mockComponent: CanComponentDeactivate = {
        canDeactivate: () => true
      };
      spyOn(mockComponent, 'canDeactivate').and.returnValue(true);

      const result = purchaseDraftDeactivateGuard(mockComponent, dummyRoute, dummyState, dummyState);
      expect(mockComponent.canDeactivate).toHaveBeenCalled();
      expect(result).toBeTrue();
    });
  });

  it('should return observable from component canDeactivate', (done) => {
    TestBed.runInInjectionContext(() => {
      const mockComponent: CanComponentDeactivate = {
        canDeactivate: () => of(true)
      };

      const result = purchaseDraftDeactivateGuard(mockComponent, dummyRoute, dummyState, dummyState) as any;
      result.subscribe((val: boolean) => {
        expect(val).toBeTrue();
        done();
      });
    });
  });
});
