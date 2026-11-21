import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { SubscriptionService } from '../services/subscription.service';

/**
 * Route guard checking whether the current store subscription is operational.
 * Note: Frontline POS checkout (/pos) is exempt from this guard.
 */
export const subscriptionOperationalGuard: CanActivateFn = (route, state) => {
  const subService = inject(SubscriptionService);
  const router = inject(Router);

  // If already loaded and operational
  if (subService.isSubscriptionOperational()) {
    return true;
  }

  // If not operational, redirect to settings / subscription renewal view
  return router.createUrlTree(['/settings'], {
    queryParams: { subscriptionNotice: 'past_due', returnUrl: state.url }
  });
};

/**
 * Route guard requiring a specific entitled feature flag (e.g. 'ai.invoice_ocr').
 */
export function subscriptionFeatureGuard(requiredFeatureCode: string): CanActivateFn {
  return (route, state) => {
    const subService = inject(SubscriptionService);
    const router = inject(Router);

    if (subService.hasFeature(requiredFeatureCode)) {
      return true;
    }

    // Redirect to settings or plan upgrade
    return router.createUrlTree(['/settings'], {
      queryParams: { upgradeRequired: requiredFeatureCode, returnUrl: state.url }
    });
  };
}
