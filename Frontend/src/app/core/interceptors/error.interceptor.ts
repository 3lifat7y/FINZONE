import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { TokenStorageService } from '../services/token-storage.service';
import { LockService } from '../services/lock.service';
import { ProblemDetails, ParsedApiError } from '../models/problem-details.model';

/**
 * Helper function to parse ASP.NET Core 10 RFC 7807 Problem Details
 * from an HttpErrorResponse. Normalizes field keys for frontend form binding.
 */
export function parseProblemDetails(error: HttpErrorResponse): ParsedApiError {
  const status = error.status || 0;

  if (error.error && typeof error.error === 'object' && !(error.error instanceof Event) && !(error.error instanceof ProgressEvent)) {
    const raw = error.error as ProblemDetails;
    const fieldErrors: Record<string, string> = {};

    if (raw.errors && typeof raw.errors === 'object') {
      for (const [key, messages] of Object.entries(raw.errors)) {
        if (Array.isArray(messages) && messages.length > 0) {
          // Normalize key casing (camelCase) for form control binding
          const normalizedKey = key.charAt(0).toLowerCase() + key.slice(1);
          fieldErrors[normalizedKey] = messages[0];
        }
      }
    }

    return {
      status,
      title: raw.title || getFallbackTitleForStatus(status),
      detail: raw.detail || getFallbackDetailForStatus(status),
      fieldErrors,
      raw
    };
  }

  return {
    status,
    title: getFallbackTitleForStatus(status),
    detail: typeof error.error === 'string' && error.error.length > 0
      ? error.error
      : getFallbackDetailForStatus(status),
    fieldErrors: {},
    raw: null
  };
}

export function getFallbackTitleForStatus(status: number): string {
  switch (status) {
    case 400:
      return 'بيانات الطلب غير صالحة (Bad Request)';
    case 401:
      return 'انتهت صلاحية الجلسة أو غير مصرح (Unauthorized)';
    case 403:
      return 'غير مصرح بالوصول (Forbidden)';
    case 404:
      return 'العنصر المطلوب غير موجود (Not Found)';
    case 409:
      return 'تعارض في بيانات النظام (Conflict)';
    case 423:
      return 'الجلسة مقفلة (Locked)';
    case 422:
      return 'خطأ في معالجة البيانات (Unprocessable Entity)';
    case 429:
      return 'تم تجاوز معدل المحاولات المسموح بها (Too Many Requests)';
    case 500:
      return 'خطأ داخلي في خادم النظام (Internal Server Error)';
    case 0:
      return 'تعذر الاتصال بالخادم (Network Error)';
    default:
      return `خطأ في معالجة الطلب (${status})`;
  }
}

export function getFallbackDetailForStatus(status: number): string {
  switch (status) {
    case 401:
      return 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجددًا';
    case 403:
      return 'ليس لديك صلاحية للوصول إلى هذا المورد أو العملية';
    case 404:
      return 'المورد المطلوب غير موجود';
    case 500:
      return 'حدث خطأ غير متوقع في الخادم، يرجى المحاولة لاحقًا';
    case 0:
      return 'تعذر الاتصال بالخادم، يرجى التحقق من الشبكة';
    case 400:
    case 422:
      return 'يرجى مراجعة البيانات المدخلة والمحاولة مجدداً.';
    default:
      return 'تعذر إتمام العملية المطلوبة، يرجى المحاولة لاحقاً.';
  }
}

/**
 * Functional HTTP Error Interceptor for Angular 19.
 * Parses RFC 7807 problem details, routes on 401 auth expiration,
 * ignores benign aborted/cancelled requests, and emits contextual developer console diagnostics.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const tokenStorage = inject(TokenStorageService);
  const lockService = inject(LockService);

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      const isCancelled = error.status === 0 && (
        (error as any).name === 'AbortError' ||
        (error.error instanceof Event && (error.error.type === 'abort' || (error.error as any).type === 'cancel')) ||
        (typeof error.message === 'string' && error.message.toLowerCase().includes('abort'))
      );

      const parsed = parseProblemDetails(error);

      // Contextual developer console diagnostics for debugging while suppressing noisy cancelled requests
      if (!isCancelled) {
        if (error.status === 403) {
          console.warn(`[HTTP 403 Forbidden] Access denied for ${req.method} ${req.url}:`, {
            parsed,
            error
          });
        } else if (error.status >= 500 || error.status === 0) {
          console.error(`[HTTP ${error.status}] Request failed for ${req.method} ${req.url}:`, {
            parsed,
            error
          });
        } else {
          console.warn(`[HTTP ${error.status}] Handled error for ${req.method} ${req.url}:`, {
            parsed,
            error
          });
        }
      }

      switch (error.status) {
        case 401:
          // If terminal is already locked, preserve token and session info for PIN unlock.
          if (lockService.isLocked()) {
            const rawUrl = router.url || '';
            const returnUrl = rawUrl && !rawUrl.startsWith('/login') ? rawUrl : '/dashboard';
            const queryParams: any = {
              returnUrl,
              locked: lockService.lockReason() === 'AutoLock' ? 'auto' : 'manual'
            };
            if (!router.url.startsWith('/login')) {
              router.navigate(['/login'], { queryParams });
            }
            break;
          }

          // Unauthorized - Session expired or invalid token
          // Do not redirect if the request was to the login or refresh endpoint itself
          if (!req.url.includes('/auth/login') && !req.url.includes('/auth/refresh-token')) {
            tokenStorage.clearToken();
            const rawUrl = router.url || '';
            const returnUrl = rawUrl && !rawUrl.startsWith('/login') ? rawUrl : '/dashboard';
            const queryParams: any = { returnUrl };
            router.navigate(['/login'], { queryParams });
          } else if (req.url.includes('/auth/refresh-token')) {
            tokenStorage.clearToken();
          }
          break;

        case 403:
          // Forbidden - Handled by UI components or route guards
          break;

        case 423:
          // Terminal Session Locked (Phase 04 server fence)
          if (!lockService.isLocked()) {
            lockService.lockTerminal('AutoLock');
          }
          if (!router.url.startsWith('/login')) {
            const rawUrl = router.url || '';
            const returnUrl = rawUrl && !rawUrl.startsWith('/login') ? rawUrl : '/dashboard';
            router.navigate(['/login'], {
              queryParams: {
                returnUrl,
                locked: lockService.lockReason() === 'Manual' ? 'manual' : 'auto'
              }
            });
          }
          break;

        default:
          break;
      }

      // Re-throw with parsed error metadata and cancellation status attached
      return throwError(() => Object.assign(error, { parsedError: parsed, isCancelled }));
    })
  );
};
