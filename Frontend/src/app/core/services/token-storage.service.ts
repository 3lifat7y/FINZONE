import { Injectable, signal } from '@angular/core';

/**
 * Isolated Token Storage Service for Phase 01.
 * Provides the token retrieval and persistence contract required by auth.interceptor
 * and auth.guard, without implementing the complete login UI or business workflows.
 * Prepares the foundation for Phase 03 (Authentication & System PIN).
 * Uses dual-layer persistence (sessionStorage + localStorage) to survive mobile browser
 * process drops, PWA standalone reloads, and refresh gestures.
 */
@Injectable({
  providedIn: 'root'
})
export class TokenStorageService {
  private readonly storageKey = 'finzone_pos_jwt_token';
  private readonly legacyStorageKey = 'younes_pos_jwt_token';

  /**
   * Reactive signal holding the currently active JWT token in memory
   */
  readonly token = signal<string | null>(this.getInitialToken());

  /**
   * Retrieve the current token string synchronously
   */
  getToken(): string | null {
    return this.token();
  }

  /**
   * Persist a newly acquired JWT token in both sessionStorage and localStorage
   */
  setToken(token: string): void {
    try {
      sessionStorage.setItem(this.storageKey, token);
      localStorage.setItem(this.storageKey, token);
    } catch {
      // In restricted environments, in-memory signal still holds the token
    }
    this.token.set(token);
  }

  /**
   * Purge the token upon logout, auto-lock, or 401 session expiration
   */
  clearToken(): void {
    try {
      sessionStorage.removeItem(this.storageKey);
      localStorage.removeItem(this.storageKey);
      sessionStorage.removeItem(this.legacyStorageKey);
      localStorage.removeItem(this.legacyStorageKey);
      sessionStorage.removeItem('pos_token');
      localStorage.removeItem('pos_token');
    } catch {
      // Fallback
    }
    this.token.set(null);
  }

  /**
   * Check whether a non-empty token is currently present
   */
  hasToken(): boolean {
    const current = this.token();
    return !!current && current.trim().length > 0;
  }

  private getInitialToken(): string | null {
    try {
      return sessionStorage.getItem(this.storageKey)
        || localStorage.getItem(this.storageKey)
        || sessionStorage.getItem(this.legacyStorageKey)
        || localStorage.getItem(this.legacyStorageKey)
        || sessionStorage.getItem('pos_token')
        || localStorage.getItem('pos_token');
    } catch {
      return null;
    }
  }
}
