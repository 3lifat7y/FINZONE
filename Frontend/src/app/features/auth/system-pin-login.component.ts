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
import { ThemeService } from '../../core/services/theme.service';
import { BrandLogoComponent } from '../../shared/components/brand-logo/brand-logo.component';

/**
 * System PIN Login & Terminal Unlock Component
 * Clean, minimal, centered layout for MONO platform.
 * Viewport-centered card with official MONO brand logo,
 * Egyptian phone and password authentication, and merchant registration CTA.
 */
@Component({
  selector: 'app-system-pin-login',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    PullToRefreshIndicatorComponent,
    BrandLogoComponent
  ],
  template: `
    <div #loginContainer id="loginContainer" class="min-h-[100dvh] w-full bg-[#AAB8AF] dark:bg-[#0F1113] text-[#111315] dark:text-[#F3F5F3] flex items-center justify-center relative overflow-x-hidden overflow-y-auto select-none p-4 sm:p-6" dir="rtl">
      <!-- Fixed Global Viewport Theme Toggle (Consistent Top-Left Position) -->
      <button
        type="button"
        (click)="theme.toggleTheme()"
        class="fixed top-3 left-3 sm:top-4 sm:left-4 z-50 min-h-[44px] min-w-[44px] flex items-center justify-center p-2.5 rounded-full bg-white dark:bg-[#242A30] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#E9FF78] hover:bg-[#E9EFEB] dark:hover:bg-[#2C3036] transition-all cursor-pointer shadow-sm focus:outline-none focus:ring-2 focus:ring-[#E9FF78]"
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

      <!-- Centered Login Card -->
      <main class="w-full max-w-[420px] bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-xl rounded-3xl p-6 sm:p-8 relative">
        
        <!-- Conditional Lock Status Banner (DEC-13) -->
        @if (isLocked() || lockParam) {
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

        <!-- MONO Official Brand Logo Header -->
        <div class="text-center mb-6 flex flex-col items-center justify-center">
          <div class="h-12 sm:h-14 flex items-center justify-center mb-2">
            <app-brand-logo size="xl" />
          </div>
          <p class="text-xs sm:text-sm text-[#5A6860] dark:text-[#9BAAA0] font-medium font-sans">
            تسجيل الدخول إلى النظام
          </p>
        </div>

        <!-- Phone & Password Login Form -->
        <form
          [formGroup]="loginForm"
          (ngSubmit)="onFormSubmit($event)"
          [class.animate-shake]="shakeError()"
          class="space-y-4"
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

          <!-- Prominent Action Button (Without "(Enter)" text) -->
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
  private readonly authService = inject(AuthService);
  private readonly lockService = inject(LockService);
  private readonly restoration = inject(SessionRestorationService);
  private readonly toastService = inject(ToastService);
  private readonly ngZone = inject(NgZone);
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

    // Default landing page is Dashboard/Home (or accessible fallback if Dashboard is not authorized)
    const defaultRoute = this.authService.hasSection('Dashboard')
      ? '/dashboard'
      : (this.authService.hasSection('Sales') ? '/pos' : '/products');

    // Preserve intentional return destinations (e.g., bookmarked products, settings),
    // but never automatically force or default to POS or login
    const candidateRoute = queryReturnUrl || snapshot?.previousRoute;
    let destination = defaultRoute;

    if (
      candidateRoute &&
      candidateRoute !== '/' &&
      !candidateRoute.startsWith('/pos') &&
      !candidateRoute.startsWith('/login')
    ) {
      destination = candidateRoute;
    }

    // Clear snapshot after consuming
    this.restoration.clearSnapshot();

    this.router.navigateByUrl(destination);
  }

  goToRegister(): void {
    this.router.navigateByUrl('/register');
  }
}
