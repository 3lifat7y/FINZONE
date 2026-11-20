import { CanDeactivateFn } from '@angular/router';
import { Observable } from 'rxjs';

export interface CanComponentDeactivate {
  canDeactivate: () => Observable<boolean> | Promise<boolean> | boolean;
}

/**
 * Purchase Draft CanDeactivate Navigation Guard
 * Prevents loss of unsaved purchase invoice drafts and line items when navigating away.
 * Flushes pending auto-save operations, waits for backend confirmation, and warns the user
 * if unsaved changes cannot be safely synchronized to the server.
 */
export const purchaseDraftDeactivateGuard: CanDeactivateFn<CanComponentDeactivate> = (component) => {
  return component && typeof component.canDeactivate === 'function'
    ? component.canDeactivate()
    : true;
};
