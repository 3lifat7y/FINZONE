/**
 * Unified Notification & Dialog Domain Models
 * Defines standard contracts for application-wide notifications,
 * confirmation dialogs, and input prompts across FINZONE POS.
 */

export type NotificationType = 'success' | 'error' | 'warning' | 'info';

export interface NotificationMessage {
  id: string;
  type: NotificationType;
  message: string;
  description?: string;
  durationMs?: number; // 0 = persistent until manually dismissed
  createdAt: number;
}

export type DialogVariant = 'danger' | 'warning' | 'info' | 'primary';

export interface ConfirmationOptions {
  title: string;
  message: string;
  description?: string;
  warning?: string;
  confirmText?: string;
  cancelText?: string;
  variant?: DialogVariant;
  icon?: 'trash' | 'warning' | 'info' | 'question' | 'check';
  closeOnBackdrop?: boolean;
}

export interface InputDialogOptions {
  title: string;
  message?: string;
  placeholder?: string;
  initialValue?: string;
  inputType?: 'text' | 'number' | 'password' | 'email';
  confirmText?: string;
  cancelText?: string;
  required?: boolean;
  maxLength?: number;
  minLength?: number;
  pattern?: string;
  validationErrorMessage?: string;
  variant?: DialogVariant;
  closeOnBackdrop?: boolean;
}
