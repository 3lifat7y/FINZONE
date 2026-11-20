import { Injectable, inject } from '@angular/core';
import { NotificationService } from './notification.service';
import { NotificationMessage, NotificationType } from '../models/notification.models';

export type ToastMessage = NotificationMessage;

/**
 * Toast Notification Bus Service (Backward-Compatibility Layer)
 * Proxies calls to the unified NotificationService across all existing POS modules.
 */
@Injectable({
  providedIn: 'root'
})
export class ToastService {
  private readonly notificationService = inject(NotificationService);

  readonly toasts = this.notificationService.notifications;

  show(type: NotificationType, message: string, durationMs?: number): void {
    this.notificationService.show(type, message, durationMs);
  }

  showSuccess(message: string, durationMs?: number): void {
    this.notificationService.success(message, durationMs);
  }

  showError(message: string, durationMs?: number): void {
    this.notificationService.error(message, durationMs);
  }

  showWarning(message: string, durationMs?: number): void {
    this.notificationService.warning(message, durationMs);
  }

  showInfo(message: string, durationMs?: number): void {
    this.notificationService.info(message, durationMs);
  }

  // Aliases for developer convenience
  success(message: string, durationMs?: number): void {
    this.showSuccess(message, durationMs);
  }

  error(message: string, durationMs?: number): void {
    this.showError(message, durationMs);
  }

  warning(message: string, durationMs?: number): void {
    this.showWarning(message, durationMs);
  }

  info(message: string, durationMs?: number): void {
    this.showInfo(message, durationMs);
  }

  remove(id: string): void {
    this.notificationService.dismiss(id);
  }
}
