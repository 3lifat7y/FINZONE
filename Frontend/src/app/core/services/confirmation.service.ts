import { Injectable, signal } from '@angular/core';
import { ConfirmationOptions } from '../models/notification.models';

export interface ConfirmationDialogInternalState {
  id: string;
  title: string;
  message: string;
  description?: string;
  warning?: string;
  confirmText: string;
  cancelText: string;
  variant: 'danger' | 'warning' | 'info' | 'primary';
  icon?: 'trash' | 'warning' | 'info' | 'question' | 'check';
  closeOnBackdrop: boolean;
  resolve: (value: boolean) => void;
}

/**
 * Unified Confirmation Dialog Service
 * Replaces browser-native confirm() with an accessible, luxury modal dialog.
 * Returns a clean Promise<boolean> that seamlessly awaits user action.
 */
@Injectable({
  providedIn: 'root'
})
export class ConfirmationService {
  private readonly _activeDialog = signal<ConfirmationDialogInternalState | null>(null);
  readonly activeDialog = this._activeDialog.asReadonly();

  /**
   * Request confirmation from the user via the custom modal dialog.
   *
   * @param options Confirmation configuration or simple message string
   * @returns Promise resolving to true if confirmed, false if cancelled
   */
  confirm(options: ConfirmationOptions | string): Promise<boolean> {
    // If another confirmation is already active, safely cancel it first
    this.reject();

    const config: ConfirmationOptions = typeof options === 'string'
      ? { title: 'تأكيد العملية', message: options }
      : options;

    return new Promise<boolean>((resolve) => {
      const state: ConfirmationDialogInternalState = {
        id: `confirm_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        title: config.title || 'تأكيد العملية',
        message: config.message,
        description: config.description,
        warning: config.warning,
        confirmText: config.confirmText || 'تأكيد',
        cancelText: config.cancelText || 'إلغاء',
        variant: config.variant || 'danger',
        icon: config.icon,
        closeOnBackdrop: config.closeOnBackdrop !== false,
        resolve
      };

      this._activeDialog.set(state);
    });
  }

  /**
   * User approved the dialog
   */
  accept(): void {
    const current = this._activeDialog();
    if (current) {
      this._activeDialog.set(null);
      current.resolve(true);
    }
  }

  /**
   * User cancelled or closed the dialog
   */
  reject(): void {
    const current = this._activeDialog();
    if (current) {
      this._activeDialog.set(null);
      current.resolve(false);
    }
  }
}
