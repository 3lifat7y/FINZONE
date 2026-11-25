import { Component, input, forwardRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, FormsModule } from '@angular/forms';
import { TenantStateService } from '../../../core/services/tenant-state.service';

/**
 * Global Form Input Primitive
 * Conforms to Global-Frontend-UI-UX-Design-System.md & Global-Frontend-Component-Catalog.md:
 * - 44px minimum height touch standard.
 * - 12px–14px rounded corners (rounded-xl).
 * - Light surface #FFFFFF / Dark surface #1C1F23 with subtle borders and Electric Lime focus ring.
 */
@Component({
  selector: 'app-input',
  standalone: true,
  imports: [CommonModule, FormsModule],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => InputComponent),
      multi: true
    }
  ],
  template: `
    <div class="relative w-full">
      @if (label()) {
        <label [for]="id()" class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1.5">
          {{ label() }}
          @if (required()) {
            <span class="text-[#EF4444]">*</span>
          }
        </label>
      }

      <div class="relative flex items-center">
        @if (currencyPrefix()) {
          <span class="absolute inset-y-0 right-3 flex items-center text-xs font-semibold text-[#5A6860] dark:text-[#9BAAA0] pointer-events-none">
            {{ tenantState?.currencyLabel() || 'ج.م' }}
          </span>
        }

        <input
          [id]="id()"
          [type]="type()"
          [placeholder]="placeholder()"
          [disabled]="disabled()"
          [value]="value"
          [attr.autofocus]="autofocus() ? '' : null"
          (input)="handleInput($event)"
          (blur)="onTouched()"
          (keydown.enter)="handleEnter($event)"
          [ngClass]="[
            'w-full min-h-[44px] rounded-xl bg-[#FFFFFF] dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] placeholder-[#8B9690] dark:placeholder-[#68776E]',
            'focus:outline-none focus:ring-2 focus:ring-[#E9FF78]/30 focus:border-[#17191C] dark:focus:border-[#E9FF78] transition-colors duration-150',
            'disabled:opacity-50 disabled:cursor-not-allowed',
            currencyPrefix() ? 'pr-12 pl-4 py-2.5 text-sm' : 'px-4 py-2.5 text-sm',
            hasError() ? 'border-[#EF4444] focus:ring-[#EF4444]/20' : ''
          ]"
        />

        @if (scannerIcon()) {
          <div class="absolute inset-y-0 left-3.5 flex items-center pointer-events-none text-[#5A6860] dark:text-[#9BAAA0]">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v1m0 14v1m8-8h1M3 12h1m15.364-6.364l.707.707M4.929 19.071l.707.707M19.071 19.071l-.707.707M4.929 4.929l-.707.707" />
            </svg>
          </div>
        }
      </div>

      @if (hasError() && errorMessage()) {
        <p class="mt-1 text-xs text-[#EF4444] font-medium text-right">{{ errorMessage() }}</p>
      }
    </div>
  `
})
export class InputComponent implements ControlValueAccessor {
  protected readonly tenantState = inject(TenantStateService, { optional: true });
  readonly id = input<string>(`input-${Math.random().toString(36).substring(2, 9)}`);
  readonly label = input<string>('');
  readonly type = input<string>('text');
  readonly placeholder = input<string>('');
  readonly required = input<boolean>(false);
  readonly disabled = input<boolean>(false);
  readonly autofocus = input<boolean>(false);
  readonly currencyPrefix = input<boolean>(false);
  readonly scannerIcon = input<boolean>(false);
  readonly hasError = input<boolean>(false);
  readonly errorMessage = input<string>('');

  value: string = '';
  onChange: (value: string) => void = () => {};
  onTouched: () => void = () => {};

  writeValue(val: string): void {
    this.value = val || '';
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {}

  handleInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.value = target.value;
    this.onChange(this.value);
  }

  handleEnter(event: Event): void {
    // Preserved for barcode scanner triggers
  }
}
