import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';
import { LockService } from '../services/lock.service';
import { SessionRestorationService } from '../services/session-restoration.service';

/**
 * Functional Authentication Guard for Angular 19.
 * Validates active session and terminal lock state.
 * All authenticated sessions hold the single system role 'Admin' (DEC-09 & DEC-12).
 * If session is missing, expired, or locked, preserves state and redirects to '/login'.
 * Reference: Implementation-Plans/Frontend/05-SHARED-LAYOUT-AND-NAVIGATION/NAVIGATION-PLAN.md
 */
export const authGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const lockService = inject(LockService);
  const restoration = inject(SessionRestorationService);
  const router = inject(Router);

  // If authenticated and terminal is NOT locked
  if (authService.isAuthenticated() && !lockService.isLocked()) {
    return true;
  }

  // Preserve navigation snapshot before redirecting
  restoration.saveSnapshot(state.url);

  return router.createUrlTree(['/login'], {
    queryParams: {
      returnUrl: state.url,
      locked: lockService.isLocked() ? (lockService.lockReason() === 'AutoLock' ? 'auto' : 'manual') : undefined
    }
  });
};
