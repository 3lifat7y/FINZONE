import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { UsersService } from '../../core/services/users.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { AuthService } from '../../core/services/auth.service';
import { UserSummaryDto, SectionMetadataDto, UpdateUserRequest } from '../../core/models/users.models';

@Component({
  selector: 'app-user-edit',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  template: `
    <div class="max-w-4xl mx-auto space-y-6 pb-12" dir="rtl">
      <!-- Breadcrumb Navigation Bar -->
      <nav class="flex items-center gap-2 text-xs text-[#B9AFC2] select-none" aria-label="مسار التنقل">
        <a routerLink="/dashboard" class="hover:text-[#F2BE45] transition-colors">الرئيسية</a>
        <span>/</span>
        <a routerLink="/settings" class="hover:text-[#F2BE45] transition-colors">إعدادات النظام</a>
        <span>/</span>
        <a routerLink="/settings/users" class="hover:text-[#F2BE45] transition-colors">إدارة المستخدمين</a>
        <span>/</span>
        <span class="text-[#F2BE45] font-semibold">تعديل بيانات الحساب والصلاحيات</span>
      </nav>

      <!-- Page Header Card -->
      <div class="flex flex-wrap items-center justify-between gap-4 p-6 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl">
        <div class="flex items-center gap-3.5">
          <div class="w-12 h-12 rounded-2xl bg-[#F2BE45]/15 border border-[#F2BE45]/30 flex items-center justify-center text-[#F2BE45]">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
          </div>
          <div>
            <h1 class="text-xl font-bold text-[#F4EFF8] font-sans">
              تعديل حساب المستخدم والصلاحيات
            </h1>
            <p class="text-xs text-[#B9AFC2] mt-1">
              تحديث الاسم ورقم الهاتف وكلمة المرور وحالة التنشيط وصلاحيات الأقسام في نموذج موحد كامل
            </p>
          </div>
        </div>

        <button
          type="button"
          (click)="onCancel()"
          class="min-h-[40px] px-4 py-2 rounded-xl border border-[#453157] hover:bg-white/5 text-[#B9AFC2] hover:text-[#F4EFF8] text-xs sm:text-sm font-semibold transition-all inline-flex items-center gap-2 cursor-pointer"
        >
          <svg class="w-4 h-4 rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          <span>العودة لقائمة المستخدمين</span>
        </button>
      </div>

      <!-- Loading State -->
      @if (isLoading()) {
        <div class="p-16 text-center text-[#B9AFC2] bg-[#1C1426] border border-[#453157] rounded-2xl shadow-xl flex flex-col items-center justify-center gap-3">
          <div class="w-8 h-8 border-3 border-[#F2BE45] border-t-transparent rounded-full animate-spin"></div>
          <p class="text-sm">جاري تحميل بيانات المستخدم والصلاحيات...</p>
        </div>
      } @else if (loadFailed()) {
        <div class="p-12 text-center text-[#B9AFC2] bg-[#1C1426] border border-[#EF4444]/40 rounded-2xl shadow-xl flex flex-col items-center justify-center gap-3">
          <div class="w-12 h-12 rounded-2xl bg-[#EF4444]/15 border border-[#EF4444]/30 flex items-center justify-center text-[#EF4444]">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <p class="text-sm font-bold text-[#F4EFF8]">تعذر العثور على المستخدم المطلوب</p>
          <p class="text-xs text-[#B9AFC2]">قد يكون المستخدم قد حُذف أو أن المعرف غير صحيح.</p>
          <button
            type="button"
            routerLink="/settings/users"
            class="mt-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#F2BE45] text-[#1C1426] text-xs sm:text-sm font-bold cursor-pointer"
          >
            الرجوع إلى إدارة المستخدمين
          </button>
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
                #{{ user()?.id }}
              </div>
              <div>
                <p class="text-xs text-[#B9AFC2]">المعرف ورتبة الحساب</p>
                <div class="flex items-center gap-2 mt-1">
                  <span class="text-sm font-bold text-[#F4EFF8]">{{ user()?.fullName }}</span>
                  @if (user()?.role === 'Admin') {
                    <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F2BE45]/15 text-[#F2BE45] border border-[#F2BE45]/30">
                      <svg class="w-3.5 h-3.5 text-[#F2BE45]" fill="currentColor" viewBox="0 0 20 20"><path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/></svg>
                      <span>مشرف عام (Admin)</span>
                    </span>
                  } @else {
                    <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#0284C7]/15 text-[#0369A1] dark:text-[#38BDF8] border border-[#0284C7]/30">
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
                      <span>مشغل / كاشير</span>
                    </span>
                  }
                </div>
              </div>
            </div>

            <!-- Current Activation Status Tag -->
            <div class="flex items-center gap-2">
              <span class="text-xs text-[#B9AFC2]">حالة الحساب الحالية:</span>
              @if (form.get('isActive')?.value) {
                <span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 flex items-center gap-1.5">
                  <span class="w-2 h-2 rounded-full bg-[#10B981] animate-pulse"></span>
                  <span>نشط ومفعل</span>
                </span>
              } @else {
                <span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30 flex items-center gap-1.5">
                  <span class="w-2 h-2 rounded-full bg-[#EF4444]"></span>
                  <span>معطل (محظور الدخول)</span>
                </span>
              }
            </div>
          </div>

          <!-- Section 1: Personal & Login Credentials -->
          <div class="p-6 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl space-y-4">
            <div class="flex items-center gap-2 pb-3 border-b border-[#453157]/60">
              <span class="w-2 h-2 rounded-full bg-[#F2BE45]"></span>
              <h2 class="text-sm font-bold text-[#F4EFF8]">البيانات الشخصية وبيانات تسجيل الدخول</h2>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <!-- Full Name -->
              <div>
                <label class="block text-xs font-semibold text-[#F2BE45] mb-1.5 text-right">
                  اسم المستخدم بالكامل <span class="text-[#EF4444]">*</span>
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

              <!-- Optional Password -->
              <div class="md:col-span-2">
                <label class="block text-xs font-semibold text-[#F2BE45] mb-1.5 text-right">
                  كلمة المرور الجديدة (اختياري)
                </label>
                <div class="relative flex items-center">
                  <input
                    #passwordInput
                    [type]="showPassword() ? 'text' : 'password'"
                    formControlName="password"
                    id="userEditPasswordInput"
                    dir="ltr"
                    placeholder="اتركه فارغاً للاحتفاظ بكلمة المرور الحالية"
                    class="w-full px-4 py-2.5 pl-10 bg-[#120B1A] border border-[#453157] rounded-xl text-[#F4EFF8] font-mono text-left text-sm focus:outline-none focus:border-[#F2BE45] transition-colors placeholder-[#6E5D7E]"
                    [ngClass]="{
                      'border-[#EF4444] focus:border-[#EF4444]': form.get('password')?.touched && form.get('password')?.invalid
                    }"
                  />
                  <button
                    type="button"
                    (click)="toggleShowPassword($event)"
                    (mousedown)="$event.preventDefault()"
                    class="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#B9AFC2] hover:text-[#F2BE45] focus:text-[#F2BE45] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F2BE45] p-1.5 rounded-lg transition-colors cursor-pointer"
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
                @if (form.get('password')?.touched && form.get('password')?.errors?.['minlength']) {
                  <p class="text-[11px] text-[#EF4444] mt-1 font-medium">إذا أردت تغيير كلمة المرور، يجب ألا تقل عن 8 أحرف.</p>
                } @else {
                  <p class="text-[10px] text-[#B9AFC2] mt-1">اترك هذا الحقل فارغاً إذا كنت لا ترغب في تعديل كلمة المرور الحالية.</p>
                }
              </div>
            </div>
          </div>

          <!-- Section 2: Account Activation Status -->
          <div class="p-6 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl space-y-4">
            <div class="flex items-center gap-2 pb-3 border-b border-[#453157]/60">
              <span class="w-2 h-2 rounded-full bg-[#F2BE45]"></span>
              <h2 class="text-sm font-bold text-[#F4EFF8]">حالة تنشيط الحساب</h2>
            </div>

            <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-xl bg-[#120B1A] border border-[#453157]">
              <div>
                <p class="text-xs font-bold text-[#F4EFF8]">تفعيل أو تعطيل الحساب</p>
                <p class="text-[11px] text-[#B9AFC2] mt-1">
                  تعطيل الحساب يمنع المستخدم من تسجيل الدخول فوراً مع الحفاظ على كافة فواتيره وعملياته التاريخية في النظام.
                </p>
              </div>

              <label class="relative inline-flex items-center cursor-pointer select-none">
                <input
                  type="checkbox"
                  formControlName="isActive"
                  class="sr-only peer"
                />
                <div class="w-11 h-6 bg-[#30213D] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-[#453157] after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#10B981]"></div>
                <span class="ms-3 text-xs font-semibold text-[#F4EFF8]">
                  {{ form.get('isActive')?.value ? 'حساب نشط' : 'حساب معطل' }}
                </span>
              </label>
            </div>
          </div>

          <!-- Section 3: Sales & Profit Data Visibility Scope -->
          <div class="p-6 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl space-y-4">
            <div class="flex items-center gap-2 pb-3 border-b border-[#453157]/60">
              <span class="w-2 h-2 rounded-full bg-[#F2BE45]"></span>
              <div>
                <h2 class="text-sm font-bold text-[#F4EFF8]">نطاق الوصول إلى المبيعات والأرباح</h2>
                <p class="text-xs text-[#B9AFC2] mt-0.5">
                  تحديد مستوى رؤية الفواتير والمبيعات وتقارير الأرباح المسموح بها لهذا المستخدم
                </p>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <!-- Option B: OwnSalesOnly (Default - Least Privilege) -->
              <label
                for="scope-edit-own-sales"
                [ngClass]="form.get('salesVisibilityScope')?.value === 'OwnSalesOnly'
                  ? 'border-[#F2BE45] bg-[#F2BE45]/10 ring-1 ring-[#F2BE45]/40 shadow-md'
                  : 'border-[#453157] bg-[#120B1A] hover:border-[#F2BE45]/40'"
                class="p-4 rounded-xl border cursor-pointer transition-all flex items-start gap-3.5 select-none relative"
              >
                <input
                  type="radio"
                  id="scope-edit-own-sales"
                  formControlName="salesVisibilityScope"
                  value="OwnSalesOnly"
                  class="w-5 h-5 mt-0.5 accent-[#F2BE45] cursor-pointer shrink-0"
                />
                <div class="flex-1">
                  <div class="flex items-center justify-between">
                    <span class="text-sm font-bold text-[#F4EFF8]">مبيعاته وأرباحه فقط</span>
                    <span class="text-[10px] px-2 py-0.5 rounded-full bg-[#10B981]/20 text-[#10B981] font-bold">
                      موصى به (أمان أعلى)
                    </span>
                  </div>
                  <p class="text-xs text-[#B9AFC2] mt-1 leading-relaxed">
                    يقتصر وصول المستخدم على فواتير المبيعات الخاصة به فقط وسجل مبيعاته وأرباحها، ولا يمكنه رؤية مبيعات أو أرباح زملائه في المتجر.
                  </p>
                  <ul class="text-[11px] text-[#B9AFC2]/80 mt-2 space-y-1 list-disc list-inside">
                    <li>فواتير المبيعات الصادرة بواسطته فقط</li>
                    <li>أرباحه الشخصية وإجمالي مبيعاته الفردية</li>
                    <li>إحصائيات لوحة التحكم مقتصرة على عملياته</li>
                  </ul>
                </div>
              </label>

              <!-- Option A: AllSales -->
              <label
                for="scope-edit-all-sales"
                [ngClass]="form.get('salesVisibilityScope')?.value === 'AllSales'
                  ? 'border-[#F2BE45] bg-[#F2BE45]/10 ring-1 ring-[#F2BE45]/40 shadow-md'
                  : 'border-[#453157] bg-[#120B1A] hover:border-[#F2BE45]/40'"
                class="p-4 rounded-xl border cursor-pointer transition-all flex items-start gap-3.5 select-none relative"
              >
                <input
                  type="radio"
                  id="scope-edit-all-sales"
                  formControlName="salesVisibilityScope"
                  value="AllSales"
                  class="w-5 h-5 mt-0.5 accent-[#F2BE45] cursor-pointer shrink-0"
                />
                <div class="flex-1">
                  <div class="flex items-center justify-between">
                    <span class="text-sm font-bold text-[#F4EFF8]">كافة مبيعات وأرباح المتجر</span>
                    <span class="text-[10px] px-2 py-0.5 rounded-full bg-[#F2BE45]/20 text-[#F2BE45] font-bold">
                      وصول موسع
                    </span>
                  </div>
                  <p class="text-xs text-[#B9AFC2] mt-1 leading-relaxed">
                    يمكن للمستخدم استعراض كافة فواتير المبيعات داخل المتجر، وتقارير أرباح المتجر الكلية، والإحصائيات الشاملة لكافة الموظفين.
                  </p>
                  <ul class="text-[11px] text-[#B9AFC2]/80 mt-2 space-y-1 list-disc list-inside">
                    <li>كافة فواتير المبيعات لجميع الموظفين بالفرع</li>
                    <li>تقارير الأرباح والمبيعات الإجمالية للمتجر</li>
                    <li>إحصائيات لوحة التحكم الشاملة للفرع</li>
                  </ul>
                </div>
              </label>
            </div>
          </div>

          <!-- Section 4: Sections & Permissions Selection -->
          <div class="p-6 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#453157]/60">
              <div class="flex items-center gap-2">
                <span class="w-2 h-2 rounded-full bg-[#F2BE45]"></span>
                <div>
                  <h2 class="text-sm font-bold text-[#F4EFF8]">صلاحيات الأقسام المسموح بها في القائمة الجانبية</h2>
                  <p class="text-xs text-[#B9AFC2] mt-0.5">
                    تحديد القسم يمنح كامل الإمكانيات والعمليات بداخله للمستخدم
                  </p>
                </div>
              </div>

              @if (user()?.role !== 'Admin') {
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    (click)="selectAllSections()"
                    class="px-2.5 py-1 rounded-lg text-xs font-semibold text-[#F2BE45] bg-[#F2BE45]/10 hover:bg-[#F2BE45]/20 border border-[#F2BE45]/30 transition-colors cursor-pointer"
                  >
                    تحديد الكل
                  </button>
                  <button
                    type="button"
                    (click)="deselectAllSections()"
                    class="px-2.5 py-1 rounded-lg text-xs font-semibold text-[#B9AFC2] bg-white/5 hover:bg-white/10 border border-[#453157] transition-colors cursor-pointer"
                  >
                    إلغاء التحديد
                  </button>
                </div>
              }
            </div>

            <!-- Admin Notice Banner -->
            @if (user()?.role === 'Admin') {
              <div class="p-4 rounded-xl bg-[#D99B32]/15 border border-[#D99B32]/40 text-xs text-[#F2BE45] flex items-center gap-3">
                <svg class="w-5 h-5 text-[#F2BE45] shrink-0" fill="currentColor" viewBox="0 0 20 20"><path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/></svg>
                <div>
                  <p class="font-bold">دور المشرف العام (Admin)</p>
                  <p class="text-[#B9AFC2] mt-0.5">
                    يمتلك المشرف العام وصولاً كاملاً وتلقائياً لجميع أقسام النظام والوظائف الإدارية دون الحاجة لتخصيص فردي للأقسام.
                  </p>
                </div>
              </div>
            } @else {
              <!-- Sections Checkbox Grid -->
              @if (isLoadingSections()) {
                <div class="p-8 text-center text-[#B9AFC2] flex flex-col items-center justify-center gap-2">
                  <div class="w-6 h-6 border-2 border-[#F2BE45] border-t-transparent rounded-full animate-spin"></div>
                  <p class="text-xs">جاري تحميل أقسام النظام المتاحة...</p>
                </div>
              } @else {
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  @for (sec of sections(); track sec.key) {
                    <label
                      [for]="'section-edit-checkbox-' + sec.key"
                      [ngClass]="isSectionSelected(sec.key)
                        ? 'border-[#F2BE45] bg-[#F2BE45]/15 ring-1 ring-[#F2BE45]/40 shadow-md'
                        : 'border-[#453157] bg-[#120B1A] hover:border-[#F2BE45]/40'"
                      class="p-4 rounded-xl border cursor-pointer transition-all flex items-start gap-3.5 select-none"
                    >
                      <input
                        type="checkbox"
                        [id]="'section-edit-checkbox-' + sec.key"
                        [name]="'section_' + sec.key"
                        [checked]="isSectionSelected(sec.key)"
                        (change)="toggleSection(sec.key)"
                        class="w-5 h-5 mt-0.5 accent-[#F2BE45] rounded cursor-pointer shrink-0"
                      />
                      <div class="flex-1">
                        <div class="flex items-center justify-between">
                          <span class="text-sm font-bold text-[#F4EFF8]">{{ sec.title }}</span>
                          @if (isSectionSelected(sec.key)) {
                            <span class="text-[10px] px-2 py-0.5 rounded-full bg-[#F2BE45]/20 text-[#F2BE45] font-bold flex items-center gap-1">
                              <svg class="w-3 h-3 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                              <span>مُفعل</span>
                            </span>
                          }
                        </div>
                        <p class="text-xs text-[#B9AFC2] mt-1 leading-relaxed">{{ sec.description }}</p>
                      </div>
                    </label>
                  }
                </div>

                <!-- Selected Count Pill -->
                <div class="pt-2 flex items-center justify-between text-xs text-[#B9AFC2]">
                  <span>تم تحديد {{ selectedSections().length }} من أصل {{ sections().length }} قسم</span>
                  @if (selectedSections().length === 0) {
                    <span class="text-[#EF4444] font-medium flex items-center gap-1.5">
                      <svg class="w-4 h-4 text-[#EF4444] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
                      <span>تنبيه: لم يتم اختيار أي قسم، لن تظهر أي عناصر في القائمة الجانبية للمستخدم.</span>
                    </span>
                  }
                </div>
              }
            }
          </div>

          <!-- Actions Bar -->
          <div class="flex items-center justify-end gap-3 p-4 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl">
            <button
              type="button"
              (click)="onCancel()"
              [disabled]="isSubmitting()"
              class="min-h-[40px] px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-[#B9AFC2] hover:text-[#F4EFF8] hover:bg-white/5 transition-colors cursor-pointer"
            >
              إلغاء والعودة
            </button>

            <button
              type="submit"
              [disabled]="form.invalid || isSubmitting()"
              class="min-h-[40px] px-6 py-2 rounded-xl text-xs sm:text-sm font-bold text-[#1C1426] bg-[#F2BE45] hover:bg-[#D99B32] disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg hover:shadow-[#F2BE45]/20 inline-flex items-center gap-2 cursor-pointer"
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
export class UserEditComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly usersService = inject(UsersService);
  private readonly toast = inject(ToastService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly authService = inject(AuthService);

  readonly isLoading = signal<boolean>(true);
  readonly loadFailed = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string>('');
  readonly user = signal<UserSummaryDto | null>(null);

  readonly sections = signal<SectionMetadataDto[]>([]);
  readonly isLoadingSections = signal<boolean>(true);
  readonly selectedSections = signal<string[]>([]);
  readonly showPassword = signal<boolean>(false);

  form!: FormGroup;
  userId!: number;

  ngOnInit(): void {
    this.initForm();
    const idParam = this.route.snapshot.paramMap.get('id');
    if (!idParam || isNaN(Number(idParam))) {
      this.loadFailed.set(true);
      this.isLoading.set(false);
      return;
    }

    this.userId = Number(idParam);
    this.loadSections();
    this.loadUserData();
  }

  private initForm(): void {
    this.form = this.fb.group({
      fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      phoneNumber: ['', [Validators.required, Validators.pattern(/^(?:\+?20|0020)?0?1[0125][0-9]{8}$/)]],
      password: ['', [Validators.minLength(8)]],
      isActive: [true],
      salesVisibilityScope: ['OwnSalesOnly', [Validators.required]]
    });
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
      { key: 'Categories', title: 'التصنيفات والماركات', description: 'هيكلة أصناف العطور ومستحضرات التجميل والماركات.' },
      { key: 'Customers', title: 'سجل العملاء والأرصدة', description: 'بيانات العملاء، متابعة المديونيات، وسجل الحركات المالية.' },
      { key: 'Settings', title: 'إعدادات النظام', description: 'تكوينات النظام العامة، إدارة المستخدمين، وتغيير رمز PIN.' }
    ];
  }

  private loadUserData(): void {
    this.isLoading.set(true);
    this.loadFailed.set(false);

    this.usersService.getUserById(this.userId).subscribe({
      next: (userData) => {
        this.user.set(userData);
        this.form.patchValue({
          fullName: userData.fullName,
          phoneNumber: userData.phoneNumber,
          isActive: userData.isActive,
          salesVisibilityScope: userData.salesVisibilityScope ?? 'OwnSalesOnly'
        });
        this.selectedSections.set([...(userData.assignedSections || [])]);
        this.isLoading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.isLoading.set(false);
        this.toast.showError('تعذر تحميل بيانات المستخدم المطلوب');
      }
    });
  }

  toggleShowPassword(event?: MouseEvent): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.showPassword.update(show => !show);
  }

  isSectionSelected(sectionKey: string): boolean {
    return this.selectedSections().includes(sectionKey);
  }

  toggleSection(sectionKey: string): void {
    const current = this.selectedSections();
    if (current.includes(sectionKey)) {
      this.selectedSections.set(current.filter(k => k !== sectionKey));
    } else {
      this.selectedSections.set([...current, sectionKey]);
    }
  }

  selectAllSections(): void {
    const allKeys = this.sections().map(s => s.key);
    this.selectedSections.set(allKeys);
  }

  deselectAllSections(): void {
    this.selectedSections.set([]);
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

    const payload: UpdateUserRequest = {
      fullName: val.fullName.trim(),
      phoneNumber: val.phoneNumber.trim(),
      isActive: val.isActive,
      salesVisibilityScope: val.salesVisibilityScope || 'OwnSalesOnly'
    };

    if (val.password && val.password.trim().length > 0) {
      payload.newPassword = val.password.trim();
    }

    if (this.user()?.role !== 'Admin') {
      payload.assignedSections = this.selectedSections();
    }

    this.usersService.updateUser(this.userId, payload).subscribe({
      next: (updatedUser) => {
        this.isSubmitting.set(false);
        if (Number(this.userId) === Number(this.authService.userId())) {
          this.authService.updateCurrentUserProfile({
            fullName: updatedUser.fullName,
            phoneNumber: updatedUser.phoneNumber
          });
        }
        this.toast.showSuccess('تم حفظ تعديلات المستخدم والصلاحيات بنجاح');
        this.router.navigate(['/settings/users']);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        const detail = err.error?.detail || err.error?.message || 'حدث خطأ أثناء حفظ تعديلات المستخدم.';
        this.errorMessage.set(detail);
        this.toast.showError(detail);
      }
    });
  }
}
