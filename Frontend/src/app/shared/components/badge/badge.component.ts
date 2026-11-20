import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';

export type BadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'historical' | 'neutral';

/**
 * Luxury Semantic Status Badge Primitive
 * Adapts between vibrant neon status colors in Dark Mode and dark readable WCAG contrast in Light Mode.
 * Reference: Implementation-Plans/Frontend/05-SHARED-LAYOUT-AND-NAVIGATION/SHARED-COMPONENTS-PLAN.md
 */
@Component({
  selector: 'app-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <span
      [ngClass]="[badgeClasses, 'app-badge-' + variant()]"
      class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border select-none transition-colors"
    >
      <span class="w-1.5 h-1.5 rounded-full flex-shrink-0" [ngClass]="dotClasses"></span>
      <ng-content></ng-content>
    </span>
  `,
  styles: [`
    :host-context([data-theme="light"]) {
      .app-badge-success {
        background-color: var(--status-success-bg, #EAF7EE) !important;
        color: var(--status-success-text, #14532D) !important;
        border-color: var(--status-success-border, #86EFAC) !important;
      }
      .app-badge-warning {
        background-color: var(--status-warning-bg, #FFFBEB) !important;
        color: var(--status-warning-text, #78350F) !important;
        border-color: var(--status-warning-border, #FCD34D) !important;
      }
      .app-badge-danger {
        background-color: var(--status-danger-bg, #FDF2F2) !important;
        color: var(--status-danger-text, #7F1D1D) !important;
        border-color: var(--status-danger-border, #FCA5A5) !important;
      }
      .app-badge-historical {
        background-color: #F3EEF9 !important;
        color: #4A1D6D !important;
        border-color: #D8B4FE !important;
      }
      .app-badge-info {
        background-color: var(--status-info-bg, #EFF6FF) !important;
        color: var(--status-info-text, #1E3A8A) !important;
        border-color: var(--status-info-border, #93C5FD) !important;
      }
      .app-badge-neutral {
        background-color: var(--surface-secondary, #F5F3EE) !important;
        color: var(--text-primary, #29221B) !important;
        border-color: var(--border-default, #E7E3DA) !important;
      }
    }
  `]
})
export class BadgeComponent {
  readonly variant = input<BadgeVariant>('neutral');

  get badgeClasses(): string {
    switch (this.variant()) {
      case 'success':
        return 'bg-[#14532D] text-[#4ADE80] border-[#22C55E]';
      case 'warning':
        return 'bg-[#78350F] text-[#FCD34D] border-[#F59E0B]';
      case 'danger':
        return 'bg-[#7F1D1D] text-[#FCA5A5] border-[#EF4444]';
      case 'historical':
        return 'bg-[#312E81] text-[#A5B4FC] border-[#6366F1]';
      case 'info':
        return 'bg-[#1E3A8A] text-[#93C5FD] border-[#3B82F6]';
      case 'neutral':
      default:
        return 'bg-[#30213D] text-[#F4EFF8] border-[#453157]';
    }
  }

  get dotClasses(): string {
    switch (this.variant()) {
      case 'success':
        return 'bg-[#22C55E]';
      case 'warning':
        return 'bg-[#F59E0B]';
      case 'danger':
        return 'bg-[#EF4444]';
      case 'historical':
        return 'bg-[#6366F1]';
      case 'info':
        return 'bg-[#3B82F6]';
      case 'neutral':
      default:
        return 'bg-[#B9AFC2]';
    }
  }
}
