import {
  Component,
  inject,
  signal,
  computed,
  HostListener,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { LockService } from '../../core/services/lock.service';
import { ToastService } from '../../core/services/toast.service';
import { BadgeComponent } from '../../shared/components/badge/badge.component';

/**
 * Floating Terminal Lock Modal (Phase 04)
 * Conforms strictly to Global-Frontend-UI-UX-Design-System.md & Section 7.2 of Phase 04 Plan:
 * - Dimmed backdrop: rgba(15, 17, 19, 0.65) without heavy GPU blur.
 * - Floating card: #FFFFFF / #1C1F23, radius 28px.
 * - Operator Identity Header: avatar, cashier name, role badge, active store name.
 * - Masked PIN Indicator: 6 circular dots filling with Electric Lime (#E9FF78).
 * - Numeric Keypad: 52px touch targets (0-9, backspace, clear) + physical keyboard support.
 * - Lockout Countdown State: Amber banner with 15-minute countdown after 5 failed attempts.
 * - Password Fallback Pill: Navigates to /login.
 */
@Component({
  selector: 'app-terminal-lock-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, BadgeComponent],
  template: `
    @if (isVisible()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F1113]/65 select-none animate-fade-in"
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-label="قفل نقطة البيع"
      >
        <!-- Centered Floating Modal Card (Radius 28px) -->
        <div
          class="w-full max-w-sm rounded-[28px] bg-[#FFFFFF] dark:bg-[#1C1F23]
                 border border-[#E5E7EB] dark:border-[#2D3139] shadow-2xl p-6 sm:p-7
                 flex flex-col items-center text-center animate-scale-up"
        >
          <!-- Operator Identity Header -->
          <div class="flex flex-col items-center gap-2 mb-4">
            <!-- Initials Avatar -->
            <div
              class="w-14 h-14 rounded-full bg-[#E9FF78] text-[#17191C] font-black text-lg
                     flex items-center justify-center shadow-md border-2 border-white dark:border-[#2D3139]"
            >
              {{ userInitials() }}
            </div>

            <!-- Full Name & Role -->
            <h3 class="text-base font-bold text-[#111315] dark:text-[#F4EFF8] tracking-tight">
              {{ auth.fullName() || 'المشغل الحالي' }}
            </h3>

            <div class="flex items-center gap-2">
              <app-badge [variant]="auth.userRole() === 'TenantOwner' ? 'success' : 'neutral'">
                {{ getRoleLabel(auth.userRole() || '') }}
              </app-badge>

              <span class="text-xs text-[#5A6860] dark:text-[#8E9B93]">
                {{ auth.activeStore()?.storeName || 'الفرع الرئيسي' }}
              </span>
            </div>
          </div>

          <!-- Lockout Banner (5 Failed Attempts) -->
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
              <p class="text-[11px] text-[#78350F] dark:text-[#FCD34D] leading-relaxed">
                تم قفل حسابك لمدة {{ formattedLockoutTime() }} دقيقة لتكرار المحاولات الخاطئة. يمكن لزميل آخر تسجيل الدخول.
              </p>
            </div>
          } @else {
            <p class="text-xs text-[#5A6860] dark:text-[#8E9B93] mb-4">
              أدخل رمز PIN الشخصي المكون من 4 أرقام لإلغاء القفل
            </p>
          }

          <!-- Masked PIN Indicator: 4 circular dot pills -->
          <div class="flex items-center justify-center gap-3 mb-6" dir="ltr">
            @for (i of [0, 1, 2, 3]; track i) {
              <div
                class="w-3.5 h-3.5 rounded-full transition-all duration-200 border"
                [class.bg-[#E9FF78]]="enteredPin().length > i"
                [class.border-[#E9FF78]]="enteredPin().length > i"
                [class.shadow-sm]="enteredPin().length > i"
                [class.scale-110]="enteredPin().length > i"
                [class.bg-[#E2E8E3]]="enteredPin().length <= i"
                [class.dark:bg-[#30213D]]="enteredPin().length <= i"
                [class.border-[#D1D9D3]]="enteredPin().length <= i"
                [class.dark:border-[#453157]]="enteredPin().length <= i"
              ></div>
            }
          </div>

          <!-- Error Alert Banner -->
          @if (errorMessage()) {
            <div class="w-full py-1.5 px-3 mb-4 rounded-xl bg-[#FDF2F2] dark:bg-[#2C1819] border border-[#FCA5A5] dark:border-[#5C2326] text-xs text-[#7F1D1D] dark:text-[#FCA5A5]">
              {{ errorMessage() }}
            </div>
          }

          <!-- Touch Numeric Keypad: 3x4 grid with 52px touch targets -->
          <div class="grid grid-cols-3 gap-3 mb-6" [class.opacity-40]="isLockedOut() || isSubmitting()" [class.pointer-events-none]="isLockedOut() || isSubmitting()">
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

            <!-- Clear Button -->
            <button
              type="button"
              (click)="onClearPin()"
              class="w-[52px] h-[52px] rounded-full flex items-center justify-center text-xs font-bold
                     bg-[#E9EFEB] dark:bg-[#26292E] text-[#5A6860] dark:text-[#8E9B93]
                     hover:bg-[#DCE4DE] dark:hover:bg-[#34383F] active:scale-95
                     transition-all shadow-sm cursor-pointer focus:outline-none"
              title="مسح"
            >
              مسح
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

            <!-- Backspace Button -->
            <button
              type="button"
              (click)="onBackspace()"
              class="w-[52px] h-[52px] rounded-full flex items-center justify-center
                     bg-[#E9EFEB] dark:bg-[#26292E] text-[#5A6860] dark:text-[#8E9B93]
                     hover:bg-[#DCE4DE] dark:hover:bg-[#34383F] active:scale-95
                     transition-all shadow-sm cursor-pointer focus:outline-none"
              title="حذف رقم"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M3 12l6.414-6.414A2 2 0 0110.828 5H20a2 2 0 012 2v10a2 2 0 01-2 2h-9.172a2 2 0 01-1.414-.586L3 12z" />
              </svg>
            </button>
          </div>

          <!-- Password Fallback Button (Navigates to /login) -->
          <button
            type="button"
            (click)="onFallbackToPassword()"
            class="w-full min-h-[44px] px-4 py-2 rounded-full text-xs font-bold
                   border border-[#D1D9D3] dark:border-[#453157]
                   text-[#5A6860] dark:text-[#B9AFC2]
                   hover:text-[#111315] dark:hover:text-white
                   hover:bg-[#F3F5F3] dark:hover:bg-[#26292E]
                   transition-all cursor-pointer shadow-sm focus:outline-none"
          >
            تسجيل الخروج والدخول بكلمة المرور
          </button>
        </div>
      </div>
    }
  `
})
export class TerminalLockModalComponent implements OnInit, OnDestroy {
  readonly auth = inject(AuthService);
  readonly lockService = inject(LockService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly isVisible = computed(() => this.lockService.isLocked() || this.auth.isLocked());

  readonly enteredPin = signal<string>('');
  readonly errorMessage = signal<string | null>(null);
  readonly isSubmitting = signal<boolean>(false);
  readonly failedAttempts = signal<number>(0);
  readonly lockoutSecondsRemaining = signal<number>(0);

  readonly isLockedOut = computed(() => this.lockoutSecondsRemaining() > 0);

  private timerInterval: any = null;

  readonly userInitials = computed(() => {
    const name = this.auth.fullName() || this.auth.username() || 'POS';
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

  ngOnInit(): void {
    // Check if lockout is persisted
    const stored = this.getStoredLockout();
    if (stored && stored > Date.now()) {
      const remaining = Math.ceil((stored - Date.now()) / 1000);
      this.startLockoutTimer(remaining);
    }
  }

  ngOnDestroy(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
    }
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (!this.isVisible() || this.isLockedOut() || this.isSubmitting()) {
      return;
    }

    // Support digits 0-9 and Numpad 0-9
    if (/^[0-9]$/.test(event.key)) {
      this.onPressDigit(event.key);
      event.preventDefault();
    } else if (event.key === 'Backspace') {
      this.onBackspace();
      event.preventDefault();
    } else if (event.key === 'Escape' || event.key === 'Delete') {
      this.onClearPin();
      event.preventDefault();
    }
  }

  onPressDigit(digit: string): void {
    if (this.enteredPin().length >= 4) {
      return;
    }

    this.errorMessage.set(null);
    const updated = this.enteredPin() + digit;
    this.enteredPin.set(updated);

    if (updated.length === 4) {
      this.submitPin(updated);
    }
  }

  onBackspace(): void {
    const current = this.enteredPin();
    if (current.length > 0) {
      this.enteredPin.set(current.slice(0, -1));
      this.errorMessage.set(null);
    }
  }

  onClearPin(): void {
    this.enteredPin.set('');
    this.errorMessage.set(null);
  }

  submitPin(pin: string): void {
    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    this.auth.unlockTerminal(pin).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.enteredPin.set('');
        this.failedAttempts.set(0);
        this.lockService.unlockTerminal();
        this.auth.setLocked(false);
        this.toast.showSuccess('تم إلغاء قفل نقطة البيع بنجاح');

        // Restore user to Dashboard/Home (or accessible fallback) rather than automatically opening POS
        const defaultRoute = this.auth.hasSection('Dashboard')
          ? '/dashboard'
          : (this.auth.hasSection('Sales') ? '/pos' : '/products');
        this.router.navigateByUrl(defaultRoute);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.enteredPin.set('');

        const attempts = this.failedAttempts() + 1;
        this.failedAttempts.set(attempts);

        const errorCode = err.parsedError?.raw?.code;
        if (errorCode === 'MEMBERSHIP_PIN_LOCKED_OUT' || attempts >= 5) {
          this.startLockoutTimer(900); // 15 minutes lockout
          this.errorMessage.set('تم قفل حسابك لتكرار المحاولات الخاطئة.');
        } else {
          const detail = err.parsedError?.detail || 'رمز PIN غير صحيح. يرجى المحاولة مجدداً.';
          this.errorMessage.set(detail);
        }
      }
    });
  }

  onFallbackToPassword(): void {
    this.lockService.unlockTerminal();
    this.auth.setLocked(false);
    this.auth.logout();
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

  private startLockoutTimer(seconds: number): void {
    this.lockoutSecondsRemaining.set(seconds);
    const expireTime = Date.now() + seconds * 1000;
    try {
      localStorage.setItem('finzone_terminal_lockout_until', expireTime.toString());
    } catch {}

    if (this.timerInterval) {
      clearInterval(this.timerInterval);
    }

    this.timerInterval = setInterval(() => {
      const remaining = this.lockoutSecondsRemaining() - 1;
      if (remaining <= 0) {
        clearInterval(this.timerInterval);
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
}
