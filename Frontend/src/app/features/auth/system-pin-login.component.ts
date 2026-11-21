import { Component, inject, signal, OnInit, AfterViewInit, OnDestroy, ElementRef, viewChild, NgZone, ChangeDetectorRef, ChangeDetectionStrategy } from '@angular/core';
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

/**
 * System PIN Login & Terminal Unlock Component
 * Premium split-screen layout for FINZONE POS platform.
 * Left: Brand identity ("FINZONE") and luxury animated centerpiece.
 * Right: Balanced Dark Purple login card with Golden Lock badge, single PIN input, and Golden submit button.
 * Preserves all authentication logic, physical keyboard input, native mobile numeric keyboard, and session restoration.
 */
@Component({
  selector: 'app-system-pin-login',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    PullToRefreshIndicatorComponent
  ],
  template: `
    <div #loginContainer id="loginContainer" class="min-h-[100dvh] w-full max-w-full bg-[#AAB8AF] dark:bg-[#0F1113] text-[#111315] dark:text-[#F3F5F3] flex flex-col lg:flex-row justify-center lg:justify-start items-center relative overflow-x-hidden overflow-y-auto touch-scroll select-none py-3 sm:py-6 lg:py-0" dir="rtl">
      <!-- Mobile & PWA Pull-to-Refresh Indicator -->
      <div class="w-full absolute top-2 inset-x-0 z-50 flex justify-center pointer-events-none">
        <app-pull-to-refresh-indicator />
      </div>

      <!-- ========================================================================= -->
      <!-- PIN LOGIN SECTION: PIN Login Card (order-2 on mobile, order-1 on desktop) -->
      <!-- In RTL: order-1 renders on the RIGHT on desktop!                         -->
      <!-- Mobile: Positioned directly below branding, centered as one group        -->
      <!-- ========================================================================= -->
      <section
        aria-label="نموذج تسجيل الدخول"
        class="order-2 lg:order-1 w-full max-w-sm sm:max-w-md lg:max-w-none lg:w-1/2 flex items-center justify-center px-4 pt-1 pb-1 sm:pt-2 sm:pb-3 lg:px-8 lg:py-16 lg:min-h-screen relative z-10"
      >
        <div class="w-full max-w-[340px] sm:max-w-md bg-[#FFFFFF] dark:bg-[#1C1F23] border border-[#E2E8E3] dark:border-[#2D3339] shadow-2xl rounded-[28px] p-5 sm:p-7 md:p-8 lg:p-10 relative">
          <!-- Conditional Lock Status Banner (DEC-13) -->
          @if (isLocked() || lockParam) {
            <div class="mb-3 sm:mb-4 lg:mb-5 p-3 sm:p-3.5 rounded-2xl bg-[#FFFBEB] dark:bg-[#2C2416] border border-[#FCD34D] dark:border-[#684E1A] text-xs flex items-start gap-2.5 sm:gap-3">
              <svg class="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
              <div>
                <p class="font-bold text-[#92400E] dark:text-[#FCD34D]">
                  {{ isAutoLock() ? 'تم قفل نقطة البيع تلقائياً لعدم النشاط' : 'تم قفل نقطة البيع يدوياً' }}
                </p>
                @if (lockedAtTime()) {
                  <p class="text-[10px] sm:text-[11px] text-[#5A6860] dark:text-[#9BAAA0] mt-0.5">
                    وقت القفل: {{ lockedAtTime() }} (بتوقيت القاهرة)
                  </p>
                }
              </div>
            </div>
          }

          <!-- Lock Icon in Rounded Square Badge -->
          <div class="w-14 h-14 lock-badge-responsive mx-auto rounded-2xl bg-[#E9EFEB] dark:bg-[#24272C] border border-[#D0DCD2] dark:border-[#2D3339] flex items-center justify-center shadow-sm mb-3 sm:mb-4">
            <svg class="w-5 h-5 lock-badge-icon text-[#111315] dark:text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>

          <!-- Card Header Text -->
          <div class="text-center mb-3 sm:mb-5 lg:mb-6">
            <h2 class="text-base sm:text-xl lg:text-2xl font-bold text-[#111315] dark:text-[#F3F5F3] tracking-tight font-sans">
              تسجيل الدخول إلى النظام
            </h2>
            <p class="text-xs sm:text-sm text-[#5A6860] dark:text-[#9BAAA0] mt-1 leading-relaxed font-sans">
              أدخل رقم الهاتف المحمول وكلمة المرور لمتابعة العمل
            </p>
          </div>

          <!-- Phone & Password Login Form -->
          <form
            [formGroup]="loginForm"
            (ngSubmit)="onFormSubmit($event)"
            [class.animate-shake]="shakeError()"
            class="space-y-3.5 sm:space-y-4"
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
                  autocomplete="username"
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
                  autocomplete="current-password"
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

            <!-- Prominent Electric Lime Submit Pill Button -->
            <button
              type="submit"
              [disabled]="loginForm.invalid || isLoading() || cooldownSeconds() > 0"
              class="w-full mt-4 sm:mt-6 min-h-[44px] py-3 px-6 rounded-full font-bold text-sm sm:text-base text-[#111315] bg-[#E9FF78] hover:bg-[#D7EE58] active:bg-[#C5DD42] transition-all duration-150 shadow-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none focus:outline-none focus:ring-2 focus:ring-[#E9FF78] font-sans cursor-pointer"
            >
              @if (isLoading()) {
                <svg class="animate-spin w-4 h-4 sm:w-5 sm:h-5 text-[#111315]" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span>جاري التحقق...</span>
              } @else {
                <span>تسجيل الدخول (Enter)</span>
              }
            </button>

            <!-- Register New Store CTA Link (Phase 06) -->
            <div class="mt-4 pt-4 border-t border-[#E2E8E3] dark:border-[#2D3339] text-center">
              <p class="text-xs text-[#5A6860] dark:text-[#9BAAA0] mb-2">ليس لديك متجر مسجل بعد؟</p>
              <button
                type="button"
                (click)="goToRegister()"
                class="inline-flex items-center justify-center gap-2 py-2 px-4 rounded-full font-bold text-xs sm:text-sm text-[#111315] dark:text-[#F3F5F3] bg-[#E9EFEB] dark:bg-[#242A30] hover:bg-[#D0DCD2] dark:hover:bg-[#2E363E] border border-[#D0DCD2] dark:border-[#3E454E] transition-all cursor-pointer"
              >
                <svg class="w-4 h-4 text-[#111315] dark:text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
                <span>سجل متجرك الآن مجاناً (14 يوم تجربة)</span>
              </button>
            </div>
          </form>
        </div>
      </section>

      <!-- ========================================================================= -->
      <!-- BRANDING SECTION (order-1 on mobile, order-2 on desktop)                   -->
      <!-- In RTL: order-2 renders on the LEFT on desktop!                           -->
      <!-- ========================================================================= -->
      <section
        aria-label="الهوية البصرية لنظام FINZONE"
        class="order-1 lg:order-2 w-full max-w-sm sm:max-w-md lg:max-w-none lg:w-1/2 flex flex-col justify-center items-center px-4 pt-1 pb-1 sm:pt-3 sm:pb-2 lg:py-20 lg:min-h-screen relative z-10 text-center overflow-visible"
      >
        <!-- Centerpiece Brand Identity Container -->
        <div class="relative brand-centerpiece flex flex-col items-center justify-center max-w-lg w-full">
          <!-- Official FINZONE Application Brand Logo -->
          <div class="mb-2 sm:mb-3 lg:mb-4 flex items-center justify-center relative">
            <div class="relative flex items-center justify-center">
              <div class="absolute inset-0 w-20 h-20 sm:w-28 sm:h-28 lg:w-36 lg:h-36 -translate-x-1/2 -translate-y-1/2 top-1/2 left-1/2 rounded-full bg-[#E9FF78]/15 blur-xl pointer-events-none"></div>
              <img
                src="assets/images/finzone-logo.png"
                alt="شعار FINZONE لنقاط البيع"
                width="144"
                height="132"
                class="w-14 sm:w-20 md:w-24 lg:w-36 h-auto max-w-full object-contain pointer-events-none select-none drop-shadow-md transition-transform duration-300 hover:scale-105"
              />
            </div>
          </div>

          <!-- Master Brand Typography: "FINZONE" -->
          <h1 class="brand-heading relative flex items-center justify-center text-3xl sm:text-5xl md:text-7xl lg:text-9xl font-black font-sans text-[#17191C] dark:text-[#E9FF78] select-none py-1 px-3 lg:py-2 lg:px-4 overflow-visible leading-tight">
            <!-- Concentric Halo Rings Centered Around FINZONE Brand -->
            <div
              aria-hidden="true"
              class="brand-halo-center-container absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[180px] h-[180px] sm:w-[260px] sm:h-[260px] md:w-[380px] md:h-[380px] lg:w-[560px] lg:h-[560px] pointer-events-none -z-10 flex items-center justify-center select-none"
            >
              <!-- Outer Ring -->
              <div class="absolute inset-0 rounded-full brand-halo-outer">
                <svg class="w-full h-full" viewBox="0 0 560 560" fill="none">
                  <circle
                    cx="280"
                    cy="280"
                    r="270"
                    stroke="#E9FF78"
                    stroke-width="1.5"
                    stroke-dasharray="14 18"
                    opacity="0.35"
                  />
                  <circle cx="280" cy="10" r="3.5" fill="#E9FF78" opacity="0.8" />
                  <circle cx="550" cy="280" r="3.5" fill="#E9FF78" opacity="0.8" />
                  <circle cx="280" cy="550" r="3.5" fill="#E9FF78" opacity="0.8" />
                  <circle cx="10" cy="280" r="3.5" fill="#E9FF78" opacity="0.8" />
                </svg>
              </div>

              <!-- Inner Ring -->
              <div class="absolute w-[75%] h-[75%] rounded-full brand-halo-inner">
                <svg class="w-full h-full" viewBox="0 0 420 420" fill="none">
                  <circle
                    cx="210"
                    cy="210"
                    r="204"
                    stroke="#E9FF78"
                    stroke-width="1.2"
                    stroke-dasharray="8 12"
                    opacity="0.30"
                  />
                  <polygon points="210,3 213,6 210,9 207,6" fill="#E9FF78" opacity="0.8" />
                  <polygon points="417,210 414,213 411,210 414,207" fill="#E9FF78" opacity="0.8" />
                  <polygon points="210,417 213,414 210,411 207,414" fill="#E9FF78" opacity="0.8" />
                  <polygon points="3,210 6,213 9,210 6,207" fill="#E9FF78" opacity="0.8" />
                </svg>
              </div>

              <!-- Innermost Orbit Ring -->
              <div class="absolute w-[52%] h-[52%] rounded-full border border-[#E9FF78]/20 pointer-events-none brand-halo-core"></div>
            </div>

            <!-- FINZONE Brand Title Text -->
            <span class="relative z-10 pointer-events-none select-none tracking-wider font-mono">FINZONE</span>
          </h1>

          <!-- Subtitle with Accent Lines -->
          <div class="flex items-center justify-center gap-2 sm:gap-3 lg:gap-4 mt-2 sm:mt-3 lg:mt-5 w-full max-w-[260px] sm:max-w-sm lg:max-w-md px-1">
            <span class="flex-1 h-px bg-[#17191C]/30 dark:bg-[#E9FF78]/40"></span>
            <h2 class="text-[11px] sm:text-sm md:text-base lg:text-xl font-medium text-[#111315] dark:text-[#F3F5F3] tracking-wider sm:tracking-widest font-sans select-none whitespace-nowrap">
              نظام إدارة المبيعات ونقاط البيع
            </h2>
            <span class="flex-1 h-px bg-[#17191C]/30 dark:bg-[#E9FF78]/40"></span>
          </div>
        </div>
      </section>
    </div>
  `,
  styles: [`
    @keyframes brandFloatIn {
      0% {
        opacity: 0;
        transform: translateY(14px);
      }
      100% {
        opacity: 1;
        transform: translateY(0);
      }
    }

    @keyframes ambientGlowPulse {
      0%, 100% {
        filter: drop-shadow(0 4px 18px rgba(242, 190, 69, 0.3));
      }
      50% {
        filter: drop-shadow(0 6px 32px rgba(242, 190, 69, 0.55));
      }
    }

    /* Outer Ring: Slow, elegant clockwise rotation with a distinct pause between cycles */
    @keyframes haloRotateClockwiseWithPause {
      0% {
        transform: rotate(0deg);
      }
      65% {
        transform: rotate(360deg);
      }
      100% {
        transform: rotate(360deg); /* 35% elegant pause between rotation cycles */
      }
    }

    /* Inner Ring: Smooth counter-clockwise rotation with a staggered, graceful pause */
    @keyframes haloRotateCounterWithPause {
      0% {
        transform: rotate(0deg);
      }
      70% {
        transform: rotate(-360deg);
      }
      100% {
        transform: rotate(-360deg); /* 30% elegant pause between rotation cycles */
      }
    }

    /* Innermost Subtle Core Ring: Gentle ambient breathing pulse */
    @keyframes haloCorePulse {
      0%, 100% {
        opacity: 0.15;
        transform: scale(1);
      }
      50% {
        opacity: 0.28;
        transform: scale(1.025);
      }
    }

    .brand-centerpiece {
      animation: brandFloatIn 1.1s cubic-bezier(0.16, 1, 0.3, 1) both;
    }

    .brand-name-orbit-wrapper {
      position: relative;
    }

    .brand-heading {
      font-family: 'Cairo', sans-serif !important;
      line-height: 1.25 !important;
      animation: ambientGlowPulse 6s ease-in-out infinite;
    }

    @media (min-width: 640px) {
      .brand-heading {
        line-height: 1.35 !important;
      }
    }

    @media (min-width: 1024px) {
      .brand-heading {
        line-height: 1.6 !important;
      }
    }

    /* Short mobile screens (height <= 640px) */
    @media (max-height: 640px) and (max-width: 1023px) {
      .brand-centerpiece {
        padding-top: 0 !important;
        padding-bottom: 0 !important;
      }
      .brand-heading {
        font-size: 1.75rem !important;
        line-height: 1.15 !important;
      }
    }

    /* Responsive Golden Lock Badge */
    .lock-badge-responsive {
      width: 2.25rem !important;
      height: 2.25rem !important;
    }
    .lock-badge-icon {
      width: 1rem !important;
      height: 1rem !important;
    }

    @media (min-width: 640px) {
      .lock-badge-responsive {
        width: 2.75rem !important;
        height: 2.75rem !important;
      }
      .lock-badge-icon {
        width: 1.25rem !important;
        height: 1.25rem !important;
      }
    }

    @media (min-width: 1024px) {
      .lock-badge-responsive {
        width: 3.5rem !important;
        height: 3.5rem !important;
      }
      .lock-badge-icon {
        width: 1.5rem !important;
        height: 1.5rem !important;
      }
    }

    .brand-halo-outer {
      animation: haloRotateClockwiseWithPause 24s cubic-bezier(0.4, 0, 0.2, 1) infinite;
      will-change: transform;
      transform-origin: center center;
      backface-visibility: hidden;
    }

    .brand-halo-inner {
      animation: haloRotateCounterWithPause 30s cubic-bezier(0.4, 0, 0.2, 1) infinite;
      will-change: transform;
      transform-origin: center center;
      backface-visibility: hidden;
    }

    .brand-halo-core {
      animation: haloCorePulse 8s ease-in-out infinite;
      will-change: opacity, transform;
      transform-origin: center center;
      backface-visibility: hidden;
    }

    @media (prefers-reduced-motion: reduce) {
      .brand-centerpiece,
      .brand-heading,
      .brand-halo-outer,
      .brand-halo-inner,
      .brand-halo-core,
      .brand-ambient-glow {
        animation: none !important;
        transform: none !important;
        transition: none !important;
      }
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SystemPinLoginComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly lockService = inject(LockService);
  private readonly restoration = inject(SessionRestorationService);
  private readonly toastService = inject(ToastService);
  private readonly ngZone = inject(NgZone);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly inactivityLock = inject(InactivityLockService, { optional: true });
  private readonly ptr = inject(PullToRefreshService);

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

  lockParam: string | null = null;
  private cooldownTimer: number | null = null;

  ngOnInit(): void {
    // If already authenticated and not locked, redirect immediately to dashboard or returnUrl
    if (this.authService.isAuthenticated() && !this.lockService.isLocked()) {
      this.redirectAfterLogin();
      return;
    }

    this.lockParam = this.route.snapshot.queryParamMap.get('locked');
  }

  ngAfterViewInit(): void {
    const el = this.loginContainerRef()?.nativeElement;
    if (el) {
      this.ptrTeardown = this.ptr.attach(el);
    }
  }

  ngOnDestroy(): void {
    if (this.ptrTeardown) {
      this.ptrTeardown();
    }
    if (this.cooldownTimer) {
      clearInterval(this.cooldownTimer);
    }
  }

  isLocked(): boolean {
    return this.lockService.isLocked();
  }

  isAutoLock(): boolean {
    return this.lockService.lockReason() === 'AutoLock' || this.lockParam === 'auto';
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
      next: () => {
        this.isLoading.set(false);
        this.lockService.unlockTerminal();
        this.toastService.showSuccess('تم تسجيل الدخول بنجاح — مرحباً بك في FINZONE');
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

    if (status === 401) {
      const detail = error.parsedError?.detail || error.error?.detail || 'رقم الهاتف أو كلمة المرور غير صحيحة.';
      this.triggerErrorAnimation(detail);
    } else if (status === 429) {
      this.triggerErrorAnimation('تم تجاوز عدد المحاولات المسموح بها مؤقتاً.');
      this.startCooldown(30);
    } else if (status === 400) {
      const detail = error.parsedError?.detail || error.error?.detail || 'بيانات الدخول غير صحيحة.';
      this.triggerErrorAnimation(detail);
    } else {
      const msg = error.parsedError?.detail || error.error?.detail || 'تعذر التحقق من البيانات. يرجى التأكد من اتصال السيرفر.';
      this.triggerErrorAnimation(msg);
    }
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

  private redirectAfterLogin(): void {
    // Inspect SessionRestorationService snapshot
    const snapshot = this.restoration.getSnapshot();
    const queryReturnUrl = this.route.snapshot.queryParamMap.get('returnUrl');

    const defaultRoute = this.authService.hasSection('Sales') ? '/pos' : '/dashboard';
    const destination = snapshot?.previousRoute || queryReturnUrl || defaultRoute;

    // Clear snapshot after consuming
    this.restoration.clearSnapshot();

    this.router.navigateByUrl(destination);
  }

  goToRegister(): void {
    this.router.navigateByUrl('/register');
  }
}
