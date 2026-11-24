import { Injectable, signal, inject } from '@angular/core';
import { TenantStateService } from './tenant-state.service';

export interface SessionSnapshot {
  previousRoute: string;
  queryParams?: Record<string, string>;
  activeSalesDraftId?: number | null;
  savedAtUtc: string;
  tenantId?: string | null;
}

export interface TemporaryCartPayload {
  draftId?: number | null;
  cart: any[];
  customer?: any;
  savedAtUtc?: string;
  tenantId?: string | null;
}

/**
 * Session Restoration Service
 * Captures non-sensitive navigation state, query filters, working Sales Draft ID,
 * and unsaved POS cashier cart state across page reloads (F5, browser reload, mobile pull-to-refresh).
 * Enforces strict multi-tenant isolation by scoping cache keys to active TenantId.
 * Mirrors storage across sessionStorage and localStorage so state survives browser refreshes and PWA restarts.
 * Reference: Implementation-Plans/Frontend/06-AUTHENTICATION/AUTHENTICATION-MASTER-PLAN.md
 */
@Injectable({
  providedIn: 'root'
})
export class SessionRestorationService {
  private readonly tenantState = inject(TenantStateService, { optional: true });

  private readonly snapshotStorageKey = 'finzone_pos_session_snapshot';
  private readonly legacySnapshotStorageKey = 'younes_pos_session_snapshot';
  private readonly cartRecoveryStorageKey = 'pos_cart_temp_recovery';

  readonly activeDraftId = signal<number | null>(this.getInitialDraftId());

  private getActiveTenantId(explicitTenantId?: string | null): string | null {
    if (explicitTenantId) return explicitTenantId.trim();
    const fromSignal = this.tenantState?.currentTenantId();
    if (fromSignal) return fromSignal.trim();
    if (typeof window !== 'undefined') {
      try {
        const rawUser = sessionStorage.getItem('finzone_pos_user_info') || localStorage.getItem('finzone_pos_user_info');
        if (rawUser) {
          const parsed = JSON.parse(rawUser);
          if (parsed?.tenantId) return String(parsed.tenantId).trim();
        }
      } catch {
        // Fallback
      }
    }
    return null;
  }

  private getSnapshotKey(tenantId?: string | null): string {
    const tid = this.getActiveTenantId(tenantId);
    return tid ? `${this.snapshotStorageKey}_${tid}` : this.snapshotStorageKey;
  }

  private getCartRecoveryKey(tenantId?: string | null): string {
    const tid = this.getActiveTenantId(tenantId);
    return tid ? `${this.cartRecoveryStorageKey}_${tid}` : this.cartRecoveryStorageKey;
  }

  saveSnapshot(route: string, queryParams?: Record<string, string>, activeDraftId?: number | null, tenantId?: string | null): void {
    if (!route || route === '/login' || route.startsWith('/login')) {
      return;
    }

    const resolvedTenantId = this.getActiveTenantId(tenantId);
    const snapshot: SessionSnapshot = {
      previousRoute: route,
      queryParams: queryParams || {},
      activeSalesDraftId: activeDraftId ?? this.activeDraftId(),
      savedAtUtc: new Date().toISOString(),
      tenantId: resolvedTenantId
    };

    if (activeDraftId !== undefined) {
      this.activeDraftId.set(activeDraftId);
    }

    try {
      const serialized = JSON.stringify(snapshot);
      const key = this.getSnapshotKey(resolvedTenantId);
      sessionStorage.setItem(key, serialized);
      localStorage.setItem(key, serialized);
    } catch {
      // Memory fallback
    }
  }

  getSnapshot(tenantId?: string | null): SessionSnapshot | null {
    try {
      const key = this.getSnapshotKey(tenantId);
      const data = sessionStorage.getItem(key)
        || localStorage.getItem(key)
        || sessionStorage.getItem(this.snapshotStorageKey)
        || localStorage.getItem(this.snapshotStorageKey)
        || sessionStorage.getItem(this.legacySnapshotStorageKey)
        || localStorage.getItem(this.legacySnapshotStorageKey);
      if (!data) return null;
      const parsed: SessionSnapshot = JSON.parse(data);
      if (parsed.previousRoute && parsed.previousRoute.startsWith('/login')) {
        this.clearSnapshot(tenantId);
        return null;
      }

      // Cross-tenant verification: if tenantId is resolved, ensure snapshot belongs to it
      const currentTid = this.getActiveTenantId(tenantId);
      if (currentTid && parsed.tenantId && parsed.tenantId.toLowerCase() !== currentTid.toLowerCase()) {
        return null;
      }

      return parsed;
    } catch {
      return null;
    }
  }

  clearSnapshot(tenantId?: string | null): void {
    this.activeDraftId.set(null);
    try {
      const key = this.getSnapshotKey(tenantId);
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
      sessionStorage.removeItem(this.snapshotStorageKey);
      localStorage.removeItem(this.snapshotStorageKey);
      sessionStorage.removeItem(this.legacySnapshotStorageKey);
      localStorage.removeItem(this.legacySnapshotStorageKey);
    } catch {
      // Fallback
    }
  }

  clearActiveDraft(tenantId?: string | null): void {
    this.activeDraftId.set(null);
    this.clearSnapshot(tenantId);
  }

  saveTemporaryCart(cartPayload: TemporaryCartPayload, tenantId?: string | null): void {
    try {
      const resolvedTenantId = this.getActiveTenantId(tenantId);
      const payloadWithTimestamp: TemporaryCartPayload = {
        ...cartPayload,
        savedAtUtc: new Date().toISOString(),
        tenantId: resolvedTenantId
      };
      const serialized = JSON.stringify(payloadWithTimestamp);
      const key = this.getCartRecoveryKey(resolvedTenantId);
      sessionStorage.setItem(key, serialized);
      localStorage.setItem(key, serialized);
    } catch {
      // Fallback
    }
  }

  getTemporaryCart(tenantId?: string | null): TemporaryCartPayload | null {
    try {
      const key = this.getCartRecoveryKey(tenantId);
      const currentTid = this.getActiveTenantId(tenantId);

      // Check tenant-scoped key first
      const data = sessionStorage.getItem(key) || localStorage.getItem(key);
      if (data) {
        const parsed: TemporaryCartPayload = JSON.parse(data);
        if (currentTid && parsed.tenantId && parsed.tenantId.toLowerCase() !== currentTid.toLowerCase()) {
          return null;
        }
        return parsed;
      }

      // Check legacy unscoped key only if no tenant context exists
      if (!currentTid) {
        const fallback = sessionStorage.getItem(this.cartRecoveryStorageKey) || localStorage.getItem(this.cartRecoveryStorageKey);
        if (!fallback) return null;
        return JSON.parse(fallback);
      }

      return null;
    } catch {
      return null;
    }
  }

  clearTemporaryCart(tenantId?: string | null): void {
    try {
      const key = this.getCartRecoveryKey(tenantId);
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
      sessionStorage.removeItem(this.cartRecoveryStorageKey);
      localStorage.removeItem(this.cartRecoveryStorageKey);
    } catch {
      // Fallback
    }
  }

  clearAllTenantCaches(): void {
    if (typeof window === 'undefined') return;
    try {
      const cleanStorage = (storage: Storage) => {
        const keysToRemove: string[] = [];
        for (let i = 0; i < storage.length; i++) {
          const k = storage.key(i);
          if (k && (k.startsWith('pos_cart_temp_recovery') ||
                    k.startsWith('finzone_pos_session_snapshot') ||
                    k.startsWith('younes_pos_session_snapshot'))) {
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
  }

  private getInitialDraftId(): number | null {
    const snap = this.getSnapshot();
    return snap?.activeSalesDraftId ?? null;
  }
}
