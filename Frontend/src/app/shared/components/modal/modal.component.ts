import { Component, input, output, HostListener, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Global Accessible Modal Dialog Primitive
 * Conforms to Global-Frontend-UI-UX-Design-System.md & Global-Frontend-Component-Catalog.md:
 * - Shell: 28px border-radius standard (rounded-[28px]).
 * - Dimmed backdrop: #17191C/65 without GPU blur.
 * - Header/Footer: Clean Soft Mint / Charcoal surfaces with subtle border dividers.
 * - Minimum 44px touch targets on close button.
 */
@Component({
  selector: 'app-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    @if (isOpen()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto bg-[#17191C]/65 modal-backdrop"
        (click)="handleBackdropClick($event)"
        role="dialog"
        aria-modal="true"
        dir="rtl"
      >
        <div
          [ngClass]="sizeClasses"
          class="relative w-full rounded-[28px] bg-[#FFFFFF] dark:bg-[#1C1F23] border border-[#E2E8E3] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] shadow-2xl overflow-hidden my-auto sm:my-8 modal-content-panel"
          (click)="$event.stopPropagation()"
        >
          <!-- Header -->
          <div class="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[#E2E8E3] dark:border-[#2D3339] bg-[#F3F5F3] dark:bg-[#17191C] modal-header-bar">
            <h2 class="text-base sm:text-lg font-bold text-[#111315] dark:text-[#F3F5F3] tracking-tight truncate modal-title">{{ title() }}</h2>
            <button
              type="button"
              (click)="closeModal()"
              class="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#5A6860] dark:text-[#8B9690] hover:text-[#111315] dark:hover:text-[#F3F5F3] p-2 rounded-full hover:bg-[#E9EFEB] dark:hover:bg-[#2C3036] focus:outline-none focus:ring-2 focus:ring-[#E9FF78] cursor-pointer modal-close-btn"
              title="إغلاق (Esc)"
              aria-label="إغلاق"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <!-- Body -->
          <div class="px-5 sm:px-6 py-5 max-h-[calc(100dvh-140px)] overflow-y-auto touch-scroll modal-body">
            <ng-content></ng-content>
          </div>

          <!-- Footer (Optional) -->
          @if (hasFooter()) {
            <div class="flex flex-wrap items-center justify-end gap-3 px-5 sm:px-6 py-4 border-t border-[#E2E8E3] dark:border-[#2D3339] bg-[#F3F5F3]/50 dark:bg-[#17191C]/50 modal-footer-bar">
              <ng-content select="[modal-footer]"></ng-content>
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: [`
    :host {
      display: block;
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
    if (this.closeOnBackdrop() && (event.target as HTMLElement).classList.contains('modal-backdrop')) {
      this.closeModal();
    }
  }
}
