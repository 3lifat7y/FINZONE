import { Injectable, signal } from '@angular/core';

export interface SessionSnapshot {
  previousRoute: string;
  queryParams?: Record<string, string>;
  activeSalesDraftId?: number | null;
  savedAtUtc: string;
}

export interface TemporaryCartPayload {
  draftId?: number | null;
  cart: any[];
  customer?: any;
  savedAtUtc?: string;
}

/**
 * Session Restoration Service
 * Captures non-sensitive navigation state, query filters, working Sales Draft ID,
 * and unsaved POS cashier cart state across page reloads (F5, browser reload, mobile pull-to-refresh).
 * Mirrors storage across sessionStorage and localStorage so state survives browser refreshes and PWA restarts.
 * Reference: Implementation-Plans/Frontend/06-AUTHENTICATION/AUTHENTICATION-MASTER-PLAN.md
 */
@Injectable({
  providedIn: 'root'
})
export class SessionRestorationService {
  private readonly snapshotStorageKey = 'finzone_pos_session_snapshot';
  private readonly legacySnapshotStorageKey = 'younes_pos_session_snapshot';
  private readonly cartRecoveryStorageKey = 'pos_cart_temp_recovery';

  readonly activeDraftId = signal<number | null>(this.getInitialDraftId());

  saveSnapshot(route: string, queryParams?: Record<string, string>, activeDraftId?: number | null): void {
    if (!route || route === '/login' || route.startsWith('/login')) {
      return;
    }

    const snapshot: SessionSnapshot = {
      previousRoute: route,
      queryParams: queryParams || {},
      activeSalesDraftId: activeDraftId ?? this.activeDraftId(),
      savedAtUtc: new Date().toISOString()
    };

    if (activeDraftId !== undefined) {
      this.activeDraftId.set(activeDraftId);
    }

    try {
      const serialized = JSON.stringify(snapshot);
      sessionStorage.setItem(this.snapshotStorageKey, serialized);
      localStorage.setItem(this.snapshotStorageKey, serialized);
    } catch {
      // Memory fallback
    }
  }

  getSnapshot(): SessionSnapshot | null {
    try {
      const data = sessionStorage.getItem(this.snapshotStorageKey)
        || localStorage.getItem(this.snapshotStorageKey)
        || sessionStorage.getItem(this.legacySnapshotStorageKey)
        || localStorage.getItem(this.legacySnapshotStorageKey);
      if (!data) return null;
      const parsed: SessionSnapshot = JSON.parse(data);
      if (parsed.previousRoute && parsed.previousRoute.startsWith('/login')) {
        this.clearSnapshot();
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  clearSnapshot(): void {
    this.activeDraftId.set(null);
    try {
      sessionStorage.removeItem(this.snapshotStorageKey);
      localStorage.removeItem(this.snapshotStorageKey);
      sessionStorage.removeItem(this.legacySnapshotStorageKey);
      localStorage.removeItem(this.legacySnapshotStorageKey);
    } catch {
      // Fallback
    }
  }

  clearActiveDraft(): void {
    this.activeDraftId.set(null);
    this.clearSnapshot();
  }

  saveTemporaryCart(cartPayload: TemporaryCartPayload): void {
    try {
      const payloadWithTimestamp = {
        ...cartPayload,
        savedAtUtc: new Date().toISOString()
      };
      const serialized = JSON.stringify(payloadWithTimestamp);
      sessionStorage.setItem(this.cartRecoveryStorageKey, serialized);
      localStorage.setItem(this.cartRecoveryStorageKey, serialized);
    } catch {
      // Fallback
    }
  }

  getTemporaryCart(): TemporaryCartPayload | null {
    try {
      const data = sessionStorage.getItem(this.cartRecoveryStorageKey) || localStorage.getItem(this.cartRecoveryStorageKey);
      if (!data) return null;
      return JSON.parse(data);
    } catch {
      return null;
    }
  }

  clearTemporaryCart(): void {
    try {
      sessionStorage.removeItem(this.cartRecoveryStorageKey);
      localStorage.removeItem(this.cartRecoveryStorageKey);
    } catch {
      // Fallback
    }
  }

  private getInitialDraftId(): number | null {
    const snap = this.getSnapshot();
    return snap?.activeSalesDraftId ?? null;
  }
}
