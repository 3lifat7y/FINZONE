import { Component, input, signal, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastService } from '../../../core/services/toast.service';

/**
 * Reusable One-Click Invoice Number Copy Component
 *
 * Provides immediate clipboard copying for invoice numbers across all application screens.
 * Features:
 * - Direct clipboard API with executive fallback.
 * - Event isolation (prevents row navigation or modal backdrop clicks).
 * - Animated visual feedback (transitions to checkmark on copy).
 * - Subtle success notification via ToastService.
 * - Accessible ARIA attributes, tooltip, and theme adaptability (Dark/Light Mode).
 */
@Component({
  selector: 'app-copy-invoice-button',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <button
      type="button"
      (click)="copyInvoiceNumber($event)"
      [title]="copied() ? 'تم النسخ!' : 'نسخ رقم الفاتورة'"
      [attr.aria-label]="copied() ? 'تم نسخ رقم الفاتورة' : 'نسخ رقم الفاتورة'"
      [ngClass]="[
        customClass(),
        copied()
          ? 'text-[#22C55E] bg-[#22C55E]/15 border-[#22C55E]/40'
          : 'text-[#B9AFC2] hover:text-[#F2BE45] hover:bg-[#30213D]/70 border-transparent'
      ]"
      class="copy-invoice-btn inline-flex items-center justify-center p-1 rounded-md border transition-all cursor-pointer select-none focus:outline-none focus:ring-1 focus:ring-[#F2BE45] active:scale-90"
    >
      @if (copied()) {
        <!-- Copied Checkmark SVG -->
        <svg
          class="w-3.5 h-3.5 text-[#22C55E] animate-scale-in"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2.5"
            d="M5 13l4 4L19 7"
          />
        </svg>
        @if (showLabel()) {
          <span class="text-[10px] font-bold text-[#22C55E] mr-1">تم النسخ</span>
        }
      } @else {
        <!-- Copy / Duplicate SVG -->
        <svg
          class="w-3.5 h-3.5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
          />
        </svg>
        @if (showLabel()) {
          <span class="text-[10px] mr-1">نسخ</span>
        }
      }
    </button>
  `,
  styles: [`
    :host {
      display: inline-flex;
      align-items: center;
      vertical-align: middle;
    }
    :host-context([data-theme="light"]) .copy-invoice-btn:not(.text-\\[\\#22C55E\\]) {
      color: #6B7280;
    }
    :host-context([data-theme="light"]) .copy-invoice-btn:hover:not(.text-\\[\\#22C55E\\]) {
      color: #B45309;
      background-color: #F3F4F6;
    }
  `]
})
export class CopyInvoiceButtonComponent {
  private readonly toastService = inject(ToastService);

  readonly invoiceNumber = input.required<string>();
  readonly customClass = input<string>('');
  readonly showLabel = input<boolean>(false);

  readonly copied = signal<boolean>(false);

  copyInvoiceNumber(event: Event): void {
    event.preventDefault();
    event.stopPropagation();

    const val = (this.invoiceNumber() || '').trim();
    if (!val) return;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).then(
        () => this.handleSuccess(),
        () => this.fallbackCopy(val)
      );
    } else {
      this.fallbackCopy(val);
    }
  }

  private fallbackCopy(text: string): void {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      textarea.style.top = '0';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const successful = document.execCommand('copy');
      document.body.removeChild(textarea);

      if (successful) {
        this.handleSuccess();
      } else {
        this.toastService.showError('تعذر نسخ رقم الفاتورة إلى الحافظة');
      }
    } catch {
      this.toastService.showError('تعذر نسخ رقم الفاتورة إلى الحافظة');
    }
  }

  private handleSuccess(): void {
    this.copied.set(true);
    this.toastService.showSuccess('تم نسخ رقم الفاتورة');
    setTimeout(() => this.copied.set(false), 2000);
  }
}
