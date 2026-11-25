import {
  Component,
  OnInit,
  inject,
  signal
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { UsersService } from '../../core/services/users.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { UserSummaryDto } from '../../core/models/users.models';
import { UserPasswordResetModalComponent } from './user-password-reset-modal.component';

@Component({
  selector: 'app-users-management',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    FormsModule,
    RouterModule,
    UserPasswordResetModalComponent
  ],
  template: `
    <div class="space-y-5 pb-10" dir="rtl">
      <!-- Breadcrumb Navigation Bar -->
      <nav class="flex items-center gap-2 text-xs text-[#5A665D] dark:text-[#9BA3AF] select-none" aria-label="مسار التنقل">
        <a routerLink="/dashboard" class="hover:text-[#111315] dark:hover:text-[#E9FF78] transition-colors">الرئيسية</a>
        <span>/</span>
        <a routerLink="/settings" class="hover:text-[#111315] dark:hover:text-[#E9FF78] transition-colors">إعدادات النظام</a>
        <span>/</span>
        <span class="text-[#111315] dark:text-[#F3F5F3] font-semibold">إدارة المستخدمين</span>
      </nav>

      <!-- Screen Header Card -->
      <div class="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm">
        <div class="flex items-center gap-3.5">
          <div class="w-12 h-12 rounded-2xl bg-[#E8EDE9] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] flex items-center justify-center text-[#111315] dark:text-[#E9FF78] shrink-0">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          </div>
          <div>
            <h1 class="text-xl font-bold text-[#111315] dark:text-[#F3F5F3] font-sans flex items-center gap-2.5 flex-wrap">
              <span>إدارة المستخدمين وصلاحيات الأقسام</span>
              <span class="text-xs px-2.5 py-0.5 rounded-full bg-[#E8EDE9] dark:bg-[#25292E] text-[#111315] dark:text-[#E9FF78] border border-[#D0DCD2] dark:border-[#2D3339] font-medium">
                {{ totalCount() }} مستخدم
              </span>
            </h1>
            <p class="text-xs text-[#5A665D] dark:text-[#9BA3AF] mt-1">
              إدارة حسابات المشغلين وأرقام الهواتف وتوزيع صلاحيات الوصول إلى أقسام النظام المختلفة
            </p>
          </div>
        </div>

        <a
          routerLink="/settings/users/create"
          class="w-full sm:w-auto min-h-[40px] justify-center px-4 py-2 rounded-xl bg-[#111315] hover:bg-[#2D3339] text-white dark:bg-[#E9FF78] dark:hover:bg-[#d8ee66] dark:text-[#111315] text-xs sm:text-sm font-bold transition-all shadow-sm inline-flex items-center gap-2 cursor-pointer"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
          </svg>
          <span>إضافة مستخدم جديد</span>
        </a>
      </div>

      <!-- Filters & Search Toolbar -->
      <div class="p-4 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm flex flex-wrap items-center justify-between gap-3">
        <!-- Search Input -->
        <div class="relative flex-1 min-w-[240px] max-w-md">
          <input
            type="text"
            [ngModel]="searchQuery()"
            (ngModelChange)="onSearchChange($event)"
            placeholder="بحث بالاسم أو رقم الهاتف..."
            class="w-full px-4 py-2.5 pr-10 bg-[#F8FAF8] dark:bg-[#111315] border border-[#D0DCD2] dark:border-[#2D3339] rounded-xl text-[#111315] dark:text-[#F3F5F3] text-sm focus:outline-none focus:border-[#111315] dark:focus:border-[#E9FF78] placeholder-[#829185] dark:placeholder-[#6B7280]"
          />
          <div class="absolute right-3 top-1/2 -translate-y-1/2 text-[#5A665D] dark:text-[#9BA3AF]">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
        </div>

        <!-- Status Filter Buttons -->
        <div class="flex items-center gap-1.5 p-1 bg-[#F8FAF8] dark:bg-[#111315] border border-[#D0DCD2] dark:border-[#2D3339] rounded-xl text-xs">
          <button
            type="button"
            (click)="setStatusFilter(undefined)"
            [ngClass]="statusFilter() === undefined ? 'bg-[#111315] text-white dark:bg-[#E9FF78] dark:text-[#111315] font-bold shadow-sm' : 'text-[#5A665D] dark:text-[#9BA3AF] hover:text-[#111315] dark:hover:text-[#F3F5F3]'"
            class="px-3 py-1.5 rounded-lg transition-all cursor-pointer"
          >
            الكل
          </button>
          <button
            type="button"
            (click)="setStatusFilter(true)"
            [ngClass]="statusFilter() === true ? 'bg-[#10B981] text-white font-bold' : 'text-[#5A665D] dark:text-[#9BA3AF] hover:text-[#111315] dark:hover:text-[#F3F5F3]'"
            class="px-3 py-1.5 rounded-lg transition-all cursor-pointer"
          >
            نشط فقط
          </button>
          <button
            type="button"
            (click)="setStatusFilter(false)"
            [ngClass]="statusFilter() === false ? 'bg-[#EF4444] text-white font-bold' : 'text-[#5A665D] dark:text-[#9BA3AF] hover:text-[#111315] dark:hover:text-[#F3F5F3]'"
            class="px-3 py-1.5 rounded-lg transition-all cursor-pointer"
          >
            معطل فقط
          </button>
        </div>
      </div>

      <!-- Users Container Card -->
      <div class="bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] rounded-2xl shadow-sm overflow-hidden">
        @if (isLoading() && users().length === 0) {
          <div class="p-12 text-center text-[#5A665D] dark:text-[#9BA3AF] flex flex-col items-center justify-center gap-3">
            <div class="w-8 h-8 border-3 border-[#111315] dark:border-[#E9FF78] border-t-transparent rounded-full animate-spin"></div>
            <p class="text-sm">جاري تحميل بيانات المستخدمين...</p>
          </div>
        } @else if (users().length === 0) {
          <div class="p-12 text-center text-[#5A665D] dark:text-[#9BA3AF] flex flex-col items-center justify-center gap-2">
            <svg class="w-12 h-12 text-[#829185] dark:text-[#6B7280]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            <p class="text-sm font-semibold text-[#111315] dark:text-[#F3F5F3]">لم يتم العثور على أي مستخدمين</p>
            <p class="text-xs text-[#829185] dark:text-[#6B7280]">جرّب تغيير عبارة البحث أو الفلتر أعلاه</p>
          </div>
        } @else {
          <!-- Desktop Table Presentation (Visible on md screens and larger: >= 768px) -->
          <div class="hidden md:block overflow-x-auto">
            <table class="w-full text-right text-xs">
              <thead class="bg-[#F3F5F3] dark:bg-[#181B1E] border-b border-[#D0DCD2] dark:border-[#2D3339] text-[#5A665D] dark:text-[#9BA3AF] uppercase tracking-wider font-semibold">
                <tr>
                  <th class="px-5 py-3.5">المستخدم</th>
                  <th class="px-5 py-3.5">رقم الهاتف</th>
                  <th class="px-5 py-3.5">الدور</th>
                  <th class="px-5 py-3.5">نطاق المبيعات</th>
                  <th class="px-5 py-3.5">الأقسام المصرح بها</th>
                  <th class="px-5 py-3.5">الحالة</th>
                  <th class="px-5 py-3.5">تاريخ الإنشاء</th>
                  <th class="px-5 py-3.5 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#D0DCD2]/60 dark:divide-[#2D3339]/60">
                @for (user of users(); track user.id) {
                  <tr class="hover:bg-[#F8FAF8] dark:hover:bg-[#25292E]/40 transition-colors">
                    <!-- User Name & ID -->
                    <td class="px-5 py-4">
                      <div class="flex items-center gap-2.5">
                        <div
                          [ngClass]="user.role === 'Admin' ? 'bg-[#E9FF78]/30 dark:bg-[#E9FF78]/15 text-[#111315] dark:text-[#E9FF78] border-[#D0DCD2] dark:border-[#E9FF78]/30' : 'bg-[#F3F5F3] dark:bg-[#25292E] text-[#5A665D] dark:text-[#9BA3AF] border-[#D0DCD2] dark:border-[#2D3339]'"
                          class="w-9 h-9 rounded-xl border flex items-center justify-center font-bold text-xs shrink-0"
                        >
                          {{ user.fullName.charAt(0) || 'م' }}
                        </div>
                        <div>
                          <div class="font-bold text-sm text-[#111315] dark:text-[#F3F5F3] flex items-center gap-1.5">
                            <span>{{ user.fullName }}</span>
                            @if (isCurrentLoggedInUser(user.id)) {
                              <span class="text-[10px] px-1.5 py-0.5 rounded bg-[#E9FF78]/30 dark:bg-[#E9FF78]/20 text-[#111315] dark:text-[#E9FF78] font-normal">
                                أنت
                              </span>
                            }
                          </div>
                          <div class="text-[11px] text-[#829185] dark:text-[#6B7280] mt-0.5">
                            #{{ user.id }}
                          </div>
                        </div>
                      </div>
                    </td>

                    <!-- Phone Number -->
                    <td class="px-5 py-4 font-mono text-sm text-[#111315] dark:text-[#F3F5F3]" dir="ltr">
                      {{ user.phoneNumber }}
                    </td>

                    <!-- Role -->
                    <td class="px-5 py-4">
                      @if (user.role === 'Admin' || user.role === 'TenantOwner') {
                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-[#E9FF78]/25 dark:bg-[#E9FF78]/15 text-[#111315] dark:text-[#E9FF78] border border-[#D0DCD2] dark:border-[#E9FF78]/30">
                          <svg class="w-3.5 h-3.5 text-[#111315] dark:text-[#E9FF78]" fill="currentColor" viewBox="0 0 20 20"><path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/></svg>
                          <span>مشرف عام</span>
                        </span>
                      } @else {
                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#0284C7]/15 text-[#0369A1] dark:text-[#38BDF8] border border-[#0284C7]/30">
                          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
                          <span>مشغل / كاشير</span>
                        </span>
                      }
                    </td>

                    <!-- Sales Visibility Scope -->
                    <td class="px-5 py-4">
                      @if (user.role === 'Admin' || user.salesVisibilityScope === 'AllSales') {
                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#E9FF78]/25 dark:bg-[#E9FF78]/15 text-[#111315] dark:text-[#E9FF78] border border-[#D0DCD2] dark:border-[#E9FF78]/30">
                          <svg class="w-3.5 h-3.5 text-[#111315] dark:text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          <span>كافة المبيعات</span>
                        </span>
                      } @else {
                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#8B5CF6]/15 text-[#7C3AED] dark:text-[#A78BFA] border border-[#8B5CF6]/30">
                          <svg class="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#A78BFA]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                          </svg>
                          <span>مبيعاته فقط</span>
                        </span>
                      }
                    </td>

                    <!-- Sections -->
                    <td class="px-5 py-4">
                      @if (user.role === 'Admin') {
                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                          <svg class="w-3.5 h-3.5 text-[#10B981]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                          <span>وصول كامل لكافة الأقسام</span>
                        </span>
                      } @else if (user.assignedSections && user.assignedSections.length > 0) {
                        <div class="flex flex-wrap gap-1 max-w-xs">
                          @for (sec of user.assignedSections; track sec) {
                            <span class="px-2 py-0.5 rounded text-[10px] font-medium bg-[#F3F5F3] dark:bg-[#25292E] text-[#111315] dark:text-[#F3F5F3] border border-[#D0DCD2] dark:border-[#2D3339]">
                              {{ getSectionLabel(sec) }}
                            </span>
                          }
                        </div>
                      } @else {
                        <span class="text-[11px] text-[#EF4444] italic">
                          لا توجد أقسام مصرح بها
                        </span>
                      }
                    </td>

                    <!-- Status -->
                    <td class="px-5 py-4">
                      @if (user.isActive) {
                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                          <span class="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse"></span>
                          <span>نشط</span>
                        </span>
                      } @else {
                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30">
                          <span class="w-1.5 h-1.5 rounded-full bg-[#EF4444]"></span>
                          <span>معطل</span>
                        </span>
                      }
                    </td>

                    <!-- Created At -->
                    <td class="px-5 py-4 text-[#5A665D] dark:text-[#9BA3AF] text-xs">
                      {{ user.createdAtUtc | date:'yyyy/MM/dd' }}
                    </td>

                    <!-- Actions -->
                    <td class="px-5 py-4 text-center">
                      <div class="flex items-center justify-center gap-1">
                        <!-- Edit Button (Dedicated Page) -->
                        <a
                          [routerLink]="['/settings/users', user.id, 'edit']"
                          title="تعديل البيانات الأساسية"
                          class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] p-1.5 rounded-lg text-[#5A665D] dark:text-[#9BA3AF] hover:text-[#111315] dark:hover:text-[#E9FF78] hover:bg-[#F3F5F3] dark:hover:bg-[#25292E] transition-colors inline-flex items-center justify-center cursor-pointer"
                        >
                          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </a>

                        <!-- Sections Button (Dedicated Page) -->
                        @if (user.role === 'Admin') {
                          <span
                            title="المشرف العام يمتلك وصولاً كاملاً تلقائياً"
                            class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] p-1.5 rounded-lg text-[#5A665D] dark:text-[#9BA3AF] opacity-30 cursor-not-allowed inline-flex items-center justify-center"
                          >
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                            </svg>
                          </span>
                        } @else {
                          <a
                            [routerLink]="['/settings/users', user.id, 'permissions']"
                            title="تعديل صلاحيات الأقسام"
                            class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] p-1.5 rounded-lg text-[#5A665D] dark:text-[#9BA3AF] hover:text-[#111315] dark:hover:text-[#E9FF78] hover:bg-[#F3F5F3] dark:hover:bg-[#25292E] transition-colors inline-flex items-center justify-center cursor-pointer"
                          >
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                            </svg>
                          </a>
                        }

                        <!-- Password Reset Button -->
                        <button
                          type="button"
                          (click)="openResetPasswordModal(user)"
                          title="إعادة تعيين كلمة المرور"
                          class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] p-1.5 rounded-lg text-[#5A665D] dark:text-[#9BA3AF] hover:text-[#111315] dark:hover:text-[#E9FF78] hover:bg-[#F3F5F3] dark:hover:bg-[#25292E] transition-colors inline-flex items-center justify-center cursor-pointer"
                        >
                          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                          </svg>
                        </button>

                        <!-- Status Toggle Button -->
                        <button
                          type="button"
                          (click)="confirmToggleStatus(user)"
                          [disabled]="isCurrentLoggedInUser(user.id)"
                          [title]="user.isActive ? 'تعطيل الحساب' : 'تفعيل الحساب'"
                          [ngClass]="[
                            isCurrentLoggedInUser(user.id) ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer',
                            user.isActive ? 'text-[#EF4444] hover:bg-[#EF4444]/10' : 'text-[#10B981] hover:bg-[#10B981]/10'
                          ]"
                          class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] p-1.5 rounded-lg transition-colors inline-flex items-center justify-center"
                        >
                          @if (user.isActive) {
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                            </svg>
                          } @else {
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                          }
                        </button>

                        <!-- Delete User Button -->
                        <button
                          type="button"
                          (click)="confirmDeleteUser(user)"
                          [disabled]="isCurrentLoggedInUser(user.id)"
                          title="حذف حساب المستخدم"
                          [ngClass]="[
                            isCurrentLoggedInUser(user.id) ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer hover:bg-[#EF4444]/10 text-[#5A665D] dark:text-[#9BA3AF] hover:text-[#EF4444]'
                          ]"
                          class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] p-1.5 rounded-lg transition-colors inline-flex items-center justify-center"
                        >
                          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Mobile Cards Presentation (Strictly visible on mobile viewports < 768px: 320px, 375px, 390px, 430px) -->
          <div class="block md:hidden p-3.5 space-y-3.5" data-testid="mobile-user-cards">
            @for (user of users(); track user.id) {
              <div class="bg-[#F8FAF8] dark:bg-[#181B1E] border border-[#D0DCD2] dark:border-[#2D3339] rounded-2xl p-4 space-y-3 shadow-sm overflow-hidden">
                <!-- Card Header: Avatar, Name, ID, Badges -->
                <div class="flex items-start justify-between gap-3">
                  <div class="flex items-center gap-3 min-w-0">
                    <div
                      [ngClass]="user.role === 'Admin' ? 'bg-[#E9FF78]/30 dark:bg-[#E9FF78]/15 text-[#111315] dark:text-[#E9FF78] border-[#D0DCD2] dark:border-[#E9FF78]/30' : 'bg-[#F3F5F3] dark:bg-[#25292E] text-[#5A665D] dark:text-[#9BA3AF] border-[#D0DCD2] dark:border-[#2D3339]'"
                      class="w-11 h-11 rounded-2xl border flex items-center justify-center font-bold text-sm shrink-0"
                    >
                      {{ user.fullName.charAt(0) || 'م' }}
                    </div>
                    <div class="min-w-0">
                      <div class="font-bold text-sm text-[#111315] dark:text-[#F3F5F3] flex items-center gap-1.5 flex-wrap">
                        <span class="truncate">{{ user.fullName }}</span>
                        @if (isCurrentLoggedInUser(user.id)) {
                          <span class="text-[10px] px-1.5 py-0.5 rounded bg-[#E9FF78]/30 dark:bg-[#E9FF78]/20 text-[#111315] dark:text-[#E9FF78] font-normal shrink-0">
                            أنت
                          </span>
                        }
                      </div>
                      <div class="text-[11px] text-[#829185] dark:text-[#6B7280] mt-0.5">
                        #{{ user.id }}
                      </div>
                    </div>
                  </div>

                  <!-- Status Pill -->
                  <div class="shrink-0">
                    @if (user.isActive) {
                      <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                        <span class="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse"></span>
                        <span>نشط</span>
                      </span>
                    } @else {
                      <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30">
                        <span class="w-1.5 h-1.5 rounded-full bg-[#EF4444]"></span>
                        <span>معطل</span>
                      </span>
                    }
                  </div>
                </div>

                <!-- Role & Metadata Row -->
                <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#D0DCD2]/60 dark:border-[#2D3339]/60 text-xs text-[#5A665D] dark:text-[#9BA3AF]">
                  <!-- Role Badge -->
                  <div>
                    @if (user.role === 'Admin' || user.role === 'TenantOwner') {
                      <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E9FF78]/25 dark:bg-[#E9FF78]/15 text-[#111315] dark:text-[#E9FF78] border border-[#D0DCD2] dark:border-[#E9FF78]/30">
                        <svg class="w-3.5 h-3.5 text-[#111315] dark:text-[#E9FF78]" fill="currentColor" viewBox="0 0 20 20"><path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/></svg>
                        <span>مشرف عام</span>
                      </span>
                    } @else {
                      <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#0284C7]/15 text-[#0369A1] dark:text-[#38BDF8] border border-[#0284C7]/30">
                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
                        <span>مشغل / كاشير</span>
                      </span>
                    }
                  </div>

                  <!-- Creation Date -->
                  <div class="flex items-center gap-1 text-[11px] text-[#5A665D] dark:text-[#9BA3AF]">
                    <svg class="w-3.5 h-3.5 text-[#829185] dark:text-[#6B7280]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <span>{{ user.createdAtUtc | date:'yyyy/MM/dd' }}</span>
                  </div>
                </div>

                <!-- Phone Identifier -->
                <div class="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] text-xs">
                  <div class="flex items-center gap-2">
                    <svg class="w-4 h-4 text-[#111315] dark:text-[#E9FF78] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                    </svg>
                    <span class="text-[#5A665D] dark:text-[#9BA3AF] text-[11px]">رقم الدخول:</span>
                  </div>
                  <span class="font-mono text-xs font-bold text-[#111315] dark:text-[#F3F5F3]" dir="ltr">{{ user.phoneNumber }}</span>
                </div>

                <!-- Sales Visibility Scope Identifier -->
                <div class="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] text-xs">
                  <div class="flex items-center gap-2">
                    <svg class="w-4 h-4 text-[#111315] dark:text-[#E9FF78] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                    <span class="text-[#5A665D] dark:text-[#9BA3AF] text-[11px]">نطاق المبيعات:</span>
                  </div>
                  @if (user.role === 'Admin' || user.salesVisibilityScope === 'AllSales') {
                    <span class="text-[11px] font-semibold text-[#111315] dark:text-[#E9FF78]">كافة المبيعات</span>
                  } @else {
                    <span class="text-[11px] font-medium text-[#7C3AED] dark:text-[#A78BFA]">مبيعاته فقط</span>
                  }
                </div>

                <!-- Assigned Sections Badges -->
                <div class="space-y-1.5 pt-0.5">
                  <div class="text-[11px] text-[#5A665D] dark:text-[#9BA3AF] font-semibold">الأقسام المصرح بها:</div>
                  @if (user.role === 'Admin') {
                    <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                      <svg class="w-3.5 h-3.5 text-[#10B981]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                      <span>وصول كامل لكافة الأقسام</span>
                    </span>
                  } @else if (user.assignedSections && user.assignedSections.length > 0) {
                    <div class="flex flex-wrap gap-1">
                      @for (sec of user.assignedSections; track sec) {
                        <span class="px-2 py-0.5 rounded text-[10px] font-medium bg-white dark:bg-[#25292E] text-[#111315] dark:text-[#F3F5F3] border border-[#D0DCD2] dark:border-[#2D3339]">
                          {{ getSectionLabel(sec) }}
                        </span>
                      }
                    </div>
                  } @else {
                    <span class="text-[11px] text-[#EF4444] italic">
                      لا توجد أقسام مصرح بها
                    </span>
                  }
                </div>

                <!-- Card Actions Toolbar (Touch-friendly 40px+ buttons) -->
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#D0DCD2]/60 dark:border-[#2D3339]/60">
                  <!-- Edit Profile Link -->
                  <a
                    [routerLink]="['/settings/users', user.id, 'edit']"
                    class="min-h-[40px] px-2.5 py-2 rounded-xl bg-white dark:bg-[#1C1F23] hover:bg-[#F3F5F3] dark:hover:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-[#5A665D] dark:text-[#9BA3AF] hover:text-[#111315] dark:hover:text-[#F3F5F3] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                    <span>تعديل</span>
                  </a>

                  <!-- Permissions Link -->
                  @if (user.role !== 'Admin') {
                    <a
                      [routerLink]="['/settings/users', user.id, 'permissions']"
                      class="min-h-[40px] px-2.5 py-2 rounded-xl bg-white dark:bg-[#1C1F23] hover:bg-[#F3F5F3] dark:hover:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-[#5A665D] dark:text-[#9BA3AF] hover:text-[#111315] dark:hover:text-[#F3F5F3] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                      </svg>
                      <span>الصلاحيات</span>
                    </a>
                  }

                  <!-- Password Reset Button -->
                  <button
                    type="button"
                    (click)="openResetPasswordModal(user)"
                    class="min-h-[40px] px-2.5 py-2 rounded-xl bg-white dark:bg-[#1C1F23] hover:bg-[#F3F5F3] dark:hover:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-[#5A665D] dark:text-[#9BA3AF] hover:text-[#111315] dark:hover:text-[#F3F5F3] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                    </svg>
                    <span>كلمة المرور</span>
                  </button>

                  <!-- Status Toggle Button -->
                  <button
                    type="button"
                    (click)="confirmToggleStatus(user)"
                    [disabled]="isCurrentLoggedInUser(user.id)"
                    [ngClass]="[
                      isCurrentLoggedInUser(user.id) ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer',
                      user.isActive ? 'text-[#EF4444] hover:bg-[#EF4444]/10' : 'text-[#10B981] hover:bg-[#10B981]/10'
                    ]"
                    class="min-h-[40px] px-2.5 py-2 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    @if (user.isActive) {
                      <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                      </svg>
                      <span>تعطيل</span>
                    } @else {
                      <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <span>تفعيل</span>
                    }
                  </button>

                  <!-- Delete User Button (Mobile) -->
                  <button
                    type="button"
                    (click)="confirmDeleteUser(user)"
                    [disabled]="isCurrentLoggedInUser(user.id)"
                    [ngClass]="[
                      isCurrentLoggedInUser(user.id) ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer hover:bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                    ]"
                    class="col-span-2 sm:col-span-1 min-h-[40px] px-2.5 py-2 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <svg class="w-3.5 h-3.5 shrink-0 text-[#EF4444]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                    <span>حذف الحساب</span>
                  </button>
                </div>
              </div>
            }
          </div>
        }
      </div>

      <!-- Password Reset Modal -->
      @if (isResetPasswordModalOpen() && selectedUserForResetPassword()) {
        <app-user-password-reset-modal
          [user]="selectedUserForResetPassword()!"
          (closed)="closeResetPasswordModal()"
          (passwordReset)="onPasswordResetDone()"
        />
      }

      <!-- Status Toggle Confirmation Modal -->
      @if (isConfirmDeactivateOpen() && userToToggle()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div class="w-full max-w-md bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-xl rounded-2xl overflow-hidden p-6 space-y-4">
            <div
              [ngClass]="userToToggle()!.isActive ? 'bg-[#EF4444]/15 text-[#EF4444]' : 'bg-[#10B981]/15 text-[#10B981]'"
              class="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto"
            >
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>

            <div class="text-center space-y-1">
              <h3 class="text-lg font-bold text-[#111315] dark:text-[#F3F5F3]">
                {{ userToToggle()!.isActive ? 'تأكيد تعطيل حساب المستخدم' : 'تأكيد تفعيل حساب المستخدم' }}
              </h3>
              <p class="text-xs text-[#5A665D] dark:text-[#9BA3AF]">
                {{ userToToggle()!.isActive 
                   ? 'هل أنت متأكد من تعطيل هذا الحساب؟ لن يتمكن المستخدم من تسجيل الدخول إلى النظام حتى يُعاد تفعيله.'
                   : 'هل أنت متأكد من إعادة تفعيل هذا الحساب؟ سيتمكن المستخدم من تسجيل الدخول واستخدام صلاحياته مجدداً.' }}
              </p>
              <p class="text-sm font-semibold text-[#111315] dark:text-[#E9FF78] pt-1">
                {{ userToToggle()!.fullName }} ({{ userToToggle()!.phoneNumber }})
              </p>
            </div>

            <div class="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                (click)="cancelToggleStatus()"
                class="px-4 py-2 rounded-xl text-xs font-semibold text-[#5A665D] dark:text-[#9BA3AF] hover:text-[#111315] dark:hover:text-[#F3F5F3] hover:bg-[#F3F5F3] dark:hover:bg-[#25292E] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                (click)="executeToggleStatus()"
                [ngClass]="userToToggle()!.isActive ? 'bg-[#EF4444] hover:bg-[#DC2626]' : 'bg-[#10B981] hover:bg-[#059669]'"
                class="px-5 py-2 rounded-xl text-xs font-bold text-white shadow-md cursor-pointer"
              >
                {{ userToToggle()!.isActive ? 'نعم، تعطيل الحساب' : 'نعم، تفعيل الحساب' }}
              </button>
            </div>
          </div>
        </div>
      }

      <!-- Delete User Confirmation Modal -->
      @if (isConfirmDeleteOpen() && userToDelete()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" data-testid="delete-user-modal">
          <div class="w-full max-w-md bg-white dark:bg-[#1C1F23] border border-[#EF4444]/40 shadow-xl rounded-2xl overflow-hidden p-6 space-y-4">
            <div class="w-12 h-12 rounded-2xl bg-[#EF4444]/15 border border-[#EF4444]/30 text-[#EF4444] flex items-center justify-center mx-auto">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </div>

            <div class="text-center space-y-1.5">
              <h3 class="text-lg font-bold text-[#111315] dark:text-[#F3F5F3]">
                تأكيد حذف حساب المستخدم
              </h3>
              <p class="text-xs text-[#5A665D] dark:text-[#9BA3AF] leading-relaxed">
                هل أنت متأكد من حذف هذا الحساب نهائياً من النظام؟ لن يتمكن المستخدم من تسجيل الدخول بعد الآن، مع الحفاظ الكامل على فواتيره وسجلاته السابقة لأغراض التدقيق.
              </p>
              <div class="p-3 rounded-xl bg-[#F8FAF8] dark:bg-[#111315] border border-[#D0DCD2] dark:border-[#2D3339] text-xs space-y-0.5 mt-2">
                <div class="font-bold text-sm text-[#111315] dark:text-[#F3F5F3]">
                  {{ userToDelete()!.fullName }}
                </div>
                <div class="text-[#5A665D] dark:text-[#9BA3AF] font-mono text-[11px]" dir="ltr">
                  {{ userToDelete()!.phoneNumber }}
                </div>
                <div class="text-[10px] text-[#829185] dark:text-[#6B7280]">
                  معرف الحساب: #{{ userToDelete()!.id }}
                </div>
              </div>
            </div>

            <div class="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                (click)="cancelDeleteUser()"
                [disabled]="isDeleting()"
                class="px-4 py-2 rounded-xl text-xs font-semibold text-[#5A665D] dark:text-[#9BA3AF] hover:text-[#111315] dark:hover:text-[#F3F5F3] hover:bg-[#F3F5F3] dark:hover:bg-[#25292E] transition-colors cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                (click)="executeDeleteUser()"
                [disabled]="isDeleting()"
                class="px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#EF4444] hover:bg-[#DC2626] transition-all shadow-md flex items-center gap-2 cursor-pointer"
                data-testid="confirm-delete-user-btn"
              >
                @if (isDeleting()) {
                  <span class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                  <span>جاري الحذف...</span>
                } @else {
                  <span>نعم، حذف المستخدم</span>
                }
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `
})
export class UsersManagementComponent implements OnInit {
  private readonly usersService = inject(UsersService);
  private readonly authService = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly users = signal<UserSummaryDto[]>([]);
  readonly totalCount = signal(0);
  readonly searchQuery = signal('');
  readonly statusFilter = signal<boolean | undefined>(undefined);
  readonly isLoading = signal(false);

  // Modals
  readonly isResetPasswordModalOpen = signal(false);
  readonly selectedUserForResetPassword = signal<UserSummaryDto | null>(null);

  readonly isConfirmDeactivateOpen = signal(false);
  readonly userToToggle = signal<UserSummaryDto | null>(null);

  readonly isConfirmDeleteOpen = signal(false);
  readonly userToDelete = signal<UserSummaryDto | null>(null);
  readonly isDeleting = signal(false);

  private searchTimeout: any;

  private readonly sectionArabicMap: Record<string, string> = {
    'Dashboard': 'لوحة التحكم',
    'Sales': 'المبيعات',
    'Products': 'المنتجات',
    'Inventory': 'المخزون',
    'Purchases': 'المشتريات',
    'Suppliers': 'الموردين',
    'Categories': 'التصنيفات',
    'Customers': 'العملاء',
    'Settings': 'الإعدادات'
  };

  ngOnInit(): void {
    this.loadUsers();
  }

  loadUsers(): void {
    this.isLoading.set(true);
    const term = this.searchQuery();
    const active = this.statusFilter();

    this.usersService.getUsers(term, active, 1, 100).subscribe({
      next: (res) => {
        this.users.set(res.items);
        this.totalCount.set(res.totalCount);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.toast.showError('حدث خطأ أثناء تحميل قائمة المستخدمين');
      }
    });
  }

  onSearchChange(val: string): void {
    this.searchQuery.set(val);
    if (this.searchTimeout) {
      clearTimeout(this.searchTimeout);
    }
    this.searchTimeout = setTimeout(() => {
      this.loadUsers();
    }, 300);
  }

  setStatusFilter(status?: boolean): void {
    this.statusFilter.set(status);
    this.loadUsers();
  }

  getSectionLabel(key: string): string {
    return this.sectionArabicMap[key] || key;
  }

  isCurrentLoggedInUser(userId: number): boolean {
    return this.authService.userId() === userId;
  }

  // Reset Password
  openResetPasswordModal(user: UserSummaryDto): void {
    this.selectedUserForResetPassword.set(user);
    this.isResetPasswordModalOpen.set(true);
  }

  closeResetPasswordModal(): void {
    this.isResetPasswordModalOpen.set(false);
    this.selectedUserForResetPassword.set(null);
  }

  onPasswordResetDone(): void {
    this.closeResetPasswordModal();
  }

  // Toggle Status
  confirmToggleStatus(user: UserSummaryDto): void {
    if (this.isCurrentLoggedInUser(user.id)) {
      this.toast.showError('لا يمكنك تغيير حالة الحساب الخاص بك أثناء تسجيل الدخول');
      return;
    }
    this.userToToggle.set(user);
    this.isConfirmDeactivateOpen.set(true);
  }

  cancelToggleStatus(): void {
    this.isConfirmDeactivateOpen.set(false);
    this.userToToggle.set(null);
  }

  executeToggleStatus(): void {
    const user = this.userToToggle();
    if (!user) return;

    const newStatus = !user.isActive;
    this.usersService.toggleUserStatus(user.id, newStatus).subscribe({
      next: () => {
        this.toast.showSuccess(newStatus ? 'تم تفعيل حساب المستخدم بنجاح' : 'تم تعطيل حساب المستخدم بنجاح');
        this.cancelToggleStatus();
        this.loadUsers();
      },
      error: (err) => {
        const msg = err.error?.detail || err.error?.message || 'حدث خطأ أثناء تعديل حالة المستخدم';
        this.toast.showError(msg);
        this.cancelToggleStatus();
      }
    });
  }

  // Delete User
  confirmDeleteUser(user: UserSummaryDto): void {
    if (this.isCurrentLoggedInUser(user.id)) {
      this.toast.showError('لا يمكنك حذف الحساب الخاص بك المسجل به حالياً');
      return;
    }
    this.userToDelete.set(user);
    this.isConfirmDeleteOpen.set(true);
  }

  cancelDeleteUser(): void {
    this.isConfirmDeleteOpen.set(false);
    this.userToDelete.set(null);
    this.isDeleting.set(false);
  }

  executeDeleteUser(): void {
    const user = this.userToDelete();
    if (!user) return;

    this.isDeleting.set(true);
    this.usersService.deleteUser(user.id).subscribe({
      next: () => {
        this.toast.showSuccess(`تم حذف حساب المستخدم "${user.fullName}" بنجاح`);
        this.cancelDeleteUser();
        this.loadUsers();
      },
      error: (err) => {
        this.isDeleting.set(false);
        const msg = err.error?.detail || err.parsedError?.detail || err.error?.message || 'حدث خطأ أثناء حذف حساب المستخدم';
        this.toast.showError(msg);
      }
    });
  }
}
