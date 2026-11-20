import { Component, input, output, forwardRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, FormsModule } from '@angular/forms';

/**
 * Luxury Standalone Input Primitive
 * Supports standard text, numeric, currency prefix, and barcode scanner modes.
 * Reference: Implementation-Plans/Frontend/05-SHARED-LAYOUT-AND-NAVIGATION/SHARED-COMPONENTS-PLAN.md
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
        <label [for]="id()" class="block text-xs font-medium text-[#B9AFC2] mb-1.5">
          {{ label() }}
          @if (required()) {
            <span class="text-[#EF4444]">*</span>
          }
        </label>
      }

      <div class="relative flex items-center">
        @if (currencyPrefix()) {
          <span class="absolute inset-y-0 right-3 flex items-center text-xs font-semibold text-[#D99B32] pointer-events-none">
            ج.م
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
            'w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] placeholder-[#8E829B]',
            'focus:outline-none focus:ring-2 focus:ring-[#F2BE45] focus:border-transparent transition-colors duration-150',
            'disabled:opacity-50 disabled:cursor-not-allowed',
            currencyPrefix() ? 'pr-12 pl-3 py-2 text-sm' : 'px-3.5 py-2 text-sm',
            hasError() ? 'border-[#EF4444] focus:ring-[#EF4444]' : ''
          ]"
        />

        @if (scannerIcon()) {
          <div class="absolute inset-y-0 left-3 flex items-center pointer-events-none text-[#D99B32]">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v1m0 14v1m8-8h1M3 12h1m15.364-6.364l.707.707M4.929 19.071l.707.707M19.071 19.071l-.707.707M4.929 4.929l-.707.707" />
            </svg>
          </div>
        }
      </div>

      @if (errorMessage()) {
        <p class="mt-1 text-xs text-[#EF4444]">{{ errorMessage() }}</p>
      }
    </div>
  `
})
export class InputComponent implements ControlValueAccessor {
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

  readonly enterPressed = output<string>();

  value: string = '';

  onChange: (val: string) => void = () => {};
  onTouched: () => void = () => {};

  writeValue(val: string): void {
    this.value = val ?? '';
  }

  registerOnChange(fn: (val: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState?(isDisabled: boolean): void {
    // Handled via input
  }

  handleInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.value = target.value;
    this.onChange(this.value);
  }

  handleEnter(event: Event): void {
    this.enterPressed.emit(this.value);
  }
}
