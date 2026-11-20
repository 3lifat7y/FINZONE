import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { UserProfileDto, UpdatePersonalProfileRequest } from '../../core/models/auth.models';

@Component({
  selector: 'app-user-profile-edit',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  template: `
    <div class="max-w-3xl mx-auto space-y-6 pb-12" dir="rtl">
      <!-- Breadcrumb Navigation Bar -->
      <nav class="flex items-center gap-2 text-xs text-[#B9AFC2] select-none" aria-label="مسار التنقل">
        <a routerLink="/dashboard" class="hover:text-[#F2BE45] transition-colors">الرئيسية</a>
        <span>/</span>
        <a routerLink="/settings" class="hover:text-[#F2BE45] transition-colors">إعدادات النظام</a>
        <span>/</span>
        <span class="text-[#F2BE45] font-semibold">تعديل الملف الشخصي والبيانات</span>
      </nav>

      <!-- Page Header Card -->
      <div class="flex flex-wrap items-center justify-between gap-4 p-6 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl">
        <div class="flex items-center gap-3.5">
          <div class="w-12 h-12 rounded-2xl bg-[#F2BE45]/15 border border-[#F2BE45]/30 flex items-center justify-center text-[#F2BE45]">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
          <div>
            <h1 class="text-xl font-bold text-[#F4EFF8] font-sans">
              تعديل الملف الشخصي والبيانات
            </h1>
            <p class="text-xs text-[#B9AFC2] mt-1">
              تحديث الاسم المعروض ورقم الهاتف المحمول وكلمة المرور الخاصة بحسابك
            </p>
          </div>
        </div>

        <button
          type="button"
          (click)="onCancel()"
          class="min-h-[40px] px-4 py-2 rounded-xl border border-[#453157] hover:bg-white/5 text-[#B9AFC2] hover:text-[#F4EFF8] text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
        >
          <svg class="w-4 h-4 rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          <span>العودة للإعدادات</span>
        </button>
      </div>

      <!-- Loading State -->
      @if (isLoading()) {
        <div class="p-16 text-center text-[#B9AFC2] bg-[#1C1426] border border-[#453157] rounded-2xl shadow-xl flex flex-col items-center justify-center gap-3">
          <div class="w-8 h-8 border-3 border-[#F2BE45] border-t-transparent rounded-full animate-spin"></div>
          <p class="text-sm">جاري تحميل بيانات الحساب...</p>
        </div>
      } @else {
        <!-- Main Form -->
        <form [formGroup]="form" (ngSubmit)="onSubmit()" class="space-y-6">
          @if (errorMessage()) {
            <div class="p-4 rounded-xl bg-[#EF4444]/15 border border-[#EF4444] text-xs text-[#EF4444] flex items-center gap-2.5">
              <svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span class="font-medium">{{ errorMessage() }}</span>
            </div>
          }

          <!-- User Quick Overview Bar -->
          <div class="p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl flex flex-wrap items-center justify-between gap-4">
            <div class="flex items-center gap-3">
              <div class="w-12 h-12 rounded-xl bg-[#30213D] border border-[#453157] flex items-center justify-center text-sm font-bold text-[#F2BE45]">
                #{{ user()?.id || authService.userId() }}
              </div>
              <div>
                <p class="text-xs text-[#B9AFC2]">المعرف ورتبة الحساب</p>
                <div class="flex items-center gap-2 mt-1">
                  <span class="text-sm font-bold text-[#F4EFF8]">{{ user()?.fullName || authService.fullName() }}</span>
                  @if (authService.isAdmin()) {
                    <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F2BE45]/15 text-[#F2BE45] border border-[#F2BE45]/30">
                      مشرف عام (Admin)
                    </span>
                  } @else {
                    <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#0284C7]/15 text-[#0369A1] dark:text-[#38BDF8] border border-[#0284C7]/30">
                      مشغل / كاشير
                    </span>
                  }
                </div>
              </div>
            </div>

            <!-- Status Tag -->
            <div class="flex items-center gap-2">
              <span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-[#10B981] animate-pulse"></span>
                <span>حساب نشط ومفعل</span>
              </span>
            </div>
          </div>

          <!-- Section: Personal Credentials -->
          <div class="p-6 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl space-y-4">
            <div class="flex items-center gap-2 pb-3 border-b border-[#453157]/60">
              <span class="w-2 h-2 rounded-full bg-[#F2BE45]"></span>
              <h2 class="text-sm font-bold text-[#F4EFF8]">البيانات الشخصية وبيانات تسجيل الدخول</h2>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <!-- Full Name -->
              <div>
                <label class="block text-xs font-semibold text-[#F2BE45] mb-1.5 text-right">
                  الاسم بالكامل <span class="text-[#EF4444]">*</span>
                </label>
                <input
                  type="text"
                  formControlName="fullName"
                  placeholder="مثال: أحمد محمود"
                  class="w-full px-4 py-2.5 bg-[#120B1A] border border-[#453157] rounded-xl text-[#F4EFF8] text-sm focus:outline-none focus:border-[#F2BE45] transition-colors placeholder-[#6E5D7E]"
                />
                @if (form.get('fullName')?.touched && form.get('fullName')?.invalid) {
                  <p class="text-[11px] text-[#EF4444] mt-1 font-medium">الاسم مطلوب (حرفين على الأقل وبحد أقصى 100 حرف).</p>
                }
              </div>

              <!-- Phone Number -->
              <div>
                <label class="block text-xs font-semibold text-[#F2BE45] mb-1.5 text-right">
                  رقم الهاتف المحمول (اسم الدخول) <span class="text-[#EF4444]">*</span>
                </label>
                <input
                  type="tel"
                  formControlName="phoneNumber"
                  dir="ltr"
                  placeholder="01001234567"
                  class="w-full px-4 py-2.5 bg-[#120B1A] border border-[#453157] rounded-xl text-[#F4EFF8] font-mono text-left text-sm focus:outline-none focus:border-[#F2BE45] transition-colors placeholder-[#6E5D7E]"
                />
                @if (form.get('phoneNumber')?.touched && form.get('phoneNumber')?.invalid) {
                  <p class="text-[11px] text-[#EF4444] mt-1 font-medium">يرجى إدخال رقم محمول مصري صحيح (11 رقماً يبدأ بـ 01).</p>
                } @else {
                  <p class="text-[10px] text-[#B9AFC2] mt-1">يُستخدم هذا الرقم لتسجيل الدخول ويجب أن يكون فريداً في النظام.</p>
                }
              </div>

              <!-- Optional New Password -->
              <div class="md:col-span-2">
                <label class="block text-xs font-semibold text-[#F2BE45] mb-1.5 text-right">
                  كلمة المرور الجديدة (اختياري)
                </label>
                <div class="relative">
                  <input
                    [type]="showPassword() ? 'text' : 'password'"
                    formControlName="password"
                    dir="ltr"
                    placeholder="اتركه فارغاً للاحتفاظ بكلمة المرور الحالية دون تغيير"
                    class="w-full px-4 py-2.5 pl-10 bg-[#120B1A] border border-[#453157] rounded-xl text-[#F4EFF8] font-mono text-left text-sm focus:outline-none focus:border-[#F2BE45] transition-colors placeholder-[#6E5D7E]"
                  />
                  <button
                    type="button"
                    (click)="showPassword.set(!showPassword())"
                    class="absolute left-3 top-1/2 -translate-y-1/2 text-[#B9AFC2] hover:text-[#F2BE45] transition-colors cursor-pointer"
                    [title]="showPassword() ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      @if (showPassword()) {
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                      } @else {
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      }
                    </svg>
                  </button>
                </div>
                @if (form.get('password')?.touched && form.get('password')?.errors?.['minlength']) {
                  <p class="text-[11px] text-[#EF4444] mt-1 font-medium">إذا أردت تغيير كلمة المرور، يجب ألا تقل عن 8 أحرف.</p>
                } @else {
                  <p class="text-[10px] text-[#B9AFC2] mt-1">اترك هذا الحقل فارغاً إذا كنت لا ترغب في تعديل كلمة المرور الحالية.</p>
                }
              </div>
            </div>
          </div>

          <!-- Actions Bar -->
          <div class="flex items-center justify-end gap-3 p-4 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl">
            <button
              type="button"
              (click)="onCancel()"
              [disabled]="isSubmitting()"
              class="min-h-[40px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-[#B9AFC2] hover:text-[#F4EFF8] hover:bg-white/5 transition-colors cursor-pointer"
            >
              إلغاء والعودة
            </button>

            <button
              type="submit"
              [disabled]="form.invalid || isSubmitting()"
              class="min-h-[40px] px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-[#1C1426] bg-[#F2BE45] hover:bg-[#D99B32] disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg hover:shadow-[#F2BE45]/20 flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              @if (isSubmitting()) {
                <div class="w-4 h-4 border-2 border-[#1C1426] border-t-transparent rounded-full animate-spin"></div>
                <span>جاري حفظ التعديلات...</span>
              } @else {
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                </svg>
                <span>حفظ التعديلات</span>
              }
            </button>
          </div>
        </form>
      }
    </div>
  `
})
export class UserProfileEditComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  readonly authService = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirmationService = inject(ConfirmationService);

  readonly isLoading = signal<boolean>(true);
  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string>('');
  readonly user = signal<UserProfileDto | null>(null);
  readonly showPassword = signal<boolean>(false);

  form!: FormGroup;

  ngOnInit(): void {
    this.initForm();
    this.loadUserData();
  }

  private initForm(): void {
    this.form = this.fb.group({
      fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      phoneNumber: ['', [Validators.required, Validators.pattern(/^(?:\+?20|0020)?0?1[0125][0-9]{8}$/)]],
      password: ['', [Validators.minLength(8)]]
    });
  }

  private loadUserData(): void {
    this.isLoading.set(true);
    this.authService.getCurrentUser().subscribe({
      next: (userData) => {
        this.user.set(userData);
        this.form.patchValue({
          fullName: userData.fullName,
          phoneNumber: userData.phoneNumber
        });
        this.isLoading.set(false);
      },
      error: () => {
        // Fallback to locally cached info
        const fallbackName = this.authService.fullName() || '';
        const fallbackPhone = this.authService.phoneNumber() || '';
        this.form.patchValue({
          fullName: fallbackName,
          phoneNumber: fallbackPhone
        });
        this.isLoading.set(false);
      }
    });
  }

  async onCancel(): Promise<void> {
    if (this.form.dirty) {
      const confirmLeave = await this.confirmationService.confirm({
        title: 'تأكيد إلغاء التعديلات',
        message: 'هل أنت متأكد من إلغاء التعديلات غير المحفوظة؟',
        confirmText: 'نعم، ألغِ التعديلات',
        cancelText: 'البقاء',
        variant: 'warning'
      });
      if (!confirmLeave) return;
    }
    this.router.navigate(['/settings']);
  }

  onSubmit(): void {
    if (this.form.invalid || this.isSubmitting()) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set('');

    const val = this.form.value;

    const payload: UpdatePersonalProfileRequest = {
      fullName: val.fullName.trim(),
      phoneNumber: val.phoneNumber.trim()
    };

    if (val.password && val.password.trim().length > 0) {
      payload.newPassword = val.password.trim();
    }

    this.authService.updateProfile(payload).subscribe({
      next: (updatedProfile) => {
        this.isSubmitting.set(false);
        this.toast.showSuccess('تم حفظ بيانات الملف الشخصي بنجاح');
        this.router.navigate(['/settings']);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        const detail = err.error?.detail || err.error?.message || 'حدث خطأ أثناء حفظ تعديلات الحساب.';
        this.errorMessage.set(detail);
        this.toast.showError(detail);
      }
    });
  }
}
