import { Injectable, NgZone, inject, OnDestroy, signal, effect } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { LockService } from './lock.service';
import { SessionRestorationService } from './session-restoration.service';
import { CairoDateService } from './cairo-date.service';
import { ToastService } from './toast.service';
import { SettingsService } from './settings.service';
import { environment } from '../../../environments/environment';

/**
 * Inactivity Auto Lock Watchdog Service
 * Continuously monitors physical human user interactions outside NgZone.
 * Automatically locks the terminal after a configurable inactivity duration (5-30m or custom 1-180m).
 * When locked or on /login, watchdog is stopped to prevent rapid timer loops and browser unresponsiveness.
 * Resets cleanly upon re-authentication.
 * Reference: Implementation-Plans/Frontend/06-AUTHENTICATION/AUTHENTICATION-MASTER-PLAN.md
 */
@Injectable({
  providedIn: 'root'
})
export class InactivityLockService implements OnDestroy {
  private readonly ngZone = inject(NgZone);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly lockService = inject(LockService);
  private readonly restoration = inject(SessionRestorationService);
  private readonly cairoDate = inject(CairoDateService);
  private readonly toastService = inject(ToastService);
  private readonly settingsService = inject(SettingsService);

  private readonly storageKey = 'finzone_pos_auto_lock_duration';
  private readonly legacyStorageKey = 'younes_pos_auto_lock_duration';

  readonly timeoutMinutes = signal<number>(this.getInitialDurationMinutes());
  private timeoutMs: number = this.timeoutMinutes() * 60 * 1000;
  private readonly throttleMs = 1000; // Throttle timestamp updates to 1 sec

  private lastActivityTimestamp: number = Date.now();
  private timerId: number | null = null;
  private isListening = false;
  private unlistenFns: Array<() => void> = [];

  constructor() {
    this.initWatchdog();
    this.syncWithBackend();

    effect(() => {
      const isAuth = this.authService.isAuthenticated();
      const isLocked = this.isTerminalLocked();
      if (isAuth && !isLocked) {
        this.resetWatchdog();
      } else if (!isAuth || isLocked) {
        this.stopWatchdog();
      }
    });
  }

  private getInitialDurationMinutes(): number {
    try {
      const stored = localStorage.getItem(this.storageKey) || localStorage.getItem(this.legacyStorageKey);
      if (stored) {
        const parsed = parseInt(stored, 10);
        if (!isNaN(parsed) && parsed >= 1 && parsed <= 180) {
          return parsed;
        }
      }
    } catch {
      // Memory fallback
    }
    return Math.round((environment.inactivityTimeoutMs || 600000) / 60000) || 10;
  }

  /**
   * Update configurable auto-lock duration in minutes.
   * Immediately updates active timer without requiring application restart.
   */
  updateDuration(minutes: number, persistLocally = true): void {
    if (minutes < 1 || minutes > 180) {
      return;
    }

    this.timeoutMinutes.set(minutes);
    this.timeoutMs = minutes * 60 * 1000;

    if (persistLocally) {
      try {
        localStorage.setItem(this.storageKey, minutes.toString());
      } catch {
        // Fallback
      }
    }

    if (this.authService.isAuthenticated() && !this.isTerminalLocked()) {
      this.rescheduleTimer();
    }
  }

  getDurationMinutes(): number {
    return this.timeoutMinutes();
  }

  syncWithBackend(): void {
    if (!this.authService.isAuthenticated()) {
      return;
    }

    this.settingsService.getAutoLockSetting().subscribe({
      next: (setting) => {
        if (setting?.autoLockTimeoutMinutes && setting.autoLockTimeoutMinutes !== this.timeoutMinutes()) {
          this.updateDuration(setting.autoLockTimeoutMinutes, true);
        }
      },
      error: () => {
        // Fallback silently to cached duration
      }
    });
  }

  private isTerminalLocked(): boolean {
    return typeof this.lockService?.isLocked === 'function' ? this.lockService.isLocked() : false;
  }

  /**
   * Initialize watchdog event listeners outside Angular Zone
   */
  initWatchdog(): void {
    if (this.isListening) {
      return;
    }

    this.lastActivityTimestamp = Date.now();
    this.isListening = true;

    this.ngZone.runOutsideAngular(() => {
      const activityEvents = [
        'mousemove',
        'mousedown',
        'keydown',
        'touchstart',
        'touchmove',
        'pointerdown',
        'scroll'
      ];

      const onActivity = () => this.recordActivity();

      activityEvents.forEach((eventName) => {
        window.addEventListener(eventName, onActivity, { passive: true });
        this.unlistenFns.push(() => window.removeEventListener(eventName, onActivity));
      });

      // Handle operating system sleep / tab visibility changes
      const onVisibilityChange = () => this.handleVisibilityChange();
      document.addEventListener('visibilitychange', onVisibilityChange);
      window.addEventListener('focus', onVisibilityChange);

      this.unlistenFns.push(() => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('focus', onVisibilityChange);
      });

      if (this.authService.isAuthenticated() && !this.isTerminalLocked()) {
        this.scheduleTimer(this.timeoutMs);
      }
    });
  }

  /**
   * Record genuine physical human user interaction (throttled to 1000ms).
   * Strictly ignores events when terminal is already locked or unauthenticated.
   */
  recordActivity(): void {
    if (!this.authService.isAuthenticated() || this.isTerminalLocked()) {
      return;
    }

    const now = Date.now();
    if (now - this.lastActivityTimestamp > this.throttleMs) {
      this.lastActivityTimestamp = now;
      this.rescheduleTimer();
    }
  }

  /**
   * Reset watchdog timer to 0 on successful authentication or terminal unlock
   */
  resetWatchdog(): void {
    this.lastActivityTimestamp = Date.now();
    this.stopWatchdog();
    if (this.authService.isAuthenticated() && !this.isTerminalLocked()) {
      this.scheduleTimer(this.timeoutMs);
    }
  }

  /**
   * Stop watchdog countdown timer while locked or unauthenticated
   */
  stopWatchdog(): void {
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  /**
   * Execute immediate terminal lock workflow
   */
  executeLock(reason: 'AutoLock' | 'Manual'): void {
    // Only lock if currently authenticated and not already locked
    if (!this.authService.isAuthenticated() || this.isTerminalLocked()) {
      this.stopWatchdog();
      return;
    }

    const currentUrl = this.router.url;
    const cairoTime = this.cairoDate.formatCurrentTime();

    // 1. Capture non-sensitive navigation state and active draft (never save /login)
    this.restoration.saveSnapshot(currentUrl);

    // 2. Set lock state and reason locally and update auth state
    this.lockService.lockTerminal(reason, cairoTime);
    this.authService.setLocked(true);

    // 3. Inform backend server to lock session asynchronously
    if (this.authService.sessionId()) {
      this.authService.lockTerminal(reason).subscribe({
        error: () => {}
      });
    }

    // 4. Stop watchdog timer while in locked state to prevent rapid timeout loops
    this.stopWatchdog();

    // 5. Navigate inside NgZone to /login
    this.ngZone.run(() => {
      this.toastService.showWarning(
        reason === 'AutoLock'
          ? `تم قفل نقطة البيع تلقائياً لعدم النشاط (${this.timeoutMinutes()} دقيقة)`
          : 'تم قفل نقطة البيع يدوياً'
      );
      this.router.navigate(['/login'], {
        queryParams: { locked: reason === 'AutoLock' ? 'auto' : 'manual' }
      });
    });
  }

  private handleVisibilityChange(): void {
    if (typeof document === 'undefined') {
      return;
    }

    // Only process when tab becomes visible, user is authenticated, and terminal is not locked
    if (document.visibilityState === 'visible' && this.authService.isAuthenticated() && !this.isTerminalLocked()) {
      const elapsed = Date.now() - this.lastActivityTimestamp;
      if (elapsed >= this.timeoutMs) {
        this.executeLock('AutoLock');
      } else {
        const remaining = this.timeoutMs - elapsed;
        if (remaining > 0) {
          this.scheduleTimer(remaining);
        } else {
          this.executeLock('AutoLock');
        }
      }
    }
  }

  private rescheduleTimer(): void {
    this.stopWatchdog();
    this.scheduleTimer(this.timeoutMs);
  }

  private scheduleTimer(delayMs: number): void {
    this.stopWatchdog();

    // Always run timer scheduling outside Angular zone to avoid Zone.js macrotask tracking
    this.ngZone.runOutsideAngular(() => {
      this.timerId = window.setTimeout(() => {
        this.ngZone.run(() => {
          this.executeLock('AutoLock');
        });
      }, Math.max(1000, delayMs));
    });
  }

  ngOnDestroy(): void {
    this.stopWatchdog();
    this.unlistenFns.forEach((unlisten) => unlisten());
    this.unlistenFns = [];
    this.isListening = false;
  }
}
