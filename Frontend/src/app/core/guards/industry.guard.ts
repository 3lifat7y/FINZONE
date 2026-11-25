import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { AuthService } from '../services/auth.service';
import { PosService } from '../services/pos.service';
import { normalizeIndustryCode } from '../services/industry-context.service';

/**
 * Functional Route Guard for Industry-Specific Modules.
 * Restricts direct URL navigation to specialized sections belonging exclusively
 * to the active store's registered industry profile.
 */
export function industryGuard(...allowedIndustries: string[]): CanActivateFn {
  const normalizedAllowed = allowedIndustries.map((c) => normalizeIndustryCode(c));

  return (_route, state) => {
    const authService = inject(AuthService);
    const posService = inject(PosService);
    const router = inject(Router);

    if (!authService.isAuthenticated()) {
      return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
    }

    const cachedProfile = posService.industryProfile();
    if (cachedProfile?.industryCode) {
      const current = normalizeIndustryCode(cachedProfile.industryCode);
      if (normalizedAllowed.includes(current)) {
        return true;
      }
      return router.createUrlTree(['/dashboard']);
    }

    return posService.getStoreIndustryProfile().pipe(
      map((profile) => {
        const current = normalizeIndustryCode(profile?.industryCode);
        if (current && normalizedAllowed.includes(current)) {
          return true;
        }
        return router.createUrlTree(['/dashboard']);
      }),
      catchError(() => of(router.createUrlTree(['/dashboard'])))
    );
  };
}
