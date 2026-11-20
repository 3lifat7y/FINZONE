import { Injectable, signal } from '@angular/core';
import { InputDialogOptions } from '../models/notification.models';

export interface InputDialogInternalState {
  id: string;
  title: string;
  message?: string;
  placeholder?: string;
  initialValue?: string;
  inputType: 'text' | 'number' | 'password' | 'email';
  confirmText: string;
  cancelText: string;
  required: boolean;
  maxLength?: number;
  minLength?: number;
  pattern?: string;
  validationErrorMessage?: string;
  variant: 'danger' | 'warning' | 'info' | 'primary';
  closeOnBackdrop: boolean;
  resolve: (value: string | null) => void;
}

/**
 * Unified Input Dialog Service
 * Replaces browser-native prompt() with an accessible, reactive input dialog.
 * Returns Promise<string | null> resolving with the entered string or null if dismissed.
 */
@Injectable({
  providedIn: 'root'
})
export class DialogService {
  private readonly _activePrompt = signal<InputDialogInternalState | null>(null);
  readonly activePrompt = this._activePrompt.asReadonly();

  /**
   * Request text or numeric input from the user via the custom prompt modal.
   *
   * @param options Input dialog configuration or simple title string
   * @returns Promise resolving to entered text, or null if cancelled
   */
  prompt(options: InputDialogOptions | string): Promise<string | null> {
    this.cancel();

    const config: InputDialogOptions = typeof options === 'string'
      ? { title: options }
      : options;

    return new Promise<string | null>((resolve) => {
      const state: InputDialogInternalState = {
        id: `prompt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        title: config.title || 'إدخال بيانات',
        message: config.message,
        placeholder: config.placeholder || '',
        initialValue: config.initialValue || '',
        inputType: config.inputType || 'text',
        confirmText: config.confirmText || 'تأكيد',
        cancelText: config.cancelText || 'إلغاء',
        required: config.required !== false,
        maxLength: config.maxLength,
        minLength: config.minLength,
        pattern: config.pattern,
        validationErrorMessage: config.validationErrorMessage,
        variant: config.variant || 'primary',
        closeOnBackdrop: config.closeOnBackdrop !== false,
        resolve
      };

      this._activePrompt.set(state);
    });
  }

  submit(value: string): void {
    const current = this._activePrompt();
    if (current) {
      this._activePrompt.set(null);
      current.resolve(value);
    }
  }

  cancel(): void {
    const current = this._activePrompt();
    if (current) {
      this._activePrompt.set(null);
      current.resolve(null);
    }
  }
}
