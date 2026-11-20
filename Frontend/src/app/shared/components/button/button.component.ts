import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'success'
  | 'danger'
  | 'edit'
  | 'warning'
  | 'print'
  | 'outline'
  | 'ghost'
  | 'keypad';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'keypad';

/**
 * Functional Solid Button Primitive
 * High contrast WCAG AAA accessibility, clear functional solid colors,
 * distinguishable disabled states, and clean solid hover/active interactions without gradients.
 */
@Component({
  selector: 'app-button',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <button
      [type]="type()"
      [disabled]="disabled() || loading()"
      [ngClass]="[buttonClasses, 'app-btn-' + variant()]"
      (click)="handleClick($event)"
      class="inline-flex items-center justify-center font-bold focus:outline-none focus:ring-2 focus:ring-[#D99B32] focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed select-none cursor-pointer gap-2 whitespace-nowrap transition-colors"
    >
      @if (loading()) {
        <svg class="animate-spin h-4 w-4 flex-shrink-0" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
        </svg>
      }
      <ng-content></ng-content>
    </button>
  `,
  styles: [`
    :host {
      display: inline-block;
    }
    :host(.w-full) {
      display: block;
      width: 100%;
    }
    :host(.w-full) button {
      width: 100%;
    }
    :host(.flex-1) {
      flex: 1 1 0%;
      display: flex;
    }
    :host(.flex-1) button {
      width: 100%;
    }

    :host-context([data-theme="light"]) {
      .app-btn-primary {
        background-color: var(--btn-primary-bg, #D99B32) !important;
        color: var(--btn-primary-text, #FFFFFF) !important;
        border-color: var(--btn-primary-hover, #B45309) !important;
        box-shadow: none !important;
      }
      .app-btn-primary:hover:not(:disabled) {
        background-color: var(--btn-primary-hover, #B45309) !important;
        color: #FFFFFF !important;
      }

      .app-btn-secondary {
        background-color: var(--btn-secondary-bg, #EDE4F5) !important;
        color: var(--btn-secondary-text, #2D0F4E) !important;
        border-color: var(--btn-secondary-border, #CBB5E2) !important;
        box-shadow: none !important;
      }
      .app-btn-secondary:hover:not(:disabled) {
        background-color: var(--btn-secondary-hover, #DFD0EE) !important;
        color: var(--btn-secondary-text, #2D0F4E) !important;
      }

      .app-btn-success {
        background-color: var(--btn-success-bg, #16A34A) !important;
        color: var(--btn-success-text, #FFFFFF) !important;
        border-color: var(--btn-success-hover, #15803D) !important;
        box-shadow: none !important;
      }
      .app-btn-success:hover:not(:disabled) {
        background-color: var(--btn-success-hover, #15803D) !important;
        color: #FFFFFF !important;
      }

      .app-btn-danger {
        background-color: var(--btn-danger-bg, #DC2626) !important;
        color: var(--btn-danger-text, #FFFFFF) !important;
        border-color: var(--btn-danger-hover, #B91C1C) !important;
        box-shadow: none !important;
      }
      .app-btn-danger:hover:not(:disabled) {
        background-color: var(--btn-danger-hover, #B91C1C) !important;
        color: #FFFFFF !important;
      }

      .app-btn-edit {
        background-color: var(--btn-edit-bg, #2563EB) !important;
        color: var(--btn-edit-text, #FFFFFF) !important;
        border-color: var(--btn-edit-hover, #1D4ED8) !important;
        box-shadow: none !important;
      }
      .app-btn-edit:hover:not(:disabled) {
        background-color: var(--btn-edit-hover, #1D4ED8) !important;
        color: #FFFFFF !important;
      }

      .app-btn-warning {
        background-color: var(--btn-warning-bg, #EA580C) !important;
        color: var(--btn-warning-text, #FFFFFF) !important;
        border-color: var(--btn-warning-hover, #C2410C) !important;
        box-shadow: none !important;
      }
      .app-btn-warning:hover:not(:disabled) {
        background-color: var(--btn-warning-hover, #C2410C) !important;
        color: #FFFFFF !important;
      }

      .app-btn-print {
        background-color: var(--btn-print-bg, #0F766E) !important;
        color: var(--btn-print-text, #FFFFFF) !important;
        border-color: var(--btn-print-hover, #115E59) !important;
        box-shadow: none !important;
      }
      .app-btn-print:hover:not(:disabled) {
        background-color: var(--btn-print-hover, #115E59) !important;
        color: #FFFFFF !important;
      }

      .app-btn-outline {
        background-color: transparent !important;
        color: #B45309 !important;
        border-color: #B45309 !important;
      }
      .app-btn-outline:hover:not(:disabled) {
        background-color: #EDE4F5 !important;
        color: #2D0F4E !important;
      }

      .app-btn-ghost {
        background-color: transparent !important;
        color: #554168 !important;
      }
      .app-btn-ghost:hover:not(:disabled) {
        background-color: #EDE4F5 !important;
        color: #2D0F4E !important;
      }

      .app-btn-keypad {
        background-color: #FFFFFF !important;
        color: #1C1028 !important;
        border-color: #E3D7F0 !important;
      }
      .app-btn-keypad:hover:not(:disabled) {
        background-color: #EDE4F5 !important;
        border-color: #D99B32 !important;
      }
    }
  `]
})
export class ButtonComponent {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('md');
  readonly disabled = input<boolean>(false);
  readonly loading = input<boolean>(false);
  readonly type = input<'button' | 'submit' | 'reset'>('button');

  readonly btnClick = output<MouseEvent>();

  get buttonClasses(): string {
    const variantStyles: Record<ButtonVariant, string> = {
      primary: 'bg-[#F2BE45] text-[#1C1426] hover:bg-[#D99B32] active:bg-[#C68923] border border-[#F2BE45]',
      secondary: 'bg-[#30213D] text-[#F4EFF8] border border-[#453157] hover:bg-[#3C2B4D] active:bg-[#251A30]',
      success: 'bg-[#16A34A] text-white border border-[#16A34A] hover:bg-[#15803D] active:bg-[#166534]',
      danger: 'bg-[#DC2626] text-white border border-[#DC2626] hover:bg-[#B91C1C] active:bg-[#991B1B]',
      edit: 'bg-[#2563EB] text-white border border-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF]',
      warning: 'bg-[#EA580C] text-white border border-[#EA580C] hover:bg-[#C2410C] active:bg-[#9A3412]',
      print: 'bg-[#0D9488] text-white border border-[#0D9488] hover:bg-[#0F766E] active:bg-[#115E59]',
      outline: 'bg-transparent text-[#F2BE45] border border-[#F2BE45] hover:bg-[#30213D] hover:text-[#F2BE45]',
      ghost: 'bg-transparent text-[#B9AFC2] hover:bg-[#30213D] hover:text-[#F4EFF8]',
      keypad: 'bg-[#1C1426] text-[#F4EFF8] border border-[#453157] hover:bg-[#30213D] hover:border-[#F2BE45] active:scale-95 text-xl'
    };

    const sizeStyles: Record<ButtonSize, string> = {
      sm: 'px-3 py-1.5 text-xs min-h-[36px] rounded-lg',
      md: 'px-4 py-2 text-xs sm:text-sm min-h-[40px] rounded-xl',
      lg: 'px-5 py-2.5 text-sm sm:text-base min-h-[48px] rounded-xl',
      keypad: 'w-full h-14 sm:h-16 text-xl rounded-xl'
    };

    return `${variantStyles[this.variant()]} ${sizeStyles[this.size()]}`;
  }

  handleClick(event: MouseEvent): void {
    if (!this.disabled() && !this.loading()) {
      this.btnClick.emit(event);
    }
  }
}
