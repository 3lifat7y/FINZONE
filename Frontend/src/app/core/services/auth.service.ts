import { Injectable, signal, computed, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TokenStorageService } from './token-storage.service';
import { LoginRequest, LoginResponseDto, UserProfileDto, UpdatePersonalProfileRequest } from '../models/auth.models';

/**
 * Core Authentication Service
 * Governs multi-user Phone & Password login, section permissions, and Admin session claims.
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

  private readonly userStorageKey = 'younes_pos_user_info';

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
   * Computed boolean indicating if user holds Admin supreme authority
   */
  readonly isAdmin = computed(() => this.userRole() === 'Admin');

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
  }

  /**
   * Explicit manual user logout
   */
  logout(): void {
    this.clearSession();
    this.router.navigate(['/login']);
  }

  private saveAuthSession(response: LoginResponseDto): void {
    this.tokenStorage.setToken(response.token);

    const role = response.role || 'Admin';
    const name = response.fullName || response.username || 'System';
    const phone = response.phoneNumber || '';
    const sections = response.assignedSections || (role === 'Admin' ? ['Sales', 'Products', 'Inventory', 'Purchases', 'Categories', 'Customers', 'Settings', 'Dashboard'] : []);

    this.userId.set(response.userId || 1);
    this.userRole.set(role);
    this.username.set(response.username || name);
    this.fullName.set(name);
    this.phoneNumber.set(phone);
    this.assignedSections.set(sections);
    this.expiresAtUtc.set(response.expiresAtUtc);

    const userInfo = {
      userId: response.userId || 1,
      role: role,
      username: response.username || name,
      fullName: name,
      phoneNumber: phone,
      assignedSections: sections,
      expiresAtUtc: response.expiresAtUtc
    };

    try {
      const serialized = JSON.stringify(userInfo);
      sessionStorage.setItem(this.userStorageKey, serialized);
      localStorage.setItem(this.userStorageKey, serialized);
    } catch {
      // Memory fallback
    }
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
    return info?.assignedSections ?? (this.getStoredRole() === 'Admin' ? ['Sales', 'Products', 'Inventory', 'Purchases', 'Categories', 'Customers', 'Settings', 'Dashboard'] : []);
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
  } | null {
    try {
      const data = sessionStorage.getItem(this.userStorageKey) || localStorage.getItem(this.userStorageKey);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  }
}
