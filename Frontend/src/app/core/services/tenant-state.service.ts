import { Injectable, signal, computed } from '@angular/core';

/**
/// Tenant State Service for Phase 02 Multi-Tenancy Core Foundation.
/// Holds client-side in-memory tenant state as reactive signals.
/// Does NOT treat local storage as an authoritative tenant source (server JWT is authoritative).
*/
@Injectable({
  providedIn: 'root'
})
export class TenantStateService {
  /**
   * Reactive signal holding current active tenant GUID (if resolved)
   */
  readonly currentTenantId = signal<string | null>(null);

  /**
   * Reactive signal holding current active tenant slug / name
   */
  readonly currentTenantSlug = signal<string | null>(null);

  /**
   * Computed boolean indicating if a tenant is currently resolved
   */
  readonly isResolved = computed(() => !!this.currentTenantId());

  /**
   * Set active tenant context (e.g. from authenticated profile or login response)
   */
  setTenant(tenantId: string, slug?: string): void {
    if (!tenantId || tenantId.trim() === '') {
      this.clearTenant();
      return;
    }
    this.currentTenantId.set(tenantId.trim());
    if (slug) {
      this.currentTenantSlug.set(slug.trim());
    }
  }

  /**
   * Clear active tenant context upon logout or session reset
   */
  clearTenant(): void {
    this.currentTenantId.set(null);
    this.currentTenantSlug.set(null);
  }
}
