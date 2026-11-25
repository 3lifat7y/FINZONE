import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap, catchError, throwError, finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TenantStateService } from './tenant-state.service';
import {
  ChangePinRequest,
  UserProfileDto,
  SystemHealthDto,
  AutoLockSettingDto,
  UpdateAutoLockSettingRequest,
  StorePreferencesDto,
  UpdateStorePreferencesRequest
} from '../models/settings.models';

export type { ChangePinRequest, UserProfileDto, SystemHealthDto, AutoLockSettingDto, UpdateAutoLockSettingRequest, StorePreferencesDto, UpdateStorePreferencesRequest };

/**
 * System Settings & Security Service
 * Manages operational parameters, system operator identity, system diagnostics,
 * and updating the single shared System PIN across all POS terminals (DEC-13).
 * Reference: Implementation-Plans/Frontend/16-SETTINGS/SETTINGS-MASTER-PLAN.md
 */
@Injectable({
  providedIn: 'root'
})
export class SettingsService {
  private readonly http = inject(HttpClient);
  private readonly tenantState = inject(TenantStateService, { optional: true });
  private readonly endpoint = `${environment.apiBaseUrl}/settings`;
  private readonly authEndpoint = `${environment.apiBaseUrl}/auth`;

  readonly currentUser = signal<UserProfileDto | null>(null);
  readonly systemHealth = signal<SystemHealthDto | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  /**
   * Update the single shared System PIN across all POS terminals.
   * Calls PUT /api/v1/settings/pin
   */
  changePin(currentPin: string, newPin: string): Observable<void> {
    const payload: ChangePinRequest = { currentPin, newPin };
    const url = `${this.endpoint}/pin`;
    return this.http.put<void>(url, payload);
  }

  /**
   * Retrieve configured inactivity auto-lock duration in minutes.
   * Calls GET /api/v1/settings/auto-lock
   */
  getAutoLockSetting(): Observable<AutoLockSettingDto> {
    return this.http.get<AutoLockSettingDto>(`${this.endpoint}/auto-lock`);
  }

  /**
   * Update configured inactivity auto-lock duration in minutes.
   * Calls PUT /api/v1/settings/auto-lock
   */
  updateAutoLockSetting(minutes: number): Observable<AutoLockSettingDto> {
    const payload: UpdateAutoLockSettingRequest = { autoLockTimeoutMinutes: minutes };
    return this.http.put<AutoLockSettingDto>(`${this.endpoint}/auto-lock`, payload);
  }

  getStorePreferences(): Observable<StorePreferencesDto> {
    return this.http.get<StorePreferencesDto>(`${this.endpoint}/store-preferences`).pipe(
      tap((prefs) => {
        if (prefs) {
          this.tenantState?.setPreferences(prefs.currency, prefs.timezone);
        }
      })
    );
  }

  updateStorePreferences(currency: string, timezone: string): Observable<StorePreferencesDto> {
    const payload: UpdateStorePreferencesRequest = { currency, timezone };
    return this.http.put<StorePreferencesDto>(`${this.endpoint}/store-preferences`, payload).pipe(
      tap((prefs) => {
        if (prefs) {
          this.tenantState?.setPreferences(prefs.currency, prefs.timezone);
        }
      })
    );
  }

  /**
   * Retrieve active system operator identity and role claims
   * Calls GET /api/v1/auth/me
   */
  getCurrentUser(): Observable<UserProfileDto> {
    this.isLoading.set(true);
    return this.http.get<UserProfileDto>(`${this.authEndpoint}/me`).pipe(
      tap((user) => this.currentUser.set(user)),
      catchError((err) => {
        this.error.set('فشل في جلب بيانات مشغل النظام');
        return throwError(() => err);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Retrieve backend runtime environment health diagnostics (.NET 10.0 status)
   * Calls GET /api/health
   */
  getHealth(): Observable<SystemHealthDto> {
    // Health endpoint is at /api/health
    const healthUrl = environment.apiBaseUrl.replace('/api/v1', '/api/health');
    return this.http.get<SystemHealthDto>(healthUrl).pipe(
      tap((health) => this.systemHealth.set(health)),
      catchError((err) => {
        return throwError(() => err);
      })
    );
  }
}
