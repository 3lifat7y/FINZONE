import { Component, inject, ChangeDetectionStrategy, HostListener, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ConfirmationService } from '../../../core/services/confirmation.service';

/**
 * Unified Confirmation Dialog Component
 * Replaces browser-native confirm() across all POS operations.
 * Renders an accessible, luxury centered modal with clear danger/warning/info variants,
 * double-submission prevention, and full keyboard/backdrop support.
 */
@Component({
  selector: 'app-confirmation-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    @if (confirmationService.activeDialog(); as dialog) {
      <div
        class="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 overflow-y-auto bg-[#17191C]/65 backdrop-blur-[2px] confirm-backdrop"
        (click)="handleBackdropClick(dialog.closeOnBackdrop)"
        role="alertdialog"
        aria-modal="true"
        [attr.aria-labelledby]="'confirm-title-' + dialog.id"
        [attr.aria-describedby]="'confirm-desc-' + dialog.id"
        dir="rtl"
      >
        <div
          class="relative w-full max-w-md rounded-[28px] bg-[#FFFFFF] dark:bg-[#1C1F23] border border-[#E2E8E3] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] shadow-2xl overflow-hidden my-auto confirm-panel animate-scale-up"
          (click)="$event.stopPropagation()"
        >
          <!-- Header Bar -->
          <div class="flex items-center justify-between px-5 py-4 border-b border-[#E2E8E3] dark:border-[#2D3339] bg-[#F3F5F3] dark:bg-[#17191C] confirm-header">
            <div class="flex items-center gap-2.5 min-w-0">
              <!-- Variant Icon -->
              <div class="flex-shrink-0">
                @switch (dialog.variant) {
                  @case ('danger') {
                    <div class="w-8 h-8 rounded-full bg-[#EF4444]/20 text-[#EF4444] flex items-center justify-center border border-[#EF4444]/30">
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </div>
                  }
                  @case ('warning') {
                    <div class="w-8 h-8 rounded-full bg-[#F59E0B]/20 text-[#F59E0B] flex items-center justify-center border border-[#F59E0B]/30">
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                    </div>
                  }
                  @case ('info') {
                    <div class="w-8 h-8 rounded-full bg-[#3B82F6]/20 text-[#3B82F6] flex items-center justify-center border border-[#3B82F6]/30">
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                  }
                  @default {
                    <div class="w-8 h-8 rounded-full bg-[#E9FF78]/20 text-[#111315] dark:text-[#E9FF78] flex items-center justify-center border border-[#E9FF78]/40">
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                  }
                }
              </div>
              <h2 [id]="'confirm-title-' + dialog.id" class="text-base font-bold text-[#111315] dark:text-[#F3F5F3] truncate confirm-title">
                {{ dialog.title }}
              </h2>
            </div>

            <!-- Close icon button -->
            <button
              type="button"
              (click)="onCancel()"
              class="w-9 h-9 flex items-center justify-center text-[#5A6860] dark:text-[#9BAAA0] hover:text-[#111315] dark:hover:text-[#F3F5F3] rounded-full hover:bg-[#E9EFEB] dark:hover:bg-[#2C3036] focus:outline-none cursor-pointer confirm-close-btn"
              title="إغلاق (Esc)"
              aria-label="إلغاء وإغلاق"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <!-- Body -->
          <div class="p-5 space-y-3.5 confirm-body">
            <p [id]="'confirm-desc-' + dialog.id" class="text-sm text-[#111315] dark:text-[#F3F5F3] leading-relaxed confirm-message">
              {{ dialog.message }}
            </p>

            @if (dialog.description) {
              <p class="text-xs text-[#5A6860] dark:text-[#9BAAA0] leading-relaxed confirm-subdesc">
                {{ dialog.description }}
              </p>
            }

            @if (dialog.warning) {
              <div class="p-3 rounded-xl bg-[#FEF2F2] dark:bg-[#7F1D1D]/30 border border-[#FECACA] dark:border-[#EF4444]/40 text-xs text-[#991B1B] dark:text-[#FCA5A5] flex items-start gap-2.5 confirm-warning-box">
                <svg class="w-4 h-4 text-[#EF4444] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <div class="leading-relaxed flex-1 font-medium">
                  {{ dialog.warning }}
                </div>
              </div>
            }
          </div>

          <!-- Footer Actions -->
          <div class="flex items-center justify-end gap-3 px-5 py-4 border-t border-[#E2E8E3] dark:border-[#2D3339] bg-[#F3F5F3] dark:bg-[#17191C] confirm-footer">
            <button
              type="button"
              (click)="onCancel()"
              [disabled]="isSubmitting()"
              class="min-h-[44px] px-5 py-2 rounded-full border border-[#D0DCD2] dark:border-[#2D3339] bg-transparent hover:bg-[#E9EFEB] dark:hover:bg-[#2C3036] text-[#111315] dark:text-[#F3F5F3] text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer confirm-btn-cancel"
            >
              {{ dialog.cancelText }}
            </button>

            <button
              type="button"
              (click)="onConfirm()"
              [disabled]="isSubmitting()"
              [ngClass]="getConfirmButtonClasses(dialog.variant)"
              class="min-h-[44px] px-6 py-2 rounded-full text-xs font-bold transition-all disabled:opacity-50 cursor-pointer shadow-md flex items-center justify-center gap-2 confirm-btn-action"
            >
              @if (isSubmitting()) {
                <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                </svg>
              }
              <span>{{ dialog.confirmText }}</span>
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    :host-context([data-theme="light"]) {
      .confirm-backdrop {
        background-color: rgba(41, 34, 27, 0.45) !important;
      }
      .confirm-panel {
        background-color: var(--surface-card, #FFFFFF) !important;
        border-color: var(--border-default, #E7E3DA) !important;
        color: var(--text-primary, #29221B) !important;
        box-shadow: 0 10px 32px rgba(41, 34, 27, 0.16) !important;
      }
      .confirm-header, .confirm-footer {
        background-color: var(--surface-secondary, #F5F3EE) !important;
        border-color: var(--border-default, #E7E3DA) !important;
      }
      .confirm-title { color: var(--text-primary, #29221B) !important; }
      .confirm-message { color: var(--text-primary, #29221B) !important; }
      .confirm-subdesc { color: var(--text-secondary, #625B52) !important; }
      .confirm-close-btn {
        color: var(--text-secondary, #625B52) !important;
      }
      .confirm-close-btn:hover {
        color: var(--accent-gold-hover, #A66A16) !important;
        background-color: var(--surface-hover, #EFECE5) !important;
      }
      .confirm-btn-cancel {
        border-color: var(--border-default, #E7E3DA) !important;
        color: var(--text-primary, #29221B) !important;
      }
      .confirm-btn-cancel:hover {
        background-color: var(--surface-hover, #EFECE5) !important;
      }
      .confirm-warning-box {
        background-color: #FEF2F2 !important;
        border-color: #FECACA !important;
        color: #991B1B !important;
      }
    }
  `]
})
export class ConfirmationDialogComponent {
  readonly confirmationService = inject(ConfirmationService);
  readonly isSubmitting = signal<boolean>(false);

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.confirmationService.activeDialog()) {
      this.onCancel();
    }
  }

  handleBackdropClick(closeOnBackdrop: boolean): void {
    if (closeOnBackdrop && !this.isSubmitting()) {
      this.onCancel();
    }
  }

  onConfirm(): void {
    if (this.isSubmitting()) return;
    this.isSubmitting.set(true);
    // Slight tick to prevent accidental double clicks
    setTimeout(() => {
      this.confirmationService.accept();
      this.isSubmitting.set(false);
    }, 50);
  }

  onCancel(): void {
    if (this.isSubmitting()) return;
    this.confirmationService.reject();
  }

  getConfirmButtonClasses(variant: 'danger' | 'warning' | 'info' | 'primary'): string {
    switch (variant) {
      case 'danger':
        return 'bg-[#DC2626] hover:bg-[#B91C1C] text-white focus:ring-2 focus:ring-[#EF4444]';
      case 'warning':
        return 'bg-[#D97706] hover:bg-[#B45309] text-white focus:ring-2 focus:ring-[#F59E0B]';
      case 'info':
        return 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white focus:ring-2 focus:ring-[#3B82F6]';
      case 'primary':
      default:
        return 'bg-[#E9FF78] hover:bg-[#D7EE58] text-[#111315] font-bold focus:ring-2 focus:ring-[#E9FF78]';
    }
  }
}
