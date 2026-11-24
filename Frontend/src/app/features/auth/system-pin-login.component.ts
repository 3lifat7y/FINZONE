import {
  Component,
  inject,
  signal,
  computed,
  OnInit,
  AfterViewInit,
  OnDestroy,
  ElementRef,
  viewChild,
  HostListener,
  ChangeDetectorRef,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { LockService } from '../../core/services/lock.service';
import { SessionRestorationService } from '../../core/services/session-restoration.service';
import { ToastService } from '../../core/services/toast.service';
import { InactivityLockService } from '../../core/services/inactivity-lock.service';
import { PullToRefreshIndicatorComponent } from '../../shared/components/pull-to-refresh/pull-to-refresh-indicator.component';
import { PullToRefreshService } from '../../core/services/pull-to-refresh.service';
import { ThemeService } from '../../core/services/theme.service';
import { BrandLogoComponent } from '../../shared/components/brand-logo/brand-logo.component';
import { BadgeComponent } from '../../shared/components/badge/badge.component';

/**
 * System PIN Login & Terminal Unlock Component
 * Dual-Mode layout for MONO platform:
 * - Mode A (Terminal PIN Unlock): When an authenticated session is locked (inactivity, manual lock, or app restart).
 *   Displays operator avatar, name, role, store name, 4-digit PIN dots indicator, 52px touch numeric keypad,
 *   and quick fallback to Phone + Password.
 * - Mode B (Phone & Password Login): For initial sign-in, unauthenticated terminals, or explicit Logout.
 */
@Component({
  selector: 'app-system-pin-login',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    PullToRefreshIndicatorComponent,
    BrandLogoComponent,
    BadgeComponent
  ],
  template: `
    <div #loginContainer id="loginContainer" class="min-h-[100dvh] w-full bg-[#AAB8AF] dark:bg-[#0F1113] text-[#111315] dark:text-[#F3F5F3] flex flex-col justify-center py-6 px-4 relative overflow-x-hidden overflow-y-auto select-none pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]" dir="rtl">
      <!-- Fixed Global Viewport Theme Toggle (Consistent Top-Left Position) -->
      <button
        type="button"
        (click)="theme.toggleTheme()"
        class="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-[max(0.75rem,env(safe-area-inset-left))] z-50 min-h-[44px] min-w-[44px] flex items-center justify-center p-2.5 rounded-full bg-white dark:bg-[#242A30] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#E9FF78] hover:bg-[#E9EFEB] dark:hover:bg-[#2C3036] transition-all cursor-pointer shadow-sm focus:outline-none focus:ring-2 focus:ring-[#E9FF78]"
        [attr.title]="theme.isDarkMode() ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'"
        [attr.aria-label]="theme.isDarkMode() ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'"
        data-testid="global-theme-toggle"
      >
        @if (theme.isDarkMode()) {
          <svg class="w-5 h-5 text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
          </svg>
        } @else {
          <svg class="w-5 h-5 text-[#111315]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
          </svg>
        }
      </button>

      <!-- Mobile & PWA Pull-to-Refresh Indicator -->
      <div class="w-full absolute top-2 inset-x-0 z-50 flex justify-center pointer-events-none">
        <app-pull-to-refresh-indicator />
      </div>

      <!-- Centered Authentication Card -->
      <main class="w-full max-w-[420px] m-auto bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-xl rounded-3xl p-6 sm:p-8 relative">

        <!-- MONO Official Brand Logo Header -->
        <div class="text-center mb-5 flex flex-col items-center justify-center">
          <div class="h-12 sm:h-14 flex items-center justify-center mb-1">
            <app-brand-logo size="xl" />
          </div>
          <p class="text-xs sm:text-sm text-[#5A6860] dark:text-[#9BAAA0] font-medium font-sans">
            {{ isTerminalUnlockMode() ? 'نقطة البيع مقفلة' : 'تسجيل الدخول إلى النظام' }}
          </p>
        </div>

        <!-- ================================================================= -->
        <!-- MODE A: TERMINAL PIN UNLOCK SCREEN (Active when session is locked) -->
        <!-- ================================================================= -->
        @if (isTerminalUnlockMode()) {
          <div class="flex flex-col items-center text-center animate-fade-in" data-testid="terminal-pin-unlock-section">
            
            <!-- Operator Identity Header -->
            <div class="flex flex-col items-center gap-1.5 mb-4">
              <!-- Initials Avatar -->
              <div
                class="w-14 h-14 rounded-full bg-[#E9FF78] text-[#17191C] font-black text-lg
                       flex items-center justify-center shadow-md border-2 border-white dark:border-[#2D3339]"
              >
                {{ userInitials() }}
              </div>

              <!-- Full Name & Role -->
              <h3 class="text-base font-bold text-[#111315] dark:text-[#F3F5F3] tracking-tight">
                {{ operatorName() }}
              </h3>

              <div class="flex items-center gap-2">
                <app-badge [variant]="operatorRole() === 'TenantOwner' ? 'success' : 'neutral'">
                  {{ getRoleLabel(operatorRole()) }}
                </app-badge>

                <span class="text-xs text-[#5A6860] dark:text-[#8E9B93]">
                  {{ activeStoreName() }}
                </span>
              </div>
            </div>

            <!-- Lockout Alert Banner (5 Failed Attempts) -->
            @if (isLockedOut()) {
              <div
                class="w-full p-3.5 mb-4 rounded-2xl bg-[#FFFBEB] dark:bg-[#2C2416]
                       border border-[#FCD34D] dark:border-[#684E1A] text-right"
                role="alert"
              >
                <div class="flex items-center gap-2 text-[#78350F] dark:text-[#FCD34D] text-xs font-bold mb-1">
                  <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <span>تم قفل الحساب مؤقتاً</span>
                </div>
                <p class="text-[11px] text-[#78350F] dark:text-[#FCD34D] leading-relaxed font-sans">
                  تم قفل حسابك لمدة {{ formattedLockoutTime() }} دقيقة لتكرار المحاولات الخاطئة.
                </p>
              </div>
            } @else {
              <p class="text-xs text-[#5A6860] dark:text-[#8E9B93] mb-3 font-sans">
                {{ configuredPinLength() ? 'أدخل رمز PIN الشخصي المكون من ' + configuredPinLength() + ' أرقام لإلغاء القفل' : 'أدخل رمز PIN الشخصي لإلغاء قفل نقطة البيع' }}
              </p>
            }

            @if (isPasswordUnlockActive()) {
              <!-- Unlock Terminal with Password Mode -->
              <div class="space-y-4 my-4" dir="rtl">
                <p class="text-xs text-[#5A6860] dark:text-[#8E9B93] mb-2 font-sans">
                  أدخل كلمة المرور الخاصة بحسابك لإلغاء قفل نقطة البيع
                </p>
                <div class="relative flex items-center">
                  <input
                    type="password"
                    [value]="unlockPassword()"
                    (input)="onUnlockPasswordInput($event)"
                    placeholder="كلمة المرور"
                    class="w-full px-4 py-2.5 bg-[#F3F5F3] dark:bg-[#121417] border border-[#D0DCD2] dark:border-[#2D3339] rounded-xl text-sm focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78]"
                    (keydown.enter)="submitUnlockWithPassword()"
                  />
                </div>

                <!-- Error Feedback Alert -->
                @if (errorMessage()) {
                  <div class="w-full py-2 px-3 my-2 rounded-xl bg-[#FDF2F2] dark:bg-[#2C1819] border border-[#FCA5A5] dark:border-[#5C2326] text-xs text-[#7F1D1D] dark:text-[#FCA5A5] flex items-center justify-center gap-1.5 font-sans">
                    <svg class="w-4 h-4 text-[#EF4444] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
                    </svg>
                    <span>{{ errorMessage() }}</span>
                  </div>
                }

                <button
                  type="button"
                  (click)="submitUnlockWithPassword()"
                  [disabled]="isLoading() || !unlockPassword()"
                  class="w-full min-h-[44px] py-2 px-4 rounded-full font-bold text-xs sm:text-sm text-[#111315] bg-[#E9FF78] hover:bg-[#D7EE58] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  @if (isLoading()) {
                    <div class="w-3.5 h-3.5 border-2 border-[#111315] border-t-transparent rounded-full animate-spin"></div>
                    <span>جاري التحقق...</span>
                  } @else {
                    <span>إلغاء القفل بكلمة المرور</span>
                  }
                </button>

                <button
                  type="button"
                  (click)="isPasswordUnlockActive.set(false)"
                  class="w-full min-h-[44px] px-4 py-2 rounded-full text-xs font-bold border border-[#D1D9D3] dark:border-[#3E454E] text-[#5A6860] dark:text-[#9BAAA0] hover:bg-[#F3F5F3] dark:hover:bg-[#26292E] transition-all cursor-pointer font-sans"
                >
                  العودة إلى إدخال رمز PIN
                </button>
              </div>
            } @else {
              <!-- Masked PIN Indicator: Dynamic circular dots based on configuredPinLength -->
              <div
                class="flex items-center justify-center gap-3.5 my-3"
                dir="ltr"
                [class.animate-shake]="shakeError()"
              >
                @for (i of pinDots(); track i) {
                  <div
                    class="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full transition-all duration-200 border"
                    [class.bg-[#E9FF78]]="enteredPin().length > i"
                    [class.border-[#E9FF78]]="enteredPin().length > i"
                    [class.shadow-sm]="enteredPin().length > i"
                    [class.scale-110]="enteredPin().length > i"
                    [class.bg-[#E2E8E3]]="enteredPin().length <= i"
                    [class.dark:bg-[#2C3036]]="enteredPin().length <= i"
                    [class.border-[#D1D9D3]]="enteredPin().length <= i"
                    [class.dark:border-[#3E454E]]="enteredPin().length <= i"
                  ></div>
                }
              </div>

              <!-- Error Feedback Alert -->
              @if (errorMessage()) {
                <div class="w-full py-2 px-3 my-2 rounded-xl bg-[#FDF2F2] dark:bg-[#2C1819] border border-[#FCA5A5] dark:border-[#5C2326] text-xs text-[#7F1D1D] dark:text-[#FCA5A5] flex items-center justify-center gap-1.5 font-sans">
                  <svg class="w-4 h-4 text-[#EF4444] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
                  </svg>
                  <span>{{ errorMessage() }}</span>
                </div>
              }

              <!-- Touch Numeric Keypad: 3x4 grid with 52px touch targets -->
              <div
                dir="ltr"
                class="grid grid-cols-3 gap-3 my-4"
                data-testid="terminal-pin-keypad"
                [class.opacity-40]="isLockedOut() || isLoading()"
                [class.pointer-events-none]="isLockedOut() || isLoading()"
              >
                @for (digit of ['1', '2', '3', '4', '5', '6', '7', '8', '9']; track digit) {
                  <button
                    type="button"
                    (click)="onPressDigit(digit)"
                    class="w-[52px] h-[52px] rounded-full flex items-center justify-center text-lg font-bold
                           bg-[#E9EFEB] dark:bg-[#26292E] text-[#111315] dark:text-[#F4EFF8]
                           hover:bg-[#DCE4DE] dark:hover:bg-[#34383F] active:scale-95
                           transition-all shadow-sm cursor-pointer focus:outline-none"
                  >
                    {{ digit }}
                  </button>
                }

                <!-- Backspace Button -->
                <button
                  type="button"
                  (click)="onBackspace()"
                  class="w-[52px] h-[52px] rounded-full flex items-center justify-center
                         bg-[#E9EFEB] dark:bg-[#26292E] text-[#5A6860] dark:text-[#8E9B93]
                         hover:bg-[#DCE4DE] dark:hover:bg-[#34383F] active:scale-95
                         transition-all shadow-sm cursor-pointer focus:outline-none"
                  title="حذف آخر رقم"
                  aria-label="حذف آخر رقم"
                >
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M3 12l6.414-6.414A2 2 0 0110.828 5H20a2 2 0 012 2v10a2 2 0 01-2 2h-9.172a2 2 0 01-1.414-.586L3 12z" />
                  </svg>
                </button>

                <!-- Digit 0 -->
                <button
                  type="button"
                  (click)="onPressDigit('0')"
                  class="w-[52px] h-[52px] rounded-full flex items-center justify-center text-lg font-bold
                         bg-[#E9EFEB] dark:bg-[#26292E] text-[#111315] dark:text-[#F4EFF8]
                         hover:bg-[#DCE4DE] dark:hover:bg-[#34383F] active:scale-95
                         transition-all shadow-sm cursor-pointer focus:outline-none"
                >
                  0
                </button>

                <!-- Clear Button -->
                <button
                  type="button"
                  (click)="onClearPin()"
                  class="w-[52px] h-[52px] rounded-full flex items-center justify-center text-xs font-bold
                         bg-[#E9EFEB] dark:bg-[#26292E] text-[#5A6860] dark:text-[#8E9B93]
                         hover:bg-[#DCE4DE] dark:hover:bg-[#34383F] active:scale-95
                         transition-all shadow-sm cursor-pointer focus:outline-none"
                  title="مسح"
                  aria-label="مسح"
                >
                  مسح
                </button>
              </div>

              <!-- Instant Unlock Action Button for 4-to-6 Digit PINs -->
              @if (enteredPin().length >= 4) {
                <button
                  type="button"
                  (click)="onConfirmSubmit()"
                  [disabled]="isLoading() || isLockedOut()"
                  class="w-full mt-2 min-h-[44px] py-2 px-4 rounded-full font-bold text-xs sm:text-sm
                         text-[#111315] bg-[#E9FF78] hover:bg-[#D7EE58] active:scale-95
                         transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer font-sans"
                  data-testid="pin-unlock-submit-btn"
                >
                  @if (isLoading()) {
                    <div class="w-3.5 h-3.5 border-2 border-[#111315] border-t-transparent rounded-full animate-spin"></div>
                    <span>جاري التحقق...</span>
                  } @else {
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z"/></svg>
                    <span>إلغاء قفل الطرفية</span>
                  }
                </button>
              }

              <!-- Unlock with Password Option -->
              <button
                type="button"
                (click)="isPasswordUnlockActive.set(true)"
                class="w-full mt-2 min-h-[44px] px-4 py-2 rounded-full text-xs font-bold
                       bg-[#F3F5F3] dark:bg-[#26292E]
                       text-[#111315] dark:text-[#F3F5F3]
                       border border-[#D1D9D3] dark:border-[#3E454E]
                       hover:bg-[#E9EFEB] dark:hover:bg-[#34383F]
                       transition-all cursor-pointer shadow-sm focus:outline-none font-sans"
              >
                إلغاء القفل بكلمة المرور
              </button>

              <!-- Fallback Button: Switch User / Phone + Password Login -->
              <button
                type="button"
                (click)="onFallbackToPassword()"
                class="w-full mt-2 min-h-[44px] px-4 py-2 rounded-full text-xs font-bold
                       border border-[#D1D9D3] dark:border-[#3E454E]
                       text-[#5A6860] dark:text-[#9BAAA0]
                       hover:text-[#111315] dark:hover:text-white
                       hover:bg-[#F3F5F3] dark:hover:bg-[#26292E]
                       transition-all cursor-pointer shadow-sm focus:outline-none font-sans"
                data-testid="switch-to-password-btn"
              >
                تسجيل الخروج والدخول بحساب آخر
              </button>
            }
          </div>
        }

        <!-- ================================================================= -->
        <!-- MODE B: PHONE & PASSWORD LOGIN FORM (For initial login or logout) -->
        <!-- ================================================================= -->
        @else {
          <!-- Conditional Lock Status Banner (DEC-13) -->
          @if (isLocked() || lockParam()) {
            <div class="mb-5 p-3 rounded-2xl bg-[#FFFBEB] dark:bg-[#2C2416] border border-[#FCD34D] dark:border-[#684E1A] text-xs flex items-start gap-2.5">
              <svg class="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
              <div>
                <p class="font-bold text-[#92400E] dark:text-[#FCD34D]">
                  {{ isAutoLock() ? 'تم قفل نقطة البيع تلقائياً لعدم النشاط' : 'تم قفل نقطة البيع يدوياً' }}
                </p>
                @if (lockedAtTime()) {
                  <p class="text-[11px] text-[#5A6860] dark:text-[#9BAAA0] mt-0.5">
                    وقت القفل: {{ lockedAtTime() }} (بتوقيت القاهرة)
                  </p>
                }
              </div>
            </div>
          }

          <!-- Phone & Password Login Form -->
          <form
            [formGroup]="loginForm"
            (ngSubmit)="onFormSubmit($event)"
            [class.animate-shake]="shakeError()"
            class="space-y-4 animate-fade-in"
            autocomplete="off"
          >
            <!-- Phone Number Input Field -->
            <div>
              <label for="phoneInput" class="block text-xs sm:text-sm font-bold text-[#111315] dark:text-[#F3F5F3] mb-1.5 text-right font-sans">
                رقم الهاتف المحمول <span class="text-[#EF4444]">*</span>
              </label>

              <div class="relative flex items-center">
                <input
                  id="phoneInput"
                  formControlName="phoneNumber"
                  type="tel"
                  inputmode="tel"
                  autocomplete="off"
                  placeholder="رقم الهاتف المكون من 11 رقم"
                  dir="ltr"
                  class="w-full pl-4 pr-10 py-2.5 sm:py-3 bg-[#F3F5F3] dark:bg-[#121417] border rounded-xl text-[#111315] dark:text-[#F3F5F3] font-mono text-left text-sm sm:text-base placeholder-[#8B9690] placeholder:font-sans transition-all focus:outline-none"
                  [ngClass]="{
                    'border-[#EF4444] focus:border-[#EF4444] focus:ring-2 focus:ring-[#EF4444]/20': hasPhoneError() || errorMessage(),
                    'border-[#D0DCD2] dark:border-[#2D3339] focus:border-[#17191C] dark:focus:border-[#E9FF78] focus:ring-2 focus:ring-[#E9FF78]/30': !hasPhoneError() && !errorMessage()
                  }"
                />

                <div class="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5A6860] dark:text-[#9BAAA0] pointer-events-none">
                  <svg class="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                  </svg>
                </div>
              </div>

              @if (hasPhoneError()) {
                <p class="text-[11px] text-[#EF4444] mt-1 text-right font-sans font-medium">
                  يرجى إدخال رقم هاتف محمول مصري صحيح (11 رقماً يبدأ بـ 01).
                </p>
              }
            </div>

            <!-- Password Input Field -->
            <div>
              <label for="passwordInput" class="block text-xs sm:text-sm font-bold text-[#111315] dark:text-[#F3F5F3] mb-1.5 text-right font-sans">
                كلمة المرور <span class="text-[#EF4444]">*</span>
              </label>

              <div class="relative flex items-center">
                <input
                  id="passwordInput"
                  formControlName="password"
                  [type]="showPassword() ? 'text' : 'password'"
                  autocomplete="new-password"
                  placeholder="••••••••"
                  dir="ltr"
                  class="w-full pl-10 pr-10 py-2.5 sm:py-3 bg-[#F3F5F3] dark:bg-[#121417] border rounded-xl text-[#111315] dark:text-[#F3F5F3] font-mono text-left text-sm sm:text-base placeholder-[#8B9690] transition-all focus:outline-none"
                  [ngClass]="{
                    'border-[#EF4444] focus:border-[#EF4444] focus:ring-2 focus:ring-[#EF4444]/20': hasPasswordError() || errorMessage(),
                    'border-[#D0DCD2] dark:border-[#2D3339] focus:border-[#17191C] dark:focus:border-[#E9FF78] focus:ring-2 focus:ring-[#E9FF78]/30': !hasPasswordError() && !errorMessage()
                  }"
                />

                <div class="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5A6860] dark:text-[#9BAAA0] pointer-events-none">
                  <svg class="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                </div>

                <button
                  type="button"
                  (click)="toggleShowPassword()"
                  class="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#5A6860] dark:text-[#9BAAA0] hover:text-[#111315] dark:hover:text-[#F3F5F3] p-1.5 rounded-lg transition-colors focus:outline-none"
                  title="إظهار / إخفاء كلمة المرور"
                  aria-label="إظهار أو إخفاء كلمة المرور"
                >
                  @if (showPassword()) {
                    <svg class="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                    </svg>
                  } @else {
                    <svg class="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  }
                </button>
              </div>

              @if (hasPasswordError()) {
                <p class="text-[11px] text-[#EF4444] mt-1 text-right font-sans font-medium">
                  كلمة المرور مطلوبة (6 أحرف على الأقل).
                </p>
              }
            </div>

            <!-- Error Feedback Directly Below Inputs -->
            @if (errorMessage()) {
              <p class="text-xs text-[#EF4444] mt-1 font-medium animate-fade-in flex items-center justify-center gap-1.5 text-center font-sans">
                <svg class="w-4 h-4 text-[#EF4444] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
                <span>{{ errorMessage() }}</span>
              </p>
            }

            <!-- Rate Limit Cooldown Notice (HTTP 429) -->
            @if (cooldownSeconds() > 0) {
              <p class="text-xs text-[#F59E0B] mt-1 font-medium flex items-center justify-center gap-1.5 text-center font-sans">
                <svg class="w-4 h-4 text-[#F59E0B] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                <span>تم تجاوز عدد المحاولات. يرجى الانتظار {{ cooldownSeconds() }} ثانية...</span>
              </p>
            }

            <!-- Prominent Action Button -->
            <button
              type="submit"
              [disabled]="loginForm.invalid || isLoading() || cooldownSeconds() > 0"
              class="w-full mt-5 min-h-[44px] py-3 px-6 rounded-full font-bold text-sm sm:text-base text-[#111315] bg-[#E9FF78] hover:bg-[#D7EE58] active:bg-[#C5DD42] transition-all duration-150 shadow-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none focus:outline-none focus:ring-2 focus:ring-[#E9FF78] font-sans cursor-pointer"
            >
              @if (isLoading()) {
                <svg class="animate-spin w-4 h-4 sm:w-5 sm:h-5 text-[#111315]" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span>جاري التحقق...</span>
              } @else {
                <span>تسجيل الدخول</span>
              }
            </button>

            <!-- Register New Store CTA Link (Phase 06) -->
            <div class="mt-5 pt-4 border-t border-[#E2E8E3] dark:border-[#2D3339] text-center">
              <p class="text-xs text-[#5A6860] dark:text-[#9BAAA0] mb-2 font-sans">ليس لديك متجر مسجل بعد؟</p>
              <button
                type="button"
                (click)="goToRegister()"
                class="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full font-bold text-xs sm:text-sm text-[#111315] dark:text-[#F3F5F3] bg-[#E9EFEB] dark:bg-[#242A30] hover:bg-[#D0DCD2] dark:hover:bg-[#2E363E] border border-[#D0DCD2] dark:border-[#3E454E] transition-all cursor-pointer font-sans"
              >
                <svg class="w-4 h-4 text-[#111315] dark:text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
                <span>سجل متجرك الآن مجاناً (14 يوم تجربة)</span>
              </button>
            </div>
          </form>
        }
      </main>
    </div>
  `,
  styles: [`
    @keyframes shake {
      0%, 100% { transform: translateX(0); }
      20%, 60% { transform: translateX(-6px); }
      40%, 80% { transform: translateX(6px); }
    }
    .animate-shake {
      animation: shake 0.4s ease-in-out;
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SystemPinLoginComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly authService = inject(AuthService);
  readonly lockService = inject(LockService);
  private readonly restoration = inject(SessionRestorationService);
  private readonly toastService = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly inactivityLock = inject(InactivityLockService, { optional: true });
  private readonly ptr = inject(PullToRefreshService);
  readonly theme = inject(ThemeService);

  readonly loginContainerRef = viewChild<ElementRef<HTMLElement>>('loginContainer');
  private ptrTeardown?: () => void;

  readonly loginForm: FormGroup = this.fb.group({
    phoneNumber: ['', [Validators.required, Validators.pattern(/^(?:\+?20|0020)?0?1[0125][0-9]{8}$/)]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  readonly showPassword = signal<boolean>(false);
  readonly isLoading = signal<boolean>(false);
  readonly shakeError = signal<boolean>(false);
  readonly errorMessage = signal<string>('');
  readonly cooldownSeconds = signal<number>(0);

  // Terminal PIN Unlock State
  readonly enteredPin = signal<string>('');
  readonly failedAttempts = signal<number>(0);
  readonly lockoutSecondsRemaining = signal<number>(0);
  readonly showPasswordFallback = signal<boolean>(false);
  readonly isRestoringSession = signal<boolean>(false);
  readonly isPasswordUnlockActive = signal<boolean>(false);
  readonly unlockPassword = signal<string>('');

  readonly configuredPinLength = computed<number | null>(() => {
    return this.authService.terminalStatus()?.pinLength ?? this.authService.pinLength() ?? null;
  });

  readonly pinDots = computed<number[]>(() => {
    const len = this.configuredPinLength();
    return len ? Array.from({ length: len }, (_, i) => i) : [0, 1, 2, 3, 4, 5];
  });

  readonly isLockedOut = computed(() => this.lockoutSecondsRemaining() > 0);

  readonly isTerminalUnlockMode = computed(() => {
    if (this.showPasswordFallback()) {
      return false;
    }
    const hasSession = (typeof this.authService?.isAuthenticated === 'function' && this.authService.isAuthenticated()) || this.hasStoredSession();
    const authLocked = typeof this.authService?.isLocked === 'function' ? this.authService.isLocked() : false;
    const lockServiceLocked = typeof this.lockService?.isLocked === 'function' ? this.lockService.isLocked() : false;
    // Authoritative check only: A URL query parameter must NOT independently establish terminal lock
    const isLocked = lockServiceLocked || authLocked;
    return hasSession && isLocked;
  });

  readonly userInitials = computed(() => {
    const name = this.operatorName();
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  });

  readonly formattedLockoutTime = computed(() => {
    const totalSecs = this.lockoutSecondsRemaining();
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  });

  readonly lockParam = signal<string | null>(null);
  private cooldownTimer: number | null = null;
  private lockoutInterval: any = null;
  private queryParamSub: any = null;

  ngOnInit(): void {
    const initialLocked = this.route.snapshot.queryParamMap.get('locked');
    this.lockParam.set(initialLocked);

    if (this.route?.queryParamMap?.subscribe) {
      this.queryParamSub = this.route.queryParamMap.subscribe((params) => {
        const locked = params.get('locked');
        this.lockParam.set(locked);
        this.cdr.markForCheck();
      });
    }

    // If already authenticated and NOT locked, navigate to destination immediately
    const isAuth = typeof this.authService?.isAuthenticated === 'function' && this.authService.isAuthenticated();
    const isLock = (typeof this.lockService?.isLocked === 'function' && this.lockService.isLocked()) ||
                   (typeof this.authService?.isLocked === 'function' && this.authService.isLocked());
    if (isAuth && !isLock) {
      this.redirectAfterLogin();
      return;
    }

    // Check stored lockout timer
    const storedLockout = this.getStoredLockout();
    if (storedLockout && storedLockout > Date.now()) {
      const remaining = Math.ceil((storedLockout - Date.now()) / 1000);
      this.startLockoutTimer(remaining);
    }

    // Restore terminal session authoritatively from backend if session exists
    if (this.hasStoredSession() && typeof this.authService?.restoreTerminalSession === 'function') {
      this.isRestoringSession.set(true);
      this.authService.restoreTerminalSession().subscribe({
        next: (res) => {
          this.isRestoringSession.set(false);
          if (res.requiresLogin) {
            this.showPasswordFallback.set(true);
          } else if (!res.isLocked) {
            this.redirectAfterLogin();
          } else if (res.status?.isLockedOut && res.status.lockoutRemainingSeconds) {
            this.startLockoutTimer(res.status.lockoutRemainingSeconds);
          }
          this.cdr.markForCheck();
        },
        error: () => {
          this.isRestoringSession.set(false);
          this.cdr.markForCheck();
        }
      });
    }
  }

  ngAfterViewInit(): void {
    const el = this.loginContainerRef()?.nativeElement;
    if (el) {
      this.ptrTeardown = this.ptr.attach(el);
    }
  }

  ngOnDestroy(): void {
    if (this.queryParamSub) {
      this.queryParamSub.unsubscribe();
    }
    if (this.ptrTeardown) {
      this.ptrTeardown();
    }
    if (this.cooldownTimer) {
      clearInterval(this.cooldownTimer);
    }
    if (this.lockoutInterval) {
      clearInterval(this.lockoutInterval);
    }
    if (this.autoSubmitTimer) {
      clearTimeout(this.autoSubmitTimer);
      this.autoSubmitTimer = null;
    }
  }

  private autoSubmitTimer: any = null;

  // Keyboard navigation for PIN keypad
  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (!this.isTerminalUnlockMode() || this.isLockedOut() || this.isLoading()) {
      return;
    }

    if (/^[0-9]$/.test(event.key)) {
      this.onPressDigit(event.key);
      event.preventDefault();
    } else if (event.key === 'Backspace') {
      this.onBackspace();
      event.preventDefault();
    } else if (event.key === 'Enter') {
      if (this.enteredPin().length >= 4) {
        this.onConfirmSubmit();
        event.preventDefault();
      }
    } else if (event.key === 'Escape' || event.key === 'Delete') {
      this.onClearPin();
      event.preventDefault();
    }
  }

  onPressDigit(digit: string): void {
    if (this.isLoading() || this.isLockedOut()) {
      return;
    }

    const expectedLen = this.configuredPinLength();
    if (this.enteredPin().length >= (expectedLen ?? 6)) {
      return;
    }

    this.errorMessage.set('');
    if (this.autoSubmitTimer) {
      clearTimeout(this.autoSubmitTimer);
      this.autoSubmitTimer = null;
    }

    const updated = this.enteredPin() + digit;
    this.enteredPin.set(updated);

    if (expectedLen != null) {
      if (updated.length >= expectedLen) {
        this.submitPin(updated);
      }
    } else {
      if (updated.length === 6) {
        this.submitPin(updated);
      }
    }
  }

  onConfirmSubmit(): void {
    if (this.autoSubmitTimer) {
      clearTimeout(this.autoSubmitTimer);
      this.autoSubmitTimer = null;
    }
    if (this.enteredPin().length >= 4 && !this.isLoading() && !this.isLockedOut()) {
      this.submitPin(this.enteredPin());
    }
  }

  onUnlockPasswordInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.unlockPassword.set(val);
  }

  submitUnlockWithPassword(): void {
    const pwd = this.unlockPassword().trim();
    if (!pwd || this.isLoading() || this.isLockedOut()) return;

    this.isLoading.set(true);
    this.errorMessage.set('');

    this.authService.unlockTerminalWithPassword(pwd).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.unlockPassword.set('');
        this.isPasswordUnlockActive.set(false);
        this.failedAttempts.set(0);
        this.lockService.unlockTerminal();
        this.authService.setLocked(false);
        this.toastService.showSuccess('تم إلغاء قفل نقطة البيع بنجاح');
        this.redirectAfterLogin(true);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.triggerErrorAnimation(err.parsedError?.detail || 'كلمة المرور غير صحيحة.');
      }
    });
  }

  onBackspace(): void {
    if (this.autoSubmitTimer) {
      clearTimeout(this.autoSubmitTimer);
      this.autoSubmitTimer = null;
    }
    const current = this.enteredPin();
    if (current.length > 0) {
      this.enteredPin.set(current.slice(0, -1));
      this.errorMessage.set('');
      if (current.length - 1 >= 4) {
        this.autoSubmitTimer = setTimeout(() => {
          if (this.enteredPin().length >= 4 && !this.isLoading()) {
            this.submitPin(this.enteredPin());
          }
        }, 700);
      }
    }
  }

  onClearPin(): void {
    if (this.autoSubmitTimer) {
      clearTimeout(this.autoSubmitTimer);
      this.autoSubmitTimer = null;
    }
    this.enteredPin.set('');
    this.errorMessage.set('');
  }

  submitPin(pin: string): void {
    this.isLoading.set(true);
    this.clearError();

    this.authService.unlockTerminal(pin).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.enteredPin.set('');
        this.failedAttempts.set(0);
        this.lockService.unlockTerminal();
        this.authService.setLocked(false);
        this.toastService.showSuccess('تم إلغاء قفل نقطة البيع بنجاح — مرحباً بك في MONO');
        this.redirectAfterLogin(true);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.enteredPin.set('');

        const attempts = this.failedAttempts() + 1;
        this.failedAttempts.set(attempts);

        const errorCode = err.parsedError?.raw?.code;
        if (errorCode === 'MEMBERSHIP_PIN_LOCKED_OUT' || errorCode === 'MEMBERSHIP_LOCKED_OUT' || attempts >= 5) {
          this.startLockoutTimer(900); // 15 minutes lockout
          this.triggerErrorAnimation('تم قفل حسابك لمدة 15 دقيقة لتكرار المحاولات الخاطئة.');
        } else {
          let detail = err.parsedError?.detail || 'رمز PIN غير صحيح. يرجى المحاولة مجدداً.';
          if (detail === 'Incorrect PIN.') {
            detail = 'رمز PIN غير صحيح. يرجى المحاولة مجدداً.';
          }
          this.triggerErrorAnimation(detail);
        }
      }
    });
  }

  onFallbackToPassword(): void {
    this.showPasswordFallback.set(true);
    this.enteredPin.set('');
    this.errorMessage.set('');
    this.authService.logout();
  }

  operatorName(): string {
    const name = (typeof this.authService?.fullName === 'function' ? this.authService.fullName() : null)
      || (typeof this.authService?.username === 'function' ? this.authService.username() : null)
      || 'المشغل الحالي';
    return name;
  }

  operatorRole(): string {
    return (typeof this.authService?.userRole === 'function' ? this.authService.userRole() : null) || 'Cashier';
  }

  activeStoreName(): string {
    return (typeof this.authService?.activeStore === 'function' ? this.authService.activeStore()?.storeName : null) || 'الفرع الرئيسي';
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
        return role || 'مستخدم';
    }
  }

  isLocked(): boolean {
    return this.lockService.isLocked();
  }

  isAutoLock(): boolean {
    return this.lockService.lockReason() === 'AutoLock' || this.lockParam() === 'auto';
  }

  lockedAtTime(): string | null {
    return this.lockService.lockedAtCairo();
  }

  hasPhoneError(): boolean {
    const control = this.loginForm.get('phoneNumber');
    return !!(control && control.invalid && (control.dirty || control.touched));
  }

  hasPasswordError(): boolean {
    const control = this.loginForm.get('password');
    return !!(control && control.invalid && (control.dirty || control.touched));
  }

  toggleShowPassword(): void {
    this.showPassword.update(show => !show);
  }

  onFormSubmit(event: Event): void {
    event.preventDefault();

    if (this.loginForm.invalid || this.isLoading() || this.cooldownSeconds() > 0) {
      this.loginForm.markAllAsTouched();
      this.triggerErrorAnimation('يرجى إدخال رقم الهاتف وكلمة المرور بشكل صحيح.');
      return;
    }

    this.submitLogin();
  }

  clearError(): void {
    this.errorMessage.set('');
    this.shakeError.set(false);
  }

  submitLogin(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      this.triggerErrorAnimation('يرجى التحقق من صحة رقم الهاتف وكلمة المرور.');
      return;
    }

    const { phoneNumber, password } = this.loginForm.value;
    this.isLoading.set(true);
    this.clearError();

    this.authService.loginWithPhone(phoneNumber.trim(), password).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        this.lockParam.set(null);
        if (!res.isLocked) {
          this.lockService.unlockTerminal();
          this.authService.setLocked(false);
        }
        this.toastService.showSuccess('تم تسجيل الدخول بنجاح — مرحباً بك في MONO');
        this.redirectAfterLogin();
      },
      error: (error) => {
        this.isLoading.set(false);
        this.handleLoginError(error);
      }
    });
  }

  private handleLoginError(error: any): void {
    const status = error.status;

    if (status === 429) {
      this.triggerErrorAnimation('تم تجاوز عدد المحاولات المسموح بها مؤقتاً.');
      this.startCooldown(30);
      return;
    }

    const msg = this.getArabicErrorMessage(error);
    this.triggerErrorAnimation(msg);
  }

  private getArabicErrorMessage(error: any): string {
    const status = error?.status;
    const rawDetail = error?.parsedError?.detail || error?.error?.detail;

    if (rawDetail && typeof rawDetail === 'string' && /[\u0600-\u06FF]/.test(rawDetail)) {
      return rawDetail;
    }

    if (status === 401) {
      return 'رقم الهاتف أو كلمة المرور غير صحيحة.';
    }
    if (status === 403) {
      return 'ليس لديك صلاحية لتسجيل الدخول إلى النظام.';
    }
    if (status === 429) {
      return 'تم تجاوز عدد المحاولات المسموح بها مؤقتاً. يرجى الانتظار والمحاولة لاحقاً.';
    }
    if (status === 400) {
      return 'بيانات الدخول غير صحيحة. يرجى التأكد من صحة رقم الهاتف وكلمة المرور.';
    }
    if (status === 0) {
      return 'تعذر الاتصال بخادم النظام. يرجى التأكد من تشغيل السيرفر أو فحص الشبكة.';
    }
    if (status >= 500) {
      return 'حدث خطأ غير متوقع في الخادم. يرجى المحاولة لاحقاً أو التواصل مع مسؤول النظام.';
    }

    return 'تعذر إتمام عملية تسجيل الدخول. يرجى المحاولة لاحقاً.';
  }

  private triggerErrorAnimation(msg: string): void {
    this.errorMessage.set(msg);
    this.shakeError.set(true);
    setTimeout(() => {
      this.shakeError.set(false);
    }, 450);
  }

  private startCooldown(seconds: number): void {
    this.cooldownSeconds.set(seconds);
    if (this.cooldownTimer !== null) {
      clearInterval(this.cooldownTimer);
    }
    this.cooldownTimer = window.setInterval(() => {
      const current = this.cooldownSeconds();
      if (current <= 1) {
        clearInterval(this.cooldownTimer!);
        this.cooldownTimer = null;
        this.cooldownSeconds.set(0);
      } else {
        this.cooldownSeconds.set(current - 1);
      }
    }, 1000);
  }

  private startLockoutTimer(seconds: number): void {
    this.lockoutSecondsRemaining.set(seconds);
    const expireTime = Date.now() + seconds * 1000;
    try {
      localStorage.setItem('finzone_terminal_lockout_until', expireTime.toString());
    } catch {}

    if (this.lockoutInterval) {
      clearInterval(this.lockoutInterval);
    }

    this.lockoutInterval = setInterval(() => {
      const remaining = this.lockoutSecondsRemaining() - 1;
      if (remaining <= 0) {
        clearInterval(this.lockoutInterval);
        this.lockoutSecondsRemaining.set(0);
        this.failedAttempts.set(0);
        try {
          localStorage.removeItem('finzone_terminal_lockout_until');
        } catch {}
      } else {
        this.lockoutSecondsRemaining.set(remaining);
      }
    }, 1000);
  }

  private getStoredLockout(): number | null {
    try {
      const raw = localStorage.getItem('finzone_terminal_lockout_until');
      return raw ? parseInt(raw, 10) : null;
    } catch {
      return null;
    }
  }

  private hasStoredSession(): boolean {
    try {
      return !!(
        sessionStorage.getItem('finzone_pos_jwt_token') ||
        localStorage.getItem('finzone_pos_jwt_token') ||
        sessionStorage.getItem('finzone_pos_user_info') ||
        localStorage.getItem('finzone_pos_user_info')
      );
    } catch {
      return false;
    }
  }

  private redirectAfterLogin(isUnlock = false): void {
    const snapshot = this.restoration.getSnapshot();
    const queryReturnUrl = this.route.snapshot.queryParamMap.get('returnUrl');

    const defaultRoute = this.authService.hasSection('Dashboard')
      ? '/dashboard'
      : (this.authService.hasSection('Sales') ? '/pos' : '/products');

    const candidateRoute = queryReturnUrl || snapshot?.previousRoute;
    let destination = defaultRoute;

    if (isUnlock) {
      if (candidateRoute && candidateRoute !== '/' && !candidateRoute.startsWith('/login')) {
        destination = candidateRoute;
      }
    } else {
      if (
        candidateRoute &&
        candidateRoute !== '/' &&
        !candidateRoute.startsWith('/pos') &&
        !candidateRoute.startsWith('/login')
      ) {
        destination = candidateRoute;
      }
    }

    this.restoration.clearSnapshot();
    this.router.navigateByUrl(destination);
  }

  goToRegister(): void {
    this.router.navigateByUrl('/register');
  }
}
