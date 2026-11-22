import { Injectable, signal, computed, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TokenStorageService } from './token-storage.service';
import {
  LoginRequest,
  LoginResponseDto,
  UserProfileDto,
  UpdatePersonalProfileRequest,
  TenantStoreDto,
  SwitchStoreRequest,
  SwitchStoreResponse,
  UnlockTerminalRequest,
  LockTerminalRequest,
  EnrollPersonalPinRequest,
  EnrollPinRequest,
  ChangePersonalPinRequest,
  DecodedToken
} from '../models/auth.models';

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

  private readonly userStorageKey = 'finzone_pos_user_info';
  private readonly legacyUserStorageKey = 'younes_pos_user_info';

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
      })
    );
  }

  /**
   * Confidential personal 6-digit PIN enrollment (Phase 04)
   * Calls POST /api/v1/auth/enroll-pin
   */
  enrollPin(pin: string, membershipId?: string): Observable<void> {
    const url = `${environment.apiBaseUrl}/auth/enroll-pin`;
    const resolvedMembershipId = membershipId || this.membershipId();
    const req: EnrollPersonalPinRequest = {
      membershipId: resolvedMembershipId || '',
      pin
    };
    return this.http.post<void>(url, req).pipe(
      tap(() => {
        this.requiresPinEnrollment.set(false);
        const info = this.getStoredUserInfo() || {};
        info.requiresPinEnrollment = false;
        this.saveStoredUserInfo(info);
      })
    );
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

    this.tokenStorage.setToken(token);
    this.tenantId.set(resolvedTenantId);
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
    } catch {
      // Fallback
    }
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
   */
  logout(): void {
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
