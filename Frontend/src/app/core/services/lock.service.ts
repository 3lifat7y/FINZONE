import { Injectable, signal } from '@angular/core';

export type LockReason = 'AutoLock' | 'Manual';

/**
 * Terminal Lock State Service
 * Tracks whether the POS terminal is currently locked (due to 10-minute inactivity
 * or manual Ctrl + L / button lock) and records the lock trigger reason and timestamp.
 * Reference: Implementation-Plans/Frontend/06-AUTHENTICATION/AUTHENTICATION-MASTER-PLAN.md
 */
@Injectable({
  providedIn: 'root'
})
export class LockService {
  private readonly lockStorageKey = 'finzone_pos_lock_state';
  private readonly legacyLockStorageKey = 'younes_pos_lock_state';

  readonly isLocked = signal<boolean>(this.getInitialLockStatus());
  readonly lockReason = signal<LockReason | null>(this.getInitialLockReason());
  readonly lockedAtCairo = signal<string | null>(this.getInitialLockedTime());

  lockTerminal(reason: LockReason, cairoTimeFormatted?: string): void {
    const time = cairoTimeFormatted || new Date().toLocaleTimeString('ar-EG');
    this.isLocked.set(true);
    this.lockReason.set(reason);
    this.lockedAtCairo.set(time);

    try {
      const payload = JSON.stringify({ isLocked: true, reason, time });
      sessionStorage.setItem(this.lockStorageKey, payload);
      localStorage.setItem(this.lockStorageKey, payload);
    } catch {
      // Memory fallback
    }
  }

  unlockTerminal(): void {
    this.isLocked.set(false);
    this.lockReason.set(null);
    this.lockedAtCairo.set(null);

    try {
      sessionStorage.removeItem(this.lockStorageKey);
      sessionStorage.removeItem(this.legacyLockStorageKey);
      localStorage.removeItem(this.lockStorageKey);
      localStorage.removeItem(this.legacyLockStorageKey);
    } catch {
      // Memory fallback
    }
  }

  private getInitialLockStatus(): boolean {
    const state = this.getStoredState();
    return state ? !!state.isLocked : false;
  }

  private getInitialLockReason(): LockReason | null {
    const state = this.getStoredState();
    if (state?.reason) {
      return state.reason;
    }
    return this.getInitialLockStatus() ? 'Manual' : null;
  }

  private getInitialLockedTime(): string | null {
    const state = this.getStoredState();
    return state?.time ?? null;
  }

  private getStoredState(): { isLocked?: boolean; reason?: LockReason; time?: string } | null {
    try {
      const data = sessionStorage.getItem(this.lockStorageKey)
        || localStorage.getItem(this.lockStorageKey)
        || sessionStorage.getItem(this.legacyLockStorageKey)
        || localStorage.getItem(this.legacyLockStorageKey);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  }
}
