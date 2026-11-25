import { Component, inject, signal, computed, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { OnboardingService } from './services/onboarding.service';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { ToastService } from '../../core/services/toast.service';
import { BrandLogoComponent } from '../../shared/components/brand-logo/brand-logo.component';
import {
  ServiceCatalogDto,
  IndustryDto,
  BusinessSubtypeDto,
  OnboardingPlanDto,
  RegisterTenantRequest
} from './models/onboarding.models';

@Component({
  selector: 'app-onboarding-wizard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, BrandLogoComponent],
  template: `
    <div class="min-h-[100dvh] w-full bg-[#AAB8AF] dark:bg-[#0F1113] text-[#111315] dark:text-[#F3F5F3] flex flex-col items-center select-none relative overflow-x-hidden p-3 sm:p-5 md:p-6 lg:p-8" dir="rtl">
      
      <!-- Adaptive Center Shell: Centered vertically via my-auto when content fits; expands naturally & scrolls when content overflows -->
      <div class="w-full max-w-4xl my-auto flex flex-col gap-2.5 sm:gap-3.5">

        <!-- Top Navigation & Brand Bar: Spacious, responsive flex layout with separated actions -->
        <div class="flex items-center justify-between w-full px-1 sm:px-2">
          <!-- Right: Official MONO Brand Identity Header -->
          <header role="banner" class="flex items-center gap-2 sm:gap-3">
            <app-brand-logo size="lg" />
          </header>

          <!-- Left: Action Cluster (Login Link + Global Theme Toggle) -->
          <div class="flex items-center gap-2 sm:gap-3">
            <a
              routerLink="/login"
              class="text-xs sm:text-sm font-bold text-[#17191C] dark:text-[#E9FF78] hover:underline flex items-center gap-1 sm:gap-1.5 cursor-pointer py-1.5 px-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-all"
            >
              <span>تسجيل الدخول</span>
              <span class="hidden sm:inline"> للمتاجر القائمة</span>
              <svg class="w-3.5 h-3.5 sm:w-4 sm:h-4 rtl:rotate-180 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/>
              </svg>
            </a>

            <!-- Global Theme Toggle: Cleanly separated from branding, outside header and main, scrolls with page -->
            <button
              type="button"
              (click)="onToggleTheme()"
              class="min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] flex items-center justify-center p-2 rounded-full bg-white dark:bg-[#242A30] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#E9FF78] hover:bg-[#E9EFEB] dark:hover:bg-[#2C3036] transition-all cursor-pointer shadow-xs focus:outline-none focus:ring-2 focus:ring-[#E9FF78]"
              [attr.title]="theme.isDarkMode() ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'"
              [attr.aria-label]="theme.isDarkMode() ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'"
              data-testid="global-theme-toggle"
            >
              @if (theme.isDarkMode()) {
                <svg class="w-4 h-4 sm:w-5 sm:h-5 text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
              } @else {
                <svg class="w-4 h-4 sm:w-5 sm:h-5 text-[#111315]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                </svg>
              }
            </button>
          </div>
        </div>

        <!-- Main Floating Wizard Card -->
        <main class="w-full bg-white dark:bg-[#1C1F23] rounded-[20px] sm:rounded-[28px] border border-[#D0DCD2] dark:border-[#2D3339] shadow-xl p-3.5 sm:p-6 lg:p-7 relative">
        
        <!-- Wizard Stepper Indicator (7 Steps) -->
        <div class="mb-3 sm:mb-4 pb-3 border-b border-[#D0DCD2] dark:border-[#2D3339]">
          <div class="flex items-center justify-between mb-2">
            <div>
              <span class="text-[11px] sm:text-xs font-bold text-[#5A6860] dark:text-[#9BAAA0]">
                الخطوة {{ currentStep() }} من 7
              </span>
              <h1 class="text-base sm:text-xl font-bold text-[#111315] dark:text-[#F3F5F3]">
                {{ stepTitles[currentStep() - 1] }}
              </h1>
            </div>
            <span class="px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-bold bg-[#E9EFEB] dark:bg-[#242A30] text-[#111315] dark:text-[#E9FF78] border border-[#D0DCD2] dark:border-[#3E454E]">
              {{ stepBadges[currentStep() - 1] }}
            </span>
          </div>

          <!-- Progress Bar Segments -->
          <div class="grid grid-cols-7 gap-1.5 sm:gap-2">
            @for (step of [1, 2, 3, 4, 5, 6, 7]; track step) {
              <div
                class="h-1.5 sm:h-2 rounded-full transition-all duration-300"
                [ngClass]="{
                  'bg-[#17191C] dark:bg-[#E9FF78]': step <= currentStep(),
                  'bg-[#D0DCD2] dark:bg-[#2D3339]': step > currentStep()
                }"
              ></div>
            }
          </div>
        </div>

        <!-- Dynamic Step Content -->
        <div>
          <!-- ========================================================================= -->
          <!-- STEP 1: SERVICE SELECTION                                                 -->
          <!-- ========================================================================= -->
          @if (currentStep() === 1) {
            <section aria-label="اختيار الخدمة" class="space-y-2.5 sm:space-y-3">
              <p class="text-xs sm:text-sm text-[#5A6860] dark:text-[#9BAAA0]">
                اختر الخدمة السحابية الأساسية التي ترغب في تشغيلها لمتجرك على منصة MONO:
              </p>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                @for (service of services(); track service.code) {
                  <div
                    (click)="service.isAvailable ? selectService(service.code) : null"
                    class="p-3.5 sm:p-4 rounded-2xl border transition-all duration-200 relative flex flex-col justify-between"
                    [ngClass]="{
                      'border-2 border-[#17191C] dark:border-[#E9FF78] bg-[#E9EFEB]/80 dark:bg-[#242A30] cursor-pointer shadow-sm': selectedServiceCode() === service.code,
                      'border-[#D0DCD2] dark:border-[#2D3339] bg-white dark:bg-[#1C1F23] hover:bg-[#F8FAF9] dark:hover:bg-[#22272C] hover:border-[#B8C8BC] dark:hover:border-[#3D454D] cursor-pointer': selectedServiceCode() !== service.code && service.isAvailable,
                      'border-[#D0DCD2]/50 dark:border-[#2D3339]/50 bg-[#F8FAF9] dark:bg-[#181B1E] opacity-50 cursor-not-allowed': !service.isAvailable
                    }"
                  >
                    <div>
                      <div class="flex items-center justify-between mb-2.5">
                        <div class="w-9 h-9 rounded-xl bg-[#E9EFEB] dark:bg-[#242A30] border border-[#D0DCD2] dark:border-[#2D3339] flex items-center justify-center text-[#111315] dark:text-[#E9FF78]">
                          <svg class="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>
                        </div>
                        <span
                          class="px-2 py-0.5 rounded-full text-[11px] font-bold"
                          [ngClass]="{
                            'bg-[#E9FF78] text-[#111315]': service.isAvailable,
                            'bg-[#E9EFEB] dark:bg-[#2D3339] text-[#5A6860] dark:text-[#9BAAA0]': !service.isAvailable
                          }"
                        >
                          {{ service.isAvailable ? 'متاح الآن' : 'قريباً' }}
                        </span>
                      </div>
                      <h3 class="text-sm sm:text-base font-bold text-[#111315] dark:text-[#F3F5F3]">{{ service.nameAr }}</h3>
                      <p class="text-xs text-[#5A6860] dark:text-[#9BAAA0] mt-1 line-clamp-2">{{ service.descriptionAr }}</p>
                    </div>

                    @if (selectedServiceCode() === service.code) {
                      <div class="mt-3 flex items-center gap-1.5 text-xs font-bold text-[#111315] dark:text-[#E9FF78]">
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
            <section aria-label="قطاع النشاط التجاري" class="space-y-2.5 sm:space-y-3">
              <p class="text-xs sm:text-sm text-[#5A6860] dark:text-[#9BAAA0]">
                اختر قطاع النشاط التجاري لتخصيص إعدادات نقطة البيع والمخزون وفقاً لطبيعة تجارتك:
              </p>

              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                @for (industry of industries(); track industry.code) {
                  <div
                    (click)="selectIndustry(industry.code)"
                    class="p-3 sm:p-3.5 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col justify-between"
                    [ngClass]="{
                      'border-2 border-[#17191C] dark:border-[#E9FF78] bg-[#E9EFEB]/80 dark:bg-[#242A30] shadow-sm': selectedIndustryCode() === industry.code,
                      'border-[#D0DCD2] dark:border-[#2D3339] bg-white dark:bg-[#1C1F23] hover:bg-[#F8FAF9] dark:hover:bg-[#22272C] hover:border-[#B8C8BC] dark:hover:border-[#3D454D]': selectedIndustryCode() !== industry.code
                    }"
                  >
                    <div>
                      <div class="w-8 h-8 rounded-xl bg-[#E9EFEB] dark:bg-[#242A30] border border-[#D0DCD2] dark:border-[#2D3339] flex items-center justify-center text-[#111315] dark:text-[#E9FF78] mb-2">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"/></svg>
                      </div>
                      <h3 class="text-xs sm:text-sm font-bold text-[#111315] dark:text-[#F3F5F3]">{{ industry.nameAr }}</h3>
                      <p class="text-[11px] text-[#5A6860] dark:text-[#9BAAA0] mt-0.5 line-clamp-2">{{ industry.descriptionAr }}</p>
                    </div>

                    <div class="mt-2.5 pt-2 border-t border-[#D0DCD2]/60 dark:border-[#2D3339]/60 flex items-center justify-between text-[11px] text-[#5A6860] dark:text-[#9BAAA0]">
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
            <section aria-label="النشاط الفرعي والميزات" class="space-y-3 sm:space-y-4">
              <p class="text-xs sm:text-sm text-[#5A6860] dark:text-[#9BAAA0]">
                حدد التخصص الدقيق لمتجرك لاستعراض القدرات التشغيلية والميزات المفعلة افتراضياً:
              </p>

              <!-- Subtypes List -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                @for (sub of currentSubtypes(); track sub.code) {
                  <div
                    (click)="selectSubtype(sub.code)"
                    class="p-3.5 rounded-2xl border transition-all duration-200 cursor-pointer"
                    [ngClass]="{
                      'border-2 border-[#17191C] dark:border-[#E9FF78] bg-[#E9EFEB]/80 dark:bg-[#242A30] shadow-sm': selectedSubtypeCode() === sub.code,
                      'border-[#D0DCD2] dark:border-[#2D3339] bg-white dark:bg-[#1C1F23] hover:bg-[#F8FAF9] dark:hover:bg-[#22272C] hover:border-[#B8C8BC] dark:hover:border-[#3D454D]': selectedSubtypeCode() !== sub.code
                    }"
                  >
                    <div class="flex items-center justify-between">
                      <h4 class="text-xs sm:text-sm font-bold text-[#111315] dark:text-[#F3F5F3]">{{ sub.nameAr }}</h4>
                      @if (selectedSubtypeCode() === sub.code) {
                        <div class="w-5 h-5 rounded-full bg-[#17191C] dark:bg-[#E9FF78] flex items-center justify-center text-white dark:text-[#111315]">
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
                <div class="p-3.5 sm:p-4 rounded-2xl bg-[#F8FAF9] dark:bg-[#181B1E] border border-[#D0DCD2] dark:border-[#2D3339]">
                  <h4 class="text-xs sm:text-sm font-bold text-[#111315] dark:text-[#F3F5F3] mb-2 flex items-center gap-2">
                    <svg class="w-4 h-4 text-[#111315] dark:text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
                    <span>الميزات والقدرات المفعلة لنشاط ({{ sub.nameAr }}):</span>
                  </h4>

                  <div class="flex flex-wrap gap-1.5 sm:gap-2">
                    @for (cap of sub.defaultCapabilities; track cap) {
                      <span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#E9EFEB] dark:bg-[#242A30] text-[#111315] dark:text-[#F3F5F3] border border-[#D0DCD2] dark:border-[#3E454E]">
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
            <section aria-label="خطة الاشتراك" class="space-y-3 sm:space-y-4">
              <!-- Free Trial Guarantee Banner -->
              <div class="p-3 sm:p-3.5 rounded-2xl bg-[#E9EFEB] dark:bg-[#242A30] border border-[#D0DCD2] dark:border-[#2D3339] flex items-center gap-3">
                <div class="w-8 h-8 rounded-full bg-[#17191C] dark:bg-[#E9FF78] flex items-center justify-center shrink-0 text-white dark:text-[#111315]">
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
              <div class="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
                @for (plan of plans(); track plan.code) {
                  <div
                    (click)="selectPlan(plan.code)"
                    class="p-4 sm:p-5 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col justify-between relative"
                    [ngClass]="{
                      'border-2 border-[#17191C] dark:border-[#E9FF78] bg-[#E9EFEB]/80 dark:bg-[#242A30] shadow-sm': selectedPlanCode() === plan.code,
                      'border-[#D0DCD2] dark:border-[#2D3339] bg-white dark:bg-[#1C1F23] hover:bg-[#F8FAF9] dark:hover:bg-[#22272C] hover:border-[#B8C8BC] dark:hover:border-[#3D454D]': selectedPlanCode() !== plan.code
                    }"
                  >
                    @if (plan.isRecommended) {
                      <div class="absolute -top-3 left-1/2 -translate-x-1/2">
                        <span class="px-3 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#E9FF78] text-[#111315] border border-[#111315]/10 shadow-xs">
                          الخيار الموصى به
                        </span>
                      </div>
                    }

                    <div>
                      <h3 class="text-base sm:text-lg font-black text-[#111315] dark:text-[#F3F5F3]">{{ plan.nameAr }}</h3>
                      
                      <!-- Quotas -->
                      <ul class="my-3 space-y-1.5 text-xs text-[#5A6860] dark:text-[#9BAAA0]">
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

                    <div class="pt-2.5 border-t border-[#D0DCD2]/60 dark:border-[#2D3339]/60 flex items-center justify-between text-xs">
                      <span class="font-bold text-[#111315] dark:text-[#E9FF78]">14 يوم مجاناً</span>
                      @if (selectedPlanCode() === plan.code) {
                        <span class="px-2 py-0.5 rounded-full bg-[#17191C] dark:bg-[#E9FF78] text-white dark:text-[#111315] font-bold text-[10px]">محدد</span>
                      }
                    </div>
                  </div>
                }
              </div>
            </section>
          }

          <!-- ========================================================================= -->
          <!-- STEP 5: ACCOUNT INFO                                                      -->
          <!-- ========================================================================= -->
          @if (currentStep() === 5) {
            <section aria-label="بيانات الحساب" class="space-y-4">
              @if (phoneAlreadyRegistered()) {
                <div class="p-3.5 rounded-2xl bg-[#FFFBEB] dark:bg-[#2C2416] border border-[#FCD34D] dark:border-[#684E1A] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div class="flex items-center gap-2 text-[#92400E] dark:text-[#FCD34D] font-bold">
                    <svg class="w-5 h-5 text-[#F59E0B] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
                    <span>رقم الهاتف مسجل بالفعل. يرجى تسجيل الدخول إلى حسابك.</span>
                  </div>
                  <a routerLink="/login" class="px-4 py-2 rounded-full bg-[#17191C] dark:bg-[#E9FF78] text-[#FFFFFF] dark:text-[#111315] font-bold text-xs text-center hover:opacity-90 transition-opacity whitespace-nowrap">
                    تسجيل الدخول الآن
                  </a>
                </div>
              }

              <form [formGroup]="accountForm" class="space-y-3.5">
                <!-- Full Name -->
                <div>
                  <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">الاسم بالكامل *</label>
                  <input
                    type="text"
                    formControlName="fullName"
                    autocomplete="name"
                    placeholder="مثال: أحمد محمد علي"
                    class="w-full px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-[#F3F5F3] dark:bg-[#121417] text-sm focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] focus:ring-2 focus:ring-[#E9FF78]/30 text-[#111315] dark:text-[#F3F5F3]"
                  />
                  @if (accountForm.get('fullName')?.touched && accountForm.get('fullName')?.invalid) {
                    <p class="text-xs text-red-500 mt-1">الاسم مطلوب (بين 2 و 100 حرف).</p>
                  }
                </div>

                <!-- Phone Number -->
                <div>
                  <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">رقم الهاتف المحمول *</label>
                  <input
                    type="tel"
                    formControlName="phoneNumber"
                    autocomplete="tel"
                    placeholder="01012345678"
                    (input)="phoneAlreadyRegistered.set(false)"
                    class="w-full px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-[#F3F5F3] dark:bg-[#121417] text-sm focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] focus:ring-2 focus:ring-[#E9FF78]/30 text-[#111315] dark:text-[#F3F5F3] font-mono text-left"
                    dir="ltr"
                  />
                  @if (accountForm.get('phoneNumber')?.touched && accountForm.get('phoneNumber')?.invalid) {
                    <p class="text-xs text-red-500 mt-1">يرجى إدخال رقم هاتف محمول مصري صحيح (11 رقماً يبدأ بـ 01).</p>
                  }
                </div>

                <!-- Password Field -->
                <div>
                  <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">كلمة المرور للحساب *</label>
                  <input
                    type="password"
                    formControlName="password"
                    autocomplete="new-password"
                    placeholder="••••••••"
                    class="w-full px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-[#F3F5F3] dark:bg-[#121417] text-sm focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] focus:ring-2 focus:ring-[#E9FF78]/30 text-[#111315] dark:text-[#F3F5F3]"
                  />
                  @if (accountForm.get('password')?.touched && accountForm.get('password')?.invalid) {
                    <p class="text-xs text-red-500 mt-1">كلمة المرور مطلوبة (6 أحرف على الأقل).</p>
                  }
                </div>
              </form>
            </section>
          }

          <!-- ========================================================================= -->
          <!-- STEP 6: STORE INFORMATION & DEFAULTS                                      -->
          <!-- ========================================================================= -->
          @if (currentStep() === 6) {
            <section aria-label="بيانات المتجر" class="space-y-4">
              <form [formGroup]="storeForm" class="space-y-3.5">
                
                <!-- Store Name -->
                <div>
                  <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">اسم المتجر / العلامة التجارية *</label>
                  <input
                    type="text"
                    formControlName="storeName"
                    autocomplete="organization"
                    placeholder="مثال: سوبرماركت البركة"
                    class="w-full px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-[#F3F5F3] dark:bg-[#121417] text-sm focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] focus:ring-2 focus:ring-[#E9FF78]/30 text-[#111315] dark:text-[#F3F5F3]"
                  />
                  @if (storeForm.get('storeName')?.touched && storeForm.get('storeName')?.invalid) {
                    <p class="text-xs text-red-500 mt-1">اسم المتجر مطلوب (بين 2 و 150 حرفاً).</p>
                  }
                </div>

                <!-- Currency & Timezone -->
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">العملة الأساسية</label>
                    <select
                      formControlName="currency"
                      class="w-full px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-[#F3F5F3] dark:bg-[#121417] text-sm focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] focus:ring-2 focus:ring-[#E9FF78]/30 text-[#111315] dark:text-[#F3F5F3]"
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
                      class="w-full px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-[#F3F5F3] dark:bg-[#121417] text-sm focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] focus:ring-2 focus:ring-[#E9FF78]/30 text-[#111315] dark:text-[#F3F5F3]"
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
                    class="w-full px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-[#F3F5F3] dark:bg-[#121417] text-sm focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] focus:ring-2 focus:ring-[#E9FF78]/30 text-[#111315] dark:text-[#F3F5F3]"
                  />
                </div>
              </form>
            </section>
          }

          <!-- ========================================================================= -->
          <!-- STEP 7: SECURITY & REVIEW                                                 -->
          <!-- ========================================================================= -->
          @if (currentStep() === 7) {
            <section aria-label="الأمان والمراجعة" class="space-y-4">
              
              <!-- Mandatory 6-Digit Personal PIN -->
              <form [formGroup]="pinForm" class="p-4 sm:p-5 rounded-2xl bg-[#F8FAF9] dark:bg-[#181B1E] border border-[#D0DCD2] dark:border-[#2D3339] space-y-3.5">
                <div class="flex items-center gap-2 mb-1">
                  <div class="w-7 h-7 rounded-lg bg-[#E9FF78] flex items-center justify-center text-[#111315]">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
                  </div>
                  <h3 class="text-xs sm:text-sm font-bold text-[#111315] dark:text-[#F3F5F3]">
                    تعيين رمز PIN الشخصي للكاشير (4 إلى 6 أرقام)
                  </h3>
                </div>
                <p class="text-[11px] sm:text-xs text-[#5A6860] dark:text-[#9BAAA0]">
                  رمز PIN مخصص لفتح قفل الشاشة السريع للكاشير في متجرك. يجب أن يتكون من 4 إلى 6 أرقام.
                </p>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">رمز PIN الجديد</label>
                    <input
                      type="password"
                      inputmode="numeric"
                      maxlength="6"
                      formControlName="personalPin"
                      autocomplete="new-password"
                      placeholder="••••••"
                      (input)="updatePinValidationError()"
                      class="w-full px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-[#F3F5F3] dark:bg-[#121417] text-sm focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] focus:ring-2 focus:ring-[#E9FF78]/30 text-[#111315] dark:text-[#F3F5F3] font-mono text-center tracking-widest text-lg"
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
                      autocomplete="new-password"
                      placeholder="••••••"
                      (input)="updatePinValidationError()"
                      class="w-full px-4 py-2.5 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-[#F3F5F3] dark:bg-[#121417] text-sm focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] focus:ring-2 focus:ring-[#E9FF78]/30 text-[#111315] dark:text-[#F3F5F3] font-mono text-center tracking-widest text-lg"
                      dir="ltr"
                    />
                  </div>
                </div>

                @if (pinValidationError()) {
                  <p class="text-xs text-red-500 font-bold" data-testid="pin-validation-error">{{ pinValidationError() }}</p>
                }
              </form>

              <!-- Final Review Summary Card -->
              <div class="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] space-y-2.5">
                <h4 class="text-xs font-bold text-[#5A6860] dark:text-[#9BAAA0] uppercase tracking-wider">
                  ملخص بيانات المتجر والحساب قبل الإنشاء:
                </h4>

                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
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
                    <span class="text-[#5A6860] dark:text-[#9BAAA0]">رقم الهاتف:</span>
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
        <footer class="mt-4 sm:mt-5 pt-3 sm:pt-4 border-t border-[#D0DCD2] dark:border-[#2D3339] flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <!-- Back Button -->
          @if (currentStep() > 1) {
            <button
              type="button"
              (click)="prevStep()"
              [disabled]="isSubmitting()"
              class="px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold bg-[#E9EFEB] dark:bg-[#242A30] text-[#111315] dark:text-[#F3F5F3] hover:bg-[#DFE7E1] dark:hover:bg-[#2C3036] border border-[#D0DCD2] dark:border-[#3E454E] cursor-pointer transition-all disabled:opacity-50"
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
              class="px-5 sm:px-7 py-2.5 rounded-full text-xs sm:text-sm font-bold bg-[#E9FF78] text-[#111315] hover:bg-[#D7EE58] active:bg-[#C5DD42] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-all shadow-sm"
            >
              متابعة الخطوة التالية
            </button>
          } @else {
            <button
              type="button"
              (click)="onConfirmAndRegister()"
              [disabled]="isSubmitting() || !isStep7Valid()"
              class="min-h-[44px] min-w-[220px] px-6 sm:px-8 py-2.5 rounded-full text-xs sm:text-sm font-bold bg-[#E9FF78] text-[#111315] hover:bg-[#D7EE58] active:bg-[#C5DD42] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-all shadow-md inline-flex items-center justify-center gap-2 whitespace-nowrap select-none shrink-0"
              data-testid="confirm-register-button"
            >
              @if (isSubmitting()) {
                <svg class="animate-spin w-4 h-4 text-[#111315] shrink-0" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                <span>جاري إنشاء المتجر وحفظ البيانات...</span>
              } @else {
                <span>تأكيد وإنشاء المتجر (14 يوم تجربة مجانية)</span>
              }
            </button>
          }
        </footer>
      </main>
      </div>
    </div>
  `
})
export class OnboardingWizardComponent implements OnInit, OnDestroy {
  private readonly onboardingService = inject(OnboardingService);
  private readonly authService = inject(AuthService);
  readonly theme = inject(ThemeService);
  private readonly toast = inject(ToastService);
  readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  readonly cdr = inject(ChangeDetectorRef);

  readonly stepTitles = [
    'اختيار الخدمة',
    'قطاع النشاط التجاري',
    'النشاط الفرعي والميزات',
    'خطة الاشتراك',
    'بيانات الحساب',
    'بيانات المتجر والهوية',
    'الأمان والمراجعة النهائية'
  ];

  readonly stepBadges = [
    'الخدمة السحابية',
    'التصنيف التجاري',
    'التخصيص الفني',
    '14 يوم مجاناً',
    'بيانات المالك',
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

  readonly phoneAlreadyRegistered = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly pinValidationError = signal<string | null>(null);

  // Forms
  readonly accountForm: FormGroup = this.fb.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    phoneNumber: ['', [Validators.required, Validators.pattern(/^(01[0125]\d{8}|\+?[1-9]\d{7,14})$/)]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  readonly storeForm: FormGroup = this.fb.group({
    storeName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    currency: ['EGP', Validators.required],
    timezone: ['Africa/Cairo', Validators.required],
    receiptHeader: ['']
  });

  readonly pinForm: FormGroup = this.fb.group({
    personalPin: ['', [Validators.required, Validators.pattern(/^\d{4,6}$/)]],
    confirmPersonalPin: ['', [Validators.required, Validators.pattern(/^\d{4,6}$/)]]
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
    // Reset credentials on fresh entry to avoid stale autofilled or abandoned data
    this.accountForm.reset({
      fullName: '',
      phoneNumber: '',
      password: ''
    });
    this.pinForm.reset({
      personalPin: '',
      confirmPersonalPin: ''
    });

    this.loadCatalogData();

    this.accountForm.get('phoneNumber')?.valueChanges.subscribe(() => {
      if (this.phoneAlreadyRegistered()) {
        this.phoneAlreadyRegistered.set(false);
      }
    });

    this.pinForm.valueChanges.subscribe(() => {
      this.updatePinValidationError();
      this.cdr.markForCheck();
    });

    this.accountForm.valueChanges.subscribe(() => {
      this.updatePinValidationError();
      this.cdr.markForCheck();
    });

    this.storeForm.valueChanges.subscribe(() => {
      this.updatePinValidationError();
      this.cdr.markForCheck();
    });
  }

  ngOnDestroy(): void {
    // Clear sensitive credentials from memory upon exiting / abandoning registration
    this.accountForm.reset({
      fullName: '',
      phoneNumber: '',
      password: ''
    });
    this.pinForm.reset({
      personalPin: '',
      confirmPersonalPin: ''
    });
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
        return this.accountForm.valid && !this.phoneAlreadyRegistered();
      case 6:
        return this.storeForm.valid;
      case 7:
        return this.isStep7Valid();
      default:
        return true;
    }
  }

  onToggleTheme(): void {
    this.theme.toggleTheme();
    this.cdr.markForCheck();
  }

  updatePinValidationError(): void {
    const pin = (this.pinForm.get('personalPin')?.value ?? '').trim();
    const confirm = (this.pinForm.get('confirmPersonalPin')?.value ?? '').trim();

    const isPinValidLength = /^\d{4,6}$/.test(pin);
    const isConfirmValidLength = /^\d{4,6}$/.test(confirm);

    // Provide immediate, clear mismatch validation feedback
    if (confirm.length > 0) {
      if (isPinValidLength && isConfirmValidLength && pin !== confirm) {
        this.pinValidationError.set('تأكيد رمز PIN غير متطابق مع رمز PIN المدخل.');
      } else if (confirm.length > pin.length || (pin.length > 0 && !pin.startsWith(confirm))) {
        this.pinValidationError.set('تأكيد رمز PIN غير متطابق مع رمز PIN المدخل.');
      } else {
        this.pinValidationError.set(null);
      }
    } else {
      this.pinValidationError.set(null);
    }

    if (isPinValidLength && isConfirmValidLength && pin === confirm) {
      const val = this.onboardingService.validatePinStrength(pin);
      if (!val.isValid) {
        this.pinValidationError.set(val.errorMessage || 'رمز PIN غير صالح.');
      }
    }

    this.cdr.markForCheck();
  }

  isStep7Valid(): boolean {
    const isAccountValid = this.accountForm.valid && !this.phoneAlreadyRegistered();
    const isStoreValid = this.storeForm.valid;

    const pin = (this.pinForm.get('personalPin')?.value ?? '').trim();
    const confirm = (this.pinForm.get('confirmPersonalPin')?.value ?? '').trim();

    return isAccountValid &&
      isStoreValid &&
      /^\d{4,6}$/.test(pin) &&
      /^\d{4,6}$/.test(confirm) &&
      pin === confirm &&
      this.onboardingService.validatePinStrength(pin).isValid;
  }

  nextStep(): void {
    if (this.canProceed() && this.currentStep() < 7) {
      this.currentStep.set(this.currentStep() + 1);
      this.scrollToTop();
    }
  }

  prevStep(): void {
    if (this.currentStep() > 1) {
      this.currentStep.set(this.currentStep() - 1);
      this.scrollToTop();
    }
  }

  private scrollToTop(): void {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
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

        // Clear sensitive registration credentials
        this.accountForm.reset({ fullName: '', phoneNumber: '', password: '' });
        this.pinForm.reset({ personalPin: '', confirmPersonalPin: '' });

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
          currency: res.currency || payload.currency,
          timezone: res.timezone || payload.timezone,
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
        const errorCode = err.error?.errorCode || err.error?.extensions?.code || '';
        const msg = err.error?.message || err.error?.detail || '';
        const isDuplicateIndustry =
          errorCode === 'DUPLICATE_INDUSTRY_FOR_PHONE' ||
          msg.includes('من نفس النشاط');
        const isInvalidExistingPass =
          errorCode === 'INVALID_EXISTING_ACCOUNT_PASSWORD';
        const isDuplicatePhone =
          errorCode === 'PHONE_ALREADY_REGISTERED' ||
          msg.includes('مسجل بالفعل') ||
          msg.includes('already registered');

        if (isDuplicateIndustry) {
          this.currentStep.set(2);
          this.toast.error(msg || 'رقم الهاتف مربوط بالفعل بمتجر من نفس النشاط التجاري.');
        } else if (isInvalidExistingPass) {
          this.currentStep.set(5);
          this.toast.error(msg || 'رقم الهاتف مسجل بالفعل. يرجى إدخال كلمة المرور الصحيحة لحسابك.');
        } else if (isDuplicatePhone) {
          this.phoneAlreadyRegistered.set(true);
          this.currentStep.set(5);
          this.toast.error('رقم الهاتف مسجل بالفعل. يرجى تسجيل الدخول إلى حسابك.');
        } else {
          this.toast.error(msg || 'حدث خطأ أثناء إنشاء المتجر. يرجى مراجعة البيانات.');
        }
      }
    });
  }
}
