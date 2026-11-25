import { Component, inject, output, HostListener, signal, computed, ElementRef, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { CairoDateService } from '../../core/services/cairo-date.service';
import { InactivityLockService } from '../../core/services/inactivity-lock.service';
import { PwaService } from '../../core/services/pwa.service';
import { ThemeService } from '../../core/services/theme.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';

import { StoreSwitcherComponent } from './store-switcher.component';

/**
 * Topbar / Header Component
 * Conforms to Global-Frontend-UI-UX-Design-System.md & Global-Frontend-Layout-and-Navigation.md:
 * - Clean Soft Mint / Off-White header surface (#F3F5F3 in Light Mode, #1C1F23 in Dark Mode).
 * - Exact center live Cairo clock with English numerals (0-9) and subtle separator.
 * - 44px minimum touch targets on theme switcher, store dropdown, and operator profile menu.
 */
@Component({
  selector: 'app-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, StoreSwitcherComponent],
  template: `
    <header class="relative h-16 px-3 sm:px-4 md:px-5 lg:px-6 bg-[#F3F5F3] dark:bg-[#1C1F23] flex items-center justify-between flex-shrink-0 z-30 text-[#111315] dark:text-[#F3F5F3] select-none" dir="rtl">
      <!-- Right (in RTL): Mobile Menu Toggle & Store Identity -->
      <div class="flex items-center gap-2 sm:gap-3 md:gap-3.5 z-10 min-w-0">
        <!-- Mobile/Small Tablet Toggle Button (44px min touch target) -->
        <button
          type="button"
          (click)="menuToggle.emit()"
          class="min-[680px]:hidden min-w-[44px] min-h-[44px] flex items-center justify-center p-2 rounded-full bg-[#E9EFEB] dark:bg-[#24272C] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] hover:bg-[#DFE7E1] dark:hover:bg-[#2C3036] cursor-pointer flex-shrink-0"
          title="القائمة الجانبية"
          aria-label="القائمة الجانبية"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <!-- Store Brand Identity (Arabic Only) -->
        <div class="min-w-0 truncate">
          <h2 class="text-xs sm:text-sm md:text-base font-bold text-[#111315] dark:text-[#F3F5F3] tracking-tight truncate max-w-[110px] min-[360px]:max-w-[140px] sm:max-w-[180px] md:max-w-[220px] lg:max-w-none font-sans">
            {{ storeDisplayName() }}
          </h2>
        </div>

        <!-- Store Switcher (Phase 04 - Active when multi-store) -->
        @if (authService.isMultiStore()) {
          <app-store-switcher />
        }
      </div>

      <!-- EXACT HORIZONTAL CENTER: Live Cairo Operational Date & Time (Anti-collision: shown on >=900px where sidebar+header have full clearance) -->
      <div class="hidden min-[900px]:flex min-[1180px]:absolute min-[1180px]:left-1/2 min-[1180px]:-translate-x-1/2 items-center gap-2 sm:gap-2.5 md:gap-3 px-3 sm:px-3.5 md:px-4 py-1.5 rounded-full bg-[#E9EFEB] dark:bg-[#24272C] border border-[#D0DCD2] dark:border-[#2D3339] shadow-xs text-xs z-10 pointer-events-none sm:pointer-events-auto">
        <!-- Cairo Date (Localized Arabic with English Digits — hidden on compact tablets under 880px to avoid collisions) -->
        <div class="hidden min-[880px]:flex items-center gap-1.5 text-[#5A6860] dark:text-[#9BAAA0]">
          <svg class="w-3.5 h-3.5 text-[#5A6860] dark:text-[#E9FF78] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <span class="whitespace-nowrap font-medium text-[#111315] dark:text-[#F3F5F3]">
            {{ cairoDate.currentDateFormatted() }}
          </span>
        </div>

        <!-- Subtle Visual Separator (hidden on compact tablets) -->
        <span class="w-1.5 h-1.5 rounded-full bg-[#8B9690] dark:bg-[#E9FF78] flex-shrink-0 hidden min-[880px]:inline" aria-hidden="true"></span>

        <!-- Cairo Time (English Digits — always visible and legible) -->
        <div class="flex items-center gap-1.5 text-[#111315] dark:text-[#E9FF78] font-mono">
          <span class="whitespace-nowrap font-bold tracking-wider">
            {{ cairoDate.currentTimeOnlyFormatted() }}
          </span>
        </div>
      </div>

      <!-- Left (in RTL): Independent Theme Toggle & Unified Admin Actions Dropdown -->
      <div class="flex items-center gap-2 sm:gap-3 z-10 flex-shrink-0 relative">
        <!-- Theme Toggle Button (Light/Dark Mode - Always visible and independent) -->
        <button
          type="button"
          (click)="theme.toggleTheme()"
          class="min-h-[44px] min-w-[44px] flex items-center justify-center p-2 rounded-full bg-[#E9EFEB] dark:bg-[#24272C] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#E9FF78] hover:bg-[#DFE7E1] dark:hover:bg-[#2C3036] transition-all cursor-pointer flex-shrink-0"
          [attr.title]="theme.isDarkMode() ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'"
          [attr.aria-label]="theme.isDarkMode() ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'"
          data-testid="theme-toggle-button"
        >
          @if (theme.isDarkMode()) {
            <svg class="w-5 h-5 text-[#E9FF78] transition-transform duration-300 hover:rotate-45" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          } @else {
            <svg class="w-5 h-5 text-[#111315] transition-transform duration-300 hover:-rotate-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
            </svg>
          }
        </button>

        <!-- Admin Actions Dropdown Wrapper -->
        <div class="relative">
          <!-- Dropdown Trigger Button -->
          <button
            type="button"
            (click)="toggleDropdown($event)"
            class="min-h-[34px] sm:min-h-[44px] flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1 sm:py-2 rounded-full bg-[#E9EFEB] dark:bg-[#24272C] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] hover:bg-[#DFE7E1] dark:hover:bg-[#2C3036] focus:outline-none focus:ring-2 focus:ring-[#E9FF78]/40 transition-all cursor-pointer flex-shrink-0"
            [attr.aria-expanded]="isDropdownOpen()"
            aria-haspopup="menu"
            aria-label="قائمة إجراءات المشغل والنظام"
            data-testid="admin-dropdown-trigger"
          >
            <!-- Online status green dot -->
            <span class="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.6)] flex-shrink-0" aria-hidden="true"></span>

            <!-- Trigger Label -->
            <span class="text-[11px] sm:text-xs font-bold font-sans flex items-center gap-1 sm:gap-1.5">
              <span class="text-[#111315] dark:text-[#E9FF78] font-bold truncate max-w-[70px] sm:max-w-[105px] md:max-w-[120px]">{{ authService.fullName() || 'المشغل' }}</span>
              <span class="text-[#5A6860] dark:text-[#9BAAA0] font-normal hidden sm:inline">·</span>
              <span class="text-[#111315] dark:text-[#F3F5F3] font-medium hidden sm:inline">
                {{ authService.isAdmin() ? 'مشرف عام' : 'كاشير' }}
              </span>
            </span>

            <!-- Chevron indicator -->
            <svg
              class="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#5A6860] dark:text-[#9BAAA0] transition-transform duration-200 transform"
              [class.rotate-180]="isDropdownOpen()"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          <!-- Dropdown Menu Panel -->
          @if (isDropdownOpen()) {
            <div
              class="absolute left-0 top-full mt-2 w-64 sm:w-72 max-w-[calc(100vw-1.5rem)] rounded-[24px] bg-[#FFFFFF] dark:bg-[#1C1F23] border border-[#E2E8E3] dark:border-[#2D3339] shadow-2xl p-2.5 z-50 animate-fade-in origin-top-left"
              role="menu"
              aria-orientation="vertical"
              aria-labelledby="admin-dropdown-trigger"
              data-testid="admin-dropdown-menu"
            >
              <!-- Dropdown Header Info / Operator Status -->
              <div class="px-3.5 py-2.5 rounded-2xl bg-[#E9EFEB] dark:bg-[#24272C] border border-[#D0DCD2] dark:border-[#2D3339] mb-2 flex items-center justify-between">
                <div class="flex items-center gap-2.5 min-w-0">
                  <div class="w-8 h-8 rounded-full bg-[#E9FF78] text-[#111315] flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
                    {{ (authService.fullName() || 'م').charAt(0) }}
                  </div>
                  <div class="truncate">
                    <p class="text-xs font-bold text-[#111315] dark:text-[#F3F5F3] leading-tight truncate">
                      {{ authService.fullName() || 'المستخدم' }}
                    </p>
                    <p class="text-[10px] text-[#5A6860] dark:text-[#9BAAA0] truncate">
                      {{ authService.phoneNumber() || '' }} · {{ authService.isAdmin() ? 'مشرف عام' : 'مشغل / كاشير' }}
                    </p>
                  </div>
                </div>
                <span class="flex items-center gap-1 text-[10px] text-[#065F46] dark:text-[#6EE7B7] bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 px-2 py-0.5 rounded-full font-bold shrink-0">
                  <span class="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse"></span>
                  متصل
                </span>
              </div>

              <!-- Menu Items List -->
              <div class="space-y-1" role="none">
                <!-- Action 1: قفل الطرفية – Lock Terminal -->
                <button
                  type="button"
                  role="menuitem"
                  (click)="onLockTerminalClick()"
                  class="w-full flex items-center justify-between p-2.5 rounded-xl text-right text-xs font-medium text-[#111315] dark:text-[#F3F5F3] hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/30 hover:text-[#991B1B] dark:hover:text-[#FCA5A5] border border-transparent transition-all cursor-pointer group focus:outline-none"
                  title="قفل الشاشة فوراً"
                  data-testid="lock-terminal-item"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <div class="w-8 h-8 rounded-full bg-[#FEF2F2] dark:bg-[#EF4444]/15 border border-[#FECACA] dark:border-[#EF4444]/30 text-[#EF4444] flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                      <svg class="w-4 h-4 text-[#EF4444]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                    </div>
                    <div class="truncate text-right">
                      <p class="font-bold text-[#111315] dark:text-[#F3F5F3] group-hover:text-[#991B1B] dark:group-hover:text-[#FCA5A5] transition-colors leading-tight">قفل الطرفية</p>
                      <p class="text-[10px] text-[#5A6860] dark:text-[#9BAAA0]">حماية الجلسة وقفل الشاشة</p>
                    </div>
                  </div>
                </button>

                <!-- Action 2: المستودعات – Warehouses (Only visible for operators with Sales permission) -->
                @if (authService.hasSection('Sales')) {
                  <button
                    type="button"
                    role="menuitem"
                    (click)="onWarehousesClick()"
                    class="w-full flex items-center justify-between p-2.5 rounded-xl text-right text-xs font-medium text-[#111315] dark:text-[#F3F5F3] hover:bg-[#FFFBEB] dark:hover:bg-[#78350F]/30 hover:text-[#92400E] dark:hover:text-[#FCD34D] border border-transparent transition-all cursor-pointer group focus:outline-none"
                    title="المستودعات والمسودات النشطة"
                    data-testid="warehouses-drafts-item"
                  >
                    <div class="flex items-center gap-2.5 min-w-0">
                      <div class="w-8 h-8 rounded-full bg-[#FFFBEB] dark:bg-[#F59E0B]/15 border border-[#FDE68A] dark:border-[#F59E0B]/30 text-[#F59E0B] flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                        <svg class="w-4 h-4 text-[#F59E0B]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                        </svg>
                      </div>
                      <div class="truncate text-right">
                        <p class="font-bold text-[#111315] dark:text-[#F3F5F3] group-hover:text-[#92400E] dark:group-hover:text-[#FCD34D] transition-colors leading-tight">المستودعات والمسودات</p>
                        <p class="text-[10px] text-[#5A6860] dark:text-[#9BAAA0]">عرض المستودعات والمسودات</p>
                      </div>
                    </div>
                  </button>
                }

                <!-- Action 3: تثبيت التطبيق – Install Application -->
                <button
                  type="button"
                  role="menuitem"
                  (click)="onInstallAppClick()"
                  class="w-full flex items-center justify-between p-2.5 rounded-xl text-right text-xs font-medium text-[#111315] dark:text-[#F3F5F3] hover:bg-[#E9EFEB] dark:hover:bg-[#2C3036] border border-transparent transition-all cursor-pointer group focus:outline-none"
                  title="تثبيت التطبيق على جهازك (PWA)"
                  data-testid="install-app-item"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <div class="w-8 h-8 rounded-full bg-[#E9FF78]/20 border border-[#E9FF78]/40 text-[#111315] dark:text-[#E9FF78] flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                      <svg class="w-4 h-4 text-[#111315] dark:text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                    </div>
                    <div class="truncate text-right">
                      <p class="font-bold text-[#111315] dark:text-[#F3F5F3] transition-colors leading-tight">تثبيت التطبيق</p>
                      <p class="text-[10px] text-[#5A6860] dark:text-[#9BAAA0]">تطبيق مستقل (Desktop / Mobile)</p>
                    </div>
                  </div>

                  @if (pwa.isStandalone()) {
                    <span class="px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[10px] font-bold text-[#065F46] flex-shrink-0">مثبت</span>
                  } @else if (pwa.canInstall() || (pwa.isIos() && !pwa.isStandalone())) {
                    <span class="px-2 py-0.5 rounded-full bg-[#E9FF78] text-[#111315] text-[10px] font-bold flex-shrink-0">تثبيت</span>
                  } @else {
                    <span class="px-2 py-0.5 rounded-full bg-[#E9EFEB] dark:bg-[#2D353D] border border-[#D0DCD2] dark:border-[#404951] text-[10px] text-[#5A6860] dark:text-[#9BAAA0] flex-shrink-0">PWA</span>
                  }
                </button>

                <!-- Action 4: تسجيل الخروج – Logout -->
                <button
                  type="button"
                  role="menuitem"
                  (click)="onLogoutClick()"
                  class="w-full flex items-center justify-between p-2.5 rounded-xl text-right text-xs font-medium text-[#111315] dark:text-[#F3F5F3] hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/30 hover:text-[#991B1B] dark:hover:text-[#FCA5A5] border border-transparent transition-all cursor-pointer group focus:outline-none"
                  title="تسجيل الخروج من النظام"
                  data-testid="logout-item"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <div class="w-8 h-8 rounded-full bg-[#FEF2F2] dark:bg-[#EF4444]/15 border border-[#FECACA] dark:border-[#EF4444]/30 text-[#EF4444] flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                      <svg class="w-4 h-4 text-[#EF4444]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                      </svg>
                    </div>
                    <div class="truncate text-right">
                      <p class="font-bold text-[#111315] dark:text-[#F3F5F3] group-hover:text-[#991B1B] dark:group-hover:text-[#FCA5A5] transition-colors leading-tight">تسجيل الخروج</p>
                      <p class="text-[10px] text-[#5A6860] dark:text-[#9BAAA0]">إنهاء الجلسة والعودة لشاشة الدخول</p>
                    </div>
                  </div>
                </button>
              </div>
            </div>
          }
        </div>
      </div>
    </header>
  `
})
export class HeaderComponent implements OnInit {
  readonly cairoDate = inject(CairoDateService);
  private readonly inactivityLock = inject(InactivityLockService);
  readonly pwa = inject(PwaService);
  readonly theme = inject(ThemeService);
  readonly authService = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly elementRef = inject(ElementRef);

  readonly menuToggle = output<void>();
  readonly draftsClick = output<void>();

  readonly isDropdownOpen = signal<boolean>(false);

  readonly storeDisplayName = computed(() => {
    const raw = this.authService.activeStore()?.storeName;
    if (!raw || raw.trim() === 'متجر تجريبي' || raw.trim() === 'demo-store') {
      return 'MONO';
    }
    return raw;
  });

  ngOnInit(): void {
    if (this.authService.isAuthenticated()) {
      this.authService.getCurrentUser().subscribe({
        error: () => {}
      });
    }
  }

  toggleDropdown(event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.isDropdownOpen.update(open => !open);
  }

  closeDropdown(): void {
    this.isDropdownOpen.set(false);
  }

  onLockTerminalClick(): void {
    this.closeDropdown();
    this.inactivityLock.executeLock('Manual');
  }

  onWarehousesClick(): void {
    this.closeDropdown();
    this.draftsClick.emit();
  }

  onInstallAppClick(): void {
    this.closeDropdown();
    this.pwa.promptInstall();
  }

  onLogoutClick(): void {
    this.closeDropdown();
    this.authService.logout();
    this.toast.showInfo('تم تسجيل الخروج بنجاح من نقطة البيع.');
    this.router.navigate(['/login']);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.isDropdownOpen() && !this.elementRef.nativeElement.contains(event.target)) {
      this.closeDropdown();
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isDropdownOpen()) {
      this.closeDropdown();
    }
  }
}
