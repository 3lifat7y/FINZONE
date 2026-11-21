import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { SettingsService } from '../../core/services/settings.service';
import { ToastService } from '../../core/services/toast.service';
import { ButtonComponent } from '../../shared/components/button/button.component';

/**
 * Change System PIN Component
 * Exclusively provides management of the single shared System PIN (DEC-12).
 * Strictly removes all Username / Password and individual user management interfaces.
 */
@Component({
  selector: 'app-change-system-pin',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ButtonComponent],
  template: `
    <div class="p-4 md:p-8 max-w-4xl mx-auto space-y-6" dir="rtl">
      <!-- Breadcrumb / Section Header -->
      <div class="border-b border-[#E2E8E3] dark:border-[#2D3339] pb-4">
        <h1 class="text-xl md:text-2xl font-bold text-[#111315] dark:text-[#F3F5F3] flex items-center gap-2.5">
          <svg class="w-6 h-6 text-[#111315] dark:text-[#E9FF78] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
          <span>إعدادات الأمان • رمز PIN المشترك للنظام</span>
        </h1>
        <p class="text-xs md:text-sm text-[#5A6860] dark:text-[#9BAAA0] mt-1">
          إدارة الرمز السري المشترك لنقطة البيع
        </p>
      </div>

      <!-- System Architecture & Security Notice Banner -->
      <div class="p-4 rounded-2xl bg-[#E9EFEB] dark:bg-[#24272C] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] shadow-sm space-y-2">
        <div class="flex items-center gap-2 text-[#111315] dark:text-[#E9FF78] font-bold text-sm">
          <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>معلومات نظام الدخول الموحد (Shared System PIN)</span>
        </div>
        <p class="text-xs text-[#5A6860] dark:text-[#9BAAA0] leading-relaxed">
          يعتمد النظام على رمز PIN مشترك وحيد (6 إلى 8 أرقام) لجميع العاملين بصلاحية موحدة (Admin).
          تحديث هذا الرمز يسري فوراً على جميع محاولات تسجيل الدخول الجديدة، مع استمرار الجلسة الحالية دون انقطاع.
        </p>
      </div>

      <!-- Change PIN Form Card -->
      <div class="rounded-[24px] bg-[#FFFFFF] dark:bg-[#1C1F23] border border-[#E2E8E3] dark:border-[#2D3339] p-6 md:p-8 shadow-sm max-w-2xl">
        <h2 class="text-base font-bold text-[#111315] dark:text-[#F3F5F3] mb-5 flex items-center gap-2">
          <svg class="w-5 h-5 text-[#111315] dark:text-[#E9FF78] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
          </svg>
          <span>تغيير رمز PIN المشترك</span>
        </h2>

        <!-- Global Alert on Error -->
        @if (errorMessage()) {
          <div class="mb-5 p-3.5 rounded-xl bg-[#FEF2F2] dark:bg-[#7F1D1D]/30 border border-[#FECACA] dark:border-[#EF4444]/40 text-xs text-[#991B1B] dark:text-[#FCA5A5] flex items-center gap-2 animate-fade-in">
            <svg class="w-4 h-4 text-[#EF4444] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <span>{{ errorMessage() }}</span>
          </div>
        }

        <form [formGroup]="pinForm" (ngSubmit)="onSubmit()" class="space-y-5">
          <!-- Field 1: Current PIN -->
          <div>
            <label for="currentPin" class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1.5">
              رمز PIN الحالي <span class="text-[#EF4444]">*</span>
            </label>
            <div class="relative">
              <input
                id="currentPin"
                formControlName="currentPin"
                [type]="showCurrentPin() ? 'text' : 'password'"
                inputmode="numeric"
                pattern="[0-9]*"
                autocomplete="off"
                maxlength="8"
                (keydown)="filterNumericInput($event)"
                placeholder="••••••"
                class="w-full px-4 py-3 bg-[#F3F5F3] dark:bg-[#121417] border rounded-xl text-[#111315] dark:text-[#F3F5F3] font-mono tracking-widest text-center text-lg placeholder-[#8B9690] transition-colors focus:outline-none"
                [ngClass]="{
                  'border-[#EF4444] focus:border-[#EF4444]': pinForm.get('currentPin')?.invalid && pinForm.get('currentPin')?.touched,
                  'border-[#D0DCD2] dark:border-[#2D3339] focus:border-[#17191C] dark:focus:border-[#E9FF78]': !(pinForm.get('currentPin')?.invalid && pinForm.get('currentPin')?.touched)
                }"
              />
              <button
                type="button"
                (click)="showCurrentPin.set(!showCurrentPin())"
                class="absolute left-3 top-1/2 -translate-y-1/2 text-[#5A6860] dark:text-[#9BAAA0] hover:text-[#111315] dark:hover:text-[#F3F5F3] p-1.5 transition-colors"
                title="إظهار / إخفاء الرمز"
              >
                @if (showCurrentPin()) {
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                  </svg>
                } @else {
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                }
              </button>
            </div>
            @if (pinForm.get('currentPin')?.invalid && pinForm.get('currentPin')?.touched) {
              <p class="text-[11px] text-[#EF4444] mt-1 font-medium">
                رمز PIN الحالي مطلوب ويتكون من 6 إلى 8 أرقام رقمية فقط.
              </p>
            }
          </div>

          <!-- Field 2: New PIN -->
          <div>
            <label for="newPin" class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1.5">
              رمز PIN الجديد <span class="text-[#EF4444]">*</span> (6 إلى 8 أرقام)
            </label>
            <div class="relative">
              <input
                id="newPin"
                formControlName="newPin"
                [type]="showNewPin() ? 'text' : 'password'"
                inputmode="numeric"
                pattern="[0-9]*"
                autocomplete="off"
                maxlength="8"
                (keydown)="filterNumericInput($event)"
                placeholder="••••••"
                class="w-full px-4 py-3 bg-[#F3F5F3] dark:bg-[#121417] border rounded-xl text-[#111315] dark:text-[#F3F5F3] font-mono tracking-widest text-center text-lg placeholder-[#8B9690] transition-colors focus:outline-none"
                [ngClass]="{
                  'border-[#EF4444] focus:border-[#EF4444]': pinForm.get('newPin')?.invalid && pinForm.get('newPin')?.touched,
                  'border-[#D0DCD2] dark:border-[#2D3339] focus:border-[#17191C] dark:focus:border-[#E9FF78]': !(pinForm.get('newPin')?.invalid && pinForm.get('newPin')?.touched)
                }"
              />
              <button
                type="button"
                (click)="showNewPin.set(!showNewPin())"
                class="absolute left-3 top-1/2 -translate-y-1/2 text-[#5A6860] dark:text-[#9BAAA0] hover:text-[#111315] dark:hover:text-[#F3F5F3] p-1.5 transition-colors"
                title="إظهار / إخفاء الرمز"
              >
                @if (showNewPin()) {
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                  </svg>
                } @else {
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                }
              </button>
            </div>
            @if (pinForm.get('newPin')?.invalid && pinForm.get('newPin')?.touched) {
              <p class="text-[11px] text-[#EF4444] mt-1 font-medium">
                رمز PIN الجديد يجب أن يتكون من 6 إلى 8 أرقام رقمية فقط.
              </p>
            }
            @if (pinForm.errors?.['samePin'] && pinForm.get('newPin')?.touched) {
              <p class="text-[11px] text-[#EF4444] mt-1 font-medium">
                رمز PIN الجديد يجب أن يكون مختلفاً عن الرمز الحالي.
              </p>
            }
          </div>

          <!-- Field 3: Confirm New PIN -->
          <div>
            <label for="confirmNewPin" class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1.5">
              تأكيد رمز PIN الجديد <span class="text-[#EF4444]">*</span>
            </label>
            <div class="relative">
              <input
                id="confirmNewPin"
                formControlName="confirmNewPin"
                [type]="showConfirmPin() ? 'text' : 'password'"
                inputmode="numeric"
                pattern="[0-9]*"
                autocomplete="off"
                maxlength="8"
                (keydown)="filterNumericInput($event)"
                placeholder="••••••"
                class="w-full px-4 py-3 bg-[#F3F5F3] dark:bg-[#121417] border rounded-xl text-[#111315] dark:text-[#F3F5F3] font-mono tracking-widest text-center text-lg placeholder-[#8B9690] transition-colors focus:outline-none"
                [ngClass]="{
                  'border-[#EF4444] focus:border-[#EF4444]': (pinForm.get('confirmNewPin')?.invalid || pinForm.errors?.['pinMismatch']) && pinForm.get('confirmNewPin')?.touched,
                  'border-[#D0DCD2] dark:border-[#2D3339] focus:border-[#17191C] dark:focus:border-[#E9FF78]': !((pinForm.get('confirmNewPin')?.invalid || pinForm.errors?.['pinMismatch']) && pinForm.get('confirmNewPin')?.touched)
                }"
              />
              <button
                type="button"
                (click)="showConfirmPin.set(!showConfirmPin())"
                class="absolute left-3 top-1/2 -translate-y-1/2 text-[#5A6860] dark:text-[#9BAAA0] hover:text-[#111315] dark:hover:text-[#F3F5F3] p-1.5 transition-colors"
                title="إظهار / إخفاء الرمز"
              >
                @if (showConfirmPin()) {
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                  </svg>
                } @else {
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                }
              </button>
            </div>
            @if (pinForm.errors?.['pinMismatch'] && pinForm.get('confirmNewPin')?.touched) {
              <p class="text-[11px] text-[#EF4444] mt-1 font-medium">
                تأكيد رمز PIN غير متطابق مع رمز PIN الجديد.
              </p>
            }
          </div>

          <!-- Submit Action -->
          <div class="pt-3">
            <app-button
              variant="primary"
              size="lg"
              type="submit"
              [disabled]="pinForm.invalid || isSubmitting()"
              [loading]="isSubmitting()"
              class="w-full"
            >
              <span class="text-sm md:text-base font-bold">حفظ وتحديث رمز PIN المشترك</span>
            </app-button>
          </div>
        </form>
      </div>
    </div>
  `
})
export class ChangeSystemPinComponent {
  private readonly fb = inject(FormBuilder);
  private readonly settingsService = inject(SettingsService);
  private readonly toast = inject(ToastService);

  readonly showCurrentPin = signal<boolean>(false);
  readonly showNewPin = signal<boolean>(false);
  readonly showConfirmPin = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string>('');

  readonly pinForm: FormGroup = this.fb.group({
    currentPin: ['', [Validators.required, Validators.pattern(/^[0-9]{6,8}$/)]],
    newPin: ['', [Validators.required, Validators.pattern(/^[0-9]{6,8}$/)]],
    confirmNewPin: ['', [Validators.required, Validators.pattern(/^[0-9]{6,8}$/)]]
  }, {
    validators: [this.pinMatchValidator, this.differentPinValidator]
  });

  filterNumericInput(event: KeyboardEvent): void {
    const allowedKeys = ['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Home', 'End', 'Enter'];
    if (allowedKeys.includes(event.key)) {
      return;
    }
    if (!/^[0-9]$/.test(event.key)) {
      event.preventDefault();
    }
  }

  onSubmit(): void {
    if (this.pinForm.invalid) {
      this.pinForm.markAllAsTouched();
      return;
    }

    const { currentPin, newPin } = this.pinForm.value;
    this.isSubmitting.set(true);
    this.errorMessage.set('');

    this.settingsService.changePin(currentPin, newPin).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.toast.showSuccess('تم تحديث رمز PIN المشترك للنظام بنجاح.');
        this.pinForm.reset();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        const detail = err.parsedError?.detail || err.error?.detail || 'تعذر تحديث رمز PIN. يرجى التأكد من صحة الرمز الحالي.';
        this.errorMessage.set(detail);
      }
    });
  }

  private pinMatchValidator(control: AbstractControl): ValidationErrors | null {
    const newPin = control.get('newPin')?.value;
    const confirmNewPin = control.get('confirmNewPin')?.value;
    if (newPin && confirmNewPin && newPin !== confirmNewPin) {
      return { pinMismatch: true };
    }
    return null;
  }

  private differentPinValidator(control: AbstractControl): ValidationErrors | null {
    const currentPin = control.get('currentPin')?.value;
    const newPin = control.get('newPin')?.value;
    if (currentPin && newPin && currentPin === newPin) {
      return { samePin: true };
    }
    return null;
  }
}
