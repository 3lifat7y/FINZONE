import { ApplicationConfig, provideZoneChangeDetection, isDevMode } from '@angular/core';
import { provideRouter, withRouterConfig } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideServiceWorker } from '@angular/service-worker';

import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { tenantInterceptor } from './core/interceptors/tenant.interceptor';
import { errorInterceptor } from './core/interceptors/error.interceptor';

/**
 * Global Angular 19 Application Configuration
 * Configures Angular Router with onSameUrlNavigation reload to guarantee immediate
 * view transition from Login to Dashboard, HttpClient with functional interceptors,
 * and Progressive Web App (PWA) Service Worker for safe app shell caching.
 * Reference: Implementation-Plans/Frontend/03-FRONTEND-ARCHITECTURE-AND-STRUCTURE.md
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      withRouterConfig({ onSameUrlNavigation: 'reload' })
    ),
    provideHttpClient(
      withInterceptors([
        authInterceptor,
        tenantInterceptor,
        errorInterceptor
      ])
    ),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000'
    })
  ]
};
