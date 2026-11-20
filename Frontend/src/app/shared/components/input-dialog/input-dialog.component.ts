import { Component, inject, ChangeDetectionStrategy, HostListener, signal, effect, ElementRef, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DialogService } from '../../../core/services/dialog.service';

/**
 * Unified Input Prompt Dialog Component
 * Replaces browser-native prompt() across the entire POS application.
 * Features reactive input validation, auto-focus, accessible keyboard traps,
 * and responsive RTL Dark/Light mode presentation.
 */
@Component({
  selector: 'app-input-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule],
  template: `
    @if (dialogService.activePrompt(); as prompt) {
      <div
        class="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 overflow-y-auto bg-[#100B18]/80 backdrop-blur-sm prompt-backdrop"
        (click)="handleBackdropClick(prompt.closeOnBackdrop)"
        role="dialog"
        aria-modal="true"
        [attr.aria-labelledby]="'prompt-title-' + prompt.id"
        dir="rtl"
      >
        <div
          class="relative w-full max-w-md rounded-2xl bg-[#30213D] border border-[#453157] text-[#F4EFF8] shadow-2xl overflow-hidden my-auto prompt-panel animate-scale-up"
          (click)="$event.stopPropagation()"
        >
          <!-- Header Bar -->
          <div class="flex items-center justify-between px-5 py-4 border-b border-[#453157] bg-[#1C1426]/60 prompt-header">
            <h2 [id]="'prompt-title-' + prompt.id" class="text-base font-bold text-[#F4EFF8] truncate prompt-title">
              {{ prompt.title }}
            </h2>

            <button
              type="button"
              (click)="onCancel()"
              class="w-8 h-8 flex items-center justify-center text-[#B9AFC2] hover:text-[#F4EFF8] rounded-lg hover:bg-[#453157]/50 focus:outline-none focus:ring-2 focus:ring-[#D99B32] cursor-pointer prompt-close-btn"
              title="إغلاق (Esc)"
              aria-label="إلغاء وإغلاق"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <!-- Body Form -->
          <div class="p-5 space-y-4 prompt-body">
            @if (prompt.message) {
              <p class="text-xs sm:text-sm text-[#B9AFC2] leading-relaxed prompt-message">
                {{ prompt.message }}
              </p>
            }

            <div>
              <input
                #promptInputField
                [type]="prompt.inputType"
                [placeholder]="prompt.placeholder"
                [value]="inputValue()"
                (input)="onInputChange($any($event.target).value)"
                (keydown.enter)="onSubmit()"
                [attr.maxlength]="prompt.maxLength || null"
                [attr.minlength]="prompt.minLength || null"
                class="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#1C1426] border border-[#453157] text-sm text-[#F4EFF8] placeholder-[#B9AFC2]/50 focus:outline-none focus:border-[#F2BE45] focus:ring-1 focus:ring-[#F2BE45] transition-all prompt-input"
              />

              @if (validationError()) {
                <p class="text-xs text-[#EF4444] mt-1.5 flex items-center gap-1 prompt-error animate-fade-in">
                  <svg class="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span>{{ validationError() }}</span>
                </p>
              }
            </div>
          </div>

          <!-- Footer Actions -->
          <div class="flex items-center justify-end gap-3 px-5 py-4 border-t border-[#453157] bg-[#1C1426]/60 prompt-footer">
            <button
              type="button"
              (click)="onCancel()"
              class="min-h-[40px] px-4 py-2 rounded-xl border border-[#453157] bg-transparent hover:bg-[#453157]/40 text-[#F4EFF8] text-xs font-semibold transition-colors cursor-pointer prompt-btn-cancel"
            >
              {{ prompt.cancelText }}
            </button>

            <button
              type="button"
              (click)="onSubmit()"
              class="min-h-[40px] px-5 py-2 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] text-[#1C1426] text-xs font-bold transition-all shadow-md cursor-pointer prompt-btn-submit"
            >
              {{ prompt.confirmText }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    :host-context([data-theme="light"]) {
      .prompt-backdrop {
        background-color: rgba(41, 34, 27, 0.45) !important;
      }
      .prompt-panel {
        background-color: var(--surface-card, #FFFFFF) !important;
        border-color: var(--border-default, #E7E3DA) !important;
        color: var(--text-primary, #29221B) !important;
        box-shadow: 0 10px 32px rgba(41, 34, 27, 0.16) !important;
      }
      .prompt-header, .prompt-footer {
        background-color: var(--surface-secondary, #F5F3EE) !important;
        border-color: var(--border-default, #E7E3DA) !important;
      }
      .prompt-title { color: var(--text-primary, #29221B) !important; }
      .prompt-message { color: var(--text-secondary, #625B52) !important; }
      .prompt-input {
        background-color: var(--surface-primary, #FAFAF7) !important;
        border-color: var(--border-default, #E7E3DA) !important;
        color: var(--text-primary, #29221B) !important;
      }
      .prompt-close-btn { color: var(--text-secondary, #625B52) !important; }
      .prompt-btn-cancel {
        border-color: var(--border-default, #E7E3DA) !important;
        color: var(--text-primary, #29221B) !important;
      }
    }
  `]
})
export class InputDialogComponent {
  readonly dialogService = inject(DialogService);
  readonly inputField = viewChild<ElementRef<HTMLInputElement>>('promptInputField');

  readonly inputValue = signal<string>('');
  readonly validationError = signal<string>('');

  constructor() {
    effect(() => {
      const active = this.dialogService.activePrompt();
      if (active) {
        this.inputValue.set(active.initialValue || '');
        this.validationError.set('');
        // Auto-focus input on next cycle
        setTimeout(() => {
          this.inputField()?.nativeElement?.focus();
          this.inputField()?.nativeElement?.select();
        }, 50);
      }
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.dialogService.activePrompt()) {
      this.onCancel();
    }
  }

  handleBackdropClick(closeOnBackdrop: boolean): void {
    if (closeOnBackdrop) {
      this.onCancel();
    }
  }

  onInputChange(val: string): void {
    this.inputValue.set(val);
    if (this.validationError()) {
      this.validationError.set('');
    }
  }

  onSubmit(): void {
    const prompt = this.dialogService.activePrompt();
    if (!prompt) return;

    const val = this.inputValue().trim();

    if (prompt.required && !val) {
      this.validationError.set(prompt.validationErrorMessage || 'هذا الحقل مطلوب');
      return;
    }

    if (prompt.minLength && val.length < prompt.minLength) {
      this.validationError.set(prompt.validationErrorMessage || `الحد الأدنى هو ${prompt.minLength} أحرف`);
      return;
    }

    if (prompt.pattern && !new RegExp(prompt.pattern).test(val)) {
      this.validationError.set(prompt.validationErrorMessage || 'القيمة المدخلة غير صالحة');
      return;
    }

    this.dialogService.submit(val);
  }

  onCancel(): void {
    this.dialogService.cancel();
  }
}
