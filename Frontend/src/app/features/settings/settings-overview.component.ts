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
import { QzTrayService } from '../../core/services/qz-tray.service';
import { PrinterDiscoveryService } from '../../core/services/printer-discovery.service';
import { PrintingConfigurationService } from '../../core/services/printing-configuration.service';
import { SilentPrintingService } from '../../core/services/silent-printing.service';

/**
 * Settings Overview Screen Component
 * Central navigation hub for system security, operational parameters, and printer management.
 * Displays active system operator status (Admin), navigates to Shared System PIN mutation,
 * manages inactivity auto-lock duration, and provides complete QZ Tray printer management.
 * Reference: Implementation-Plans/Frontend/16-SETTINGS/SCREENS/SETTINGS-OVERVIEW-SCREEN.md
 */
@Component({
  selector: 'app-settings-overview',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="p-4 md:p-8 max-w-5xl mx-auto space-y-6" dir="rtl">
      <!-- Screen Header -->
      <div class="border-b border-[#453157] pb-4">
        <h1 class="text-xl md:text-2xl font-bold text-[#F4EFF8] flex items-center gap-2.5">
          <svg class="w-6 h-6 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
          <span>إعدادات النظام والأمان</span>
        </h1>
        <p class="text-xs md:text-sm text-[#B9AFC2] mt-1">
          إدارة إعدادات الأمان، الطابعات والطباعة الصامتة، وضبط مدة القفل التلقائي (يونس للعطور ومستحضرات التجميل)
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
                  class="min-h-[32px] px-3 py-1 rounded-lg bg-[#F2BE45]/15 text-[#F2BE45] hover:bg-[#F2BE45]/25 border border-[#F2BE45]/30 text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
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

        <!-- Card 3: Dedicated Printer Management & Silent Printing Section (إعدادات الطباعة) -->
        <div class="p-6 rounded-2xl bg-[#1C1426] border border-[#453157] hover:border-[#F2BE45]/70 transition-all shadow-lg space-y-6 text-xs md:col-span-2">
          <!-- Section Header -->
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#453157]/60 pb-4">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-[#30213D] text-[#F2BE45] flex items-center justify-center shrink-0">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
              </div>
              <div>
                <h2 class="text-base font-bold text-[#F4EFF8]">إعدادات الطباعة وإدارة الطابعات</h2>
                <span class="text-[11px] text-[#D99B32] font-semibold">إدارة الاتصال والطباعة المباشرة الصامتة عبر محرك QZ Tray</span>
              </div>
            </div>

            <!-- QZ Connection Status & Actions -->
            <div class="flex items-center gap-2 flex-wrap">
              @if (qzStatus() === 'connected') {
                <span class="px-3 py-1.5 rounded-full bg-[#14532D] text-[#4ADE80] font-bold border border-[#22C55E]/40 flex items-center gap-1.5">
                  <span class="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse"></span>
                  <span>خدمة الطباعة متصلة (QZ Tray)</span>
                </span>
              } @else if (qzStatus() === 'connecting') {
                <span class="px-3 py-1.5 rounded-full bg-[#78350F] text-[#FCD34D] font-bold border border-[#F59E0B]/40 flex items-center gap-1.5">
                  <span class="w-2 h-2 rounded-full bg-[#FCD34D] animate-ping"></span>
                  <span>جاري الاتصال بخدمة الطباعة...</span>
                </span>
              } @else {
                <span class="px-3 py-1.5 rounded-full bg-[#7F1D1D]/30 text-[#FCA5A5] font-bold border border-[#EF4444]/40 flex items-center gap-1.5">
                  <span class="w-2 h-2 rounded-full bg-[#EF4444]"></span>
                  <span>خدمة الطباعة غير متصلة</span>
                </span>
              }

              <button
                type="button"
                id="btn-reconnect-qz"
                (click)="reconnectQz()"
                [disabled]="qzStatus() === 'connecting'"
                class="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] text-xs font-semibold border border-[#453157] transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                <span>إعادة الاتصال</span>
              </button>

              <button
                type="button"
                id="btn-refresh-printers"
                (click)="refreshPrinters()"
                [disabled]="isRefreshingPrinters()"
                class="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F2BE45] text-xs font-semibold border border-[#453157] transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
                <span>تحديث الطابعات</span>
              </button>

              <button
                type="button"
                id="btn-open-setup-wizard"
                (click)="openSetupWizard()"
                class="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] text-[#1C1426] text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                <span>معالج إعداد الطابعات</span>
              </button>
            </div>
          </div>

          @if (qzStatus() === 'error') {
            <div class="p-3.5 rounded-xl bg-[#7F1D1D]/30 border border-[#EF4444] text-[#FCA5A5] text-xs flex items-center justify-between">
              <div class="flex items-center gap-2">
                <svg class="w-4 h-4 text-[#EF4444] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
                <span>{{ qzStatusMessage() }}</span>
              </div>
            </div>
          }

          <!-- Grid: Receipt Printer & Barcode Printer -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <!-- B. Receipt Printer Configuration (طابعة الفواتير) -->
            <div class="p-4 rounded-xl bg-[#100B18] border border-[#453157] space-y-4">
              <div class="flex items-center justify-between border-b border-[#453157]/40 pb-2">
                <div class="flex items-center gap-2">
                  <svg class="w-4 h-4 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                  <h3 class="font-bold text-[#F4EFF8] text-sm">طابعة الفواتير (Thermal Receipt 80mm)</h3>
                </div>
                <span class="text-[10px] px-2 py-0.5 rounded bg-[#F2BE45]/15 text-[#F2BE45] font-bold border border-[#F2BE45]/30">
                  DEC-07 (80مم)
                </span>
              </div>

              <!-- Select Receipt Printer -->
              <div class="space-y-1.5">
                <label for="receiptPrinterSelect" class="block text-[11px] font-semibold text-[#B9AFC2]">
                  اختر طابعة إيصالات المبيعات:
                </label>
                <select
                  id="receiptPrinterSelect"
                  [value]="selectedReceiptPrinter() || ''"
                  (change)="onReceiptPrinterChange($event)"
                  class="w-full px-3 py-2 rounded-xl bg-[#1C1426] border border-[#453157] text-[#F4EFF8] text-xs font-medium focus:border-[#F2BE45] focus:outline-none"
                >
                  <option value="" disabled>-- حدد طابعة الفواتير --</option>
                  @if (selectedReceiptPrinter() && !isPrinterInDiscovered(selectedReceiptPrinter())) {
                    <option [value]="selectedReceiptPrinter()">
                      {{ selectedReceiptPrinter() }} (غير متصلة حالياً)
                    </option>
                  }
                  @for (printer of discoveredPrinters(); track printer.name) {
                    <option [value]="printer.name">
                      {{ printer.name }} {{ printer.isVirtual ? '(طابعة افتراضية / تجريبية)' : '' }}
                    </option>
                  }
                </select>
                @if (selectedReceiptPrinter()) {
                  <div class="flex items-center justify-between text-[11px] text-[#B9AFC2] pt-1">
                    <span>الطابعة المحددة: <strong class="text-[#F2BE45]">{{ selectedReceiptPrinter() }}</strong></span>
                    @if (isReceiptVirtual()) {
                      <span class="text-sky-400 font-semibold">(وضع افتراضي / PDF)</span>
                    }
                  </div>
                }
              </div>

              <!-- Additional Receipt Options -->
              <div class="grid grid-cols-2 gap-3 pt-1 text-[11px]">
                <div>
                  <label class="block font-semibold text-[#B9AFC2] mb-1">عرض ورق الإيصال:</label>
                  <input
                    type="text"
                    readonly
                    value="80 مم (المعتمد)"
                    class="w-full px-2.5 py-1.5 rounded-lg bg-[#1C1426] border border-[#453157] text-[#B9AFC2] text-xs font-semibold cursor-not-allowed"
                  />
                </div>
                <div>
                  <label for="receiptCopiesInput" class="block font-semibold text-[#B9AFC2] mb-1">عدد النسخ:</label>
                  <input
                    id="receiptCopiesInput"
                    type="number"
                    min="1"
                    max="5"
                    [value]="selectedReceiptCopies()"
                    (input)="onReceiptCopiesChange($event)"
                    class="w-full px-2.5 py-1.5 rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8] text-xs font-bold focus:border-[#F2BE45] focus:outline-none"
                  />
                </div>
              </div>

              <!-- Test Receipt Print Button -->
              <div class="pt-2">
                <button
                  type="button"
                  id="btn-test-receipt-print"
                  (click)="testReceiptPrint()"
                  [disabled]="isTestingReceipt() || !selectedReceiptPrinter() || qzStatus() !== 'connected'"
                  class="w-full min-h-[40px] py-2 px-4 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] font-bold text-xs border border-[#453157] hover:border-[#F2BE45] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  @if (isTestingReceipt()) {
                    <span class="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>جاري إرسال الاختبار...</span>
                  } @else {
                    <svg class="w-4 h-4 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                    <span>اختبار طباعة الفاتورة</span>
                  }
                </button>
              </div>
            </div>

            <!-- C. Barcode Printer Configuration (طابعة الباركود) -->
            <div class="p-4 rounded-xl bg-[#100B18] border border-[#453157] space-y-4">
              <div class="flex items-center justify-between border-b border-[#453157]/40 pb-2">
                <div class="flex items-center gap-2">
                  <svg class="w-4 h-4 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"/></svg>
                  <h3 class="font-bold text-[#F4EFF8] text-sm">طابعة الباركود (Thermal Label)</h3>
                </div>
                <span class="text-[10px] px-2 py-0.5 rounded bg-[#F2BE45]/15 text-[#F2BE45] font-bold border border-[#F2BE45]/30">
                  DEC-01 (38×25 مم)
                </span>
              </div>

              <!-- Select Barcode Printer -->
              <div class="space-y-1.5">
                <label for="barcodePrinterSelect" class="block text-[11px] font-semibold text-[#B9AFC2]">
                  اختر طابعة ملصقات الباركود:
                </label>
                <select
                  id="barcodePrinterSelect"
                  [value]="selectedBarcodePrinter() || ''"
                  (change)="onBarcodePrinterChange($event)"
                  class="w-full px-3 py-2 rounded-xl bg-[#1C1426] border border-[#453157] text-[#F4EFF8] text-xs font-medium focus:border-[#F2BE45] focus:outline-none"
                >
                  <option value="" disabled>-- حدد طابعة الباركود --</option>
                  @if (selectedBarcodePrinter() && !isPrinterInDiscovered(selectedBarcodePrinter())) {
                    <option [value]="selectedBarcodePrinter()">
                      {{ selectedBarcodePrinter() }} (غير متصلة حالياً)
                    </option>
                  }
                  @for (printer of discoveredPrinters(); track printer.name) {
                    <option [value]="printer.name">
                      {{ printer.name }} {{ printer.isVirtual ? '(طابعة افتراضية / تجريبية)' : '' }}
                    </option>
                  }
                </select>
                @if (selectedBarcodePrinter()) {
                  <div class="flex items-center justify-between text-[11px] text-[#B9AFC2] pt-1">
                    <span>الطابعة المحددة: <strong class="text-[#F2BE45]">{{ selectedBarcodePrinter() }}</strong></span>
                    @if (isBarcodeVirtual()) {
                      <span class="text-sky-400 font-semibold">(وضع افتراضي / PDF)</span>
                    }
                  </div>
                }
              </div>

              <!-- Additional Barcode Options -->
              <div class="grid grid-cols-2 gap-3 pt-1 text-[11px]">
                <div>
                  <label for="barcodeRollSizeSelect" class="block font-semibold text-[#B9AFC2] mb-1">مقاس ونمط الملصق:</label>
                  <select
                    id="barcodeRollSizeSelect"
                    [value]="selectedBarcodeRollSize()"
                    (change)="onBarcodeRollSizeChange($event)"
                    class="w-full px-2.5 py-1.5 rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8] text-xs font-medium focus:border-[#F2BE45] focus:outline-none"
                  >
                    <option value="38x25-double">38×25 مم (ملصقان مدمجان)</option>
                    <option value="38x25-single">38×25 مم (ملصق فردي)</option>
                    <option value="50x30">50×30 مم (علب كرتونية)</option>
                  </select>
                </div>
                <div>
                  <label for="barcodeCopiesInput" class="block font-semibold text-[#B9AFC2] mb-1">العدد الافتراضي للنسخ:</label>
                  <input
                    id="barcodeCopiesInput"
                    type="number"
                    min="1"
                    max="100"
                    [value]="selectedBarcodeCopies()"
                    (input)="onBarcodeCopiesChange($event)"
                    class="w-full px-2.5 py-1.5 rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8] text-xs font-bold focus:border-[#F2BE45] focus:outline-none"
                  />
                </div>
              </div>

              <!-- Test Barcode Print Button -->
              <div class="pt-2">
                <button
                  type="button"
                  id="btn-test-barcode-print"
                  (click)="testBarcodePrint()"
                  [disabled]="isTestingBarcode() || !selectedBarcodePrinter() || qzStatus() !== 'connected'"
                  class="w-full min-h-[40px] py-2 px-4 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] font-bold text-xs border border-[#453157] hover:border-[#F2BE45] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  @if (isTestingBarcode()) {
                    <span class="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>جاري إرسال الاختبار...</span>
                  } @else {
                    <svg class="w-4 h-4 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"/></svg>
                    <span>اختبار طباعة الباركود</span>
                  }
                </button>
              </div>
            </div>
          </div>

          <!-- D. Save Configuration Button -->
          <div class="flex items-center justify-between pt-2 border-t border-[#453157]/60 flex-wrap gap-3">
            <div class="text-[11px] text-[#B9AFC2]">
              @if (lastSavedTime()) {
                <span>آخر حفظ للإعدادات: {{ lastSavedTime() }}</span>
              } @else {
                <span>يتم حفظ تعيينات الطابعات محلياً على هذا الجهاز (Workstation Storage).</span>
              }
            </div>

            <div class="flex items-center gap-3">
              <button
                type="button"
                id="btn-save-printer-settings"
                (click)="savePrinterSettings()"
                class="min-h-[40px] inline-flex items-center gap-2 px-6 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs sm:text-sm font-bold transition-all shadow-md cursor-pointer"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4"/></svg>
                <span>حفظ إعدادات الطباعة</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `
})
export class SettingsOverviewComponent implements OnInit {
  private readonly settingsService = inject(SettingsService);
  private readonly inactivityLockService = inject(InactivityLockService);
  private readonly toastService = inject(ToastService);
  private readonly authService = inject(AuthService);
  private readonly qzTrayService = inject(QzTrayService);
  private readonly printerDiscoveryService = inject(PrinterDiscoveryService);
  private readonly printingConfigService = inject(PrintingConfigurationService);
  private readonly silentPrintingService = inject(SilentPrintingService);

  readonly currentUser = this.settingsService.currentUser;
  readonly isAdmin = computed(() => this.authService.isAdmin());
  readonly activeDuration = computed(() => this.inactivityLockService.timeoutMinutes());

  readonly predefinedDurations = [5, 10, 15, 20, 25, 30];
  readonly selectedDuration = signal<number>(this.inactivityLockService.timeoutMinutes());
  readonly validationError = signal<string | null>(null);
  readonly isSaving = signal<boolean>(false);

  // QZ & Printer Management Signals
  readonly qzStatus = this.qzTrayService.status;
  readonly qzStatusMessage = this.qzTrayService.statusMessage;
  readonly discoveredPrinters = this.printerDiscoveryService.printers;
  readonly isRefreshingPrinters = this.printerDiscoveryService.isLoading;

  readonly selectedReceiptPrinter = signal<string | null>(null);
  readonly selectedBarcodePrinter = signal<string | null>(null);
  readonly selectedReceiptCopies = signal<number>(1);
  readonly selectedBarcodeCopies = signal<number>(1);
  readonly selectedBarcodeRollSize = signal<string>('38x25-double');
  readonly selectedPaperWidth = signal<number>(80);

  readonly isTestingReceipt = signal<boolean>(false);
  readonly isTestingBarcode = signal<boolean>(false);
  readonly lastSavedTime = signal<string | null>(null);

  readonly isReceiptVirtual = computed(() => {
    const name = this.selectedReceiptPrinter();
    return name ? this.printerDiscoveryService.isVirtualPrinterName(name) : false;
  });

  readonly isBarcodeVirtual = computed(() => {
    const name = this.selectedBarcodePrinter();
    return name ? this.printerDiscoveryService.isVirtualPrinterName(name) : false;
  });

  isPrinterInDiscovered(name: string | null): boolean {
    if (!name) return false;
    const target = name.trim().toLowerCase();
    return this.discoveredPrinters().some(p => p && p.name && p.name.trim().toLowerCase() === target);
  }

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

    // Initialize printer configuration from workstation storage
    this.syncPrinterSettingsFromStorage();

    // Connect to QZ Tray & discover installed printers
    this.initQzAndPrinters();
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

  // Printer Management Actions
  async initQzAndPrinters(): Promise<void> {
    try {
      await this.qzTrayService.connect();
      await this.printerDiscoveryService.discoverPrinters();
      this.syncPrinterSettingsFromStorage();
    } catch {
      // Handled gracefully in signals
    }
  }

  openSetupWizard(): void {
    this.printingConfigService.openSetupModal();
  }

  async reconnectQz(): Promise<void> {
    const connected = await this.qzTrayService.reconnect();
    if (connected) {
      this.toastService.showSuccess('تم الاتصال بخدمة QZ Tray بنجاح');
      await this.printerDiscoveryService.refreshPrinters();
    } else {
      this.toastService.showError('تعذر الاتصال ببرنامج QZ Tray. يرجى التأكد من تشغيله.');
    }
  }

  async refreshPrinters(): Promise<void> {
    const printers = await this.printerDiscoveryService.refreshPrinters();
    this.toastService.showSuccess(`تم تحديث قائمة الطابعات (${printers.length} طابعة مكتشفة)`);
  }

  onReceiptPrinterChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.selectedReceiptPrinter.set(select.value || null);
  }

  onBarcodePrinterChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.selectedBarcodePrinter.set(select.value || null);
  }

  onReceiptCopiesChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const copies = Math.max(1, Math.min(5, parseInt(input.value, 10) || 1));
    this.selectedReceiptCopies.set(copies);
  }

  onBarcodeCopiesChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const copies = Math.max(1, Math.min(100, parseInt(input.value, 10) || 1));
    this.selectedBarcodeCopies.set(copies);
  }

  onBarcodeRollSizeChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.selectedBarcodeRollSize.set(select.value);
  }

  savePrinterSettings(): void {
    const receiptPrinter = this.selectedReceiptPrinter();
    const barcodePrinter = this.selectedBarcodePrinter();

    if (!receiptPrinter || !barcodePrinter) {
      this.toastService.showWarning('يرجى تحديد كل من طابعة الفواتير وطابعة الباركود قبل الحفظ.');
      return;
    }

    const saved = this.printingConfigService.saveConfirmedConfiguration({
      receiptPrinterName: receiptPrinter,
      barcodePrinterName: barcodePrinter,
      receiptPaperWidthMm: 80,
      receiptCopies: this.selectedReceiptCopies(),
      barcodeRollSize: this.selectedBarcodeRollSize(),
      barcodeCopies: this.selectedBarcodeCopies()
    });

    if (saved) {
      this.lastSavedTime.set(new Date().toLocaleTimeString('ar-EG'));
      this.toastService.showSuccess('تم حفظ وتأكيد إعدادات الطابعات بنجاح على هذه المحطة');
    } else {
      this.toastService.showError('تعذر حفظ إعدادات الطابعات. تأكد من تحديد طابعات مثبتة في النظام.');
    }
  }

  async testReceiptPrint(): Promise<void> {
    const printer = this.selectedReceiptPrinter();
    if (!printer) {
      this.toastService.showError('لم يتم تحديد طابعة الفواتير');
      return;
    }

    this.isTestingReceipt.set(true);
    try {
      const res = await this.silentPrintingService.testPrintReceipt(
        printer,
        80,
        this.selectedReceiptCopies()
      );
      if (res.success) {
        this.toastService.showSuccess(res.messageAr);
      } else {
        this.toastService.showError(res.messageAr);
      }
    } finally {
      this.isTestingReceipt.set(false);
    }
  }

  async testBarcodePrint(): Promise<void> {
    const printer = this.selectedBarcodePrinter();
    if (!printer) {
      this.toastService.showError('لم يتم تحديد طابعة الباركود');
      return;
    }

    this.isTestingBarcode.set(true);
    try {
      const res = await this.silentPrintingService.testPrintBarcode(
        printer,
        this.selectedBarcodeRollSize(),
        this.selectedBarcodeCopies()
      );
      if (res.success) {
        this.toastService.showSuccess(res.messageAr);
      } else {
        this.toastService.showError(res.messageAr);
      }
    } finally {
      this.isTestingBarcode.set(false);
    }
  }

  private syncPrinterSettingsFromStorage(): void {
    const s = this.printingConfigService.settings();
    this.selectedReceiptPrinter.set(s.receiptPrinterName);
    this.selectedBarcodePrinter.set(s.barcodePrinterName);
    this.selectedReceiptCopies.set(s.receiptCopies);
    this.selectedBarcodeCopies.set(s.barcodeCopies);
    this.selectedBarcodeRollSize.set(s.barcodeRollSize);
    this.selectedPaperWidth.set(s.receiptPaperWidthMm);

    if (s.lastSavedAt) {
      try {
        this.lastSavedTime.set(new Date(s.lastSavedAt).toLocaleTimeString('ar-EG'));
      } catch {
        this.lastSavedTime.set(null);
      }
    }
  }
}
