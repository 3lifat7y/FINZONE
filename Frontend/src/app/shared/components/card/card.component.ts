import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Global Card Container Primitive
 * Conforms to Global-Frontend-UI-UX-Design-System.md & Global-Frontend-Component-Catalog.md:
 * - 24px border radius standard (rounded-[24px]).
 * - Pure White surface (#FFFFFF) in Light Mode, Elevated Slate (#242A30) in Dark Mode.
 * - Subtle border (#E2E8E3 / #2D3339) with Electric Lime hover highlight.
 */
@Component({
  selector: 'app-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <div
      [ngClass]="[
        'rounded-[24px] bg-[#FFFFFF] dark:bg-[#242A30] border border-[#E2E8E3] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] shadow-sm transition-all card-container',
        hoverEffect() ? 'hover:border-[#E9FF78] hover:shadow-md cursor-pointer' : '',
        paddingClass
      ]"
    >
      @if (title()) {
        <div class="border-b border-[#E2E8E3] dark:border-[#2D3339] pb-3 mb-4 flex items-center justify-between card-header">
          <h3 class="text-base font-bold text-[#111315] dark:text-[#F3F5F3] card-title">{{ title() }}</h3>
          @if (subtitle()) {
            <span class="text-xs text-[#5A6860] dark:text-[#9BAAA0] card-subtitle">{{ subtitle() }}</span>
          }
        </div>
      }
      <ng-content></ng-content>
    </div>
  `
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
        return 'p-5 lg:p-6';
    }
  }
}
