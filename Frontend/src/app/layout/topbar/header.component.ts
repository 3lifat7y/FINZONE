import { Component, inject, output, HostListener, signal, ElementRef, OnInit, ChangeDetectionStrategy } from '@angular/core';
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
 * Persistent operational header displaying Store Identity, centered live Cairo clock
 * with separate English date & time, independent Dark/Light Mode toggle,
 * and unified Admin / Operator actions dropdown menu (User identity, Lock Terminal, Warehouses/Drafts F7, Install App PWA, Logout).
 */
@Component({
  selector: 'app-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, StoreSwitcherComponent],
  template: `
    <header class="relative h-16 px-3 sm:px-4 md:px-6 bg-[#1C1426] border-b border-[#453157] flex items-center justify-between flex-shrink-0 z-30 text-[#F4EFF8] select-none" dir="rtl">
      <!-- Right (in RTL): Mobile Menu Toggle & Store Identity -->
      <div class="flex items-center gap-2 sm:gap-3 md:gap-4 z-10 min-w-0">
        <!-- Mobile/Tablet Toggle Button (44px min touch target) -->
        <button
          type="button"
          (click)="menuToggle.emit()"
          class="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center p-2 rounded-xl bg-[#30213D] border border-[#453157] text-[#B9AFC2] hover:text-[#F2BE45] hover:bg-[#453157] cursor-pointer flex-shrink-0"
          title="القائمة الجانبية"
          aria-label="القائمة الجانبية"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <!-- Store Brand Identity (Arabic Only) -->
        <div class="min-w-0 truncate">
          <h2 class="text-xs sm:text-sm md:text-base font-bold text-[#F4EFF8] tracking-wide truncate max-w-[130px] min-[360px]:max-w-[170px] sm:max-w-none font-sans">
            {{ authService.activeStore()?.storeName || 'FINZONE' }}
          </h2>
        </div>

        <!-- Store Switcher (Phase 04) -->
        <app-store-switcher />
      </div>

      <!-- EXACT HORIZONTAL CENTER: Live Cairo Operational Date & Time (English Numerals 0-9) -->
      <div class="hidden sm:flex absolute left-1/2 -translate-x-1/2 items-center gap-3 px-3.5 py-1.5 rounded-xl bg-[#30213D]/70 border border-[#453157] shadow-inner text-xs z-10 pointer-events-none sm:pointer-events-auto">
        <!-- Cairo Date (Localized Arabic with English Digits) -->
        <div class="flex items-center gap-1.5 text-[#E2D9EC]">
          <svg class="w-3.5 h-3.5 text-[#F2BE45]/90 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <span class="whitespace-nowrap font-medium text-[#F4EFF8]">
            {{ cairoDate.currentDateFormatted() }}
          </span>
        </div>

        <!-- Subtle Visual Separator -->
        <span class="w-1.5 h-1.5 rounded-full bg-[#F2BE45]/60 flex-shrink-0" aria-hidden="true"></span>

        <!-- Cairo Time (English Digits) -->
        <div class="flex items-center gap-1.5 text-[#F2BE45] font-mono">
          <svg class="w-3.5 h-3.5 text-[#F2BE45] flex-shrink-0 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span class="whitespace-nowrap font-semibold tracking-wider">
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
          class="min-h-[44px] min-w-[44px] flex items-center justify-center p-2 rounded-xl bg-[#30213D] border border-[#453157] text-[#F2BE45] hover:bg-[#453157] transition-all cursor-pointer flex-shrink-0"
          [attr.title]="theme.isDarkMode() ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'"
          [attr.aria-label]="theme.isDarkMode() ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'"
          data-testid="theme-toggle-button"
        >
          @if (theme.isDarkMode()) {
            <svg class="w-5 h-5 text-[#F2BE45] transition-transform duration-300 hover:rotate-45" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          } @else {
            <svg class="w-5 h-5 text-[#D99B32] transition-transform duration-300 hover:-rotate-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
            class="min-h-[44px] flex items-center gap-2 px-3 py-2 rounded-xl bg-[#30213D] border border-[#453157] text-[#F4EFF8] hover:bg-[#453157] hover:border-[#5D4375] focus:outline-none focus:ring-2 focus:ring-[#F2BE45]/50 transition-all cursor-pointer flex-shrink-0"
            [attr.aria-expanded]="isDropdownOpen()"
            aria-haspopup="menu"
            aria-label="قائمة إجراءات المشغل والنظام"
            data-testid="admin-dropdown-trigger"
          >
            <!-- Online status green dot -->
            <span class="w-2 h-2 rounded-full bg-[#22C55E] shadow-[0_0_8px_rgba(34,197,94,0.6)] flex-shrink-0" aria-hidden="true"></span>

            <!-- Trigger Label -->
            <span class="text-xs font-bold font-sans flex items-center gap-1.5">
              <span class="text-[#F2BE45] font-bold truncate max-w-[120px]">{{ authService.fullName() || 'المشغل' }}</span>
              <span class="text-[#B9AFC2] font-normal hidden min-[400px]:inline">·</span>
              <span class="text-[#F4EFF8] font-medium hidden min-[400px]:inline">
                {{ authService.isAdmin() ? 'مشرف عام' : 'كاشير' }}
              </span>
            </span>

            <!-- Chevron indicator -->
            <svg
              class="w-4 h-4 text-[#B9AFC2] transition-transform duration-200 transform"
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
              class="absolute left-0 top-full mt-2 w-64 sm:w-72 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-[#1C1426] border border-[#453157] shadow-2xl p-2 z-50 animate-fade-in origin-top-left"
              role="menu"
              aria-orientation="vertical"
              aria-labelledby="admin-dropdown-trigger"
              data-testid="admin-dropdown-menu"
            >
              <!-- Dropdown Header Info / Operator Status -->
              <div class="px-3 py-2 rounded-xl bg-[#30213D]/70 border border-[#453157]/60 mb-1.5 flex items-center justify-between">
                <div class="flex items-center gap-2 min-w-0">
                  <div class="w-8 h-8 rounded-lg bg-[#F2BE45]/15 border border-[#F2BE45]/30 text-[#F2BE45] flex items-center justify-center font-bold text-xs shrink-0">
                    {{ (authService.fullName() || 'م').charAt(0) }}
                  </div>
                  <div class="truncate">
                    <p class="text-xs font-bold text-[#F4EFF8] leading-tight truncate">
                      {{ authService.fullName() || 'المستخدم' }}
                    </p>
                    <p class="text-[10px] text-[#B9AFC2] truncate">
                      {{ authService.phoneNumber() || '' }} · {{ authService.isAdmin() ? 'مشرف عام' : 'مشغل / كاشير' }}
                    </p>
                  </div>
                </div>
                <span class="flex items-center gap-1 text-[10px] text-[#22C55E] bg-[#22C55E]/10 border border-[#22C55E]/30 px-1.5 py-0.5 rounded-full font-medium shrink-0">
                  <span class="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse"></span>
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
                  class="w-full flex items-center justify-between p-2.5 rounded-xl text-right text-xs font-medium text-[#F4EFF8] hover:bg-[#7F1D1D]/30 hover:text-[#FEF2F2] border border-transparent hover:border-[#EF4444]/40 transition-all cursor-pointer group focus:outline-none focus:bg-[#7F1D1D]/30"
                  title="قفل الشاشة فوراً"
                  data-testid="lock-terminal-item"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <div class="w-8 h-8 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/30 text-[#EF4444] flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                      <svg class="w-4 h-4 text-[#EF4444]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                    </div>
                    <div class="truncate text-right">
                      <p class="font-bold text-[#F4EFF8] group-hover:text-[#FCA5A5] transition-colors leading-tight">قفل الطرفية</p>
                      <p class="text-[10px] text-[#B9AFC2]">حماية الجلسة وقفل الشاشة</p>
                    </div>
                  </div>
                </button>

                <!-- Action 2: المستودعات – Warehouses (Only visible for operators with Sales permission) -->
                @if (authService.hasSection('Sales')) {
                  <button
                    type="button"
                    role="menuitem"
                    (click)="onWarehousesClick()"
                    class="w-full flex items-center justify-between p-2.5 rounded-xl text-right text-xs font-medium text-[#F4EFF8] hover:bg-[#78350F]/40 hover:text-[#FEF3C7] border border-transparent hover:border-[#F59E0B]/40 transition-all cursor-pointer group focus:outline-none focus:bg-[#78350F]/40"
                    title="المستودعات والمسودات النشطة"
                    data-testid="warehouses-drafts-item"
                  >
                    <div class="flex items-center gap-2.5 min-w-0">
                      <div class="w-8 h-8 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                        <svg class="w-4 h-4 text-[#F59E0B]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                        </svg>
                      </div>
                      <div class="truncate text-right">
                        <p class="font-bold text-[#F4EFF8] group-hover:text-[#FCD34D] transition-colors leading-tight">المستودعات والمسودات</p>
                        <p class="text-[10px] text-[#B9AFC2]">عرض المستودعات والمسودات</p>
                      </div>
                    </div>
                  </button>
                }

                <!-- Action 3: تثبيت التطبيق – Install Application -->
                <button
                  type="button"
                  role="menuitem"
                  (click)="onInstallAppClick()"
                  class="w-full flex items-center justify-between p-2.5 rounded-xl text-right text-xs font-medium text-[#F4EFF8] hover:bg-[#30213D] hover:text-[#F2BE45] border border-transparent hover:border-[#F2BE45]/30 transition-all cursor-pointer group focus:outline-none focus:bg-[#30213D]"
                  title="تثبيت التطبيق على جهازك (PWA)"
                  data-testid="install-app-item"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <div class="w-8 h-8 rounded-lg bg-[#F2BE45]/15 border border-[#F2BE45]/30 text-[#F2BE45] flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                      <svg class="w-4 h-4 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                    </div>
                    <div class="truncate text-right">
                      <p class="font-bold text-[#F4EFF8] group-hover:text-[#F2BE45] transition-colors leading-tight">تثبيت التطبيق</p>
                      <p class="text-[10px] text-[#B9AFC2]">تطبيق مستقل (Desktop / Mobile)</p>
                    </div>
                  </div>

                  @if (pwa.isStandalone()) {
                    <span class="px-1.5 py-0.5 rounded bg-[#22C55E]/15 border border-[#22C55E]/30 text-[10px] font-bold text-[#22C55E] flex-shrink-0">مثبت</span>
                  } @else if (pwa.canInstall() || (pwa.isIos() && !pwa.isStandalone())) {
                    <span class="px-1.5 py-0.5 rounded bg-[#F2BE45] text-[#1C1426] text-[10px] font-bold flex-shrink-0">تثبيت</span>
                  } @else {
                    <span class="px-1.5 py-0.5 rounded bg-[#30213D] border border-[#453157] text-[10px] text-[#B9AFC2] flex-shrink-0">PWA</span>
                  }
                </button>

                <!-- Action 4: تسجيل الخروج – Logout -->
                <button
                  type="button"
                  role="menuitem"
                  (click)="onLogoutClick()"
                  class="w-full flex items-center justify-between p-2.5 rounded-xl text-right text-xs font-medium text-[#F4EFF8] hover:bg-[#7F1D1D]/30 hover:text-[#FEF2F2] border border-transparent hover:border-[#EF4444]/40 transition-all cursor-pointer group focus:outline-none focus:bg-[#7F1D1D]/30"
                  title="تسجيل الخروج من النظام"
                  data-testid="logout-item"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <div class="w-8 h-8 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/30 text-[#EF4444] flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                      <svg class="w-4 h-4 text-[#EF4444]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                      </svg>
                    </div>
                    <div class="truncate text-right">
                      <p class="font-bold text-[#F4EFF8] group-hover:text-[#FCA5A5] transition-colors leading-tight">تسجيل الخروج</p>
                      <p class="text-[10px] text-[#B9AFC2]">إنهاء الجلسة والعودة لشاشة الدخول</p>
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
    this.executeManualLock();
  }

  onWarehousesClick(): void {
    this.closeDropdown();
    this.draftsClick.emit();
  }

  async onInstallAppClick(): Promise<void> {
    this.closeDropdown();

    if (this.pwa.isStandalone()) {
      this.toast.showInfo('تطبيق FINZONE POS مثبت بالفعل ويعمل في الوضع المستقل.');
      return;
    }

    if (this.pwa.canInstall() || (this.pwa.isIos() && !this.pwa.isStandalone())) {
      await this.pwa.promptInstall();
      return;
    }

    this.toast.showInfo('لتثبيت التطبيق، يمكنك استخدام خيار "تثبيت" من شريط عنوان المتصفح أو قائمة الخيارات (Chrome / Edge).');
  }

  onLogoutClick(): void {
    this.closeDropdown();
    this.authService.logout();
    this.toast.info('تم تسجيل الخروج بنجاح');
    this.router.navigate(['/login']);
  }

  executeManualLock(): void {
    this.inactivityLock.executeLock('Manual');
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.isDropdownOpen()) {
      return;
    }
    const target = event.target as Node;
    if (target && !this.elementRef.nativeElement.contains(target)) {
      this.closeDropdown();
    }
  }

  @HostListener('document:keydown', ['$event'])
  handleGlobalShortcuts(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.isDropdownOpen()) {
      this.closeDropdown();
      return;
    }

    if ((event.ctrlKey || event.metaKey) && (event.key === 'l' || event.key === 'L')) {
      event.preventDefault();
      this.closeDropdown();
      this.executeManualLock();
    }
  }
}
