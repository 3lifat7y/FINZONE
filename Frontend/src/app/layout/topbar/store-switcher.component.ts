import { Component, inject, signal, computed, HostListener, ElementRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { BadgeComponent } from '../../shared/components/badge/badge.component';

/**
 * Topbar Store Switcher Component (Phase 04)
 * Conforms strictly to Global-Frontend-UI-UX-Design-System.md:
 * - Single-Store: Static pill badge with Soft Mint surface & Store icon.
 * - Multi-Store: Interactive dropdown pill with 44px touch target, floating menu card,
 *   role badge, and active store indicator. Calls authService.switchStore(tenantId).
 */
@Component({
  selector: 'app-store-switcher',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, BadgeComponent],
  template: `
    <div class="relative inline-flex items-center" dir="rtl">
      @if (auth.isMultiStore()) {
        <!-- Interactive Multi-Store Dropdown Button (44px min touch target) -->
        <button
          type="button"
          (click)="toggleDropdown($event)"
          class="min-h-[44px] px-4 py-1.5 rounded-full flex items-center gap-2 text-xs font-semibold
                 bg-[#E9EFEB] dark:bg-[#24272C] text-[#111315] dark:text-[#F3F5F3]
                 border border-[#D0DCD2] dark:border-[#2D3339]
                 hover:border-[#E9FF78] dark:hover:border-[#E9FF78]
                 transition-all cursor-pointer shadow-sm focus:outline-none"
          [attr.aria-expanded]="isOpen()"
          aria-haspopup="listbox"
          title="تبديل الفرع النشط"
        >
          <!-- Store Icon -->
          <svg class="w-4 h-4 text-[#5A6860] dark:text-[#E9FF78] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>

          <!-- Active Store Name -->
          <span class="max-w-[120px] sm:max-w-[160px] truncate">
            {{ sanitizeStoreName(auth.activeStore()?.storeName) }}
          </span>

          <!-- Chevron Indicator -->
          <svg
            class="w-3.5 h-3.5 text-[#5A6860] dark:text-[#9BAAA0] transition-transform duration-200 flex-shrink-0"
            [class.rotate-180]="isOpen()"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        <!-- Floating Dropdown Menu Card -->
        @if (isOpen()) {
          <div
            class="absolute top-full right-0 mt-2 w-72 rounded-[24px] bg-[#FFFFFF] dark:bg-[#1C1F23]
                   border border-[#E2E8E3] dark:border-[#2D3339] shadow-2xl z-50 p-2.5 overflow-hidden animate-fade-in"
            role="listbox"
          >
            <div class="px-3 py-2 text-[11px] font-bold text-[#5A6860] dark:text-[#9BAAA0] border-b border-[#E2E8E3] dark:border-[#2D3339] mb-1.5">
              الفروع والمتاجر المصرح بها
            </div>

            <div class="space-y-1 max-h-60 overflow-y-auto">
              @for (store of auth.availableStores(); track store.tenantId) {
                <button
                  type="button"
                  (click)="onSelectStore(store.tenantId)"
                  [disabled]="isSwitching()"
                  class="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2 text-right text-xs
                         transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed
                         hover:bg-[#F3F5F3] dark:hover:bg-[#24272C]"
                  [class.bg-[#E9EFEB]]="store.isCurrent"
                  [class.dark:bg-[#2D353D]]="store.isCurrent"
                >
                  <div class="flex items-center gap-2 min-w-0">
                    <!-- Store Checkmark -->
                    @if (store.isCurrent) {
                      <svg class="w-4 h-4 text-[#10B981] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7" />
                      </svg>
                    } @else {
                      <span class="w-4 h-4 flex-shrink-0"></span>
                    }

                    <div class="min-w-0">
                      <p class="font-bold text-[#111315] dark:text-[#F3F5F3] truncate">
                        {{ sanitizeStoreName(store.storeName) }}
                      </p>
                      <p class="text-[10px] text-[#5A6860] dark:text-[#9BAAA0] font-mono">
                        {{ store.tenantId.substring(0, 8) }}...
                      </p>
                    </div>
                  </div>

                  <!-- Store Role Badge -->
                  <app-badge [variant]="store.role === 'TenantOwner' ? 'success' : 'neutral'">
                    {{ getRoleLabel(store.role) }}
                  </app-badge>
                </button>
              }
            </div>

            @if (isSwitching()) {
              <div class="mt-2 pt-2 border-t border-[#E2E8E3] dark:border-[#2D3139] flex items-center justify-center gap-2 text-xs text-[#5A6860] dark:text-[#8E9B93]">
                <svg class="w-3.5 h-3.5 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                <span>جارٍ تبديل المتجر...</span>
              </div>
            }
          </div>
        }
      } @else {
        <!-- Single-Store Operator Pill Badge (Static) -->
        <div
          class="min-h-[36px] px-3.5 py-1 rounded-full inline-flex items-center gap-2 text-xs font-semibold
                 bg-[#E9EFEB] dark:bg-[#24272C] text-[#111315] dark:text-[#F3F5F3]
                 border border-[#D0DCD2] dark:border-[#2D3339] select-none"
          title="المتجر الحالي"
        >
          <svg class="w-3.5 h-3.5 text-[#5A6860] dark:text-[#E9FF78] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
          <span class="max-w-[140px] truncate">
            {{ sanitizeStoreName(auth.activeStore()?.storeName) }}
          </span>
        </div>
      }
    </div>
  `
})
export class StoreSwitcherComponent {
  readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly elementRef = inject(ElementRef);

  readonly isOpen = signal<boolean>(false);
  readonly isSwitching = signal<boolean>(false);

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.isOpen() && !this.elementRef.nativeElement.contains(event.target)) {
      this.isOpen.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen()) {
      this.isOpen.set(false);
    }
  }

  sanitizeStoreName(name?: string | null): string {
    if (!name || name.trim() === 'متجر تجريبي' || name.trim() === 'demo-store') {
      return 'الفرع الرئيسي';
    }
    return name;
  }

  toggleDropdown(event: MouseEvent): void {
    event.stopPropagation();
    this.isOpen.update(prev => !prev);
  }

  onSelectStore(targetTenantId: string): void {
    if (this.isSwitching()) return;

    const currentTenant = this.auth.tenantId();
    if (currentTenant && currentTenant.toLowerCase() === targetTenantId.toLowerCase()) {
      this.isOpen.set(false);
      return;
    }

    this.isSwitching.set(true);

    this.auth.switchStore(targetTenantId).subscribe({
      next: (res) => {
        this.isSwitching.set(false);
        this.isOpen.set(false);
        this.toast.showSuccess('تم تبديل المتجر بنجاح');
        this.reloadPage();
      },
      error: (err) => {
        this.isSwitching.set(false);
        const detail = err.parsedError?.detail || 'فشل تبديل المتجر، يرجى المحاولة لاحقاً';
        this.toast.showError(detail);
      }
    });
  }

  reloadPage(): void {
    // Avoid triggering full page reload in Karma / Jasmine test runners
    if (typeof window !== 'undefined' && !(window as any).__karma__) {
      window.location.reload();
    }
  }

  getRoleLabel(role: string): string {
    switch (role) {
      case 'TenantOwner':
        return 'مالك المتجر';
      case 'StoreManager':
        return 'مدير فرع';
      case 'Cashier':
        return 'كاشير';
      case 'StockClerk':
        return 'أمين مخزن';
      case 'Admin':
        return 'مدير عام';
      default:
        return role;
    }
  }
}
