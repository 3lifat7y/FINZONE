import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { UsersService } from '../../core/services/users.service';
import { ToastService } from '../../core/services/toast.service';
import { UserSummaryDto } from '../../core/models/users.models';

function passwordMatchValidator(group: AbstractControl): ValidationErrors | null {
  const password = group.get('newPassword')?.value;
  const confirmPassword = group.get('confirmPassword')?.value;
  if (!password || !confirmPassword) return null;
  return password === confirmPassword ? null : { passwordMismatch: true };
}

@Component({
  selector: 'app-user-password-reset-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in" dir="rtl">
      <div class="w-full max-w-md bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-2xl rounded-2xl overflow-hidden flex flex-col">
        <!-- Header -->
        <div class="px-6 py-4 bg-[#F3F5F3] dark:bg-[#24272C] border-b border-[#D0DCD2] dark:border-[#2D3339] flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-xl bg-[#E9FF78]/25 dark:bg-[#E9FF78]/15 border border-[#17191C]/20 dark:border-[#E9FF78]/30 flex items-center justify-center text-[#111315] dark:text-[#E9FF78]">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
              </svg>
            </div>
            <div>
              <h3 class="text-base sm:text-lg font-bold text-[#111315] dark:text-[#F3F5F3] font-sans">
                إعادة تعيين كلمة المرور
              </h3>
              <p class="text-xs text-[#5A6860] dark:text-[#AAB8AF]">
                المستخدم: {{ user.fullName }} ({{ user.phoneNumber }})
              </p>
            </div>
          </div>
          <button
            type="button"
            (click)="closed.emit()"
            class="text-[#5A6860] dark:text-[#AAB8AF] hover:text-[#111315] dark:hover:text-[#F3F5F3] p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <!-- Form Body -->
        <form [formGroup]="form" (ngSubmit)="onSubmit()" class="p-6 space-y-4">
          <div class="p-3 rounded-xl bg-[#E9EFEB] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-xs text-[#111315] dark:text-[#AAB8AF] flex items-start gap-2">
            <svg class="w-4 h-4 mt-0.5 shrink-0 text-amber-600 dark:text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>يجب أن لا تقل كلمة المرور عن 6 أحرف وتحتوي على حرف كبير، حرف صغير، ورقم على الأقل.</span>
          </div>

          <!-- New Password -->
          <div>
            <label class="block text-xs font-bold text-[#111315] dark:text-[#E9FF78] mb-1 text-right">
              كلمة المرور الجديدة <span class="text-[#EF4444]">*</span>
            </label>
            <div class="relative">
              <input
                [type]="showPassword() ? 'text' : 'password'"
                formControlName="newPassword"
                dir="ltr"
                placeholder="••••••••"
                class="w-full px-4 py-2.5 bg-[#F9FAF9] dark:bg-[#121417] border border-[#D0DCD2] dark:border-[#2D3339] rounded-xl text-[#111315] dark:text-[#F3F5F3] text-sm focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] pl-10"
              />
              <button
                type="button"
                (click)="togglePasswordVisibility($event)"
                (mousedown)="$event.preventDefault()"
                class="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#5A6860] dark:text-[#AAB8AF] hover:text-[#111315] dark:hover:text-[#E9FF78] focus:text-[#111315] dark:focus:text-[#E9FF78] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#17191C] dark:focus-visible:ring-[#E9FF78] p-1.5 rounded-lg transition-colors cursor-pointer"
                [attr.aria-label]="showPassword() ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'"
                [title]="showPassword() ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'"
                data-testid="toggle-password-visibility"
              >
                @if (showPassword()) {
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                  </svg>
                } @else {
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                }
              </button>
            </div>
            @if (form.get('newPassword')?.touched && form.get('newPassword')?.invalid) {
              <p class="text-xs text-[#DC2626] dark:text-[#EF4444] mt-1 text-right">
                كلمة المرور يجب أن تكون 6 أحرف على الأقل، وتحتوي على حرف كبير وصغير ورقم.
              </p>
            }
          </div>

          <!-- Confirm Password -->
          <div>
            <label class="block text-xs font-bold text-[#111315] dark:text-[#E9FF78] mb-1 text-right">
              تأكيد كلمة المرور <span class="text-[#EF4444]">*</span>
            </label>
            <input
              type="password"
              formControlName="confirmPassword"
              dir="ltr"
              placeholder="••••••••"
              class="w-full px-4 py-2.5 bg-[#F9FAF9] dark:bg-[#121417] border border-[#D0DCD2] dark:border-[#2D3339] rounded-xl text-[#111315] dark:text-[#F3F5F3] text-sm focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78]"
            />
            @if (form.errors?.['passwordMismatch'] && form.get('confirmPassword')?.touched) {
              <p class="text-xs text-[#DC2626] dark:text-[#EF4444] mt-1 text-right">كلمتا المرور غير متطابقتين.</p>
            }
          </div>

          <!-- Actions -->
          <div class="pt-4 flex items-center justify-end gap-3 border-t border-[#D0DCD2] dark:border-[#2D3339]">
            <button
              type="button"
              (click)="closed.emit()"
              class="px-4 py-2 rounded-xl text-sm font-semibold border border-[#D0DCD2] dark:border-[#2D3339] text-[#5A6860] dark:text-[#AAB8AF] hover:text-[#111315] dark:hover:text-[#F3F5F3] hover:bg-[#E9EFEB] dark:hover:bg-white/5 transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              [disabled]="form.invalid || isSubmitting()"
              class="px-5 py-2 rounded-xl text-sm font-bold bg-[#111315] text-[#E9FF78] dark:bg-[#E9FF78] dark:text-[#111315] hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm flex items-center gap-2 cursor-pointer"
            >
              @if (isSubmitting()) {
                <div class="w-4 h-4 border-2 border-[#E9FF78] dark:border-[#111315] border-t-transparent rounded-full animate-spin"></div>
                <span>جاري الحفظ...</span>
              } @else {
                <span>حفظ كلمة المرور</span>
              }
            </button>
          </div>
        </form>
      </div>
    </div>
  `
})
export class UserPasswordResetModalComponent {
  @Input({ required: true }) user!: UserSummaryDto;
  @Output() closed = new EventEmitter<void>();
  @Output() passwordReset = new EventEmitter<void>();

  private readonly fb = inject(FormBuilder);
  private readonly usersService = inject(UsersService);
  private readonly toast = inject(ToastService);

  readonly isSubmitting = signal(false);
  readonly showPassword = signal(false);

  readonly form: FormGroup = this.fb.group({
    newPassword: [
      '',
      [
        Validators.required,
        Validators.minLength(6),
        Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/)
      ]
    ],
    confirmPassword: ['', [Validators.required]]
  }, { validators: passwordMatchValidator });

  togglePasswordVisibility(event?: MouseEvent): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.showPassword.update(v => !v);
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    const newPassword = this.form.value.newPassword;

    this.usersService.resetPassword(this.user.id, newPassword).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.toast.success('تمت إعادة تعيين كلمة المرور بنجاح');
        this.passwordReset.emit();
        this.closed.emit();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        const msg = err.error?.message || 'حدث خطأ أثناء إعادة تعيين كلمة المرور';
        this.toast.error(msg);
      }
    });
  }
}
