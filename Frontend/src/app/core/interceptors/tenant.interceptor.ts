import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { TenantStateService } from '../services/tenant-state.service';
import { TokenStorageService } from '../services/token-storage.service';

/**
 * Functional HTTP Tenant Interceptor for Angular 19.
 * Respects authoritative server JWT: for authenticated sessions, does NOT attach
 * arbitrary client X-Tenant-ID headers that could trigger anti-spoofing rejection.
 * Attaches X-Tenant-ID strictly for unauthenticated pre-auth or public tenant lookup endpoints.
 */
export const tenantInterceptor: HttpInterceptorFn = (req, next) => {
  const tenantState = inject(TenantStateService);
  const tokenStorage = inject(TokenStorageService);

  const tenantId = tenantState.currentTenantId();
  const hasAuthToken = tokenStorage.hasToken();

  // If request already has an X-Tenant-ID header, let it proceed
  if (req.headers.has('X-Tenant-ID')) {
    return next(req);
  }

  // Strictly for unauthenticated requests with an in-memory tenant context (e.g. public store lookup)
  if (!hasAuthToken && tenantId && !req.headers.has('Authorization')) {
    const tenantReq = req.clone({
      headers: req.headers.set('X-Tenant-ID', tenantId)
    });
    return next(tenantReq);
  }

  return next(req);
};
