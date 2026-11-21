import { Component, inject, signal, computed, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { OnboardingService } from './services/onboarding.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import {
  ServiceCatalogDto,
  IndustryDto,
  BusinessSubtypeDto,
  OnboardingPlanDto,
  OtpVerificationResult,
  RegisterTenantRequest
} from './models/onboarding.models';

@Component({
  selector: 'app-onboarding-wizard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <div class="min-h-screen w-full bg-[#AAB8AF] dark:bg-[#0F1113] text-[#111315] dark:text-[#F3F5F3] flex flex-col items-center justify-center p-3 sm:p-6 lg:p-10 select-none" dir="rtl">
      
      <!-- Top Branding Bar -->
      <div class="mb-4 sm:mb-6 flex items-center justify-between w-full max-w-4xl px-2">
        <div class="flex items-center gap-3">
          <img src="assets/images/finzone-logo.png" alt="FINZONE Logo" class="w-8 sm:w-10 h-auto drop-shadow-sm" />
          <span class="text-xl sm:text-2xl font-black font-sans text-[#17191C] dark:text-[#E9FF78]">FINZONE</span>
        </div>
        <a routerLink="/login" class="text-xs sm:text-sm font-bold text-[#17191C] dark:text-[#E9FF78] hover:underline flex items-center gap-1.5 cursor-pointer">
          <span>تسجيل الدخول للمتاجر القائمة</span>
          <svg class="w-4 h-4 rtl:rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
        </a>
      </div>

      <!-- Main Floating 28px Wizard Card -->
      <main class="w-full max-w-4xl bg-white dark:bg-[#1C1F23] rounded-[28px] border border-[#E2E8E3] dark:border-[#2D3339] shadow-2xl p-5 sm:p-8 lg:p-10 relative overflow-hidden">
        
        <!-- Wizard Stepper Indicator (7 Steps) -->
        <header class="mb-6 sm:mb-8 pb-5 border-b border-[#E2E8E3] dark:border-[#2D3339]">
          <div class="flex items-center justify-between mb-3">
            <div>
              <span class="text-xs font-bold text-[#5A6860] dark:text-[#9BAAA0]">
                الخطوة {{ currentStep() }} من 7
              </span>
              <h1 class="text-lg sm:text-2xl font-black text-[#111315] dark:text-[#F3F5F3]">
                {{ stepTitles[currentStep() - 1] }}
              </h1>
            </div>
            <span class="px-3 py-1 rounded-full text-xs font-bold bg-[#E9FF78] text-[#111315]">
              {{ stepBadges[currentStep() - 1] }}
            </span>
          </div>

          <!-- Progress Bar Segments -->
          <div class="grid grid-cols-7 gap-1.5 sm:gap-2">
            @for (step of [1, 2, 3, 4, 5, 6, 7]; track step) {
              <div
                class="h-2 rounded-full transition-all duration-300"
                [ngClass]="{
                  'bg-[#E9FF78] shadow-sm shadow-[#E9FF78]/30': step <= currentStep(),
                  'bg-[#E2E8E3] dark:bg-[#2D3339]': step > currentStep()
                }"
              ></div>
            }
          </div>
        </header>

        <!-- Dynamic Step Content -->
        <div>
          <!-- ========================================================================= -->
          <!-- STEP 1: SERVICE SELECTION                                                 -->
          <!-- ========================================================================= -->
          @if (currentStep() === 1) {
            <section aria-label="اختيار الخدمة" class="space-y-4">
              <p class="text-sm text-[#5A6860] dark:text-[#9BAAA0]">
                اختر الخدمة السحابية الأساسية التي ترغب في تشغيلها لمتجرك على منصة FINZONE:
              </p>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                @for (service of services(); track service.code) {
                  <div
                    (click)="service.isAvailable ? selectService(service.code) : null"
                    class="p-5 rounded-2xl border transition-all duration-200 relative flex flex-col justify-between"
                    [ngClass]="{
                      'border-2 border-[#E9FF78] bg-[#E9FF78]/10 cursor-pointer shadow-md': selectedServiceCode() === service.code,
                      'border-[#E2E8E3] dark:border-[#2D3339] bg-white dark:bg-[#1C1F23] hover:border-[#D0DCD2] cursor-pointer': selectedServiceCode() !== service.code && service.isAvailable,
                      'border-[#E2E8E3]/60 dark:border-[#2D3339]/60 bg-[#F8FAF9] dark:bg-[#181B1E] opacity-60 cursor-not-allowed': !service.isAvailable
                    }"
                  >
                    <div>
                      <div class="flex items-center justify-between mb-3">
                        <div class="w-10 h-10 rounded-xl bg-[#E9EFEB] dark:bg-[#242A30] flex items-center justify-center text-[#111315] dark:text-[#E9FF78]">
                          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>
                        </div>
                        <span
                          class="px-2.5 py-0.5 rounded-full text-xs font-bold"
                          [ngClass]="{
                            'bg-[#E9FF78] text-[#111315]': service.isAvailable,
                            'bg-[#E9EFEB] dark:bg-[#2D3339] text-[#5A6860] dark:text-[#9BAAA0]': !service.isAvailable
                          }"
                        >
                          {{ service.isAvailable ? 'متاح الآن' : 'قريباً' }}
                        </span>
                      </div>
                      <h3 class="text-base font-bold text-[#111315] dark:text-[#F3F5F3]">{{ service.nameAr }}</h3>
                      <p class="text-xs text-[#5A6860] dark:text-[#9BAAA0] mt-1 line-clamp-2">{{ service.descriptionAr }}</p>
                    </div>

                    @if (selectedServiceCode() === service.code) {
                      <div class="mt-4 flex items-center gap-1.5 text-xs font-bold text-[#111315] dark:text-[#E9FF78]">
                        <svg class="w-4 h-4 text-[#111315] dark:text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                        <span>تم الاختيار</span>
                      </div>
                    }
                  </div>
                }
              </div>
            </section>
          }

          <!-- ========================================================================= -->
          <!-- STEP 2: INDUSTRY SELECTION                                                -->
          <!-- ========================================================================= -->
          @if (currentStep() === 2) {
            <section aria-label="قطاع النشاط التجاري" class="space-y-4">
              <p class="text-sm text-[#5A6860] dark:text-[#9BAAA0]">
                اختر قطاع النشاط التجاري لتخصيص إعدادات نقطة البيع والمخزون وفقاً لطبيعة تجارتك:
              </p>

              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
                @for (industry of industries(); track industry.code) {
                  <div
                    (click)="selectIndustry(industry.code)"
                    class="p-4 sm:p-5 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col justify-between"
                    [ngClass]="{
                      'border-2 border-[#E9FF78] bg-[#E9FF78]/10 shadow-md': selectedIndustryCode() === industry.code,
                      'border-[#E2E8E3] dark:border-[#2D3339] bg-white dark:bg-[#1C1F23] hover:border-[#D0DCD2]': selectedIndustryCode() !== industry.code
                    }"
                  >
                    <div>
                      <div class="w-10 h-10 rounded-xl bg-[#E9EFEB] dark:bg-[#242A30] flex items-center justify-center text-[#111315] dark:text-[#E9FF78] mb-3">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"/></svg>
                      </div>
                      <h3 class="text-sm sm:text-base font-bold text-[#111315] dark:text-[#F3F5F3]">{{ industry.nameAr }}</h3>
                      <p class="text-xs text-[#5A6860] dark:text-[#9BAAA0] mt-1 line-clamp-2">{{ industry.descriptionAr }}</p>
                    </div>

                    <div class="mt-3 pt-3 border-t border-[#E2E8E3]/60 dark:border-[#2D3339]/60 flex items-center justify-between text-[11px] text-[#5A6860] dark:text-[#9BAAA0]">
                      <span>{{ industry.subtypes.length }} أنشطة فرعية</span>
                      @if (selectedIndustryCode() === industry.code) {
                        <span class="font-bold text-[#111315] dark:text-[#E9FF78]">محدد ✓</span>
                      }
                    </div>
                  </div>
                }
              </div>
            </section>
          }

          <!-- ========================================================================= -->
          <!-- STEP 3: BUSINESS SUBTYPE & CAPABILITIES PREVIEW                           -->
          <!-- ========================================================================= -->
          @if (currentStep() === 3) {
            <section aria-label="النشاط الفرعي والميزات" class="space-y-5">
              <p class="text-sm text-[#5A6860] dark:text-[#9BAAA0]">
                حدد التخصص الدقيق لمتجرك لاستعراض القدرات التشغيلية والميزات المفعلة افتراضياً:
              </p>

              <!-- Subtypes List -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                @for (sub of currentSubtypes(); track sub.code) {
                  <div
                    (click)="selectSubtype(sub.code)"
                    class="p-4 rounded-2xl border transition-all duration-200 cursor-pointer"
                    [ngClass]="{
                      'border-2 border-[#E9FF78] bg-[#E9FF78]/10 shadow-sm': selectedSubtypeCode() === sub.code,
                      'border-[#E2E8E3] dark:border-[#2D3339] bg-white dark:bg-[#1C1F23] hover:border-[#D0DCD2]': selectedSubtypeCode() !== sub.code
                    }"
                  >
                    <div class="flex items-center justify-between">
                      <h4 class="text-sm sm:text-base font-bold text-[#111315] dark:text-[#F3F5F3]">{{ sub.nameAr }}</h4>
                      @if (selectedSubtypeCode() === sub.code) {
                        <div class="w-5 h-5 rounded-full bg-[#E9FF78] flex items-center justify-center text-[#111315]">
                          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                        </div>
                      }
                    </div>
                    @if (sub.descriptionAr) {
                      <p class="text-xs text-[#5A6860] dark:text-[#9BAAA0] mt-1">{{ sub.descriptionAr }}</p>
                    }
                  </div>
                }
              </div>

              <!-- Capabilities Preview Card -->
              @if (activeSubtype(); as sub) {
                <div class="p-4 sm:p-5 rounded-2xl bg-[#F8FAF9] dark:bg-[#181B1E] border border-[#E2E8E3] dark:border-[#2D3339]">
                  <h4 class="text-xs sm:text-sm font-bold text-[#111315] dark:text-[#F3F5F3] mb-2.5 flex items-center gap-2">
                    <svg class="w-4 h-4 text-[#111315] dark:text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
                    <span>الميزات والقدرات المفعلة لنشاط ({{ sub.nameAr }}):</span>
                  </h4>

                  <div class="flex flex-wrap gap-2">
                    @for (cap of sub.defaultCapabilities; track cap) {
                      <span class="px-3 py-1 rounded-full text-xs font-semibold bg-[#E9EFEB] dark:bg-[#242A30] text-[#111315] dark:text-[#F3F5F3] border border-[#D0DCD2] dark:border-[#3E454E]">
                        {{ formatCapabilityName(cap) }}
                      </span>
                    }
                  </div>
                </div>
              }
            </section>
          }

          <!-- ========================================================================= -->
          <!-- STEP 4: SUBSCRIPTION PLAN SELECTION (14-DAY TRIAL)                        -->
          <!-- ========================================================================= -->
          @if (currentStep() === 4) {
            <section aria-label="خطة الاشتراك" class="space-y-4">
              <!-- Free Trial Guarantee Banner (DEC-P06-04) -->
              <div class="p-3.5 sm:p-4 rounded-2xl bg-[#E9FF78]/15 border border-[#E9FF78] flex items-center gap-3">
                <div class="w-8 h-8 rounded-full bg-[#E9FF78] flex items-center justify-center shrink-0 text-[#111315]">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                </div>
                <div>
                  <p class="text-xs sm:text-sm font-bold text-[#111315] dark:text-[#E9FF78]">
                    تجربة مجانية كاملة لمدة 14 يوماً لجميع الخطط
                  </p>
                  <p class="text-[11px] sm:text-xs text-[#5A6860] dark:text-[#9BAAA0]">
                    اختر الخطة المناسبة لحجم تجارتك. لا يتطلب التسجيل إدخال أي بطاقة دفع أو دفع مسبق.
                  </p>
                </div>
              </div>

              <!-- Plan Cards -->
              <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                @for (plan of plans(); track plan.code) {
                  <div
                    (click)="selectPlan(plan.code)"
                    class="p-5 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col justify-between relative"
                    [ngClass]="{
                      'border-2 border-[#E9FF78] bg-[#E9FF78]/10 shadow-lg ring-2 ring-[#E9FF78]/30': selectedPlanCode() === plan.code,
                      'border-[#E2E8E3] dark:border-[#2D3339] bg-white dark:bg-[#1C1F23] hover:border-[#D0DCD2]': selectedPlanCode() !== plan.code
                    }"
                  >
                    @if (plan.isRecommended) {
                      <div class="absolute -top-3 left-1/2 -translate-x-1/2">
                        <span class="px-3 py-0.5 rounded-full text-[11px] font-bold bg-[#E9FF78] text-[#111315] border border-[#111315]/10 shadow-sm">
                          الخيار الموصى به
                        </span>
                      </div>
                    }

                    <div>
                      <h3 class="text-lg font-black text-[#111315] dark:text-[#F3F5F3]">{{ plan.nameAr }}</h3>
                      
                      <!-- Quotas -->
                      <ul class="my-4 space-y-2 text-xs text-[#5A6860] dark:text-[#9BAAA0]">
                        <li class="flex items-center gap-1.5">
                          <span class="text-[#111315] dark:text-[#E9FF78]">✓</span>
                          <span>حتى {{ plan.maxProducts }} منتج</span>
                        </li>
                        <li class="flex items-center gap-1.5">
                          <span class="text-[#111315] dark:text-[#E9FF78]">✓</span>
                          <span>{{ plan.maxUsers }} مستخدمين / كاشير</span>
                        </li>
                        <li class="flex items-center gap-1.5">
                          <span class="text-[#111315] dark:text-[#E9FF78]">✓</span>
                          <span>{{ plan.maxBranches }} فرع تشغيلي</span>
                        </li>
                        @if (plan.maxMonthlyAiScans > 0) {
                          <li class="flex items-center gap-1.5">
                            <span class="text-[#111315] dark:text-[#E9FF78]">✓</span>
                            <span>{{ plan.maxMonthlyAiScans }} فحص ذكاء اصطناعي شهرياً</span>
                          </li>
                        }
                      </ul>
                    </div>

                    <div class="pt-3 border-t border-[#E2E8E3]/60 dark:border-[#2D3339]/60 flex items-center justify-between text-xs">
                      <span class="font-bold text-[#111315] dark:text-[#E9FF78]">14 يوم مجاناً</span>
                      @if (selectedPlanCode() === plan.code) {
                        <span class="px-2 py-0.5 rounded-full bg-[#E9FF78] text-[#111315] font-bold text-[10px]">محدد</span>
                      }
                    </div>
                  </div>
                }
              </div>
            </section>
          }

          <!-- ========================================================================= -->
          <!-- STEP 5: ACCOUNT INFO & PHONE VERIFICATION                                 -->
          <!-- ========================================================================= -->
          @if (currentStep() === 5) {
            <section aria-label="بيانات الحساب والتحقق" class="space-y-5">
              <form [formGroup]="accountForm" class="space-y-4">
                
                <!-- Full Name -->
                <div>
                  <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">الاسم بالكامل</label>
                  <input
                    type="text"
                    formControlName="fullName"
                    placeholder="مثال: أحمد محمد علي"
                    class="w-full px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-white dark:bg-[#181B1E] text-sm focus:outline-none focus:ring-2 focus:ring-[#E9FF78]"
                  />
                  @if (accountForm.get('fullName')?.touched && accountForm.get('fullName')?.invalid) {
                    <p class="text-xs text-red-500 mt-1">الاسم مطلوب (بين 2 و 100 حرف).</p>
                  }
                </div>

                <!-- Phone Number & OTP Trigger -->
                <div>
                  <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">رقم الهاتف المحمول</label>
                  <div class="flex gap-2">
                    <input
                      type="tel"
                      formControlName="phoneNumber"
                      placeholder="01012345678"
                      [readonly]="isPhoneVerified()"
                      class="flex-1 px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-white dark:bg-[#181B1E] text-sm focus:outline-none focus:ring-2 focus:ring-[#E9FF78] font-mono text-left"
                      dir="ltr"
                    />
                    <button
                      type="button"
                      (click)="onRequestOtp()"
                      [disabled]="isOtpSending() || otpCooldownSeconds() > 0 || isPhoneVerified() || accountForm.get('phoneNumber')?.invalid"
                      class="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#E9EFEB] dark:bg-[#242A30] text-[#111315] dark:text-[#F3F5F3] hover:bg-[#D0DCD2] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer transition-all"
                    >
                      @if (isOtpSending()) {
                        <span>جاري الإرسال...</span>
                      } @else if (otpCooldownSeconds() > 0) {
                        <span>إعادة الإرسال ({{ otpCooldownSeconds() }} ث)</span>
                      } @else if (isPhoneVerified()) {
                        <span>تم التحقق ✓</span>
                      } @else {
                        <span>إرسال رمز التحقق</span>
                      }
                    </button>
                  </div>
                </div>

                <!-- OTP Input (Visible after requesting OTP and before verification) -->
                @if (otpRequested() && !isPhoneVerified()) {
                  <div class="p-4 rounded-2xl bg-[#F8FAF9] dark:bg-[#181B1E] border border-[#E2E8E3] dark:border-[#2D3339] space-y-3">
                    <div class="flex items-center justify-between">
                      <label class="text-xs font-bold text-[#111315] dark:text-[#F3F5F3]">رمز التحقق (6 أرقام)</label>
                      <span class="text-[11px] text-[#5A6860] dark:text-[#9BAAA0]">ينتهي خلال 5 دقائق</span>
                    </div>

                    <div class="flex gap-2">
                      <input
                        type="text"
                        formControlName="otpCode"
                        maxlength="6"
                        placeholder="123456"
                        class="flex-1 px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-white dark:bg-[#1C1F23] text-sm focus:outline-none focus:ring-2 focus:ring-[#E9FF78] font-mono text-center tracking-widest text-lg"
                        dir="ltr"
                      />
                      <button
                        type="button"
                        (click)="onVerifyOtp()"
                        [disabled]="isOtpVerifying() || accountForm.get('otpCode')?.value?.length !== 6"
                        class="px-6 py-2.5 rounded-xl text-xs font-bold bg-[#E9FF78] text-[#111315] hover:bg-[#D7EE58] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-all shadow-sm"
                      >
                        {{ isOtpVerifying() ? 'جاري التحقق...' : 'تأكيد الرمز' }}
                      </button>
                    </div>

                    <p class="text-[11px] text-[#5A6860] dark:text-[#9BAAA0]">
                      💡 في البيئة التجريبية والتطويرية: استخدم الرمز <strong class="font-mono text-[#111315] dark:text-[#E9FF78]">123456</strong>
                    </p>
                  </div>
                }

                <!-- Post-Verification Section (Discloses account detection DEC-P06-02) -->
                @if (isPhoneVerified()) {
                  <div class="p-4 rounded-2xl bg-[#E9FF78]/10 border border-[#E9FF78] flex items-center gap-2.5 text-xs text-[#111315] dark:text-[#E9FF78] font-bold">
                    <svg class="w-5 h-5 text-green-600 dark:text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                    <span>تم التحقق من ملكية الهاتف بنجاح!</span>
                  </div>

                  @if (accountExists()) {
                    <!-- Existing Account Notice -->
                    <div class="p-4 rounded-2xl bg-[#FFFBEB] dark:bg-[#2C2416] border border-[#FCD34D] text-xs space-y-2">
                      <p class="font-bold text-[#92400E] dark:text-[#FCD34D]">
                        رقم الهاتف مسجل بالفعل باسم ({{ existingUserName() || 'مستخدم مسجل' }}).
                      </p>
                      <p class="text-[#78350F] dark:text-[#FDE68A]">
                        أدخل كلمة مرور حسابك الحالي لربط المتجر الجديد به كمالك متجر دون الحاجة لإنشاء حساب منفصل:
                      </p>
                    </div>
                  }

                  <!-- Password Field -->
                  <div>
                    <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">
                      {{ accountExists() ? 'كلمة مرور حسابك الحالي' : 'كلمة المرور للحساب الجديد' }}
                    </label>
                    <input
                      type="password"
                      formControlName="password"
                      placeholder="••••••••"
                      class="w-full px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-white dark:bg-[#181B1E] text-sm focus:outline-none focus:ring-2 focus:ring-[#E9FF78]"
                    />
                    @if (accountForm.get('password')?.touched && accountForm.get('password')?.invalid) {
                      <p class="text-xs text-red-500 mt-1">كلمة المرور مطلوبة (6 أحرف على الأقل).</p>
                    }
                  </div>
                }
              </form>
            </section>
          }

          <!-- ========================================================================= -->
          <!-- STEP 6: STORE INFORMATION & DEFAULTS                                      -->
          <!-- ========================================================================= -->
          @if (currentStep() === 6) {
            <section aria-label="بيانات المتجر" class="space-y-4">
              <form [formGroup]="storeForm" class="space-y-4">
                
                <!-- Store Name -->
                <div>
                  <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">اسم المتجر / العلامة التجارية *</label>
                  <input
                    type="text"
                    formControlName="storeName"
                    placeholder="مثال: سوبرماركت البركة"
                    class="w-full px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-white dark:bg-[#181B1E] text-sm focus:outline-none focus:ring-2 focus:ring-[#E9FF78]"
                  />
                  @if (storeForm.get('storeName')?.touched && storeForm.get('storeName')?.invalid) {
                    <p class="text-xs text-red-500 mt-1">اسم المتجر مطلوب (بين 2 و 150 حرفاً).</p>
                  }
                </div>

                <!-- Currency & Timezone -->
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">العملة الأساسية</label>
                    <select
                      formControlName="currency"
                      class="w-full px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-white dark:bg-[#181B1E] text-sm focus:outline-none focus:ring-2 focus:ring-[#E9FF78]"
                    >
                      <option value="EGP">جنيه مصري (EGP)</option>
                      <option value="SAR">ريال سعودي (SAR)</option>
                      <option value="USD">دولار أمريكي (USD)</option>
                    </select>
                  </div>

                  <div>
                    <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">المنطقة الزمنية</label>
                    <select
                      formControlName="timezone"
                      class="w-full px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-white dark:bg-[#181B1E] text-sm focus:outline-none focus:ring-2 focus:ring-[#E9FF78]"
                    >
                      <option value="Africa/Cairo">توقيت مصر والقاهرة (Africa/Cairo)</option>
                      <option value="Asia/Riyadh">توقيت مكة المكرمة (Asia/Riyadh)</option>
                      <option value="UTC">التوقيت العالمي المنسق (UTC)</option>
                    </select>
                  </div>
                </div>

                <!-- Receipt Header / Footer Notes (Optional) -->
                <div>
                  <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">ترويسة إيصال البيع (اختياري)</label>
                  <input
                    type="text"
                    formControlName="receiptHeader"
                    placeholder="مثال: أهلاً بكم في متجرنا - نسعد بخدمتكم"
                    class="w-full px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-white dark:bg-[#181B1E] text-sm focus:outline-none focus:ring-2 focus:ring-[#E9FF78]"
                  />
                </div>
              </form>
            </section>
          }

          <!-- ========================================================================= -->
          <!-- STEP 7: SECURITY & REVIEW                                                 -->
          <!-- ========================================================================= -->
          @if (currentStep() === 7) {
            <section aria-label="الأمان والمراجعة" class="space-y-6">
              
              <!-- Mandatory 6-Digit Personal PIN -->
              <form [formGroup]="pinForm" class="p-5 rounded-2xl bg-[#F8FAF9] dark:bg-[#181B1E] border border-[#E2E8E3] dark:border-[#2D3339] space-y-4">
                <div class="flex items-center gap-2 mb-1">
                  <div class="w-7 h-7 rounded-lg bg-[#E9FF78] flex items-center justify-center text-[#111315]">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
                  </div>
                  <h3 class="text-sm sm:text-base font-black text-[#111315] dark:text-[#F3F5F3]">
                    تعيين رمز PIN الشخصي للكاشير (6 أرقام إلزامية)
                  </h3>
                </div>
                <p class="text-xs text-[#5A6860] dark:text-[#9BAAA0]">
                  رمز PIN مخصص لفتح قفل الشاشة السريع للكاشير في متجرك. يجب أن يتكون من 6 أرقام غير متسلسلة ولا متكررة.
                </p>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">رمز PIN الجديد</label>
                    <input
                      type="password"
                      inputmode="numeric"
                      maxlength="6"
                      formControlName="personalPin"
                      placeholder="••••••"
                      class="w-full px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-white dark:bg-[#1C1F23] text-sm focus:outline-none focus:ring-2 focus:ring-[#E9FF78] font-mono text-center tracking-widest text-lg"
                      dir="ltr"
                    />
                  </div>

                  <div>
                    <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">تأكيد رمز PIN</label>
                    <input
                      type="password"
                      inputmode="numeric"
                      maxlength="6"
                      formControlName="confirmPersonalPin"
                      placeholder="••••••"
                      class="w-full px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-white dark:bg-[#1C1F23] text-sm focus:outline-none focus:ring-2 focus:ring-[#E9FF78] font-mono text-center tracking-widest text-lg"
                      dir="ltr"
                    />
                  </div>
                </div>

                @if (pinValidationError()) {
                  <p class="text-xs text-red-500 font-bold">{{ pinValidationError() }}</p>
                }
              </form>

              <!-- Final Review Summary Card -->
              <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#E2E8E3] dark:border-[#2D3339] space-y-3">
                <h4 class="text-xs font-black text-[#5A6860] dark:text-[#9BAAA0] uppercase tracking-wider">
                  ملخص بيانات المتجر والحساب قبل الإنشاء:
                </h4>

                <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span class="text-[#5A6860] dark:text-[#9BAAA0]">اسم المتجر:</span>
                    <p class="font-bold text-[#111315] dark:text-[#F3F5F3]">{{ storeForm.get('storeName')?.value }}</p>
                  </div>
                  <div>
                    <span class="text-[#5A6860] dark:text-[#9BAAA0]">النشاط التجاري:</span>
                    <p class="font-bold text-[#111315] dark:text-[#F3F5F3]">{{ activeSubtype()?.nameAr || selectedIndustryCode() }}</p>
                  </div>
                  <div>
                    <span class="text-[#5A6860] dark:text-[#9BAAA0]">خطة الاشتراك:</span>
                    <p class="font-bold text-[#111315] dark:text-[#E9FF78]">{{ selectedPlan()?.nameAr }} (14 يوم مجاناً)</p>
                  </div>
                  <div>
                    <span class="text-[#5A6860] dark:text-[#9BAAA0]">المالك:</span>
                    <p class="font-bold text-[#111315] dark:text-[#F3F5F3]">{{ accountForm.get('fullName')?.value }}</p>
                  </div>
                  <div>
                    <span class="text-[#5A6860] dark:text-[#9BAAA0]">الهاتف الموثق:</span>
                    <p class="font-bold font-mono text-[#111315] dark:text-[#F3F5F3]" dir="ltr">{{ accountForm.get('phoneNumber')?.value }}</p>
                  </div>
                  <div>
                    <span class="text-[#5A6860] dark:text-[#9BAAA0]">العملة الأساسية:</span>
                    <p class="font-bold text-[#111315] dark:text-[#F3F5F3]">{{ storeForm.get('currency')?.value }}</p>
                  </div>
                </div>
              </div>
            </section>
          }
        </div>

        <!-- Wizard Navigation Footer (Back / Next / Confirm) -->
        <footer class="mt-8 pt-5 border-t border-[#E2E8E3] dark:border-[#2D3339] flex items-center justify-between">
          <!-- Back Button -->
          @if (currentStep() > 1) {
            <button
              type="button"
              (click)="prevStep()"
              [disabled]="isSubmitting()"
              class="px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold bg-[#E9EFEB] dark:bg-[#242A30] text-[#111315] dark:text-[#F3F5F3] hover:bg-[#D0DCD2] cursor-pointer transition-all disabled:opacity-50"
            >
              الرجوع للخلف
            </button>
          } @else {
            <div></div>
          }

          <!-- Next / Submit Button -->
          @if (currentStep() < 7) {
            <button
              type="button"
              (click)="nextStep()"
              [disabled]="!canProceed()"
              class="px-8 py-3 rounded-full text-xs sm:text-sm font-bold bg-[#E9FF78] text-[#111315] hover:bg-[#D7EE58] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-all shadow-sm"
            >
              متابعة الخطوة التالية
            </button>
          } @else {
            <button
              type="button"
              (click)="onConfirmAndRegister()"
              [disabled]="isSubmitting() || !isStep7Valid()"
              class="px-8 py-3 rounded-full text-xs sm:text-sm font-bold bg-[#E9FF78] text-[#111315] hover:bg-[#D7EE58] active:bg-[#C5DD42] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-all shadow-md flex items-center gap-2"
            >
              @if (isSubmitting()) {
                <svg class="animate-spin w-4 h-4 text-[#111315]" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                <span>جاري إنشاء المتجر وحفظ البيانات...</span>
              } @else {
                <span>تأكيد وإنشاء المتجر (14 يوم تجربة مجانية)</span>
              }
            </button>
          }
        </footer>
      </main>
    </div>
  `
})
export class OnboardingWizardComponent implements OnInit {
  private readonly onboardingService = inject(OnboardingService);
  private readonly authService = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  readonly stepTitles = [
    'اختيار الخدمة',
    'قطاع النشاط التجاري',
    'النشاط الفرعي والميزات',
    'خطة الاشتراك',
    'بيانات الحساب والتحقق',
    'بيانات المتجر والهوية',
    'الأمان والمراجعة النهائية'
  ];

  readonly stepBadges = [
    'الخدمة السحابية',
    'التصنيف التجاري',
    'التخصيص الفني',
    '14 يوم مجاناً',
    'توثيق المالك',
    'إعدادات نقطة البيع',
    'التأكيد والإطلاق'
  ];

  // State Signals
  readonly currentStep = signal<number>(1);
  readonly services = signal<ServiceCatalogDto[]>([]);
  readonly industries = signal<IndustryDto[]>([]);
  readonly plans = signal<OnboardingPlanDto[]>([]);

  readonly selectedServiceCode = signal<string>('POS');
  readonly selectedIndustryCode = signal<string>('RETAIL_FOOD');
  readonly selectedSubtypeCode = signal<string>('FOOD_SUPERMARKET');
  readonly selectedPlanCode = signal<string>('Professional');

  // OTP State
  readonly otpRequested = signal<boolean>(false);
  readonly isOtpSending = signal<boolean>(false);
  readonly isOtpVerifying = signal<boolean>(false);
  readonly otpCooldownSeconds = signal<number>(0);
  readonly isPhoneVerified = signal<boolean>(false);
  readonly verificationToken = signal<string>('');
  readonly accountExists = signal<boolean>(false);
  readonly existingUserName = signal<string | null>(null);

  readonly isSubmitting = signal<boolean>(false);
  readonly pinValidationError = signal<string | null>(null);

  // Forms
  readonly accountForm: FormGroup = this.fb.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    phoneNumber: ['', [Validators.required, Validators.pattern(/^(01[0125]\d{8}|\+?[1-9]\d{7,14})$/)]],
    otpCode: [''],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  readonly storeForm: FormGroup = this.fb.group({
    storeName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    currency: ['EGP', Validators.required],
    timezone: ['Africa/Cairo', Validators.required],
    receiptHeader: ['']
  });

  readonly pinForm: FormGroup = this.fb.group({
    personalPin: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
    confirmPersonalPin: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]]
  });

  // Computed state
  readonly currentSubtypes = computed(() => {
    const ind = this.industries().find(i => i.code === this.selectedIndustryCode());
    return ind ? ind.subtypes : [];
  });

  readonly activeSubtype = computed(() => {
    return this.currentSubtypes().find(s => s.code === this.selectedSubtypeCode())
      || (this.currentSubtypes().length > 0 ? this.currentSubtypes()[0] : null);
  });

  readonly selectedPlan = computed(() => {
    return this.plans().find(p => p.code === this.selectedPlanCode())
      || (this.plans().length > 0 ? this.plans()[0] : null);
  });

  ngOnInit(): void {
    this.loadCatalogData();
  }

  private loadCatalogData(): void {
    this.onboardingService.getServices().subscribe({
      next: (data) => this.services.set(data),
      error: () => this.toast.error('تعذر تحميل قائمة الخدمات.')
    });

    this.onboardingService.getIndustries().subscribe({
      next: (data) => {
        this.industries.set(data);
        if (data.length > 0) {
          const defaultInd = data[0];
          this.selectedIndustryCode.set(defaultInd.code);
          if (defaultInd.subtypes && defaultInd.subtypes.length > 0) {
            this.selectedSubtypeCode.set(defaultInd.subtypes[0].code);
          }
        }
      },
      error: () => this.toast.error('تعذر تحميل قطاعات النشاط التجاري.')
    });

    this.onboardingService.getPlans().subscribe({
      next: (data) => this.plans.set(data),
      error: () => this.toast.error('تعذر تحميل خطط الاشتراك.')
    });
  }

  selectService(code: string): void {
    this.selectedServiceCode.set(code);
  }

  selectIndustry(code: string): void {
    this.selectedIndustryCode.set(code);
    const ind = this.industries().find(i => i.code === code);
    if (ind && ind.subtypes.length > 0) {
      this.selectedSubtypeCode.set(ind.subtypes[0].code);
    }
  }

  selectSubtype(code: string): void {
    this.selectedSubtypeCode.set(code);
  }

  selectPlan(code: string): void {
    this.selectedPlanCode.set(code);
  }

  onRequestOtp(): void {
    const phone = this.accountForm.get('phoneNumber')?.value;
    if (!phone) return;

    this.isOtpSending.set(true);
    this.onboardingService.requestOtp(phone).subscribe({
      next: (res) => {
        this.isOtpSending.set(false);
        if (res.success) {
          this.otpRequested.set(true);
          this.toast.success(res.message);
          this.startOtpCooldown(res.cooldownSeconds || 60);
        } else {
          this.toast.error(res.message);
        }
      },
      error: (err) => {
        this.isOtpSending.set(false);
        this.toast.error(err.error?.message || 'تعذر إرسال رمز التحقق. يرجى المحاولة لاحقاً.');
      }
    });
  }

  private startOtpCooldown(seconds: number): void {
    this.otpCooldownSeconds.set(seconds);
    const interval = setInterval(() => {
      const current = this.otpCooldownSeconds();
      if (current <= 1) {
        clearInterval(interval);
        this.otpCooldownSeconds.set(0);
      } else {
        this.otpCooldownSeconds.set(current - 1);
      }
    }, 1000);
  }

  onVerifyOtp(): void {
    const phone = this.accountForm.get('phoneNumber')?.value;
    const code = this.accountForm.get('otpCode')?.value;
    if (!phone || !code) return;

    this.isOtpVerifying.set(true);
    this.onboardingService.verifyOtp(phone, code).subscribe({
      next: (res: OtpVerificationResult) => {
        this.isOtpVerifying.set(false);
        if (res.success && res.verificationToken) {
          this.isPhoneVerified.set(true);
          this.verificationToken.set(res.verificationToken);
          this.accountExists.set(res.accountExists);
          this.existingUserName.set(res.existingUserName || null);
          if (res.accountExists && res.existingUserName) {
            this.accountForm.patchValue({ fullName: res.existingUserName });
          }
          this.toast.success('تم توثيق رقم الهاتف بنجاح!');
        } else {
          this.toast.error(res.message || 'رمز التحقق غير صحيح.');
        }
      },
      error: (err) => {
        this.isOtpVerifying.set(false);
        this.toast.error(err.error?.message || 'رمز التحقق غير صحيح أو انتهت صلاحيته.');
      }
    });
  }

  canProceed(): boolean {
    switch (this.currentStep()) {
      case 1:
        return this.selectedServiceCode() === 'POS';
      case 2:
        return !!this.selectedIndustryCode();
      case 3:
        return !!this.selectedSubtypeCode();
      case 4:
        return !!this.selectedPlanCode();
      case 5:
        return (
          this.isPhoneVerified() &&
          this.accountForm.get('fullName')?.valid === true &&
          this.accountForm.get('password')?.valid === true
        );
      case 6:
        return this.storeForm.valid;
      case 7:
        return this.isStep7Valid();
      default:
        return true;
    }
  }

  isStep7Valid(): boolean {
    const pin = this.pinForm.get('personalPin')?.value;
    const confirm = this.pinForm.get('confirmPersonalPin')?.value;

    if (!pin || pin.length !== 6 || pin !== confirm) {
      return false;
    }

    const val = this.onboardingService.validatePinStrength(pin);
    if (!val.isValid) {
      this.pinValidationError.set(val.errorMessage || null);
      return false;
    }

    this.pinValidationError.set(null);
    return true;
  }

  nextStep(): void {
    if (this.canProceed() && this.currentStep() < 7) {
      this.currentStep.set(this.currentStep() + 1);
    }
  }

  prevStep(): void {
    if (this.currentStep() > 1) {
      this.currentStep.set(this.currentStep() - 1);
    }
  }

  formatCapabilityName(code: string): string {
    const map: Record<string, string> = {
      ExpiryTracking: 'تتبع تواريخ الصلاحية',
      WeightScale: 'الموازين الإلكترونية',
      BarcodeScanning: 'مسح الباركود السريع',
      BatchTracking: 'تتبع التشغيلات (Batches)',
      QuickCheckout: 'البيع السريع',
      ProductVariants: 'إدارة المقاسات والألوان',
      SizeColorMatrix: 'مصفوفة المقاس واللون',
      PrescriptionReference: 'الروشتات الطبية',
      WarrantyTracking: 'إدارة الضمان',
      SerialNumberTracking: 'تتبع السيريال والـ IMEI',
      DeliveryNotes: 'أذونات التوصيل',
      KitchenOrders: 'أوامر المطبخ (KDS)',
      TableManagement: 'إدارة الطاولات والصالة',
      DeliveryOrders: 'الطلبات الخارجية والتوصيل'
    };
    return map[code] || code;
  }

  onConfirmAndRegister(): void {
    if (!this.isStep7Valid()) return;

    this.isSubmitting.set(true);

    const payload: RegisterTenantRequest = {
      serviceCode: this.selectedServiceCode(),
      industryCode: this.selectedIndustryCode(),
      businessSubtypeCode: this.selectedSubtypeCode(),
      selectedCapabilities: this.activeSubtype()?.defaultCapabilities || [],
      planCode: this.selectedPlanCode(),
      fullName: this.accountForm.get('fullName')?.value,
      phoneNumber: this.accountForm.get('phoneNumber')?.value,
      verificationToken: this.verificationToken(),
      password: this.accountForm.get('password')?.value,
      storeName: this.storeForm.get('storeName')?.value,
      currency: this.storeForm.get('currency')?.value || 'EGP',
      timezone: this.storeForm.get('timezone')?.value || 'Africa/Cairo',
      receiptHeader: this.storeForm.get('receiptHeader')?.value || null,
      personalPin: this.pinForm.get('personalPin')?.value,
      confirmPersonalPin: this.pinForm.get('confirmPersonalPin')?.value
    };

    this.onboardingService.register(payload).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        this.toast.success('تم إنشاء متجرك بنجاح! جاري الدخول لنظام نقاط البيع...');

        // Map and save authenticated session directly into AuthService
        this.authService.saveSession({
          token: res.token,
          refreshToken: res.refreshToken,
          userId: res.userId,
          fullName: res.fullName,
          phoneNumber: res.phoneNumber,
          role: res.role,
          assignedSections: res.assignedSections,
          expiresAtUtc: res.expiresAtUtc,
          tenantId: res.tenantId,
          sessionId: res.sessionId,
          requiresPinEnrollment: false,
          availableStores: res.availableStores.map(s => ({
            tenantId: s.tenantId,
            storeName: s.storeName,
            role: s.role,
            status: s.status,
            isActive: s.isActive,
            isCurrent: s.tenantId === res.tenantId
          }))
        });

        // Navigate directly into POS sales workspace
        this.router.navigate(['/pos']);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        const msg = err.error?.message || err.error?.detail || 'حدث خطأ أثناء إنشاء المتجر. يرجى مراجعة البيانات.';
        this.toast.error(msg);
      }
    });
  }
}
