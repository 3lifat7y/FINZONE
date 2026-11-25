import { Injectable, signal, computed, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap, of, switchMap, map, catchError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TokenStorageService } from './token-storage.service';
import { TenantStateService } from './tenant-state.service';
import { LockService, LockReason } from './lock.service';
import {
  LoginRequest,
  LoginResponseDto,
  UserProfileDto,
  UpdatePersonalProfileRequest,
  TenantStoreDto,
  SwitchStoreRequest,
  SwitchStoreResponse,
  UnlockTerminalRequest,
  UnlockTerminalWithPasswordRequest,
  LockTerminalRequest,
  EnrollPersonalPinRequest,
  EnrollPersonalPinResponse,
  EnrollPinRequest,
  ChangePersonalPinRequest,
  DecodedToken,
  TerminalStatusDto
} from '../models/auth.models';

export interface TerminalRestorationResult {
  success: boolean;
  isLocked: boolean;
  status?: TerminalStatusDto;
  requiresLogin: boolean;
}

/**
 * Core Authentication Service
 * Governs multi-user Phone & Password login, store membership switching, personal PIN unlock,
 * section permissions, and Admin session claims.
 * Persists operator claims across sessionStorage and localStorage so page refreshes and
 * PWA standalone restarts maintain authentication seamlessly.
 */
@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly tokenStorage = inject(TokenStorageService);
  private readonly tenantState = inject(TenantStateService, { optional: true });
  private readonly lockService = inject(LockService);

  private readonly userStorageKey = 'finzone_pos_user_info';
  private readonly legacyUserStorageKey = 'younes_pos_user_info';

  constructor() {
    const tid = this.getStoredTenantId();
    if (tid && this.tenantState) {
      this.tenantState.setTenant(tid);
    }
  }

  /**
   * Reactive signal holding the currently active token
   */
  readonly token = this.tokenStorage.token;

  /**
   * Computed boolean indicating if an authenticated session is active
   */
  readonly isAuthenticated = computed(() => this.tokenStorage.hasToken());

  /**
   * User identity fields
   */
  readonly userId = signal<number | null>(this.getStoredUserId());
  readonly userRole = signal<string | null>(this.getStoredRole());
  readonly username = signal<string | null>(this.getStoredUsername());
  readonly fullName = signal<string | null>(this.getStoredFullName());
  readonly phoneNumber = signal<string | null>(this.getStoredPhone());
  readonly assignedSections = signal<string[]>(this.getStoredSections());
  readonly expiresAtUtc = signal<string | null>(this.getStoredExpiration());

  /**
   * Multi-Tenant Store & Session State (Phase 04)
   */
  readonly tenantId = signal<string | null>(this.getStoredTenantId());
  readonly sessionId = signal<string | null>(this.getStoredSessionId());
  readonly membershipId = signal<string | null>(this.getStoredMembershipId());
  readonly isLocked = signal<boolean>(false);
  readonly requiresPinEnrollment = signal<boolean>(this.getStoredRequiresPinEnrollment());
  readonly pinLength = signal<number | null>(this.getStoredPinLength());
  readonly needsPinReEnrollment = signal<boolean>(this.getStoredNeedsPinReEnrollment());
  readonly terminalStatus = signal<TerminalStatusDto | null>(null);
  readonly availableStores = signal<TenantStoreDto[]>(this.getStoredAvailableStores());

  /**
   * Computed current store descriptor
   */
  readonly activeStore = computed(() => {
    const stores = this.availableStores();
    return stores.find(s => s.isCurrent) || (stores.length > 0 ? stores[0] : null);
  });

  /**
   * Computed boolean indicating if the operator has access to multiple stores
   */
  readonly isMultiStore = computed(() => this.availableStores().length > 1);

  /**
   * Computed boolean indicating if user holds Admin / Store Owner supreme authority
   */
  readonly isAdmin = computed(() => {
    const role = this.userRole();
    return role === 'Admin' || role === 'TenantOwner' || role === 'SuperAdmin';
  });

  /**
   * Check if user has permission to access a specific canonical Sidebar section
   */
  hasSection(sectionKey: string): boolean {
    if (this.isAdmin()) {
      return true;
    }
    return this.assignedSections().includes(sectionKey);
  }

  /**
   * Authenticate with Phone Number and Password (or fallback PIN)
   * Calls POST /api/v1/auth/login
   */
  login(credentials: LoginRequest): Observable<LoginResponseDto> {
    const url = `${environment.apiBaseUrl}/auth/login`;

    return this.http.post<LoginResponseDto>(url, credentials).pipe(
      tap((response) => {
        this.saveAuthSession(response);
      })
    );
  }

  /**
   * Helper to authenticate with phone number and password
   */
  loginWithPhone(phoneNumber: string, password: string): Observable<LoginResponseDto> {
    return this.login({ phoneNumber, password });
  }

  /**
   * Authenticate with the Shared System PIN (backwards compatibility)
   */
  loginWithPin(pin: string): Observable<LoginResponseDto> {
    return this.login({ pin });
  }

  /**
   * Two-phase Store Switching protocol (Phase 04)
   * Calls POST /api/v1/auth/switch-store
   */
  switchStore(targetTenantId: string, recoveryChallenge?: string): Observable<SwitchStoreResponse> {
    const url = `${environment.apiBaseUrl}/auth/switch-store`;
    const operationId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : this.generateUuid();
    const req: SwitchStoreRequest = {
      targetTenantId,
      operationId,
      recoveryChallenge: recoveryChallenge || operationId
    };

    return this.http.post<SwitchStoreResponse>(url, req).pipe(
      tap((res) => {
        this.applySwitchStoreResult(res, targetTenantId);
      })
    );
  }

  /**
   * Recovery for Store Switching when SQL commits but network fails (Phase 04)
   * Calls POST /api/v1/auth/switch-store/recover
   */
  recoverStoreSwitch(operationId: string, recoveryChallenge: string): Observable<SwitchStoreResponse> {
    const url = `${environment.apiBaseUrl}/auth/switch-store/recover`;
    return this.http.post<SwitchStoreResponse>(url, { operationId, recoveryChallenge }).pipe(
      tap((res) => {
        this.applySwitchStoreResult(res, res.targetTenantId || res.tenantId || '');
      })
    );
  }

  /**
   * Lock server-side terminal session (Phase 04)
   * Calls POST /api/v1/auth/lock-terminal
   */
  lockTerminal(reason = 'Manual'): Observable<void> {
    const url = `${environment.apiBaseUrl}/auth/lock-terminal`;
    const sessionId = this.sessionId();
    const req: LockTerminalRequest = {
      sessionId: sessionId || ''
    };
    return this.http.post<void>(url, req).pipe(
      tap(() => {
        this.setLocked(true);
        this.lockService.lockTerminal(reason as LockReason);
      })
    );
  }

  /**
   * Personal PIN unlock for active terminal session (Phase 04)
   * Calls POST /api/v1/auth/unlock-terminal
   */
  unlockTerminal(pin: string): Observable<void> {
    const url = `${environment.apiBaseUrl}/auth/unlock-terminal`;
    const sessionId = this.sessionId();
    const req: UnlockTerminalRequest = {
      sessionId: sessionId || '',
      pin
    };
    return this.http.post<void>(url, req).pipe(
      tap(() => {
        this.setLocked(false);
        this.lockService.unlockTerminal();
      })
    );
  }

  /**
   * Primary password unlock for active terminal session
   * Calls POST /api/v1/auth/unlock-terminal-with-password
   */
  unlockTerminalWithPassword(password: string): Observable<void> {
    const url = `${environment.apiBaseUrl}/auth/unlock-terminal-with-password`;
    const sessionId = this.sessionId();
    const req: UnlockTerminalWithPasswordRequest = {
      sessionId: sessionId || '',
      password
    };
    return this.http.post<void>(url, req).pipe(
      tap(() => {
        this.setLocked(false);
        this.lockService.unlockTerminal();
      })
    );
  }

  /**
   * Confidential personal 4-to-6-digit PIN enrollment (Phase 04)
   * Calls POST /api/v1/auth/enroll-pin
   */
  enrollPin(pin: string, membershipId?: string): Observable<any> {
    const url = `${environment.apiBaseUrl}/auth/enroll-pin`;
    const resolvedMembershipId = membershipId || this.membershipId();
    const req: EnrollPersonalPinRequest = {
      membershipId: resolvedMembershipId || '',
      pin
    };
    return this.http.post<any>(url, req).pipe(
      tap((res) => {
        this.requiresPinEnrollment.set(false);
        const info = this.getStoredUserInfo() || {};
        info.requiresPinEnrollment = false;

        if (res && res.token) {
          this.tokenStorage.setToken(res.token);
          this.expiresAtUtc.set(res.expiresAtUtc);
          info.expiresAtUtc = res.expiresAtUtc;
        }
        if (res && res.sessionId) {
          this.sessionId.set(res.sessionId);
          info.sessionId = res.sessionId;
        }
        if (res && res.refreshToken) {
          info.refreshToken = res.refreshToken;
        }
        if (res && res.membershipId) {
          this.membershipId.set(res.membershipId);
          info.membershipId = res.membershipId;
        }
        if (res && res.tenantId) {
          this.tenantId.set(res.tenantId);
          this.tenantState?.setTenant(res.tenantId);
          info.tenantId = res.tenantId;
        }
        this.saveStoredUserInfo(info);
      })
    );
  }

  /**
   * Retrieve authoritative terminal session status from backend
   * Calls GET /api/v1/auth/terminal-status
   */
  getTerminalStatus(lockOnCheck = false): Observable<TerminalStatusDto> {
    const url = `${environment.apiBaseUrl}/auth/terminal-status?lockOnCheck=${lockOnCheck}`;
    return this.http.get<TerminalStatusDto>(url).pipe(
      tap((status) => {
        if (status) {
          this.sessionId.set(status.sessionId);
          this.tenantId.set(status.tenantId);
          this.tenantState?.setTenant(status.tenantId);
          if (status.currency || status.timezone) {
            this.tenantState?.setPreferences(status.currency, status.timezone);
          }
          this.membershipId.set(status.membershipId);
          this.userId.set(status.userId);
          this.fullName.set(status.fullName);
          this.phoneNumber.set(status.phoneNumber);
          this.userRole.set(status.role);
          this.setLocked(status.isLocked);
          this.requiresPinEnrollment.set(status.requiresPinEnrollment);
          this.pinLength.set(status.pinLength ?? null);
          this.needsPinReEnrollment.set(status.needsPinReEnrollment ?? false);
          this.terminalStatus.set(status);

          const current = this.getStoredUserInfo() || {};
          const updated = {
            ...current,
            userId: status.userId,
            fullName: status.fullName,
            phoneNumber: status.phoneNumber,
            role: status.role,
            tenantId: status.tenantId,
            sessionId: status.sessionId,
            membershipId: status.membershipId,
            requiresPinEnrollment: status.requiresPinEnrollment,
            pinLength: status.pinLength ?? null,
            needsPinReEnrollment: status.needsPinReEnrollment ?? false
          };
          this.saveStoredUserInfo(updated);
        }
      })
    );
  }

  /**
   * Determine if current JWT access token is expired or expiring within 30 seconds
   */
  isTokenExpired(): boolean {
    const expiresUtc = this.expiresAtUtc();
    if (expiresUtc) {
      const expDate = new Date(expiresUtc).getTime();
      return Date.now() >= expDate - 30000;
    }
    const token = this.tokenStorage.getToken();
    if (!token) return true;
    const decoded = this.decodeToken(token);
    if (decoded && (decoded as any).exp) {
      return Date.now() >= (decoded as any).exp * 1000 - 30000;
    }
    return false;
  }

  /**
   * Securely restores persistent terminal session upon app restart, closing, or reload.
   * Authoritatively verifies session with backend and enforces PIN lock.
   */
  restoreTerminalSession(): Observable<TerminalRestorationResult> {
    const hasToken = this.tokenStorage.hasToken();
    const storedInfo = this.getStoredUserInfo();
    const refreshToken = storedInfo?.refreshToken;

    if (!hasToken && !refreshToken) {
      return of({ success: false, isLocked: false, requiresLogin: true });
    }

    // If access token is expired or missing, refresh first
    const isExpired = this.isTokenExpired();
    const prepareAuth$: Observable<any> = (isExpired && refreshToken)
      ? this.refreshToken().pipe(catchError(() => of(null)))
      : of(true);

    return prepareAuth$.pipe(
      switchMap((authOk) => {
        if (!authOk && !this.tokenStorage.hasToken()) {
          this.clearSession();
          return of({ success: false, isLocked: false, requiresLogin: true });
        }

        const currentReason: LockReason = this.lockService.lockReason() || 'AutoLock';

        // Authoritatively retrieve terminal status and lock on startup for security
        return this.getTerminalStatus(true).pipe(
          map((status) => {
            this.setLocked(true);
            this.lockService.lockTerminal(currentReason);
            return {
              success: true,
              isLocked: true,
              status,
              requiresLogin: false
            };
          }),
          catchError((err) => {
            // If 401 and we have not refreshed yet, attempt refresh and retry
            if (err.status === 401 && refreshToken && !isExpired) {
              return this.refreshToken().pipe(
                switchMap(() => this.getTerminalStatus(true)),
                map((status) => {
                  this.setLocked(true);
                  this.lockService.lockTerminal(currentReason);
                  return {
                    success: true,
                    isLocked: true,
                    status,
                    requiresLogin: false
                  };
                }),
                catchError(() => {
                  this.clearSession();
                  return of({ success: false, isLocked: false, requiresLogin: true });
                })
              );
            }

            // Only clear session if token was genuinely revoked or unauthorized (401)
            if (err.status === 401) {
              this.clearSession();
              return of({ success: false, isLocked: false, requiresLogin: true });
            }

            // For transient errors (offline, 500, network cancellation), preserve local session in Mode A
            this.setLocked(true);
            this.lockService.lockTerminal(currentReason);
            return of({ success: true, isLocked: true, requiresLogin: false });
          })
        );
      })
    );
  }

  /**
   * Graceful shutdown hook: locks terminal session on window beforeunload / hide
   */
  lockTerminalOnShutdown(): void {
    const sessId = this.sessionId();
    const token = this.tokenStorage.getToken();
    if (sessId && token) {
      this.lockService.lockTerminal('Manual');
      try {
        const url = `${environment.apiBaseUrl}/auth/lock-terminal`;
        const body = JSON.stringify({ sessionId: sessId });
        if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
          const blob = new Blob([body], { type: 'application/json' });
          navigator.sendBeacon(url, blob);
        } else if (typeof fetch !== 'undefined') {
          fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body,
            keepalive: true
          }).catch(() => {});
        }
      } catch {
        // Fallback
      }
    }
  }

  /**
   * Change personal 6-digit PIN for authenticated user's store membership.
   * Calls POST /api/v1/auth/change-pin
   */
  changePersonalPin(request: ChangePersonalPinRequest): Observable<void> {
    const url = `${environment.apiBaseUrl}/auth/change-pin`;
    return this.http.post<void>(url, request);
  }

  /**
   * Rotate refresh token and obtain new session token
   * Calls POST /api/v1/auth/refresh-token
   */
  refreshToken(): Observable<LoginResponseDto> {
    const url = `${environment.apiBaseUrl}/auth/refresh-token`;
    const stored = this.getStoredUserInfo();
    const token = stored?.refreshToken;
    return this.http.post<LoginResponseDto>(url, { refreshToken: token }).pipe(
      tap((res) => {
        this.saveAuthSession(res);
      })
    );
  }

  /**
   * Set locked status locally (triggered by 423 Locked or manual action)
   */
  setLocked(locked: boolean): void {
    this.isLocked.set(locked);
  }

  private applySwitchStoreResult(res: SwitchStoreResponse, targetTenantId: string): void {
    const token = res.accessToken || res.token || '';
    const resolvedTenantId = res.targetTenantId || res.tenantId || targetTenantId;
    const resolvedSessionId = res.targetSessionId || res.sessionId || '';

    const prevTenant = this.tenantId();
    if (prevTenant && prevTenant.toLowerCase() !== resolvedTenantId.toLowerCase()) {
      try {
        sessionStorage.removeItem(`pos_cart_temp_recovery_${prevTenant}`);
        localStorage.removeItem(`pos_cart_temp_recovery_${prevTenant}`);
        sessionStorage.removeItem(`finzone_pos_session_snapshot_${prevTenant}`);
        localStorage.removeItem(`finzone_pos_session_snapshot_${prevTenant}`);
        sessionStorage.removeItem(`finzone_purchase_draft_snapshot_${prevTenant}`);
        localStorage.removeItem(`finzone_purchase_draft_snapshot_${prevTenant}`);
        sessionStorage.removeItem('pos_cart_temp_recovery');
        localStorage.removeItem('pos_cart_temp_recovery');
        sessionStorage.removeItem('finzone_pos_session_snapshot');
        localStorage.removeItem('finzone_pos_session_snapshot');
      } catch {
        // Fallback
      }
    }

    this.tokenStorage.setToken(token);
    this.tenantId.set(resolvedTenantId);
    this.tenantState?.setTenant(resolvedTenantId);
    if (res.currency || res.timezone) {
      this.tenantState?.setPreferences(res.currency, res.timezone);
    }
    this.sessionId.set(resolvedSessionId);
    this.expiresAtUtc.set(res.expiresAtUtc);

    const decoded = token ? this.decodeToken(token) : null;
    const resolvedMembershipId = decoded?.membership_id || null;
    if (resolvedMembershipId) {
      this.membershipId.set(resolvedMembershipId);
    }

    const currentStores = this.availableStores();
    const updatedStores = currentStores.map(store => ({
      ...store,
      isCurrent: store.tenantId.toLowerCase() === resolvedTenantId.toLowerCase()
    }));
    this.availableStores.set(updatedStores);

    const info = this.getStoredUserInfo() || {};
    info.tenantId = resolvedTenantId;
    info.sessionId = resolvedSessionId;
    if (resolvedMembershipId) {
      info.membershipId = resolvedMembershipId;
    }
    info.expiresAtUtc = res.expiresAtUtc;
    info.availableStores = updatedStores;
    if (res.refreshToken) {
      info.refreshToken = res.refreshToken;
    }
    this.saveStoredUserInfo(info);
  }

  private generateUuid(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  /**
   * Fetch current authenticated operator profile
   * Calls GET /api/v1/auth/me
   */
  getCurrentUser(): Observable<UserProfileDto> {
    const url = `${environment.apiBaseUrl}/auth/me`;
    return this.http.get<UserProfileDto>(url).pipe(
      tap((profile) => {
        if (profile) {
          const name = profile.fullName || profile.username || null;
          const resolvedId = profile.id ?? (profile as any).userId ?? 1;
          this.userId.set(resolvedId);
          this.fullName.set(name);
          this.phoneNumber.set(profile.phoneNumber || null);
          this.userRole.set(profile.role || null);
          this.assignedSections.set(profile.assignedSections || []);

          const current = this.getStoredUserInfo() || {};
          const updated = {
            ...current,
            userId: resolvedId,
            fullName: name,
            phoneNumber: profile.phoneNumber,
            role: profile.role,
            assignedSections: profile.assignedSections
          };
          try {
            const serialized = JSON.stringify(updated);
            sessionStorage.setItem(this.userStorageKey, serialized);
            localStorage.setItem(this.userStorageKey, serialized);
          } catch {
            // Ignore storage errors
          }
        }
      })
    );
  }

  /**
   * Update personal profile (full name, phone number, and optional new password)
   * Calls PUT /api/v1/auth/profile
   */
  updateProfile(request: UpdatePersonalProfileRequest): Observable<UserProfileDto> {
    const url = `${environment.apiBaseUrl}/auth/profile`;
    return this.http.put<UserProfileDto>(url, request).pipe(
      tap((profile) => {
        if (profile) {
          this.updateCurrentUserProfile({
            fullName: profile.fullName,
            phoneNumber: profile.phoneNumber
          });
        }
      })
    );
  }

  /**
   * Dynamically update in-memory and persisted current user profile without re-login
   */
  updateCurrentUserProfile(updates: { fullName?: string; phoneNumber?: string }): void {
    if (updates.fullName) {
      this.fullName.set(updates.fullName);
    }
    if (updates.phoneNumber) {
      this.phoneNumber.set(updates.phoneNumber);
    }
    const current = this.getStoredUserInfo() || {};
    const updated = {
      ...current,
      fullName: updates.fullName || current.fullName,
      phoneNumber: updates.phoneNumber || current.phoneNumber
    };
    try {
      const serialized = JSON.stringify(updated);
      sessionStorage.setItem(this.userStorageKey, serialized);
      localStorage.setItem(this.userStorageKey, serialized);
    } catch {
      // Ignore storage errors
    }
  }

  /**
   * Clear active JWT credentials from memory and browser storage
   */
  clearSession(): void {
    this.tokenStorage.clearToken();
    try {
      sessionStorage.removeItem(this.userStorageKey);
      localStorage.removeItem(this.userStorageKey);
      sessionStorage.removeItem(this.legacyUserStorageKey);
      localStorage.removeItem(this.legacyUserStorageKey);

      const cleanStorage = (storage: Storage) => {
        const keysToRemove: string[] = [];
        for (let i = 0; i < storage.length; i++) {
          const k = storage.key(i);
          if (k && (k.startsWith('pos_cart_temp_recovery') ||
                    k.startsWith('finzone_pos_session_snapshot') ||
                    k.startsWith('younes_pos_session_snapshot') ||
                    k.startsWith('finzone_purchase_draft') ||
                    k.startsWith('younes_purchase_draft'))) {
            keysToRemove.push(k);
          }
        }
        keysToRemove.forEach(k => storage.removeItem(k));
      };
      cleanStorage(sessionStorage);
      cleanStorage(localStorage);
    } catch {
      // Fallback
    }
    this.tenantState?.clearTenant();
    this.userId.set(null);
    this.userRole.set(null);
    this.username.set(null);
    this.fullName.set(null);
    this.phoneNumber.set(null);
    this.assignedSections.set([]);
    this.expiresAtUtc.set(null);
    this.tenantId.set(null);
    this.sessionId.set(null);
    this.membershipId.set(null);
    this.availableStores.set([]);
    this.isLocked.set(false);
    this.requiresPinEnrollment.set(false);
  }

  /**
   * Explicit manual user logout
   * Revokes server-side session and refresh token, clears local storage, and returns to Phone + Password login
   */
  logout(): void {
    const sessId = this.sessionId();
    const token = this.tokenStorage.getToken();
    if (sessId && token) {
      // Best-effort session revocation on backend
      this.http.post(`${environment.apiBaseUrl}/auth/revoke-session`, {
        sessionId: sessId,
        reason: 'ExplicitLogout'
      }).subscribe({ error: () => {} });
    }
    this.lockService.unlockTerminal();
    this.clearSession();
    this.router.navigate(['/login']);
  }

  /**
   * Initialize and save authenticated session (used by onboarding registration and direct login)
   */
  saveSession(response: LoginResponseDto): void {
    this.saveAuthSession(response);
  }

  private saveAuthSession(response: LoginResponseDto): void {
    this.tokenStorage.setToken(response.token);

    const role = response.role || 'Admin';
    const name = response.fullName || response.username || 'System';
    const phone = response.phoneNumber || '';
    const sections = response.assignedSections || (role === 'Admin' || role === 'TenantOwner' ? ['Sales', 'Products', 'Inventory', 'Purchases', 'Categories', 'Customers', 'Settings', 'Dashboard'] : []);

    const decoded = response.token ? this.decodeToken(response.token) : null;
    const resolvedMembershipId = response.membershipId || decoded?.membership_id || null;

    this.userId.set(response.userId || 1);
    this.userRole.set(role);
    this.username.set(response.username || name);
    this.fullName.set(name);
    this.phoneNumber.set(phone);
    this.assignedSections.set(sections);
    this.expiresAtUtc.set(response.expiresAtUtc);

    if (response.tenantId) {
      this.tenantId.set(response.tenantId);
      this.tenantState?.setTenant(response.tenantId);
    }
    if (response.currency || response.timezone) {
      this.tenantState?.setPreferences(response.currency, response.timezone);
    }
    if (response.sessionId) {
      this.sessionId.set(response.sessionId);
    }
    if (resolvedMembershipId) {
      this.membershipId.set(resolvedMembershipId);
    }
    if (response.requiresPinEnrollment !== undefined) {
      this.requiresPinEnrollment.set(response.requiresPinEnrollment);
    }
    if (response.pinLength !== undefined) {
      this.pinLength.set(response.pinLength);
    }
    if (response.needsPinReEnrollment !== undefined) {
      this.needsPinReEnrollment.set(response.needsPinReEnrollment);
    }
    if (response.isLocked !== undefined) {
      this.setLocked(response.isLocked);
    }
    if (response.availableStores && response.availableStores.length > 0) {
      this.availableStores.set(response.availableStores);
    }

    const userInfo: any = {
      userId: response.userId || 1,
      role: role,
      username: response.username || name,
      fullName: name,
      phoneNumber: phone,
      assignedSections: sections,
      expiresAtUtc: response.expiresAtUtc,
      tenantId: response.tenantId,
      sessionId: response.sessionId,
      membershipId: resolvedMembershipId,
      requiresPinEnrollment: response.requiresPinEnrollment,
      pinLength: response.pinLength ?? null,
      needsPinReEnrollment: response.needsPinReEnrollment ?? false,
      availableStores: response.availableStores,
      refreshToken: response.refreshToken
    };

    this.saveStoredUserInfo(userInfo);
  }

  private saveStoredUserInfo(info: any): void {
    try {
      const serialized = JSON.stringify(info);
      sessionStorage.setItem(this.userStorageKey, serialized);
      localStorage.setItem(this.userStorageKey, serialized);
    } catch {
      // Memory fallback
    }
  }

  private decodeToken(token: string): DecodedToken | null {
    try {
      const parts = token.split('.');
      if (parts.length < 2) return null;
      const base64Url = parts[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload);
    } catch {
      return null;
    }
  }

  private getStoredMembershipId(): string | null {
    const info = this.getStoredUserInfo();
    if (info?.membershipId) return info.membershipId;
    const token = this.tokenStorage.getToken();
    if (token) {
      const decoded = this.decodeToken(token);
      return decoded?.membership_id ?? null;
    }
    return null;
  }

  private getStoredTenantId(): string | null {
    return this.getStoredUserInfo()?.tenantId ?? null;
  }

  private getStoredSessionId(): string | null {
    return this.getStoredUserInfo()?.sessionId ?? null;
  }

  private getStoredRequiresPinEnrollment(): boolean {
    return this.getStoredUserInfo()?.requiresPinEnrollment ?? false;
  }

  private getStoredPinLength(): number | null {
    return this.getStoredUserInfo()?.pinLength ?? null;
  }

  private getStoredNeedsPinReEnrollment(): boolean {
    return this.getStoredUserInfo()?.needsPinReEnrollment ?? false;
  }

  private getStoredAvailableStores(): TenantStoreDto[] {
    return this.getStoredUserInfo()?.availableStores ?? [];
  }

  private getStoredUserId(): number | null {
    return this.getStoredUserInfo()?.userId ?? (this.tokenStorage.hasToken() ? 1 : null);
  }

  private getStoredRole(): string | null {
    const info = this.getStoredUserInfo();
    return info?.role ?? (this.tokenStorage.hasToken() ? 'Admin' : null);
  }

  private getStoredUsername(): string | null {
    const info = this.getStoredUserInfo();
    return info?.username ?? (this.tokenStorage.hasToken() ? 'System' : null);
  }

  private getStoredFullName(): string | null {
    const info = this.getStoredUserInfo();
    return info?.fullName ?? info?.username ?? (this.tokenStorage.hasToken() ? 'المدير العام' : null);
  }

  private getStoredPhone(): string | null {
    const info = this.getStoredUserInfo();
    return info?.phoneNumber ?? null;
  }

  private getStoredSections(): string[] {
    const info = this.getStoredUserInfo();
    return info?.assignedSections ?? (this.getStoredRole() === 'Admin' || this.getStoredRole() === 'TenantOwner' ? ['Sales', 'Products', 'Inventory', 'Purchases', 'Categories', 'Customers', 'Settings', 'Dashboard'] : []);
  }

  private getStoredExpiration(): string | null {
    const info = this.getStoredUserInfo();
    return info?.expiresAtUtc ?? null;
  }

  private getStoredUserInfo(): {
    userId?: number;
    role?: string;
    username?: string;
    fullName?: string;
    phoneNumber?: string;
    assignedSections?: string[];
    expiresAtUtc?: string;
    tenantId?: string;
    sessionId?: string;
    membershipId?: string;
    requiresPinEnrollment?: boolean;
    pinLength?: number | null;
    needsPinReEnrollment?: boolean;
    availableStores?: TenantStoreDto[];
    refreshToken?: string;
  } | null {
    try {
      const data = sessionStorage.getItem(this.userStorageKey)
        || localStorage.getItem(this.userStorageKey)
        || sessionStorage.getItem(this.legacyUserStorageKey)
        || localStorage.getItem(this.legacyUserStorageKey);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  }
}
