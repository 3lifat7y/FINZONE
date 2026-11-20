import { Injectable, signal } from '@angular/core';
import { NotificationMessage, NotificationType } from '../models/notification.models';

/**
 * Standard Default Display Durations (in milliseconds)
 * In accordance with application UX requirements:
 * - Success: 3 seconds
 * - Info: 3 seconds
 * - Warning: 5 seconds
 * - Error: 6 seconds
 */
export const NOTIFICATION_DEFAULT_DURATIONS: Record<NotificationType, number> = {
  success: 3000,
  info: 3000,
  warning: 5000,
  error: 6000
};

/**
 * Unified Application-Wide Notification Service
 * Replaces browser-native alert() and inconsistent notifications across all POS modules.
 * Features reactive signal state, duplicate flood prevention, configurable durations,
 * and RTL Arabic & Dark/Light mode compatibility.
 */
@Injectable({
  providedIn: 'root'
})
export class NotificationService {
  private readonly _notifications = signal<NotificationMessage[]>([]);
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  /** Active notifications list signal */
  readonly notifications = this._notifications.asReadonly();

  /** Backwards-compatible alias for existing toast-aware consumers */
  get toasts() {
    return this.notifications;
  }

  /**
   * Display a notification with duplicate prevention and automatic scheduling.
   *
   * @param type Notification category ('success' | 'error' | 'warning' | 'info')
   * @param message Primary concise text
   * @param descriptionOrDuration Optional secondary description string OR custom duration in ms
   * @param customDurationMs Explicit duration in ms (0 = persistent until manually dismissed)
   */
  show(
    type: NotificationType,
    message: string,
    descriptionOrDuration?: string | number,
    customDurationMs?: number
  ): string {
    let description: string | undefined;
    let durationMs = NOTIFICATION_DEFAULT_DURATIONS[type];

    if (typeof descriptionOrDuration === 'number') {
      durationMs = descriptionOrDuration;
    } else if (typeof descriptionOrDuration === 'string') {
      description = descriptionOrDuration;
      if (typeof customDurationMs === 'number') {
        durationMs = customDurationMs;
      }
    } else if (typeof customDurationMs === 'number') {
      durationMs = customDurationMs;
    }

    const trimmedMsg = message ? message.trim() : '';

    // Duplicate Prevention: Check if identical type & message already exists
    const current = this._notifications();
    const existing = current.find(n => n.type === type && n.message === trimmedMsg);

    if (existing) {
      // Clear existing auto-dismiss timer and restart fresh
      this.clearTimer(existing.id);
      if (durationMs > 0) {
        this.scheduleDismiss(existing.id, durationMs);
      }
      return existing.id;
    }

    const id = `notif_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const newNotification: NotificationMessage = {
      id,
      type,
      message: trimmedMsg,
      description,
      durationMs,
      createdAt: Date.now()
    };

    // Stacking: newer notifications are appended
    this._notifications.update(list => [...list, newNotification]);

    if (durationMs > 0) {
      this.scheduleDismiss(id, durationMs);
    }

    return id;
  }

  success(message: string, descriptionOrDuration?: string | number, durationMs?: number): string {
    return this.show('success', message, descriptionOrDuration, durationMs);
  }

  error(message: string, descriptionOrDuration?: string | number, durationMs?: number): string {
    return this.show('error', message, descriptionOrDuration, durationMs);
  }

  warning(message: string, descriptionOrDuration?: string | number, durationMs?: number): string {
    return this.show('warning', message, descriptionOrDuration, durationMs);
  }

  info(message: string, descriptionOrDuration?: string | number, durationMs?: number): string {
    return this.show('info', message, descriptionOrDuration, durationMs);
  }

  // Developer convenience aliases for ToastService parity
  showSuccess(message: string, durationMs?: number): string {
    return this.success(message, durationMs);
  }

  showError(message: string, durationMs?: number): string {
    return this.error(message, durationMs);
  }

  showWarning(message: string, durationMs?: number): string {
    return this.warning(message, durationMs);
  }

  showInfo(message: string, durationMs?: number): string {
    return this.info(message, durationMs);
  }

  /**
   * Manually dismiss a specific notification by ID
   */
  dismiss(id: string): void {
    this.clearTimer(id);
    this._notifications.update(list => list.filter(n => n.id !== id));
  }

  /**
   * Alias for dismiss(id) to maintain backward compatibility with ToastService.remove
   */
  remove(id: string): void {
    this.dismiss(id);
  }

  /**
   * Dismiss all currently active notifications
   */
  dismissAll(): void {
    for (const id of this.timers.keys()) {
      this.clearTimer(id);
    }
    this._notifications.set([]);
  }

  private scheduleDismiss(id: string, durationMs: number): void {
    const timer = setTimeout(() => {
      this.dismiss(id);
    }, durationMs);
    this.timers.set(id, timer);
  }

  private clearTimer(id: string): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
  }
}
