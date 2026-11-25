import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { UsersService } from '../../core/services/users.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { SectionMetadataDto } from '../../core/models/users.models';

@Component({
  selector: 'app-user-create',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  template: `
    <div class="max-w-4xl mx-auto space-y-6 pb-12" dir="rtl">
      <!-- Breadcrumb Navigation Bar -->
      <nav class="flex items-center gap-2 text-xs text-[#5A6860] dark:text-[#AAB8AF] select-none" aria-label="مسار التنقل">
        <a routerLink="/dashboard" class="hover:text-[#111315] dark:hover:text-[#E9FF78] transition-colors">الرئيسية</a>
        <span>/</span>
        <a routerLink="/settings" class="hover:text-[#111315] dark:hover:text-[#E9FF78] transition-colors">إعدادات النظام</a>
        <span>/</span>
        <a routerLink="/settings/users" class="hover:text-[#111315] dark:hover:text-[#E9FF78] transition-colors">إدارة المستخدمين</a>
        <span>/</span>
        <span class="text-[#111315] dark:text-[#E9FF78] font-bold">إضافة مستخدم جديد</span>
      </nav>

      <!-- Page Header Card -->
      <div class="flex flex-wrap items-center justify-between gap-4 p-6 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm">
        <div class="flex items-center gap-3.5">
          <div class="w-12 h-12 rounded-2xl bg-[#E9FF78]/25 dark:bg-[#E9FF78]/15 border border-[#17191C]/20 dark:border-[#E9FF78]/30 flex items-center justify-center text-[#111315] dark:text-[#E9FF78]">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
            </svg>
          </div>
          <div>
            <h1 class="text-xl font-bold text-[#111315] dark:text-[#F3F5F3] font-sans">
              إضافة مستخدم جديد للنظام
            </h1>
            <p class="text-xs text-[#5A6860] dark:text-[#AAB8AF] mt-1">
              إنشاء حساب مشغل جديد وتحديد بيانات الدخول وتعيين صلاحيات الأقسام المسموح بها
            </p>
          </div>
        </div>

        <button
          type="button"
          (click)="onCancel()"
          class="min-h-[40px] px-4 py-2 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] hover:bg-[#E9EFEB] dark:hover:bg-white/5 text-[#5A6860] dark:text-[#AAB8AF] hover:text-[#111315] dark:hover:text-[#F3F5F3] text-xs sm:text-sm font-semibold transition-all inline-flex items-center gap-2 cursor-pointer"
        >
          <svg class="w-4 h-4 rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          <span>العودة لقائمة المستخدمين</span>
        </button>
      </div>

      <!-- Main Form Container -->
      <form [formGroup]="form" (ngSubmit)="onSubmit()" class="space-y-6" autocomplete="off" novalidate>
        <!-- Decoy inputs to defeat browser password manager autofill heuristics -->
        <input type="text" class="sr-only" tabindex="-1" aria-hidden="true" autocomplete="username" />
        <input type="password" class="sr-only" tabindex="-1" aria-hidden="true" autocomplete="current-password" />

        <!-- Error Alert -->
        @if (errorMessage()) {
          <div class="p-4 rounded-xl bg-[#FEF2F2] dark:bg-[#EF4444]/15 border border-[#FECACA] dark:border-[#EF4444] text-xs text-[#991B1B] dark:text-[#EF4444] flex items-center gap-2.5">
            <svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <span class="font-medium">{{ errorMessage() }}</span>
          </div>
        }

        <!-- Section 1: Basic Information -->
        <div class="p-6 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm space-y-4">
          <div class="flex items-center gap-2 pb-3 border-b border-[#D0DCD2]/60 dark:border-[#2D3339]/60">
            <span class="w-2.5 h-2.5 rounded-full bg-[#17191C] dark:bg-[#E9FF78]"></span>
            <h2 class="text-sm md:text-base font-bold text-[#111315] dark:text-[#F3F5F3]">البيانات الشخصية وبيانات تسجيل الدخول</h2>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <!-- Full Name -->
            <div>
              <label for="new_user_fullname" class="block text-xs font-bold text-[#111315] dark:text-[#E9FF78] mb-1.5 text-right">
                اسم المستخدم بالكامل <span class="text-[#EF4444]">*</span>
              </label>
              <input
                type="text"
                formControlName="fullName"
                id="new_user_fullname"
                name="new_user_fullname"
                autocomplete="off"
                placeholder="مثال: أحمد محمود (كاشير الفرع)"
                class="w-full px-4 py-2.5 bg-[#F9FAF9] dark:bg-[#121417] border border-[#D0DCD2] dark:border-[#2D3339] rounded-xl text-[#111315] dark:text-[#F3F5F3] text-sm focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] focus:bg-white dark:focus:bg-[#16191D] transition-colors placeholder-[#8B9690] dark:placeholder-[#68776E]"
              />
              @if (form.get('fullName')?.touched && form.get('fullName')?.invalid) {
                <p class="text-[11px] text-[#DC2626] dark:text-[#EF4444] mt-1 font-medium">الاسم مطلوب (حرفين على الأقل وبحد أقصى 100 حرف).</p>
              }
            </div>

            <!-- Phone Number -->
            <div>
              <label for="new_user_phone" class="block text-xs font-bold text-[#111315] dark:text-[#E9FF78] mb-1.5 text-right">
                رقم الهاتف المحمول (اسم تسجيل الدخول) <span class="text-[#EF4444]">*</span>
              </label>
              <input
                type="tel"
                formControlName="phoneNumber"
                id="new_user_phone"
                name="new_user_phone"
                autocomplete="off"
                dir="ltr"
                placeholder="01001234567"
                class="w-full px-4 py-2.5 bg-[#F9FAF9] dark:bg-[#121417] border border-[#D0DCD2] dark:border-[#2D3339] rounded-xl text-[#111315] dark:text-[#F3F5F3] font-mono text-left text-sm focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] focus:bg-white dark:focus:bg-[#16191D] transition-colors placeholder-[#8B9690] dark:placeholder-[#68776E]"
              />
              @if (form.get('phoneNumber')?.touched && form.get('phoneNumber')?.invalid) {
                <p class="text-[11px] text-[#DC2626] dark:text-[#EF4444] mt-1 font-medium">يرجى إدخال رقم محمول مصري صحيح (11 رقماً يبدأ بـ 01).</p>
              } @else {
                <p class="text-[10px] text-[#5A6860] dark:text-[#AAB8AF] mt-1">يُستخدم هذا الرقم لتسجيل الدخول إلى النظام ويجب أن يكون فريداً.</p>
              }
            </div>

            <!-- Initial Password -->
            <div>
              <label for="userCreatePasswordInput" class="block text-xs font-bold text-[#111315] dark:text-[#E9FF78] mb-1.5 text-right">
                كلمة المرور الأولية <span class="text-[#EF4444]">*</span>
              </label>
              <div class="relative flex items-center">
                <input
                  #passwordInput
                  [type]="showPassword() ? 'text' : 'password'"
                  formControlName="password"
                  id="userCreatePasswordInput"
                  name="new_user_password"
                  autocomplete="new-password"
                  dir="ltr"
                  placeholder="••••••••"
                  class="w-full px-4 py-2.5 pl-10 bg-[#F9FAF9] dark:bg-[#121417] border border-[#D0DCD2] dark:border-[#2D3339] rounded-xl text-[#111315] dark:text-[#F3F5F3] font-mono text-left text-sm focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] focus:bg-white dark:focus:bg-[#16191D] transition-colors placeholder-[#8B9690] dark:placeholder-[#68776E]"
                  [ngClass]="{
                    'border-[#DC2626] dark:border-[#EF4444] focus:border-[#DC2626] dark:focus:border-[#EF4444]': form.get('password')?.touched && form.get('password')?.invalid
                  }"
                />
                <button
                  type="button"
                  (click)="toggleShowPassword($event)"
                  (mousedown)="$event.preventDefault()"
                  class="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#5A6860] dark:text-[#AAB8AF] hover:text-[#111315] dark:hover:text-[#E9FF78] focus:text-[#111315] dark:focus:text-[#E9FF78] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#17191C] dark:focus-visible:ring-[#E9FF78] p-1.5 rounded-lg transition-colors cursor-pointer"
                  [attr.aria-label]="showPassword() ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'"
                  [title]="showPassword() ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'"
                  data-testid="toggle-password-visibility"
                >
                  @if (showPassword()) {
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                    </svg>
                  } @else {
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  }
                </button>
              </div>
              @if (form.get('password')?.touched && form.get('password')?.invalid) {
                <p class="text-[11px] text-[#DC2626] dark:text-[#EF4444] mt-1 font-medium">كلمة المرور مطلوبة ويجب ألا تقل عن 8 أحرف.</p>
              }
            </div>

            <!-- Role Selector -->
            <div>
              <label for="new_user_role" class="block text-xs font-bold text-[#111315] dark:text-[#E9FF78] mb-1.5 text-right">
                دور المستخدم
              </label>
              <select
                id="new_user_role"
                formControlName="role"
                class="w-full px-4 py-2.5 bg-[#F9FAF9] dark:bg-[#121417] border border-[#D0DCD2] dark:border-[#2D3339] rounded-xl text-[#111315] dark:text-[#F3F5F3] text-sm focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] focus:bg-white dark:focus:bg-[#16191D] transition-colors"
              >
                <option value="User">مشغل / كاشير (تحديد صلاحيات الأقسام أدناه)</option>
                <option value="Admin">مشرف عام (وصول كامل وتلقائي لكافة أقسام النظام)</option>
              </select>
            </div>
          </div>
        </div>

        <!-- Section 2: Sales & Profit Data Visibility Scope -->
        <div class="p-6 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm space-y-4">
          <div class="flex items-center gap-2 pb-3 border-b border-[#D0DCD2]/60 dark:border-[#2D3339]/60">
            <span class="w-2.5 h-2.5 rounded-full bg-[#17191C] dark:bg-[#E9FF78]"></span>
            <div>
              <h2 class="text-sm md:text-base font-bold text-[#111315] dark:text-[#F3F5F3]">نطاق الوصول إلى المبيعات والأرباح</h2>
              <p class="text-xs text-[#5A6860] dark:text-[#AAB8AF] mt-0.5">
                تحديد مستوى رؤية الفواتير والمبيعات وتقارير الأرباح المسموح بها لهذا المستخدم
              </p>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            <!-- Option B: OwnSalesOnly (Default - Least Privilege) -->
            <label
              for="scope-create-own-sales"
              [ngClass]="form.get('salesVisibilityScope')?.value === 'OwnSalesOnly'
                ? 'border-[#17191C] dark:border-[#E9FF78] bg-[#E9FF78]/15 dark:bg-[#E9FF78]/10 ring-1 ring-[#17191C]/20 dark:ring-[#E9FF78]/30 shadow-sm'
                : 'border-[#D0DCD2] dark:border-[#2D3339] bg-[#F9FAF9] dark:bg-[#121417] hover:border-[#9BAAA0] dark:hover:border-[#404951] hover:bg-white dark:hover:bg-[#181C20]'"
              class="h-full p-4 rounded-xl border cursor-pointer transition-all flex items-start gap-3.5 select-none relative focus-within:ring-2 focus-within:ring-[#17191C] dark:focus-within:ring-[#E9FF78]"
            >
              <input
                type="radio"
                id="scope-create-own-sales"
                formControlName="salesVisibilityScope"
                value="OwnSalesOnly"
                class="w-5 h-5 mt-0.5 accent-[#17191C] dark:accent-[#E9FF78] cursor-pointer shrink-0"
              />
              <div class="flex-1">
                <div class="flex items-center justify-between">
                  <span class="text-sm font-bold text-[#111315] dark:text-[#F3F5F3]">مبيعاته وأرباحه فقط</span>
                  <span class="text-[10px] px-2 py-0.5 rounded-full bg-[#10B981]/15 text-[#065F46] dark:text-[#34D399] border border-[#10B981]/30 font-bold">
                    موصى به (أمان أعلى)
                  </span>
                </div>
                <p class="text-xs text-[#4B5563] dark:text-[#AAB8AF] mt-1 leading-relaxed">
                  يقتصر وصول المستخدم على فواتير المبيعات الخاصة به فقط وسجل مبيعاته وأرباحها، ولا يمكنه رؤية مبيعات أو أرباح زملائه في المتجر.
                </p>
                <ul class="text-[11px] text-[#4B5563] dark:text-[#AAB8AF]/90 mt-2 space-y-1 list-disc list-inside">
                  <li>فواتير المبيعات الصادرة بواسطته فقط</li>
                  <li>أرباحه الشخصية وإجمالي مبيعاته الفردية</li>
                  <li>إحصائيات لوحة التحكم مقتصرة على عملياته</li>
                </ul>
              </div>
            </label>

            <!-- Option A: AllSales -->
            <label
              for="scope-create-all-sales"
              [ngClass]="form.get('salesVisibilityScope')?.value === 'AllSales'
                ? 'border-[#17191C] dark:border-[#E9FF78] bg-[#E9FF78]/15 dark:bg-[#E9FF78]/10 ring-1 ring-[#17191C]/20 dark:ring-[#E9FF78]/30 shadow-sm'
                : 'border-[#D0DCD2] dark:border-[#2D3339] bg-[#F9FAF9] dark:bg-[#121417] hover:border-[#9BAAA0] dark:hover:border-[#404951] hover:bg-white dark:hover:bg-[#181C20]'"
              class="h-full p-4 rounded-xl border cursor-pointer transition-all flex items-start gap-3.5 select-none relative focus-within:ring-2 focus-within:ring-[#17191C] dark:focus-within:ring-[#E9FF78]"
            >
              <input
                type="radio"
                id="scope-create-all-sales"
                formControlName="salesVisibilityScope"
                value="AllSales"
                class="w-5 h-5 mt-0.5 accent-[#17191C] dark:accent-[#E9FF78] cursor-pointer shrink-0"
              />
              <div class="flex-1">
                <div class="flex items-center justify-between">
                  <span class="text-sm font-bold text-[#111315] dark:text-[#F3F5F3]">كافة مبيعات وأرباح المتجر</span>
                  <span class="text-[10px] px-2 py-0.5 rounded-full bg-[#E9FF78]/30 dark:bg-[#E9FF78]/20 text-[#111315] dark:text-[#E9FF78] border border-transparent dark:border-[#E9FF78]/40 font-bold">
                    وصول موسع
                  </span>
                </div>
                <p class="text-xs text-[#4B5563] dark:text-[#AAB8AF] mt-1 leading-relaxed">
                  يمكن للمستخدم استعراض كافة فواتير المبيعات داخل المتجر، وتقارير أرباح المتجر الكلية، والإحصائيات الشاملة لكافة الموظفين.
                </p>
                <ul class="text-[11px] text-[#4B5563] dark:text-[#AAB8AF]/90 mt-2 space-y-1 list-disc list-inside">
                  <li>كافة فواتير المبيعات لجميع الموظفين بالفرع</li>
                  <li>تقارير الأرباح والمبيعات الإجمالية للمتجر</li>
                  <li>إحصائيات لوحة التحكم الشاملة للفرع</li>
                </ul>
              </div>
            </label>
          </div>
        </div>

        <!-- Section 3: Permissions / Sections Selection -->
        <div class="p-6 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D0DCD2]/60 dark:border-[#2D3339]/60">
            <div class="flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full bg-[#17191C] dark:bg-[#E9FF78]"></span>
              <div>
                <h2 class="text-sm md:text-base font-bold text-[#111315] dark:text-[#F3F5F3]">صلاحيات الأقسام المسموح بها في القائمة الجانبية</h2>
                <p class="text-xs text-[#5A6860] dark:text-[#AAB8AF] mt-0.5">
                  تحديد القسم يمنح كامل الإمكانيات والعمليات بداخله. اختر الأقسام التي يحق لهذا المستخدم الوصول إليها.
                </p>
              </div>
            </div>

            @if (form.get('role')?.value !== 'Admin') {
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  (click)="selectAllSections()"
                  class="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#17191C] dark:bg-[#E9FF78]/15 text-[#E9FF78] hover:bg-[#2A2E33] dark:hover:bg-[#E9FF78]/25 border border-transparent dark:border-[#E9FF78]/30 transition-colors cursor-pointer"
                >
                  تحديد الكل
                </button>
                <button
                  type="button"
                  (click)="deselectAllSections()"
                  class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#E9EFEB] dark:bg-[#24272C] text-[#5A6860] dark:text-[#AAB8AF] hover:text-[#111315] dark:hover:text-[#F3F5F3] hover:bg-[#DFE7E1] dark:hover:bg-[#2C3036] border border-[#D0DCD2] dark:border-[#2D3339] transition-colors cursor-pointer"
                >
                  إلغاء التحديد
                </button>
              </div>
            }
          </div>

          <!-- Admin Notice Banner -->
          @if (form.get('role')?.value === 'Admin') {
            <div class="p-4 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-3">
              <svg class="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/>
              </svg>
              <div>
                <p class="font-bold">دور المشرف العام (Admin)</p>
                <p class="text-[#5A6860] dark:text-[#AAB8AF] mt-0.5">حسابات المشرف العام تمتلك وصولاً كاملاً وتلقائياً لكافة أقسام النظام والوظائف الإدارية.</p>
              </div>
            </div>
          } @else {
            <!-- Sections Checkbox Grid -->
            @if (isLoadingSections()) {
              <div class="p-8 text-center text-[#5A6860] dark:text-[#AAB8AF] flex flex-col items-center justify-center gap-2">
                <div class="w-6 h-6 border-2 border-[#17191C] dark:border-[#E9FF78] border-t-transparent rounded-full animate-spin"></div>
                <p class="text-xs">جاري تحميل أقسام النظام المتاحة...</p>
              </div>
            } @else {
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-stretch">
                @for (sec of sections(); track sec.key) {
                  <label
                    [for]="'section-checkbox-' + sec.key"
                    [ngClass]="isSectionSelected(sec.key)
                      ? 'bg-[#E9FF78]/15 dark:bg-[#E9FF78]/10 border-[#17191C] dark:border-[#E9FF78] ring-1 ring-[#17191C]/20 dark:ring-[#E9FF78]/30 shadow-sm'
                      : 'bg-[#F9FAF9] dark:bg-[#121417] border-[#D0DCD2] dark:border-[#2D3339] hover:border-[#9BAAA0] dark:hover:border-[#404951] hover:bg-white dark:hover:bg-[#181C20]'"
                    class="h-full p-4 rounded-xl border cursor-pointer select-none transition-all flex items-start gap-3.5 group focus-within:ring-2 focus-within:ring-[#17191C] dark:focus-within:ring-[#E9FF78]"
                  >
                    <div class="pt-0.5 shrink-0">
                      <input
                        type="checkbox"
                        [id]="'section-checkbox-' + sec.key"
                        [name]="'section_' + sec.key"
                        [checked]="isSectionSelected(sec.key)"
                        (change)="toggleSection(sec.key)"
                        class="w-5 h-5 accent-[#17191C] dark:accent-[#E9FF78] rounded cursor-pointer transition-transform"
                      />
                    </div>
                    <div class="flex-1 flex flex-col justify-between min-h-[56px]">
                      <div>
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-sm font-bold text-[#111315] dark:text-[#F3F5F3] group-hover:text-black dark:group-hover:text-white">
                            {{ sec.title }}
                          </span>
                          @if (isSectionSelected(sec.key)) {
                            <span class="text-[11px] px-2 py-0.5 rounded-full bg-[#17191C] dark:bg-[#E9FF78]/20 text-[#E9FF78] border border-transparent dark:border-[#E9FF78]/40 font-bold inline-flex items-center gap-1 shrink-0">
                              <svg class="w-3 h-3 text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7" />
                              </svg>
                              <span>مُفعل</span>
                            </span>
                          }
                        </div>
                        <p class="text-xs leading-relaxed mt-1 text-[#4B5563] dark:text-[#AAB8AF]">
                          {{ sec.description }}
                        </p>
                      </div>
                    </div>
                  </label>
                }
              </div>

              <!-- Selected Count Pill -->
              <div class="pt-3 border-t border-[#D0DCD2]/60 dark:border-[#2D3339]/60 flex items-center justify-between text-xs text-[#5A6860] dark:text-[#AAB8AF]">
                <span class="font-medium">
                  تم تحديد <strong class="text-[#111315] dark:text-[#F3F5F3]">{{ selectedSections().length }}</strong> من أصل {{ sections().length }} قسم
                </span>
                @if (selectedSections().length === 0) {
                  <span class="text-[#DC2626] dark:text-[#EF4444] font-semibold flex items-center gap-1.5">
                    <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
                    </svg>
                    <span>تنبيه: لم يتم اختيار أي قسم، لن تظهر أي عناصر في القائمة الجانبية للمستخدم.</span>
                  </span>
                }
              </div>
            }
          }
        </div>

        <!-- Form Actions Bar -->
        <div class="flex items-center justify-end gap-3 p-4 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm">
          <button
            type="button"
            (click)="onCancel()"
            [disabled]="isSubmitting()"
            class="min-h-[40px] px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-[#5A6860] dark:text-[#AAB8AF] hover:text-[#111315] dark:hover:text-[#F3F5F3] hover:bg-[#E9EFEB] dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            إلغاء والعودة
          </button>

          <button
            type="submit"
            [disabled]="form.invalid || isSubmitting()"
            class="min-h-[40px] px-6 py-2 rounded-xl text-xs sm:text-sm font-bold text-[#111315] bg-[#E9FF78] hover:bg-[#D7EE58] disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md hover:shadow-lg inline-flex items-center gap-2 cursor-pointer"
          >
            @if (isSubmitting()) {
              <div class="w-4 h-4 border-2 border-[#111315] border-t-transparent rounded-full animate-spin"></div>
              <span>جاري الحفظ والإنشاء...</span>
            } @else {
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
              </svg>
              <span>إنشاء وحفظ المستخدم</span>
            }
          </button>
        </div>
      </form>
    </div>
  `
})
export class UserCreateComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly usersService = inject(UsersService);
  private readonly toast = inject(ToastService);
  private readonly confirmationService = inject(ConfirmationService);

  readonly isSubmitting = signal<boolean>(false);
  readonly isLoadingSections = signal<boolean>(false);
  readonly errorMessage = signal<string>('');
  readonly showPassword = signal<boolean>(false);
  readonly selectedSections = signal<string[]>(['Sales']);
  readonly sections = signal<SectionMetadataDto[]>([]);

  form!: FormGroup;

  ngOnInit(): void {
    this.initForm();
    this.loadSections();
  }

  private initForm(): void {
    this.form = this.fb.group({
      fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      phoneNumber: ['', [Validators.required, Validators.pattern(/^(?:\+?20|0020)?0?1[0125][0-9]{8}$/)]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      role: ['User', [Validators.required]],
      salesVisibilityScope: ['OwnSalesOnly', [Validators.required]]
    });
    this.selectedSections.set(['Sales']);
    this.showPassword.set(false);
  }

  private loadSections(): void {
    this.isLoadingSections.set(true);
    this.usersService.getSections().subscribe({
      next: (data) => {
        if (data && data.length > 0) {
          this.sections.set(data);
        } else {
          this.sections.set(this.getDefaultSections());
        }
        this.isLoadingSections.set(false);
      },
      error: () => {
        // Graceful fallback to default system sections
        this.sections.set(this.getDefaultSections());
        this.isLoadingSections.set(false);
      }
    });
  }

  private getDefaultSections(): SectionMetadataDto[] {
    return [
      { key: 'Dashboard', title: 'لوحة التحكم', description: 'مؤشرات الأداء اليومية، حجم المبيعات، ومخططات التدفق المالي.' },
      { key: 'Sales', title: 'المبيعات ونقاط البيع', description: 'نقطة البيع (الكاشير)، سجل المبيعات، فواتير الأجل، والمرتجعات.' },
      { key: 'Products', title: 'دليل المنتجات والباركود', description: 'قائمة المنتجات والأسعار، توليد وطباعة الباركود، وبطاقات الأصناف.' },
      { key: 'Inventory', title: 'مراقبة المخزون والتنبيهات', description: 'تتبع كميات المخزون، تنبيهات النواقص، وجرد المستودع.' },
      { key: 'Purchases', title: 'المشتريات والتوريد', description: 'أوامر التوريد، فواتير الشراء، ومتابعة التوريدات للمستودع.' },
      { key: 'Suppliers', title: 'سجل الموردين', description: 'دليل الموردين المعتمدين، بيانات الاتصال، والعناوين.' },
      { key: 'Categories', title: 'التصنيفات والأقسام', description: 'هيكلة تصنيفات المنتجات والأصناف والأقسام التجارية.' },
      { key: 'Customers', title: 'سجل العملاء والأرصدة', description: 'بيانات العملاء، متابعة المديونيات، وسجل الحركات المالية.' },
      { key: 'Settings', title: 'إعدادات النظام', description: 'تكوينات النظام العامة، إدارة المستخدمين، وتغيير رمز PIN.' }
    ];
  }

  toggleShowPassword(event?: MouseEvent): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.showPassword.update(show => !show);
  }

  isSectionSelected(key: string): boolean {
    return this.selectedSections().includes(key);
  }

  toggleSection(key: string): void {
    if (this.form.get('role')?.value === 'Admin') return;
    const current = this.selectedSections();
    if (current.includes(key)) {
      this.selectedSections.set(current.filter(k => k !== key));
    } else {
      this.selectedSections.set([...current, key]);
    }
  }

  selectAllSections(): void {
    this.selectedSections.set(this.sections().map(s => s.key));
  }

  deselectAllSections(): void {
    this.selectedSections.set([]);
  }

  async onCancel(): Promise<void> {
    if (this.form.dirty) {
      const confirmLeave = await this.confirmationService.confirm({
        title: 'تأكيد إلغاء العملية',
        message: 'هل أنت متأكد من إلغاء العملية؟ سيتم فقد أي بيانات قمت بإدخالها.',
        confirmText: 'نعم، ألغِ العملية',
        cancelText: 'متابعة الإدخال',
        variant: 'warning'
      });
      if (!confirmLeave) return;
    }
    this.router.navigate(['/settings/users']);
  }

  onSubmit(): void {
    if (this.form.invalid || this.isSubmitting()) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set('');

    const val = this.form.value;
    const role = val.role;
    // If role is Admin, sections are granted universally
    const assignedSections = role === 'Admin'
      ? this.sections().map(s => s.key)
      : this.selectedSections();

    this.usersService.createUser({
      fullName: val.fullName.trim(),
      phoneNumber: val.phoneNumber.trim(),
      password: val.password,
      role: role,
      assignedSections: assignedSections,
      salesVisibilityScope: val.salesVisibilityScope || 'OwnSalesOnly'
    }).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.toast.showSuccess('تم إنشاء حساب المستخدم بنجاح');
        this.router.navigate(['/settings/users']);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        const detail = err.error?.detail || err.error?.message || 'حدث خطأ أثناء إضافة المستخدم.';
        this.errorMessage.set(detail);
        this.toast.showError(detail);
      }
    });
  }
}
