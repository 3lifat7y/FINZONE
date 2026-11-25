import { Component, inject, ChangeDetectionStrategy, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NotificationService } from '../../../core/services/notification.service';
import { NotificationMessage, NotificationType } from '../../../core/models/notification.models';

/**
 * Unified Notification Container Component
 * Renders non-intrusive, luxury toast notifications with full Dark Mode and
 * Warm Cream Light Mode support, WCAG AA/AAA contrast, and accessible close targets.
 */
@Component({
  selector: 'app-notification-container',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <div
      class="fixed bottom-4 left-1/2 -translate-x-1/2 sm:left-4 sm:translate-x-0 z-[100] flex flex-col-reverse items-center sm:items-start gap-2.5 w-[calc(100%-2rem)] max-w-md sm:max-w-sm pointer-events-none select-none"
      dir="rtl"
      role="region"
      aria-label="إشعارات النظام"
    >
      @for (item of notificationService.notifications(); track item.id) {
        <div
          [ngClass]="getCardClasses(item.type)"
          class="pointer-events-auto w-full flex items-start justify-between p-3.5 rounded-xl border shadow-2xl backdrop-blur-md transition-all duration-300 notif-card"
          [attr.role]="item.type === 'error' ? 'alert' : 'status'"
          aria-live="polite"
        >
          <div class="flex items-start gap-3 min-w-0 flex-1">
            <!-- Icon -->
            <div class="flex-shrink-0 mt-0.5">
              @switch (item.type) {
                @case ('success') {
                  <svg class="w-5 h-5 text-[#22C55E]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                }
                @case ('error') {
                  <svg class="w-5 h-5 text-[#EF4444]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                }
                @case ('warning') {
                  <svg class="w-5 h-5 text-[#F59E0B]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                }
                @case ('info') {
                  <svg class="w-5 h-5 text-[#3B82F6]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                }
              }
            </div>

            <!-- Text Content -->
            <div class="min-w-0 flex-1">
              <p class="text-xs sm:text-sm font-bold leading-snug notif-message">{{ item.message }}</p>
              @if (item.description) {
                <p class="text-xs mt-1 leading-relaxed opacity-90 notif-description">{{ item.description }}</p>
              }
            </div>
          </div>

          <!-- Dismiss Button (44px touch target on mobile) -->
          <button
            type="button"
            (click)="notificationService.dismiss(item.id)"
            class="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center p-1.5 rounded-lg transition-colors flex-shrink-0 cursor-pointer mr-1 notif-close-btn"
            aria-label="إغلاق الإشعار"
            title="إغلاق"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      }
    </div>
  `,
  styles: [`
    :host-context([data-theme="dark"]) {
      .notif-success {
        background-color: rgba(20, 83, 45, 0.95);
        border-color: #22C55E;
      }
      .notif-success .notif-message, .notif-success .notif-description { color: #F4EFF8; }
      .notif-success .notif-close-btn { color: #86EFAC; }
      .notif-success .notif-close-btn:hover { color: #FFFFFF; background-color: rgba(34, 197, 94, 0.2); }

      .notif-warning {
        background-color: rgba(120, 53, 15, 0.95);
        border-color: #F59E0B;
      }
      .notif-warning .notif-message, .notif-warning .notif-description { color: #F4EFF8; }
      .notif-warning .notif-close-btn { color: #FDE68A; }
      .notif-warning .notif-close-btn:hover { color: #FFFFFF; background-color: rgba(245, 158, 11, 0.2); }

      .notif-error {
        background-color: rgba(127, 29, 29, 0.95);
        border-color: #EF4444;
      }
      .notif-error .notif-message, .notif-error .notif-description { color: #F4EFF8; }
      .notif-error .notif-close-btn { color: #FECACA; }
      .notif-error .notif-close-btn:hover { color: #FFFFFF; background-color: rgba(239, 68, 68, 0.2); }

      .notif-info {
        background-color: rgba(30, 58, 138, 0.95);
        border-color: #3B82F6;
      }
      .notif-info .notif-message, .notif-info .notif-description { color: #F4EFF8; }
      .notif-info .notif-close-btn { color: #BFDBFE; }
      .notif-info .notif-close-btn:hover { color: #FFFFFF; background-color: rgba(59, 130, 246, 0.2); }
    }

    :host-context([data-theme="light"]) {
      .notif-success {
        background-color: #EAF7EE;
        border-color: #86EFAC;
        box-shadow: 0 4px 18px rgba(20, 83, 45, 0.14);
      }
      .notif-success .notif-message { color: #14532D; }
      .notif-success .notif-description { color: #166534; }
      .notif-success .notif-close-btn { color: #166534; }
      .notif-success .notif-close-btn:hover { color: #14532D; background-color: rgba(20, 83, 45, 0.1); }

      .notif-warning {
        background-color: #FFFBEB;
        border-color: #FCD34D;
        box-shadow: 0 4px 18px rgba(120, 53, 15, 0.14);
      }
      .notif-warning .notif-message { color: #78350F; }
      .notif-warning .notif-description { color: #92400E; }
      .notif-warning .notif-close-btn { color: #92400E; }
      .notif-warning .notif-close-btn:hover { color: #78350F; background-color: rgba(120, 53, 15, 0.1); }

      .notif-error {
        background-color: #FDF2F2;
        border-color: #FCA5A5;
        box-shadow: 0 4px 18px rgba(127, 29, 29, 0.14);
      }
      .notif-error .notif-message { color: #7F1D1D; }
      .notif-error .notif-description { color: #991B1B; }
      .notif-error .notif-close-btn { color: #991B1B; }
      .notif-error .notif-close-btn:hover { color: #7F1D1D; background-color: rgba(127, 29, 29, 0.1); }

      .notif-info {
        background-color: #EFF6FF;
        border-color: #93C5FD;
        box-shadow: 0 4px 18px rgba(30, 58, 138, 0.14);
      }
      .notif-info .notif-message { color: #1E3A8A; }
      .notif-info .notif-description { color: #1E40AF; }
      .notif-info .notif-close-btn { color: #1E40AF; }
      .notif-info .notif-close-btn:hover { color: #1E3A8A; background-color: rgba(30, 58, 138, 0.1); }
    }

    @media print {
      :host,
      div,
      .notif-card {
        display: none !important;
        visibility: hidden !important;
      }
    }
  `]
})
export class NotificationContainerComponent {
  readonly notificationService = inject(NotificationService);

  getCardClasses(type: NotificationType): string {
    return `notif-${type}`;
  }
}
