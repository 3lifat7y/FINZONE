import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Empty List State Placeholder
 * Adapts between Dark Purple and Warm Cream in Light Mode.
 */
@Component({
  selector: 'app-empty-state',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <div class="flex flex-col items-center justify-center p-12 text-center rounded-xl bg-[#1C1426]/50 border border-dashed border-[#453157] my-4 empty-state-container">
      <div class="w-16 h-16 rounded-full bg-[#30213D] border border-[#453157] flex items-center justify-center text-[#D99B32] mb-4 shadow-inner empty-state-icon-circle">
        <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
        </svg>
      </div>
      <h3 class="text-base font-bold text-[#F4EFF8] mb-1 empty-state-title">{{ title() }}</h3>
      @if (description()) {
        <p class="text-xs text-[#B9AFC2] max-w-sm mb-4 empty-state-desc">{{ description() }}</p>
      }
      <ng-content></ng-content>
    </div>
  `,
  styles: [`
    :host-context([data-theme="light"]) {
      .empty-state-container {
        background-color: var(--surface-card, #FFFFFF) !important;
        border-color: var(--border-default, #E7E3DA) !important;
      }
      .empty-state-icon-circle {
        background-color: var(--surface-secondary, #F5F3EE) !important;
        border-color: var(--border-default, #E7E3DA) !important;
        color: var(--accent-gold-hover, #A66A16) !important;
      }
      .empty-state-title {
        color: var(--text-primary, #29221B) !important;
      }
      .empty-state-desc {
        color: var(--text-secondary, #625B52) !important;
      }
    }
  `]
})
export class EmptyStateComponent {
  readonly title = input<string>('لا توجد بيانات متاحة');
  readonly description = input<string>('');
}
