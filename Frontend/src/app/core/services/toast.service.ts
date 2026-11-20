import { Injectable, signal } from '@angular/core';

export interface ToastMessage {
  id: string;
  type: 'success' | 'warning' | 'error' | 'info';
  message: string;
  durationMs?: number;
}

/**
 * Toast Notification Bus Service
 * Provides reactive Signal-driven non-intrusive alert toasts across the POS.
 */
@Injectable({
  providedIn: 'root'
})
export class ToastService {
  readonly toasts = signal<ToastMessage[]>([]);

  show(type: 'success' | 'warning' | 'error' | 'info', message: string, durationMs: number = 4000): void {
    const id = Math.random().toString(36).substring(2, 9);
    const newToast: ToastMessage = { id, type, message, durationMs };

    this.toasts.update(current => [...current, newToast]);

    if (durationMs > 0) {
      setTimeout(() => {
        this.remove(id);
      }, durationMs);
    }
  }

  showSuccess(message: string, durationMs?: number): void {
    this.show('success', message, durationMs);
  }

  showError(message: string, durationMs?: number): void {
    this.show('error', message, durationMs);
  }

  showWarning(message: string, durationMs?: number): void {
    this.show('warning', message, durationMs);
  }

  showInfo(message: string, durationMs?: number): void {
    this.show('info', message, durationMs);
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
    this.toasts.update(current => current.filter(t => t.id !== id));
  }
}
