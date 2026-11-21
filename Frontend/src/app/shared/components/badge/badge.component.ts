import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';

export type BadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'historical' | 'neutral';

/**
 * Global Semantic Status Badge Primitive
 * Conforms to Global-Frontend-UI-UX-Design-System.md & Global-Frontend-Component-Catalog.md:
 * - Full-pill geometry (rounded-full).
 * - High contrast WCAG AA/AAA text colors (> 4.5:1 text, > 3:1 graphical).
 * - Tinted background surfaces with subtle border and status indicator dot.
 */
@Component({
  selector: 'app-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <span
      [ngClass]="[badgeClasses, 'app-badge-' + variant()]"
      class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border select-none transition-colors"
    >
      <span class="w-1.5 h-1.5 rounded-full flex-shrink-0" [ngClass]="dotClasses"></span>
      <ng-content></ng-content>
    </span>
  `,
  styles: [`
    :host {
      display: inline-block;
    }

    .app-badge-success {
      background-color: var(--status-success-bg, #ECFDF5) !important;
      color: var(--status-success-text, #065F46) !important;
      border-color: var(--status-success-border, #A7F3D0) !important;
    }
    .app-badge-warning {
      background-color: var(--status-warning-bg, #FFFBEB) !important;
      color: var(--status-warning-text, #92400E) !important;
      border-color: var(--status-warning-border, #FDE68A) !important;
    }
    .app-badge-danger {
      background-color: var(--status-danger-bg, #FEF2F2) !important;
      color: var(--status-danger-text, #991B1B) !important;
      border-color: var(--status-danger-border, #FECACA) !important;
    }
    .app-badge-historical {
      background-color: #EFF6FF !important;
      color: #1E40AF !important;
      border-color: #BFDBFE !important;
    }
    .app-badge-info {
      background-color: var(--status-info-bg, #EFF6FF) !important;
      color: var(--status-info-text, #1E40AF) !important;
      border-color: var(--status-info-border, #BFDBFE) !important;
    }
    .app-badge-neutral {
      background-color: var(--surface-secondary, #E9EFEB) !important;
      color: var(--text-primary, #111315) !important;
      border-color: var(--border-default, #D0DCD2) !important;
    }
  `]
})
export class BadgeComponent {
  readonly variant = input<BadgeVariant>('neutral');

  get badgeClasses(): string {
    switch (this.variant()) {
      case 'success':
        return 'bg-[#14532D] text-[#065F46] border-[#A7F3D0]';
      case 'warning':
        return 'bg-[#78350F] text-[#92400E] border-[#FDE68A]';
      case 'danger':
        return 'bg-[#7F1D1D] text-[#991B1B] border-[#FECACA]';
      case 'historical':
        return 'bg-[#1E3A8A] text-[#1E40AF] border-[#BFDBFE]';
      case 'info':
        return 'bg-[#1E3A8A] text-[#1E40AF] border-[#BFDBFE]';
      case 'neutral':
      default:
        return 'bg-[#E9EFEB] text-[#111315] border-[#D0DCD2]';
    }
  }

  get dotClasses(): string {
    switch (this.variant()) {
      case 'success':
        return 'bg-[#10B981]';
      case 'warning':
        return 'bg-[#F59E0B]';
      case 'danger':
        return 'bg-[#EF4444]';
      case 'historical':
      case 'info':
        return 'bg-[#3B82F6]';
      case 'neutral':
      default:
        return 'bg-[#8B9690]';
    }
  }
}
