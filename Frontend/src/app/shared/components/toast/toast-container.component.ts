import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastService, ToastMessage } from '../../../core/services/toast.service';

/**
 * Toast Container Host
 * Floats in top-left (RTL) or top-right to render reactive toast notifications.
 * Implements theme-adaptive semantic cards with WCAG AA/AAA readable contrast
 * in both Dark Mode and Warm Cream Light Mode.
 */
@Component({
  selector: 'app-toast-container',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <div class="fixed top-4 left-1/2 -translate-x-1/2 sm:left-4 sm:translate-x-0 z-50 flex flex-col items-center sm:items-start gap-2.5 w-[calc(100%-2rem)] max-w-md sm:max-w-sm pointer-events-none select-none">
      @for (toast of toastService.toasts(); track toast.id) {
        <div
          [ngClass]="getToastClasses(toast.type)"
          class="pointer-events-auto w-full flex items-center justify-between p-3.5 rounded-xl border shadow-2xl backdrop-blur-md transition-all duration-300 animate-slide-in toast-card"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-2.5 h-2.5 rounded-full flex-shrink-0" [ngClass]="getDotClasses(toast.type)"></span>
            <p class="text-xs font-bold leading-relaxed truncate toast-message">{{ toast.message }}</p>
          </div>
          <button
            type="button"
            (click)="toastService.remove(toast.id)"
            class="toast-close-btn p-1 rounded-md transition-colors flex-shrink-0 cursor-pointer mr-2"
            aria-label="إغلاق الإشعار"
          >
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      }
    </div>
  `,
  styles: [`
    :host-context([data-theme="dark"]) {
      .toast-success {
        background-color: rgba(20, 83, 45, 0.95);
        border-color: #22C55E;
      }
      .toast-success .toast-message { color: #F4EFF8; }
      .toast-success .toast-close-btn { color: #4ADE80; }
      .toast-success .toast-close-btn:hover { color: #FFFFFF; background-color: rgba(34, 197, 94, 0.2); }

      .toast-warning {
        background-color: rgba(120, 53, 15, 0.95);
        border-color: #F59E0B;
      }
      .toast-warning .toast-message { color: #F4EFF8; }
      .toast-warning .toast-close-btn { color: #FCD34D; }
      .toast-warning .toast-close-btn:hover { color: #FFFFFF; background-color: rgba(245, 158, 11, 0.2); }

      .toast-error {
        background-color: rgba(127, 29, 29, 0.95);
        border-color: #EF4444;
      }
      .toast-error .toast-message { color: #F4EFF8; }
      .toast-error .toast-close-btn { color: #FCA5A5; }
      .toast-error .toast-close-btn:hover { color: #FFFFFF; background-color: rgba(239, 68, 68, 0.2); }

      .toast-info {
        background-color: rgba(30, 58, 138, 0.95);
        border-color: #3B82F6;
      }
      .toast-info .toast-message { color: #F4EFF8; }
      .toast-info .toast-close-btn { color: #93C5FD; }
      .toast-info .toast-close-btn:hover { color: #FFFFFF; background-color: rgba(59, 130, 246, 0.2); }
    }

    :host-context([data-theme="light"]) {
      .toast-success {
        background-color: #EAF7EE;
        border-color: #86EFAC;
        box-shadow: 0 4px 18px rgba(20, 83, 45, 0.14);
      }
      .toast-success .toast-message { color: #14532D; }
      .toast-success .toast-close-btn { color: #166534; }
      .toast-success .toast-close-btn:hover { color: #14532D; background-color: rgba(20, 83, 45, 0.1); }

      .toast-warning {
        background-color: #FFFBEB;
        border-color: #FCD34D;
        box-shadow: 0 4px 18px rgba(120, 53, 15, 0.14);
      }
      .toast-warning .toast-message { color: #78350F; }
      .toast-warning .toast-close-btn { color: #92400E; }
      .toast-warning .toast-close-btn:hover { color: #78350F; background-color: rgba(120, 53, 15, 0.1); }

      .toast-error {
        background-color: #FDF2F2;
        border-color: #FCA5A5;
        box-shadow: 0 4px 18px rgba(127, 29, 29, 0.14);
      }
      .toast-error .toast-message { color: #7F1D1D; }
      .toast-error .toast-close-btn { color: #991B1B; }
      .toast-error .toast-close-btn:hover { color: #7F1D1D; background-color: rgba(127, 29, 29, 0.1); }

      .toast-info {
        background-color: #EFF6FF;
        border-color: #93C5FD;
        box-shadow: 0 4px 18px rgba(30, 58, 138, 0.14);
      }
      .toast-info .toast-message { color: #1E3A8A; }
      .toast-info .toast-close-btn { color: #1E40AF; }
      .toast-info .toast-close-btn:hover { color: #1E3A8A; background-color: rgba(30, 58, 138, 0.1); }
    }
  `]
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);

  getToastClasses(type: ToastMessage['type']): string {
    return `toast-${type}`;
  }

  getDotClasses(type: ToastMessage['type']): string {
    switch (type) {
      case 'success':
        return 'bg-[#22C55E]';
      case 'warning':
        return 'bg-[#F59E0B]';
      case 'error':
        return 'bg-[#EF4444]';
      case 'info':
      default:
        return 'bg-[#3B82F6]';
    }
  }
}
