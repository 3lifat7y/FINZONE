import { Component, input, output, HostListener, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Slide-Over Drawer Primitive
 * Used for Active Sales Drafts Drawer, quick cart review, and mobile navigation.
 * Fully responsive on mobile with 0-margin edge alignment, 44px close target, and hidden scrollbars.
 * Adapts between Dark Purple in Dark Mode and Warm Cream in Light Mode.
 * Reference: Implementation-Plans/Frontend/05-SHARED-LAYOUT-AND-NAVIGATION/SHARED-COMPONENTS-PLAN.md
 */
@Component({
  selector: 'app-drawer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    @if (isOpen()) {
      <div
        class="fixed inset-0 z-50 overflow-hidden bg-[#100B18]/80 backdrop-blur-sm animate-fade-in drawer-backdrop"
        (click)="closeDrawer()"
        role="dialog"
        aria-modal="true"
      >
        <div class="fixed inset-y-0 right-0 flex max-w-full pl-0 sm:pl-10">
          <div
            [ngClass]="widthClass"
            class="w-screen bg-[#1C1426] border-l border-[#453157] text-[#F4EFF8] shadow-2xl flex flex-col justify-between drawer-panel"
            (click)="$event.stopPropagation()"
          >
            <!-- Header -->
            <div class="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#453157] bg-[#30213D]/40 drawer-header">
              <h2 class="text-sm sm:text-base font-bold text-[#F4EFF8] truncate drawer-title">{{ title() }}</h2>
              <button
                type="button"
                (click)="closeDrawer()"
                class="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#B9AFC2] hover:text-[#F2BE45] p-2 rounded-xl hover:bg-[#30213D] transition-colors cursor-pointer drawer-close-btn"
                title="إغلاق (Esc)"
                aria-label="إغلاق"
              >
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <!-- Content Area -->
            <div class="flex-1 overflow-y-auto p-4 sm:p-6 touch-scroll drawer-content">
              <ng-content></ng-content>
            </div>

            <!-- Optional Footer -->
            <div class="p-3.5 sm:p-4 border-t border-[#453157] bg-[#30213D]/40 drawer-footer">
              <ng-content select="[drawer-footer]"></ng-content>
            </div>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    :host-context([data-theme="light"]) {
      .drawer-backdrop {
        background-color: rgba(41, 34, 27, 0.45) !important;
      }
      .drawer-panel {
        background-color: var(--surface-card, #FFFFFF) !important;
        border-color: var(--border-default, #E7E3DA) !important;
        color: var(--text-primary, #29221B) !important;
      }
      .drawer-header,
      .drawer-footer {
        background-color: var(--surface-secondary, #F5F3EE) !important;
        border-color: var(--border-default, #E7E3DA) !important;
      }
      .drawer-title {
        color: var(--text-primary, #29221B) !important;
      }
      .drawer-close-btn {
        color: var(--text-secondary, #625B52) !important;
      }
      .drawer-close-btn:hover {
        color: var(--accent-gold-hover, #A66A16) !important;
        background-color: var(--surface-hover, #EFECE5) !important;
      }
    }
  `]
})
export class DrawerComponent {
  readonly isOpen = input<boolean>(false);
  readonly title = input<string>('');
  readonly width = input<'sm' | 'md' | 'lg'>('md');

  readonly closed = output<void>();

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen()) {
      this.closeDrawer();
    }
  }

  get widthClass(): string {
    switch (this.width()) {
      case 'sm':
        return 'max-w-xs sm:max-w-xs';
      case 'lg':
        return 'max-w-full sm:max-w-xl';
      case 'md':
      default:
        return 'max-w-full sm:max-w-md';
    }
  }

  closeDrawer(): void {
    this.closed.emit();
  }
}
