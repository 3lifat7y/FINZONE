import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Global UI/UX Radial Spinner
 */
@Component({
  selector: 'app-loading-spinner',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <div class="flex flex-col items-center justify-center p-6 gap-3">
      <svg
        [ngClass]="sizeClasses"
        class="animate-spin text-[#111315] dark:text-[#E9FF78]"
        fill="none"
        viewBox="0 0 24 24"
      >
        <circle class="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
        <path class="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
      </svg>
      @if (message()) {
        <span class="text-xs text-[#5A6860] dark:text-[#9BAAA0] font-medium">{{ message() }}</span>
      }
    </div>
  `
})
export class LoadingSpinnerComponent {
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  readonly message = input<string>('');

  get sizeClasses(): string {
    switch (this.size()) {
      case 'sm':
        return 'w-5 h-5';
      case 'lg':
        return 'w-10 h-10';
      case 'md':
      default:
        return 'w-8 h-8';
    }
  }
}
