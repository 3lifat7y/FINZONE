import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Luxury Card Container Primitive
 * Muted Purple surface (#30213D) in Dark Mode, Warm Cream Card surface (#FFFFFF) in Light Mode
 */
@Component({
  selector: 'app-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <div
      [ngClass]="[
        'rounded-xl bg-[#30213D] border border-[#453157] text-[#F4EFF8] shadow-lg transition-all card-container',
        hoverEffect() ? 'hover:border-[#D99B32] hover:shadow-[0_4px_20px_rgba(28,20,38,0.8)]' : '',
        paddingClass
      ]"
    >
      @if (title()) {
        <div class="border-b border-[#453157] pb-3 mb-4 flex items-center justify-between card-header">
          <h3 class="text-base font-semibold text-[#F4EFF8] card-title">{{ title() }}</h3>
          @if (subtitle()) {
            <span class="text-xs text-[#B9AFC2] card-subtitle">{{ subtitle() }}</span>
          }
        </div>
      }
      <ng-content></ng-content>
    </div>
  `,
  styles: [`
    :host-context([data-theme="light"]) {
      .card-container {
        background-color: var(--surface-card, #FFFFFF) !important;
        border-color: var(--border-default, #E7E3DA) !important;
        color: var(--text-primary, #29221B) !important;
        box-shadow: var(--card-shadow, 0 3px 14px rgba(41, 34, 27, 0.06)) !important;
      }
      .card-header {
        border-color: var(--border-default, #E7E3DA) !important;
      }
      .card-title {
        color: var(--text-primary, #29221B) !important;
      }
      .card-subtitle {
        color: var(--text-secondary, #625B52) !important;
      }
    }
  `]
})
export class CardComponent {
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  readonly hoverEffect = input<boolean>(false);
  readonly padding = input<'sm' | 'md' | 'lg' | 'none'>('md');

  get paddingClass(): string {
    switch (this.padding()) {
      case 'none':
        return 'p-0';
      case 'sm':
        return 'p-3';
      case 'lg':
        return 'p-6';
      case 'md':
      default:
        return 'p-4 md:p-5';
    }
  }
}
