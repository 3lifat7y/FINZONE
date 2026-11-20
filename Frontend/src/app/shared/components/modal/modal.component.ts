import { Component, input, output, HostListener, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Luxury Accessible Modal Dialog Primitive
 * Fully mobile responsive with edge-to-edge mobile fitting, 44px close target, and hidden scrollbars.
 * Adapts between Dark Purple in Dark Mode and Warm Cream in Light Mode.
 * Reference: Implementation-Plans/Frontend/05-SHARED-LAYOUT-AND-NAVIGATION/SHARED-COMPONENTS-PLAN.md
 */
@Component({
  selector: 'app-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    @if (isOpen()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto bg-[#100B18]/80 backdrop-blur-sm animate-fade-in modal-backdrop"
        (click)="handleBackdropClick($event)"
        role="dialog"
        aria-modal="true"
      >
        <div
          [ngClass]="sizeClasses"
          class="relative w-full rounded-2xl bg-[#30213D] border border-[#453157] text-[#F4EFF8] shadow-2xl overflow-hidden my-auto sm:my-8 modal-content-panel"
          (click)="$event.stopPropagation()"
        >
          <!-- Header -->
          <div class="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#453157] bg-[#1C1426]/50 modal-header-bar">
            <h2 class="text-base sm:text-lg font-bold text-[#F4EFF8] tracking-wide truncate modal-title">{{ title() }}</h2>
            <button
              type="button"
              (click)="closeModal()"
              class="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#B9AFC2] hover:text-[#F2BE45] p-2 rounded-xl hover:bg-[#30213D] transition-colors focus:outline-none focus:ring-2 focus:ring-[#D99B32] cursor-pointer modal-close-btn"
              title="إغلاق (Esc)"
              aria-label="إغلاق"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <!-- Body -->
          <div class="px-4 sm:px-6 py-4 sm:py-5 max-h-[calc(100dvh-140px)] overflow-y-auto touch-scroll modal-body">
            <ng-content></ng-content>
          </div>

          <!-- Footer (Optional) -->
          @if (hasFooter()) {
            <div class="flex flex-wrap items-center justify-end gap-2.5 sm:gap-3 px-4 sm:px-6 py-3 sm:py-4 border-t border-[#453157] bg-[#1C1426]/50 modal-footer-bar">
              <ng-content select="[modal-footer]"></ng-content>
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: [`
    :host-context([data-theme="light"]) {
      .modal-backdrop {
        background-color: rgba(41, 34, 27, 0.45) !important;
      }
      .modal-content-panel {
        background-color: var(--surface-card, #FFFFFF) !important;
        border-color: var(--border-default, #E7E3DA) !important;
        color: var(--text-primary, #29221B) !important;
        box-shadow: var(--overlay-shadow, 0 10px 32px rgba(41, 34, 27, 0.14)) !important;
      }
      .modal-header-bar,
      .modal-footer-bar {
        background-color: var(--surface-secondary, #F5F3EE) !important;
        border-color: var(--border-default, #E7E3DA) !important;
      }
      .modal-title {
        color: var(--text-primary, #29221B) !important;
      }
      .modal-close-btn {
        color: var(--text-secondary, #625B52) !important;
      }
      .modal-close-btn:hover {
        color: var(--accent-gold-hover, #A66A16) !important;
        background-color: var(--surface-hover, #EFECE5) !important;
      }
    }
  `]
})
export class ModalComponent {
  readonly isOpen = input<boolean>(false);
  readonly title = input<string>('');
  readonly size = input<'sm' | 'md' | 'lg' | 'xl'>('md');
  readonly hasFooter = input<boolean>(true);
  readonly closeOnBackdrop = input<boolean>(true);

  readonly closed = output<void>();

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen()) {
      this.closeModal();
    }
  }

  get sizeClasses(): string {
    switch (this.size()) {
      case 'sm':
        return 'max-w-md';
      case 'lg':
        return 'max-w-3xl';
      case 'xl':
        return 'max-w-5xl';
      case 'md':
      default:
        return 'max-w-xl';
    }
  }

  closeModal(): void {
    this.closed.emit();
  }

  handleBackdropClick(event: MouseEvent): void {
    if (this.closeOnBackdrop()) {
      this.closeModal();
    }
  }
}
