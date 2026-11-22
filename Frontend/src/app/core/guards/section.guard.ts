import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';

/**
 * Functional Route Guard for Section-Based Authorization.
 * Checks whether the active authenticated user has permission for the specified section key
 * (or holds the Admin role which grants universal bypass).
 *
 * On denial, silently redirects to the user's highest accessible fallback route
 * without showing any toast or error notification — unauthorized navigation is
 * expected and should never alarm the operator.
 */
export function sectionGuard(...sectionKeys: string[]): CanActivateFn {
  return (route, state) => {
    const authService = inject(AuthService);
    const router = inject(Router);

    if (!authService.isAuthenticated()) {
      return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
    }

    if (sectionKeys.some(key => authService.hasSection(key))) {
      return true;
    }

    // Silent redirect — no toast, no error notification (prefer Dashboard as primary landing)
    if (authService.hasSection('Dashboard')) {
      return router.createUrlTree(['/dashboard']);
    } else if (authService.hasSection('Sales')) {
      return router.createUrlTree(['/pos']);
    } else if (authService.hasSection('Products')) {
      return router.createUrlTree(['/products']);
    } else if (authService.hasSection('Purchases') || authService.hasSection('Suppliers')) {
      return router.createUrlTree(['/purchases']);
    }

    return router.createUrlTree(['/login']);
  };
}

/**
 * Functional Route Guard for Admin-Only features (e.g. User Management).
 *
 * On denial, silently redirects to the root without any toast or error notification.
 */
export const adminGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!authService.isAuthenticated()) {
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  }

  if (authService.isAdmin()) {
    return true;
  }

  // Silent redirect — no toast, no error notification
  return router.createUrlTree(['/']);
};
