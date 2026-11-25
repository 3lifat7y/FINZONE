import {
  Component,
  inject,
  OnInit,
  signal,
  computed
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SettingsService } from '../../core/services/settings.service';
import { InactivityLockService } from '../../core/services/inactivity-lock.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { UserProfileDto } from '../../core/models/settings.models';
import { PrintManagerService } from '../../core/services/print-manager.service';
import { PosService } from '../../core/services/pos.service';
import { StoreIndustryProfileDto } from '../../core/models/industry-profile.models';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Settings Overview Screen Component
 * Central navigation hub for system security, operational parameters, and native printer management.
 * Displays active system operator status (Admin), navigates to Shared System PIN mutation,
 * manages inactivity auto-lock duration, and provides standard browser/Windows printing tools.
 * Reference: Implementation-Plans/Frontend/16-SETTINGS/SCREENS/SETTINGS-OVERVIEW-SCREEN.md
 */
@Component({
  selector: 'app-settings-overview',
  standalone: true,
  imports: [CommonModule, RouterLink, StoreCurrencyPipe],
  template: `
    <div class="p-4 md:p-8 max-w-5xl mx-auto space-y-6" dir="rtl">
      <!-- Screen Header -->
      <div class="border-b border-[#453157] pb-4">
        <h1 class="text-xl md:text-2xl font-bold text-[#F4EFF8] flex items-center gap-2.5">
          <svg class="w-6 h-6 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
          <span>إعدادات النظام والأمان</span>
        </h1>
        <p class="text-xs md:text-sm text-[#B9AFC2] mt-1">
          إدارة إعدادات الأمان، الطابعات والطباعة الصامتة، وضبط مدة القفل التلقائي
        </p>
      </div>

      <!-- System Operator Status Card -->
      <div class="p-5 md:p-6 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl space-y-4 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#453157]/60 pb-3">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-[#F2BE45] text-[#1C1426] flex items-center justify-center font-bold text-lg shadow-md">
              <svg class="w-5 h-5 text-[#1C1426]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
            </div>
            <div>
              <span class="text-[#B9AFC2] text-[11px]">جلسة العمل الحالية:</span>
              <div class="flex items-center gap-2 mt-0.5">
                <p class="text-base font-bold text-[#F4EFF8]">
                  {{ currentUser()?.fullName || currentUser()?.username || 'مشغل النظام (System Operator)' }}
                </p>
                <a
                  routerLink="/settings/profile"
                  class="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#F2BE45]/15 text-[#F2BE45] hover:bg-[#F2BE45]/25 border border-[#F2BE45]/30 text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  title="تعديل الاسم والبيانات الشخصية"
                >
                  <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg>
                  <span>تعديل الاسم والبيانات</span>
                </a>
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <span class="px-3 py-1 rounded-full bg-[#14532D] text-[#4ADE80] font-bold border border-[#22C55E]/40 flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse"></span>
              <span>متصل بالخادم (Online)</span>
            </span>
            <span class="px-3 py-1 rounded-full bg-[#78350F] text-[#FCD34D] font-bold border border-[#F59E0B]/40">
              صلاحية موحدة: {{ currentUser()?.role || 'Admin' }}
            </span>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[#B9AFC2]">
          <div class="space-y-1">
            <span class="font-medium text-[#F4EFF8]">طريقة الدخول المعتمدة:</span>
            <p class="text-[11px] leading-relaxed">
              رقم الهاتف المحمول وكلمة المرور الشخصية للمشغل الحالي.
            </p>
          </div>
          <div class="space-y-1">
            <span class="font-medium text-[#F4EFF8]">نطاق الصلاحيات:</span>
            <p class="text-[11px] leading-relaxed">
              مشرف عام (Admin Role) - صلاحيات تشغيلية كاملة لنقاط البيع، المخزون، المشتريات، وسجل العملاء.
            </p>
          </div>
        </div>
      </div>

      <!-- Settings Cards Grid -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
        <!-- Card 1: Super Admin / General Manager Profile (Admin Only) -->
        @if (isAdmin()) {
          <div class="p-6 rounded-2xl bg-[#1C1426] border border-[#453157] hover:border-[#F2BE45]/70 transition-all shadow-lg flex flex-col justify-between space-y-4">
            <div class="space-y-3">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl bg-[#30213D] text-[#F2BE45] flex items-center justify-center shrink-0">
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
                </div>
                <div>
                  <h2 class="text-base font-bold text-[#F4EFF8]">بيانات المدير العام</h2>
                  <span class="text-[11px] text-[#D99B32] font-semibold">تعديل الاسم المعروض والحساب</span>
                </div>
              </div>
              <p class="text-xs text-[#B9AFC2] leading-relaxed">
                تعديل الاسم المعروض للمدير العام (Super Admin) ورقم هاتف الدخول وكلمة المرور من خلال صفحة إدارة مخصصة ومحمية.
              </p>
            </div>

            <div class="pt-2">
              <a
                [routerLink]="['/settings/users', currentUser()?.id || 1, 'edit']"
                class="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] text-[#1C1426] text-xs sm:text-sm font-bold transition-colors shadow-md cursor-pointer"
              >
                <span>تعديل بيانات المدير العام</span>
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
              </a>
            </div>
          </div>
        }

        <!-- Card 2: Configurable Auto Lock Duration -->
        <div class="p-6 rounded-2xl bg-[#1C1426] border border-[#453157] hover:border-[#F2BE45]/70 transition-all shadow-lg flex flex-col justify-between space-y-4 auto-lock-card">
          <div class="space-y-4">
            <!-- Header -->
            <div class="flex items-center justify-between gap-3 flex-wrap">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl bg-[#30213D] text-[#F2BE45] flex items-center justify-center shrink-0">
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                </div>
                <div>
                  <h2 class="text-base font-bold text-[#F4EFF8]">مدة القفل التلقائي بعد عدم النشاط</h2>
                  <span class="text-[11px] text-[#D99B32] font-semibold">حماية محطة نقطة البيع</span>
                </div>
              </div>
              <span class="active-duration-badge px-2.5 py-1 rounded-full bg-[#F2BE45]/15 text-[#F2BE45] text-xs font-bold border border-[#F2BE45]/30">
                المدة النشطة: {{ activeDuration() }} دقيقة
              </span>
            </div>

            <p class="text-xs text-[#B9AFC2] leading-relaxed">
              تحديد مدة عدم النشاط المطلوبة لقفل المحطة تلقائياً. يتم إعادة تشغيل المؤقت فوراً وتطبيقه على جميع الشاشات.
            </p>

            <!-- Predefined Duration Pills -->
            <div class="space-y-2">
              <label class="block text-[11px] font-semibold text-[#B9AFC2]">
                اختر مدة جاهزة (بالدقائق):
              </label>
              <div class="grid grid-cols-3 sm:grid-cols-6 gap-2">
                @for (d of predefinedDurations; track d) {
                  <button
                    type="button"
                    (click)="selectPredefined(d)"
                    [class.bg-[#F2BE45]]="selectedDuration() === d"
                    [class.text-[#1C1426]]="selectedDuration() === d"
                    [class.font-black]="selectedDuration() === d"
                    [class.border-[#F2BE45]]="selectedDuration() === d"
                    [class.shadow-md]="selectedDuration() === d"
                    [class.bg-[#30213D]]="selectedDuration() !== d"
                    [class.text-[#F4EFF8]]="selectedDuration() !== d"
                    [class.border-[#453157]]="selectedDuration() !== d"
                    class="py-2 px-2.5 rounded-xl border text-xs font-bold transition-all text-center hover:border-[#F2BE45]/60 cursor-pointer duration-pill"
                    [attr.data-duration]="d"
                  >
                    {{ d }} د
                  </button>
                }
              </div>
            </div>

            <!-- Custom Duration Input -->
            <div class="space-y-1.5">
              <label for="customLockDuration" class="block text-[11px] font-semibold text-[#B9AFC2]">
                أو أدخل مدة مخصصة (1 إلى 180 دقيقة):
              </label>
              <div class="relative flex items-center">
                <input
                  id="customLockDuration"
                  type="number"
                  min="1"
                  max="180"
                  [value]="selectedDuration()"
                  (input)="onCustomInputChange($event)"
                  placeholder="مثال: 45"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-[#100B18] border border-[#453157] text-[#F4EFF8] text-xs font-bold focus:border-[#F2BE45] focus:outline-none transition-colors"
                />
                <span class="absolute left-3 text-xs text-[#B9AFC2] pointer-events-none">دقيقة</span>
              </div>
              @if (validationError()) {
                <p class="validation-error-msg text-[11px] text-[#EF4444] font-medium flex items-center gap-1.5">
                  <svg class="w-3.5 h-3.5 text-[#EF4444] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
                  <span>{{ validationError() }}</span>
                </p>
              }
            </div>
          </div>

          <!-- Save Button -->
          <div class="pt-2">
            <button
              type="button"
              (click)="saveAutoLockDuration()"
              [disabled]="isSaving() || !!validationError()"
              class="btn-save-duration w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs sm:text-sm font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-sm"
            >
              @if (isSaving()) {
                <span class="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                <span>جاري الحفظ...</span>
              } @else {
                <span>حفظ وتفعيل المدة</span>
              }
            </button>
          </div>
        </div>

        <!-- Card: Store Industry Profile (تخصيص نشاط المتجر ونقاط البيع) -->
        <div class="p-6 rounded-2xl bg-[#1C1426] border border-[#453157] hover:border-[#F2BE45]/70 transition-all shadow-lg flex flex-col justify-between space-y-4 md:col-span-2 industry-profile-card">
          <div class="space-y-4">
            <!-- Header -->
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#453157]/60 pb-3">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl bg-[#30213D] text-[#F2BE45] flex items-center justify-center shrink-0">
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/></svg>
                </div>
                <div>
                  <h2 class="text-base font-bold text-[#F4EFF8]">تخصيص نشاط المتجر ونقاط البيع (Store Industry Profile)</h2>
                  <span class="text-[11px] text-[#D99B32] font-semibold">تكييف شاشة الكاشير والميزات التشغيلية وفق نوع النشاط التجاري</span>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <span class="px-3 py-1 rounded-full bg-[#F2BE45]/15 text-[#F2BE45] font-bold border border-[#F2BE45]/30 flex items-center gap-1.5 text-xs">
                  <span>{{ currentIndustry().icon }}</span>
                  <span>النشاط الفعّال: {{ currentIndustry().nameAr }}</span>
                </span>
              </div>
            </div>

            <p class="text-xs text-[#B9AFC2] leading-relaxed">
              يتم تحديد النشاط التجاري للمتجر وقت الإنشاء ولا يمكن تغييره لاحقاً. لتشغيل نشاط تجاري آخر، يرجى إنشاء متجر جديد.
            </p>

            <!-- Active Industry Read-Only Summary -->
            <div class="p-4 rounded-xl border border-[#F2BE45]/60 bg-[#30213D]/60 flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <span class="text-3xl">{{ currentIndustry().icon }}</span>
                <div>
                  <h3 class="text-sm font-bold text-[#F4EFF8]">{{ currentIndustry().nameAr }}</h3>
                  <span class="text-[11px] text-[#B9AFC2]">{{ currentIndustry().subtypeNameAr }} • {{ currentIndustry().operatingMode }}</span>
                </div>
              </div>
              <span class="px-3 py-1 rounded-full bg-[#100B18] text-[#F2BE45] text-[11px] font-bold border border-[#453157]">
                مقفل على هذا النشاط
              </span>
            </div>

            <!-- Active Features Chips -->
            <div class="p-3 rounded-xl bg-[#100B18] border border-[#453157] space-y-1.5 text-xs">
              <span class="text-[11px] font-semibold text-[#B9AFC2]">الميزات التشغيلية المفعّلة لهذا النشاط:</span>
              <div class="flex flex-wrap gap-1.5 pt-1">
                @for (cap of currentIndustry().capabilities; track cap) {
                  <span class="px-2.5 py-0.5 rounded-md bg-[#30213D] text-[#F4EFF8] text-[11px] border border-[#453157] flex items-center gap-1 font-medium">
                    <span class="text-[#4ADE80]">✓</span>
                    <span>{{ cap }}</span>
                  </span>
                }
              </div>
            </div>
          </div>

          <!-- New Store Link Notice -->
          <div class="pt-2 flex items-center justify-between flex-wrap gap-3">
            <span class="text-[11px] text-[#B9AFC2]">
              هل ترغب في إدارة نشاط تجاري آخر؟ يمكنك إنشاء متجر جديد برقم هاتفك لنشاط مختلف.
            </span>
            <a
              routerLink="/onboarding"
              class="min-h-[40px] px-5 py-2 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F2BE45] border border-[#F2BE45]/40 text-xs sm:text-sm font-bold transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <span>إنشاء متجر لنشاط جديد</span>
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
            </a>
          </div>
        </div>

        <!-- Card 3: Dedicated Native Browser Printing Section (إعدادات ومعاينة الطباعة الأصلية) -->
        <div class="p-6 rounded-2xl bg-[#1C1426] border border-[#453157] hover:border-[#F2BE45]/70 transition-all shadow-lg space-y-6 text-xs md:col-span-2">
          <!-- Section Header -->
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#453157]/60 pb-4">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-[#30213D] text-[#F2BE45] flex items-center justify-center shrink-0">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
              </div>
              <div>
                <h2 class="text-base font-bold text-[#F4EFF8]">إعدادات ومعاينة الطباعة (Native Printing)</h2>
                <span class="text-[11px] text-[#D99B32] font-semibold">طباعة قياسية ومباشرة عبر نافذة الويندوز والمتصفح بدون أي برامج وسيطة</span>
              </div>
            </div>

            <div class="flex items-center gap-2 flex-wrap">
              <span class="px-3 py-1.5 rounded-full bg-[#14532D] text-[#4ADE80] font-bold border border-[#22C55E]/40 flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse"></span>
                <span>الطباعة الأصلية مفعلة وجاهزة</span>
              </span>
            </div>
          </div>

          <!-- Feature Description & Test Action Cards -->
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-[#B9AFC2]">
            <!-- A. Thermal Receipts 80mm -->
            <div class="p-4 rounded-xl bg-[#100B18] border border-[#453157] flex flex-col justify-between space-y-3">
              <div class="space-y-2">
                <div class="flex items-center gap-2 text-[#F4EFF8] font-bold text-sm">
                  <svg class="w-4 h-4 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                  <span>إيصالات المبيعات (80مم)</span>
                </div>
                <p class="text-[11px] leading-relaxed">
                  تنسيق حراري مخصص بعرض 72مم لبكرات 80مم (DEC-07) مع تفاصيل الحسابات ودعم RTL كامل.
                </p>
              </div>
              <button
                type="button"
                id="btn-test-receipt-print"
                (click)="testReceiptPrint()"
                class="w-full min-h-[36px] py-2 px-3 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] font-bold text-xs border border-[#453157] hover:border-[#F2BE45] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>معاينة طباعة إيصال (80مم)</span>
              </button>
            </div>

            <!-- B. Barcode Labels -->
            <div class="p-4 rounded-xl bg-[#100B18] border border-[#453157] flex flex-col justify-between space-y-3">
              <div class="space-y-2">
                <div class="flex items-center gap-2 text-[#F4EFF8] font-bold text-sm">
                  <svg class="w-4 h-4 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"/></svg>
                  <span>ملصقات الباركود</span>
                </div>
                <p class="text-[11px] leading-relaxed">
                  ملصقات لاصقة (38×25 مم و 50×30 مم) مطابقة للمواصفة القياسية Code 128 وسعر البيع المعتمد (DEC-01).
                </p>
              </div>
              <button
                type="button"
                id="btn-test-barcode-print"
                (click)="testBarcodePrint()"
                class="w-full min-h-[36px] py-2 px-3 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] font-bold text-xs border border-[#453157] hover:border-[#F2BE45] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>معاينة طباعة ملصق</span>
              </button>
            </div>

            <!-- C. A4 Reports -->
            <div class="p-4 rounded-xl bg-[#100B18] border border-[#453157] flex flex-col justify-between space-y-3">
              <div class="space-y-2">
                <div class="flex items-center gap-2 text-[#F4EFF8] font-bold text-sm">
                  <svg class="w-4 h-4 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>
                  <span>التقارير المالية (A4)</span>
                </div>
                <p class="text-[11px] leading-relaxed">
                  تقارير المبيعات والأرباح المتوافقة مع أوراق A4 القياسية متعددة الصفحات مع ترويسة معتمدة.
                </p>
              </div>
              <button
                type="button"
                id="btn-test-a4-print"
                (click)="testA4Print()"
                class="w-full min-h-[36px] py-2 px-3 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] font-bold text-xs border border-[#453157] hover:border-[#F2BE45] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>معاينة تقرير A4</span>
              </button>
            </div>
          </div>

          <!-- Informational Notice -->
          <div class="p-3.5 rounded-xl bg-[#100B18] border border-[#453157] text-[#B9AFC2] text-[11px] flex items-center gap-2.5">
            <svg class="w-4 h-4 text-[#F2BE45] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
            <span>يتم التحكم بكافة الطابعات وتعيين الطابعة الافتراضية وإعدادات الورق والهوامش مباشرة عبر نافذة طباعة الويندوز القياسية في متصفحك.</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Hidden test printable containers for Settings Overview test buttons -->
    <div id="test-receipt-isolated-container" class="thermal-receipt-isolated-print" dir="rtl" style="display: none;">
      <div class="isolated-header">
        <div class="store-name">{{ getStoreName() }}</div>
        <div class="invoice-num">فاتورة تجريبية: INV-TEST-001</div>
        <div class="date-time">التاريخ: اختبار الطباعة الأصلية</div>
      </div>
      <div style="padding: 6px 0; text-align: center; border-bottom: 1px dashed black; font-size: 11px;">
        تجربة طباعة الإيصال الحراري 80 مم عبر المتصفح
      </div>
      <div style="display: flex; justify-content: space-between; padding: 4px 0; font-weight: bold;">
        <span>الإجمالي التجريبي:</span>
        <span>150.00 {{ '' | storeCurrency }}</span>
      </div>
    </div>
  `
})
export class SettingsOverviewComponent implements OnInit {
  private readonly settingsService = inject(SettingsService);
  private readonly inactivityLockService = inject(InactivityLockService);
  private readonly toastService = inject(ToastService);
  private readonly authService = inject(AuthService);
  private readonly printManager = inject(PrintManagerService);
  private readonly posService = inject(PosService);

  getStoreName(): string {
    try {
      return (typeof this.authService?.activeStore === 'function' ? this.authService.activeStore()?.storeName : null) || 'MONO';
    } catch {
      return 'MONO';
    }
  }

  readonly currentUser = this.settingsService.currentUser;
  readonly isAdmin = computed(() => this.authService.isAdmin());
  readonly activeDuration = computed(() => this.inactivityLockService.timeoutMinutes());

  readonly predefinedDurations = [5, 10, 15, 20, 25, 30];
  readonly selectedDuration = signal<number>(this.inactivityLockService.timeoutMinutes());
  readonly validationError = signal<string | null>(null);
  readonly isSaving = signal<boolean>(false);

  // Industry Profile State
  readonly availableIndustries = [
    {
      code: 'RESTAURANT_CAFE',
      nameAr: 'المطاعم والكافيهات',
      subtypeCode: 'FAST_CASUAL',
      subtypeNameAr: 'وجبات سريعة وكافيه',
      icon: '🍔',
      operatingMode: 'لمس بصري 100%',
      capabilities: ['طلب المطبخ (KOT)', 'إدارة الطاولات والسفري', 'إضافات وملاحظات الصنف (Modifiers)']
    },
    {
      code: 'RETAIL_FOOD',
      nameAr: 'السوبرماركت والمحامص',
      subtypeCode: 'SUPERMARKET',
      subtypeNameAr: 'سوبرماركت ومحامص',
      icon: '🛒',
      operatingMode: 'هجين (ماسح + أزرار وميزان)',
      capabilities: ['قراءة ميزان الباركود وتصفير الوزن', 'أزرار سريعة للأوزان', 'محرك العروض المتعددة (Multi-buy)']
    },
    {
      code: 'RETAIL_FASHION',
      nameAr: 'الملابس والأزياء',
      subtypeCode: 'APPAREL',
      subtypeNameAr: 'أزياء وأحذية',
      icon: '👔',
      operatingMode: 'ماسح + مصفوفة مقاس ولون',
      capabilities: ['مصفوفة المقاس واللون السريعة', 'توليد باركود لكل مقاس', 'سياسة الاستبدال خلال 14 يوماً']
    },
    {
      code: 'HEALTHCARE_PHARMACY',
      nameAr: 'الصيدليات والمستلزمات الطبية',
      subtypeCode: 'COMMUNITY_PHARMACY',
      subtypeNameAr: 'صيدلية ومستلزمات',
      icon: '💊',
      operatingMode: 'ماسح + تجزئة وبدائل',
      capabilities: ['بيع وتجزئة بالأشرطة والكبسولات', 'حظر بيع الأصناف المنتهية الصلاحية', 'دليل البدائل الدوائية بالاسم العلمي']
    },
    {
      code: 'ELECTRONICS',
      nameAr: 'الأجهزة الكهربائية والإلكترونيات',
      subtypeCode: 'MOBILE_APPLIANCES',
      subtypeNameAr: 'موبايل وأجهزة منزلية',
      icon: '📱',
      operatingMode: 'ماسح + سيريال إلزامي',
      capabilities: ['تتبع السيريال/IMEI الإلزامي', 'شهادة ضمان إلكترونية في الفاتورة', 'دفع مركب متعدد المصادر']
    },
    {
      code: 'GENERAL_RETAIL',
      nameAr: 'المكتبات والتجارة العامة',
      subtypeCode: 'BOOKSTORE_GIFTS',
      subtypeNameAr: 'مكتبات وهدايا',
      icon: '📚',
      operatingMode: 'ماسح 100% + خدمات سريعة',
      capabilities: ['لوحة الخدمات السريعة (تصوير/تغليف)', 'مضاعف الكميات السريع (*Qty)', 'أصناف سعر مفتوح بدون باركود']
    }
  ];

  readonly selectedIndustryCode = signal<string>('RESTAURANT_CAFE');
  readonly isSavingIndustry = signal<boolean>(false);
  readonly currentIndustry = computed(() => {
    const code = this.selectedIndustryCode();
    return this.availableIndustries.find((i) => i.code === code) || this.availableIndustries[0];
  });

  ngOnInit(): void {
    this.settingsService.getCurrentUser().subscribe();
    this.selectedDuration.set(this.inactivityLockService.timeoutMinutes());

    // Sync auto-lock from backend
    this.settingsService.getAutoLockSetting().subscribe({
      next: (setting) => {
        if (setting?.autoLockTimeoutMinutes) {
          this.selectedDuration.set(setting.autoLockTimeoutMinutes);
          this.inactivityLockService.updateDuration(setting.autoLockTimeoutMinutes, true);
        }
      },
      error: () => {}
    });

    // Sync industry profile from backend
    this.posService.getStoreIndustryProfile().subscribe({
      next: (profile) => {
        if (profile?.industryCode) {
          this.selectedIndustryCode.set(profile.industryCode);
        }
      },
      error: () => {}
    });
  }

  selectIndustry(code: string): void {
    this.selectedIndustryCode.set(code);
  }

  saveIndustryProfile(): void {
    const ind = this.currentIndustry();
    this.isSavingIndustry.set(true);
    this.posService.updateStoreIndustryProfile({
      industryCode: ind.code,
      subtypeCode: ind.subtypeCode,
      capabilities: ind.capabilities
    }).subscribe({
      next: () => {
        this.isSavingIndustry.set(false);
        this.toastService.showSuccess(`تم حفظ وتفعيل نشاط (${ind.nameAr}) بنجاح`);
      },
      error: () => {
        this.isSavingIndustry.set(false);
        this.toastService.showError('تعذر حفظ نشاط المتجر في الخادم. يرجى المحاولة مرة أخرى.');
      }
    });
  }

  selectPredefined(minutes: number): void {
    this.validationError.set(null);
    this.selectedDuration.set(minutes);
  }

  onCustomInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = parseInt(input.value, 10);

    if (isNaN(value) || input.value.trim() === '') {
      this.validationError.set('يرجى إدخال مدة صحيحة بالدقائق');
      return;
    }

    if (value < 1 || value > 180) {
      this.validationError.set('يجب أن تكون مدة القفل التلقائي بين 1 و 180 دقيقة');
      this.selectedDuration.set(value);
      return;
    }

    this.validationError.set(null);
    this.selectedDuration.set(value);
  }

  saveAutoLockDuration(): void {
    const duration = this.selectedDuration();
    if (duration < 1 || duration > 180) {
      this.validationError.set('يجب أن تكون مدة القفل التلقائي بين 1 و 180 دقيقة');
      return;
    }

    this.isSaving.set(true);
    this.settingsService.updateAutoLockSetting(duration).subscribe({
      next: (res) => {
        const savedMinutes = res?.autoLockTimeoutMinutes || duration;
        this.inactivityLockService.updateDuration(savedMinutes, true);
        this.selectedDuration.set(savedMinutes);
        this.isSaving.set(false);
        this.toastService.showSuccess(`تم حفظ وتفعيل مدة القفل التلقائي (${savedMinutes} دقيقة) بنجاح`);
      },
      error: () => {
        this.isSaving.set(false);
        this.toastService.showError('تعذر حفظ إعداد القفل التلقائي في الخادم. يرجى المحاولة مرة أخرى.');
      }
    });
  }

  // Native Print Verification Actions
  testReceiptPrint(): void {
    this.toastService.showSuccess('تم فتح نافذة طباعة الإيصال التجريبي');
    this.printManager.printThermalReceipt('test-receipt-isolated-container');
  }

  testBarcodePrint(): void {
    this.toastService.showSuccess('تم فتح نافذة طباعة ملصق الباركود التجريبي');
    this.printManager.printBarcodeLabels('38x25-double');
  }

  testA4Print(): void {
    this.toastService.showSuccess('تم فتح نافذة طباعة التقرير المالي A4');
    this.printManager.printA4SalesReport();
  }
}
