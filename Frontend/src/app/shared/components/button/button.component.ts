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
 * Aligned with Global-Frontend-UI-UX-Design-System.md & Global-Frontend-Component-Catalog.md
 * High contrast WCAG AAA accessibility, full-pill geometry (rounded-full), 44px min touch target,
 * Electric Lime (#E9FF78) primary call-to-action, Deep Charcoal (#17191C) secondary, and Soft Mint surfaces.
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
      class="inline-flex items-center justify-center font-bold focus:outline-none focus:ring-2 focus:ring-[#E9FF78] focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed select-none cursor-pointer gap-2 whitespace-nowrap transition-colors"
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

    .app-btn-primary {
      background-color: var(--btn-primary-bg, #E9FF78) !important;
      color: var(--btn-primary-text, #111315) !important;
      border-color: var(--btn-primary-hover, #D7EE58) !important;
      box-shadow: none !important;
    }
    .app-btn-primary:hover:not(:disabled) {
      background-color: var(--btn-primary-hover, #D7EE58) !important;
      color: var(--btn-primary-text, #111315) !important;
    }

    .app-btn-secondary {
      background-color: var(--btn-secondary-bg, #17191C) !important;
      color: var(--btn-secondary-text, #FFFFFF) !important;
      border-color: var(--btn-secondary-border, #17191C) !important;
      box-shadow: none !important;
    }
    .app-btn-secondary:hover:not(:disabled) {
      background-color: var(--btn-secondary-hover, #2A2E33) !important;
      color: var(--btn-secondary-text, #FFFFFF) !important;
    }

    .app-btn-success {
      background-color: var(--btn-success-bg, #10B981) !important;
      color: var(--btn-success-text, #FFFFFF) !important;
      border-color: var(--btn-success-hover, #059669) !important;
      box-shadow: none !important;
    }
    .app-btn-success:hover:not(:disabled) {
      background-color: var(--btn-success-hover, #059669) !important;
      color: #FFFFFF !important;
    }

    .app-btn-danger {
      background-color: var(--btn-danger-bg, #EF4444) !important;
      color: var(--btn-danger-text, #FFFFFF) !important;
      border-color: var(--btn-danger-hover, #DC2626) !important;
      box-shadow: none !important;
    }
    .app-btn-danger:hover:not(:disabled) {
      background-color: var(--btn-danger-hover, #DC2626) !important;
      color: #FFFFFF !important;
    }

    .app-btn-edit {
      background-color: var(--btn-edit-bg, #3B82F6) !important;
      color: var(--btn-edit-text, #FFFFFF) !important;
      border-color: var(--btn-edit-hover, #2563EB) !important;
      box-shadow: none !important;
    }
    .app-btn-edit:hover:not(:disabled) {
      background-color: var(--btn-edit-hover, #2563EB) !important;
      color: #FFFFFF !important;
    }

    .app-btn-warning {
      background-color: var(--btn-warning-bg, #F59E0B) !important;
      color: var(--btn-warning-text, #111315) !important;
      border-color: var(--btn-warning-hover, #D97706) !important;
      box-shadow: none !important;
    }
    .app-btn-warning:hover:not(:disabled) {
      background-color: var(--btn-warning-hover, #D97706) !important;
      color: #111315 !important;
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
      color: var(--text-primary, #111315) !important;
      border-color: var(--border-default, #D0DCD2) !important;
    }
    .app-btn-outline:hover:not(:disabled) {
      background-color: var(--surface-secondary, #E9EFEB) !important;
      color: var(--text-primary, #111315) !important;
    }

    .app-btn-ghost {
      background-color: transparent !important;
      color: var(--text-secondary, #5A6860) !important;
    }
    .app-btn-ghost:hover:not(:disabled) {
      background-color: var(--surface-secondary, #E9EFEB) !important;
      color: var(--text-primary, #111315) !important;
    }

    .app-btn-keypad {
      background-color: var(--surface-card, #FFFFFF) !important;
      color: var(--text-primary, #111315) !important;
      border-color: var(--border-subtle, #E2E8E3) !important;
    }
    .app-btn-keypad:hover:not(:disabled) {
      background-color: var(--surface-secondary, #E9EFEB) !important;
      border-color: var(--accent-lime, #E9FF78) !important;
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
      primary: 'bg-[#F2BE45] text-[#111315] hover:bg-[#D7EE58] active:bg-[#C5DD42] border border-[#E9FF78] shadow-sm',
      secondary: 'bg-[#17191C] text-[#FFFFFF] border border-[#17191C] hover:bg-[#2A2E33] active:bg-[#111315] shadow-sm',
      success: 'bg-[#10B981] text-white border border-[#10B981] hover:bg-[#059669] active:bg-[#047857]',
      danger: 'bg-[#EF4444] text-white border border-[#EF4444] hover:bg-[#DC2626] active:bg-[#B91C1C]',
      edit: 'bg-[#3B82F6] text-white border border-[#3B82F6] hover:bg-[#2563EB] active:bg-[#1D4ED8]',
      warning: 'bg-[#F59E0B] text-[#111315] border border-[#F59E0B] hover:bg-[#D97706] active:bg-[#B45309]',
      print: 'bg-[#0D9488] text-white border border-[#0D9488] hover:bg-[#0F766E] active:bg-[#115E59]',
      outline: 'bg-transparent text-[#111315] dark:text-[#F3F5F3] border border-[#D0DCD2] dark:border-[#2D3339] hover:bg-[#E9EFEB] dark:hover:bg-[#2D353D]',
      ghost: 'bg-transparent text-[#5A6860] dark:text-[#9BAAA0] hover:bg-[#E9EFEB] dark:hover:bg-[#2D353D] hover:text-[#111315]',
      keypad: 'bg-[#FFFFFF] dark:bg-[#242A30] text-[#111315] dark:text-[#F3F5F3] border border-[#E2E8E3] dark:border-[#2D3339] hover:bg-[#E9EFEB] dark:hover:bg-[#2D353D] active:scale-95 text-xl'
    };

    const sizeStyles: Record<ButtonSize, string> = {
      sm: 'px-3.5 py-1.5 text-xs min-h-[36px] rounded-full',
      md: 'px-5 py-2 text-xs sm:text-sm min-h-[44px] rounded-full',
      lg: 'px-6 py-2.5 text-sm sm:text-base min-h-[48px] rounded-full',
      keypad: 'w-full h-14 sm:h-16 text-xl rounded-2xl'
    };

    return `${variantStyles[this.variant()]} ${sizeStyles[this.size()]}`;
  }

  handleClick(event: MouseEvent): void {
    if (!this.disabled() && !this.loading()) {
      this.btnClick.emit(event);
    }
  }
}
