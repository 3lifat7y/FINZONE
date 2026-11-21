import { Component, input, output, HostListener, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Global Slide-Out Drawer Primitive
 * Conforms to Global-Frontend-UI-UX-Design-System.md & Global-Frontend-Component-Catalog.md:
 * - Trailing edge slide-out panel (right in RTL, left in LTR).
 * - Dimmed backdrop: #17191C/65 without GPU blur.
 * - Surface: Crisp White #FFFFFF / Dark Charcoal #1C1F23 with subtle border.
 * - 44px minimum touch targets on close trigger.
 */
@Component({
  selector: 'app-drawer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    @if (isOpen()) {
      <div
        class="fixed inset-0 z-50 overflow-hidden bg-[#17191C]/65 drawer-backdrop"
        (click)="closeDrawer()"
        role="dialog"
        aria-modal="true"
        dir="rtl"
      >
        <div class="fixed inset-y-0 right-0 flex max-w-full pl-0 sm:pl-10">
          <div
            [ngClass]="widthClass"
            class="w-screen bg-[#FFFFFF] dark:bg-[#1C1F23] border-l border-[#E2E8E3] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] shadow-2xl flex flex-col justify-between drawer-panel"
            (click)="$event.stopPropagation()"
          >
            <!-- Header -->
            <div class="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[#E2E8E3] dark:border-[#2D3339] bg-[#F3F5F3] dark:bg-[#17191C] drawer-header">
              <h2 class="text-sm sm:text-base font-bold text-[#111315] dark:text-[#F3F5F3] truncate drawer-title">{{ title() }}</h2>
              <button
                type="button"
                (click)="closeDrawer()"
                class="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#5A6860] dark:text-[#8B9690] hover:text-[#111315] dark:hover:text-[#F3F5F3] p-2 rounded-full hover:bg-[#E9EFEB] dark:hover:bg-[#2C3036] cursor-pointer drawer-close-btn"
                title="إغلاق (Esc)"
                aria-label="إغلاق"
              >
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <!-- Content Area -->
            <div class="flex-1 overflow-y-auto p-5 sm:p-6 touch-scroll drawer-content">
              <ng-content></ng-content>
            </div>

            <!-- Optional Footer -->
            <div class="p-4 sm:p-5 border-t border-[#E2E8E3] dark:border-[#2D3339] bg-[#F3F5F3]/50 dark:bg-[#17191C]/50 drawer-footer">
              <ng-content select="[drawer-footer]"></ng-content>
            </div>
          </div>
        </div>
      </div>
    }
  `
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
        return 'max-w-xs';
      case 'lg':
        return 'max-w-xl';
      case 'md':
      default:
        return 'max-w-md';
    }
  }

  closeDrawer(): void {
    this.closed.emit();
  }
}
