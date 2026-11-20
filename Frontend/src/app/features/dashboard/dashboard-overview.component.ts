import { Component, OnInit, OnDestroy, inject, signal, computed, HostListener, NgZone, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DecimalPipe, DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { interval, Subscription } from 'rxjs';
import { DashboardService } from '../../core/services/dashboard.service';
import { PosService } from '../../core/services/pos.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { TodaySalesInvoiceSummaryDto, LowStockAlertItemDto } from '../../core/models/dashboard.models';
import { SalesInvoiceDraftSummaryDto, SimpleSalesReceiptDto } from '../../core/models/pos.models';
import { SimpleReceiptModalComponent } from '../pos/simple-receipt-modal.component';
import { ActiveDraftsDrawerComponent } from '../pos/active-drafts-drawer.component';
import { DailySalesReportModalComponent } from './daily-sales-report-modal.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { CopyInvoiceButtonComponent } from '../../shared/components/copy-invoice-button/copy-invoice-button.component';

/**
 * Operational Dashboard Overview Component
 * Younes Perfumes & Cosmetics POS System
 * Features:
 * - Real-time daily gross sales & tender splits bounded by Cairo day (DEC-12).
 * - Live feed of completed sales executed today with instant receipt reprinting (DEC-07).
 * - Active terminal drafts monitoring without touching revenue (DEC-04).
 * - Low-stock alerts for products <= 5 units.
 * - 30-second silent periodic background refresh.
 * - Global hotkey F2 to jump directly to POS register.
 */
@Component({
  selector: 'app-dashboard-overview',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    DatePipe,
    FormsModule,
    RouterLink,
    SimpleReceiptModalComponent,
    ActiveDraftsDrawerComponent,
    DailySalesReportModalComponent,
    EmptyStateComponent,
    CopyInvoiceButtonComponent
  ],
  template: `
    <div class="space-y-6 select-none" dir="rtl">
      <!-- Dashboard Header -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl">
        <div class="space-y-1">
          <div class="flex items-center gap-3">
            
            <h1 class="text-xl md:text-2xl font-black text-[#F4EFF8] tracking-tight">
              لوحة العمليات اليومية
            </h1>
            <span class="px-2.5 py-0.5 rounded-full bg-[#30213D] border border-[#453157] text-xs font-mono text-[#D99B32] font-semibold whitespace-nowrap flex-shrink-0">
              توقيت القاهرة (DEC-12)
            </span>
          </div>
          <p class="text-xs md:text-sm text-[#B9AFC2]">
            ملخص مبيعات ونشاط متجر يونس للعطور ومستحضرات التجميل لهذا اليوم
          </p>
        </div>

        <!-- Quick Action & Status Controls -->
        <div class="flex flex-wrap items-center gap-2.5">
          <!-- Refresh Status Pill -->
          <button
            type="button"
            (click)="refreshData()"
            [disabled]="dashboardService.isRefreshing() || dashboardService.isLoading()"
            class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#30213D] border border-[#453157] hover:border-[#F2BE45]/60 text-xs text-[#E5DEEC] flex items-center gap-2 transition-all disabled:opacity-50"
            title="تحديث البيانات يدويًا"
          >
            <span
              class="text-sm inline-block"
              [class.animate-spin]="dashboardService.isRefreshing() || dashboardService.isLoading()"
            >
              <svg class="w-4 h-4 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
            </span>
            <span class="hidden sm:inline">
              @if (dashboardService.isRefreshing()) {
                جاري التحديث...
              } @else {
                تحديث
              }
            </span>
            @if (dashboardService.lastRefreshed(); as lr) {
              <span class="text-[10px] text-[#A69AA8] font-mono hidden md:inline">
                ({{ lr | date:'HH:mm:ss' }})
              </span>
            }
          </button>

          <!-- Primary Shortcut: New Sale (F2) — visible only when Sales section is assigned -->
          @if (authService.hasSection('Sales')) {
            <button
              type="button"
              (click)="navigateTo('/pos')"
              title="بدء فاتورة بيع جديدة (F2)"
              class="min-h-[40px] px-4 py-2 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] active:bg-[#C68923] text-[#1C1426] text-xs sm:text-sm font-bold shadow-sm transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
              <span>عملية بيع سريعة</span>
            </button>
          }

          <!-- Secondary Shortcut: Intake Purchase — visible only when Purchases section is assigned -->
          @if (authService.hasSection('Purchases')) {
            <button
              type="button"
              (click)="navigateTo('/purchases/create')"
              class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#30213D] border border-[#453157] hover:bg-[#453157] text-xs font-semibold text-[#F4EFF8] transition-all flex items-center gap-1.5 whitespace-nowrap"
            >
              <svg class="w-4 h-4 text-[#D99B32]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"/></svg>
              <span>فاتورة مشتريات</span>
            </button>
          }

          <!-- Tertiary Shortcut: Stock Check — visible only when Inventory section is assigned -->
          @if (authService.hasSection('Inventory')) {
            <button
              type="button"
              (click)="navigateTo('/inventory')"
              class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#30213D] border border-[#453157] hover:bg-[#453157] text-xs font-semibold text-[#F4EFF8] transition-all flex items-center gap-1.5 whitespace-nowrap"
            >
              <svg class="w-4 h-4 text-[#A69AA8]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>
              <span>فحص المخزون</span>
            </button>
          }
        </div>
      </div>

      <!-- Error Banner with Retry -->
      @if (dashboardService.error()) {
        <div class="p-4 rounded-xl bg-[#450A0A]/80 border border-[#EF4444] text-xs text-[#FCA5A5] flex items-center justify-between gap-3 animate-fade-in">
          <div class="flex items-center gap-2">
            <svg class="w-4 h-4 text-[#EF4444] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
            <span>{{ dashboardService.error() }}</span>
          </div>
          <button
            type="button"
            (click)="refreshData()"
            class="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#EF4444] text-white font-bold hover:bg-[#DC2626] transition-colors"
          >
            إعادة المحاولة
          </button>
        </div>
      }

      <!-- Daily Cairo Summary Metrics Cards (6-Grid) -->
      @if (dashboardService.isLoading() && !dashboardService.summary()) {
        <!-- Skeleton Loading Grid -->
        <div class="grid grid-cols-2 md:grid-cols-3 gap-3.5" [ngClass]="authService.hasSection('Sales') ? 'lg:grid-cols-6' : 'lg:grid-cols-5'">
          @for (i of (authService.hasSection('Sales') ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5]); track i) {
            <div class="h-28 rounded-2xl bg-[#30213D]/40 border border-[#453157] p-4 animate-pulse space-y-3">
              <div class="h-3 w-16 bg-[#453157] rounded"></div>
              <div class="h-6 w-24 bg-[#453157] rounded"></div>
              <div class="h-2 w-20 bg-[#453157] rounded"></div>
            </div>
          }
        </div>
      } @else {
        <div class="grid grid-cols-2 md:grid-cols-3 gap-3.5" [ngClass]="authService.hasSection('Sales') ? 'lg:grid-cols-6' : 'lg:grid-cols-5'">
          <!-- Card 1: Total Sales Today (Cairo) -->
          <div class="p-4 rounded-2xl bg-[#1C1426] border border-[#453157] border-t-4 border-t-[#F2BE45] shadow-lg flex flex-col justify-between hover:scale-[1.01] transition-transform">
            <div class="text-[11px] font-bold text-[#B9AFC2]">إجمالي مبيعات اليوم</div>
            <div class="my-2">
              <span class="text-xl lg:text-2xl font-black text-[#F2BE45] font-mono tracking-tight">
                {{ dashboardService.summary()?.totalSalesAmount || 0 | number:'1.2-2' }}
              </span>
              <span class="text-xs text-[#D99B32] font-bold mr-1">ج.م</span>
            </div>
            <div class="text-[10px] text-[#A69AA8] flex items-center justify-between">
              <span>صافي اليوم</span>
              <span class="text-[#F2BE45]">بتوقيت القاهرة</span>
            </div>
          </div>

          <!-- Card 2: Cash Tenders -->
          <div class="p-4 rounded-2xl bg-[#1C1426] border border-[#453157] border-t-4 border-t-[#22C55E] shadow-lg flex flex-col justify-between hover:scale-[1.01] transition-transform">
            <div class="text-[11px] font-bold text-[#B9AFC2]">المقبوضات النقدية</div>
            <div class="my-2">
              <span class="text-xl lg:text-2xl font-black text-[#4ADE80] font-mono tracking-tight">
                {{ dashboardService.summary()?.cashPaymentsTotal || 0 | number:'1.2-2' }}
              </span>
              <span class="text-xs text-[#22C55E] font-bold mr-1">ج.م</span>
            </div>
            <div class="text-[10px] text-[#A69AA8] flex items-center justify-between">
              <span>سيولة الخزينة</span>
              <span class="text-[#4ADE80]">نقدًا (كاش)</span>
            </div>
          </div>

          <!-- Card 3: Electronic Wallet Tenders -->
          <div class="p-4 rounded-2xl bg-[#1C1426] border border-[#453157] border-t-4 border-t-[#3B82F6] shadow-lg flex flex-col justify-between hover:scale-[1.01] transition-transform">
            <div class="text-[11px] font-bold text-[#B9AFC2]">المحافظ الإلكترونية</div>
            <div class="my-2">
              <span class="text-xl lg:text-2xl font-black text-[#60A5FA] font-mono tracking-tight">
                {{ dashboardService.summary()?.electronicWalletPaymentsTotal || 0 | number:'1.2-2' }}
              </span>
              <span class="text-xs text-[#3B82F6] font-bold mr-1">ج.م</span>
            </div>
            <div class="text-[10px] text-[#A69AA8] flex items-center justify-between">
              <span>إنستاباي / فودافون</span>
              <span class="text-[#60A5FA]">إلكتروني</span>
            </div>
          </div>

          <!-- Card 4: Remaining Credit Today -->
          <div class="p-4 rounded-2xl bg-[#1C1426] border border-[#453157] border-t-4 border-t-[#F59E0B] shadow-lg flex flex-col justify-between hover:scale-[1.01] transition-transform">
            <div class="text-[11px] font-bold text-[#B9AFC2]">المتبقي الآجل اليوم</div>
            <div class="my-2">
              <span class="text-xl lg:text-2xl font-black text-[#FCD34D] font-mono tracking-tight">
                {{ dashboardService.summary()?.totalRemainingAmount || 0 | number:'1.2-2' }}
              </span>
              <span class="text-xs text-[#F59E0B] font-bold mr-1">ج.م</span>
            </div>
            <div class="text-[10px] text-[#A69AA8] flex items-center justify-between">
              <span>فواتير آجلة</span>
              <span class="text-[#FCD34D]">ديون اليوم</span>
            </div>
          </div>

          <!-- Card 5: Invoices Count Today -->
          <div class="p-4 rounded-2xl bg-[#1C1426] border border-[#453157] border-t-4 border-t-[#A855F7] shadow-lg flex flex-col justify-between hover:scale-[1.01] transition-transform">
            <div class="text-[11px] font-bold text-[#B9AFC2]">عدد فواتير اليوم</div>
            <div class="my-2">
              <span class="text-xl lg:text-2xl font-black text-[#C084FC] font-mono tracking-tight">
                {{ dashboardService.summary()?.totalInvoicesCount || 0 }}
              </span>
              <span class="text-xs text-[#A855F7] font-bold mr-1">فاتورة</span>
            </div>
            <div class="text-[10px] text-[#A69AA8] flex items-center justify-between">
              <span>عمليات مكتملة</span>
              <span class="text-[#C084FC]">100% ناجحة</span>
            </div>
          </div>

          <!-- Card 6: Active Sales Drafts (DEC-04) — Only visible for operators with Sales permission -->
          @if (authService.hasSection('Sales')) {
            <div
              (click)="openDraftsDrawer()"
              class="p-4 rounded-2xl bg-[#1C1426] border border-[#453157] border-t-4 border-t-[#FB923C] shadow-lg flex flex-col justify-between cursor-pointer hover:border-[#FB923C] hover:scale-[1.01] transition-all group"
              title="انقر لاستعراض أو استكمال المسودات المفتوحة"
            >
              <div class="text-[11px] font-bold text-[#B9AFC2] flex items-center justify-between">
                <span>المسودات المعلقة</span>
                <svg class="w-4 h-4 text-[#FB923C] group-hover:translate-x-[-2px] transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 19a2 2 0 01-2-2V7a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1M5 19h14a2 2 0 002-2v-5a2 2 0 00-2-2H9a2 2 0 00-2 2v5a2 2 0 01-2 2z"/></svg>
              </div>
              <div class="my-2">
                <span class="text-xl lg:text-2xl font-black text-[#FDBA74] font-mono tracking-tight">
                  {{ dashboardService.activeDraftsCount() }}
                </span>
                <span class="text-xs text-[#FB923C] font-bold mr-1">مسودة</span>
              </div>
              <div class="text-[10px] text-[#A69AA8] flex items-center justify-between">
                <span>قيد الانتظار</span>
                <span class="text-[#FDBA74] underline font-semibold">استعراض المسودات</span>
              </div>
            </div>
          }
        </div>
      }

      <!-- Row 2: Today's Invoices Feed (Full-Width) — Sales section only -->
      @if (authService.hasSection('Sales')) {
      <div class="w-full space-y-4">
        <div class="p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl space-y-4">
            <!-- Table Header Bar -->
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#453157]">
              <div class="flex items-center gap-2.5">
                <h2 class="text-base font-bold text-[#F4EFF8]">فواتير اليوم المكتملة</h2>
                <span class="px-2 py-0.5 rounded-full bg-[#30213D] border border-[#453157] text-xs font-mono font-bold text-[#F2BE45]">
                  {{ filteredTodayInvoices().length }}
                </span>
                @if (dashboardService.isRefreshing()) {
                  <span class="text-[11px] text-[#F2BE45] animate-pulse flex items-center gap-1 mr-2">
                    <span>تحديث حي...</span>
                  </span>
                }
              </div>

              <!-- Print Daily Report & Search Filter -->
              <div class="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  id="print-daily-sales-report-btn"
                  (click)="openDailyReportModal()"
                  class="px-3 py-1.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] border border-[#14B8A6]/40 text-xs text-white flex items-center gap-1.5 font-bold transition-all shadow-sm cursor-pointer"
                  title="طباعة تقرير مبيعات اليوم على طابعة إيصالات 80mm"
                >
                  <svg class="w-3.5 h-3.5 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                  <span>طباعة تقرير اليوم (80mm)</span>
                </button>

                <!-- Search Filter Input -->
                <div class="w-full sm:w-56">
                  <input
                    type="text"
                    [(ngModel)]="searchQuery"
                    placeholder="بحث برقم الفاتورة أو العميل..."
                    class="w-full px-3 py-1.5 rounded-xl bg-[#30213D] border border-[#453157] text-xs text-[#F4EFF8] placeholder-[#A69AA8] focus:border-[#F2BE45] focus:outline-none transition-colors"
                  />
                </div>
              </div>
            </div>

            <!-- Invoices Feed Table -->
            @if (filteredTodayInvoices().length === 0) {
              <div class="py-12">
                <app-empty-state
                  title="لا توجد فواتير مبيعات مسجلة اليوم"
                  description="لم يتم إتمام أي عمليات بيع بتوقيت القاهرة حتى الآن، أو لا توجد نتائج مطابقة لبحثك."
                  actionLabel="بدء أول عملية بيع الآن"
                  (action)="navigateTo('/pos')"
                />
              </div>
            } @else {
              <!-- Desktop Table View -->
              <div class="hidden md:block overflow-x-auto rounded-xl border border-[#453157] touch-scroll hide-scrollbar">
                <table class="w-full text-xs text-right select-text min-w-[640px]">
                  <thead class="bg-[#30213D] text-[#D99B32] font-bold border-b border-[#453157]">
                    <tr>
                      <th class="p-3">رقم الفاتورة</th>
                      <th class="p-3">الوقت المحلي</th>
                      <th class="p-3">العميل</th>
                      <th class="p-3 text-left">الإجمالي</th>
                      <th class="p-3 text-left">المدفوع</th>
                      <th class="p-3 text-left">المتبقي</th>
                      <th class="p-3 text-center">حالة السداد</th>
                      <th class="p-3 text-center">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[#453157] text-[#E5DEEC]">
                    @for (inv of filteredTodayInvoices(); track inv.id) {
                      <tr class="hover:bg-[#30213D]/60 transition-colors">
                        <!-- Invoice Number -->
                        <td class="p-3 font-mono font-bold text-[#F4EFF8]">
                          <div class="inline-flex items-center gap-1.5">
                            <a
                              [routerLink]="['/sales', inv.id]"
                              class="hover:text-[#F2BE45] underline transition-colors"
                              title="عرض تفاصيل الفاتورة"
                            >
                              {{ inv.invoiceNumber }}
                            </a>
                            <app-copy-invoice-button [invoiceNumber]="inv.invoiceNumber" />
                          </div>
                        </td>

                        <!-- Local Cairo Time -->
                        <td class="p-3 font-mono text-[11px] text-[#B9AFC2]">
                          {{ inv.dateTimeLocal }}
                        </td>

                        <!-- Customer -->
                        <td class="p-3 text-[#F4EFF8]">
                          {{ inv.customerName || 'عميل نقدي' }}
                        </td>

                        <!-- Total Amount -->
                        <td class="p-3 font-mono font-bold text-[#F2BE45] text-left whitespace-nowrap">{{ inv.totalAmount | number:'1.2-2' }} ج.م
                        </td>

                        <!-- Paid Amount -->
                        <td class="p-3 font-mono text-[#4ADE80] text-left whitespace-nowrap">{{ inv.paidAmount | number:'1.2-2' }} ج.م
                        </td>

                        <!-- Remaining Amount -->
                        <td class="p-3 font-mono text-left whitespace-nowrap" [class.text-[#F87171]]="inv.remainingAmount > 0" [class.text-[#A69AA8]]="inv.remainingAmount === 0">
                          {{ inv.remainingAmount | number:'1.2-2' }} ج.م
                        </td>

                        <!-- Payment Status Badge -->
                        <td class="p-3 text-center">
                          @if (inv.paymentStatus === 'Paid') {
                            <span class="px-2 py-0.5 rounded-full bg-[#14532D]/60 text-[#86EFAC] text-[10px] font-bold border border-[#22C55E]/40">
                              مسددة بالكامل
                            </span>
                          } @else if (inv.paymentStatus === 'PartiallyPaid') {
                            <span class="px-2 py-0.5 rounded-full bg-[#78350F]/60 text-[#FCD34D] text-[10px] font-bold border border-[#F59E0B]/40">
                              مسددة جزئياً
                            </span>
                          } @else {
                            <span class="px-2 py-0.5 rounded-full bg-[#7F1D1D]/60 text-[#FCA5A5] text-[10px] font-bold border border-[#EF4444]/40">
                              غير مسددة
                            </span>
                          }
                        </td>

                        <!-- Actions -->
                        <td class="p-3 text-center">
                          <div class="flex items-center justify-center gap-1.5">
                            <!-- Details View -->
                            <button
                              type="button"
                              (click)="navigateTo('/sales/' + inv.id)"
                              class="min-w-[32px] min-h-[32px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#30213D] border border-[#453157] hover:border-[#F2BE45] text-[#F4EFF8] text-xs transition-colors"
                              title="عرض تفاصيل الفاتورة والمواد"
                            >
                              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                            </button>

                            <!-- Simple 9-Field Thermal Receipt Print (DEC-07) -->
                            <button
                              type="button"
                              (click)="printInvoiceReceipt(inv.id)"
                              class="min-w-[32px] min-h-[32px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs transition-colors cursor-pointer"
                              title="طباعة الإيصال البسيط (DEC-07)"
                            >
                              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                            </button>

                            <!-- Debt Collection Shortcut (If Remaining > 0) -->
                            @if (inv.remainingAmount > 0) {
                              <button
                                type="button"
                                (click)="navigateTo('/sales/credit/' + inv.id + '/pay')"
                                class="min-h-[32px] px-2.5 py-1 inline-flex items-center justify-center rounded-lg bg-[#78350F]/60 border border-[#F59E0B] hover:bg-[#F59E0B] hover:text-[#100B18] text-[#FCD34D] text-xs font-bold transition-all"
                                title="تحصيل المبلغ المتبقي"
                              >
                                سداد
                              </button>
                            }
                          </div>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>

              <!-- Mobile Cards View (< 768px) -->
              <div class="block md:hidden space-y-3">
                @for (inv of filteredTodayInvoices(); track inv.id) {
                  <div class="rounded-xl border border-[#453157] bg-[#1C1426] p-4 shadow-sm space-y-3 transition-colors">
                    <!-- Top Row: Invoice Number + Badge -->
                    <div class="flex items-center justify-between gap-2 border-b border-[#453157]/50 pb-2.5">
                      <div class="inline-flex items-center gap-1.5 font-mono font-bold text-sm text-[#F4EFF8]">
                        <a
                          [routerLink]="['/sales', inv.id]"
                          class="hover:text-[#F2BE45] underline transition-colors"
                        >
                          {{ inv.invoiceNumber }}
                        </a>
                        <app-copy-invoice-button [invoiceNumber]="inv.invoiceNumber" />
                      </div>
                      <div>
                        @if (inv.paymentStatus === 'Paid') {
                          <span class="px-2.5 py-0.5 rounded-full bg-[#14532D]/60 text-[#86EFAC] text-[11px] font-bold border border-[#22C55E]/40">
                            مسددة بالكامل
                          </span>
                        } @else if (inv.paymentStatus === 'PartiallyPaid') {
                          <span class="px-2.5 py-0.5 rounded-full bg-[#78350F]/60 text-[#FCD34D] text-[11px] font-bold border border-[#F59E0B]/40">
                            مسددة جزئياً
                          </span>
                        } @else {
                          <span class="px-2.5 py-0.5 rounded-full bg-[#7F1D1D]/60 text-[#FCA5A5] text-[11px] font-bold border border-[#EF4444]/40">
                            غير مسددة
                          </span>
                        }
                      </div>
                    </div>

                    <!-- Customer & Time -->
                    <div class="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span class="text-[#B9AFC2] block text-[11px] mb-0.5">العميل</span>
                        <span class="text-[#F4EFF8] font-medium">{{ inv.customerName || 'عميل نقدي' }}</span>
                      </div>
                      <div>
                        <span class="text-[#B9AFC2] block text-[11px] mb-0.5">الوقت المحلي</span>
                        <span class="text-[#F4EFF8] font-mono text-[11px]">{{ inv.dateTimeLocal }}</span>
                      </div>
                    </div>

                    <!-- Financials 3-column Grid -->
                    <div class="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-[#30213D]/50 border border-[#453157]/40 text-center text-xs">
                      <div>
                        <span class="text-[#B9AFC2] block text-[10px] mb-0.5">الإجمالي</span>
                        <span class="font-mono font-bold text-[#F2BE45]">{{ inv.totalAmount | number:'1.2-2' }}</span>
                      </div>
                      <div>
                        <span class="text-[#B9AFC2] block text-[10px] mb-0.5">المدفوع</span>
                        <span class="font-mono font-bold text-[#4ADE80]">{{ inv.paidAmount | number:'1.2-2' }}</span>
                      </div>
                      <div>
                        <span class="text-[#B9AFC2] block text-[10px] mb-0.5">المتبقي</span>
                        <span class="font-mono font-bold" [class.text-[#F87171]]="inv.remainingAmount > 0" [class.text-[#A69AA8]]="inv.remainingAmount === 0">
                          {{ inv.remainingAmount | number:'1.2-2' }}
                        </span>
                      </div>
                    </div>

                    <!-- Action Buttons: Touch-friendly -->
                    <div class="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        (click)="navigateTo('/sales/' + inv.id)"
                        class="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] hover:text-[#F2BE45] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 border border-[#453157]"
                      >
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                        <span>تفاصيل</span>
                      </button>

                      <button
                        type="button"
                        (click)="printInvoiceReceipt(inv.id)"
                        class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                        title="طباعة الإيصال"
                      >
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                        <span>طباعة</span>
                      </button>

                      @if (inv.remainingAmount > 0) {
                        <button
                          type="button"
                          (click)="navigateTo('/sales/credit/' + inv.id + '/pay')"
                          class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] text-[#1C1426] text-xs font-bold transition-all flex items-center justify-center gap-1 shadow-sm"
                        >
                          <span>سداد</span>
                        </button>
                      }
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        </div>
      } <!-- end @if Sales (Row 2) -->

      <!-- Row 3: Secondary Alerts & Drafts Side-by-Side (Desktop 2-columns / Mobile stacked) -->
      @if (authService.hasSection('Sales') || authService.hasSection('Inventory')) {
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        <!-- Right Section in RTL: Critical Stock Alerts — Inventory section only -->
        @if (authService.hasSection('Inventory')) {
        <div class="p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl space-y-3" [class.md:col-span-2]="!authService.hasSection('Sales')">
          <div class="flex items-center justify-between pb-2 border-b border-[#453157]">
            <div class="flex items-center gap-2">
              <svg class="w-4 h-4 text-[#EF4444] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
              <h3 class="text-sm font-bold text-[#F4EFF8]">تنبيهات المخزون الحرج</h3>
            </div>
            <span
              class="px-2 py-0.5 rounded-full text-xs font-mono font-bold"
              [class.bg-[#7F1D1D]]="dashboardService.lowStockItems().length > 0"
              [class.text-[#FCA5A5]]="dashboardService.lowStockItems().length > 0"
              [class.bg-[#30213D]]="dashboardService.lowStockItems().length === 0"
              [class.text-[#A69AA8]]="dashboardService.lowStockItems().length === 0"
            >
              {{ dashboardService.lowStockItems().length }}
            </span>
          </div>

          <p class="text-[11px] text-[#A69AA8]">
            منتجات انخفض رصيدها الفعلي إلى 5 قطع أو أقل تتطلب إعادة توريد فوري.
          </p>

          @if (dashboardService.lowStockItems().length === 0) {
            <div class="p-4 rounded-xl bg-[#30213D]/40 text-center text-xs text-[#86EFAC] space-y-1">
              <p>جميع المنتجات متوفرة بمستويات مخزون آمنة</p>
            </div>
          } @else {
            <div class="space-y-2 max-h-64 overflow-y-auto pr-1 touch-scroll hide-scrollbar">
              @for (item of dashboardService.lowStockItems(); track item.productId) {
                <div class="p-3 rounded-xl bg-[#30213D] border border-[#453157] hover:border-[#EF4444]/60 transition-colors flex items-center justify-between gap-2">
                  <div class="space-y-0.5">
                    <div class="text-xs font-bold text-[#F4EFF8] truncate max-w-[140px]" [title]="item.productName">
                      {{ item.productName }}
                    </div>
                    <div class="text-[10px] text-[#A69AA8]">
                      {{ item.categoryName || 'بدون تصنيف' }}
                    </div>
                  </div>
                  <div class="flex items-center gap-2">
                    <span
                      class="px-2 py-0.5 rounded-md font-mono font-bold text-xs"
                      [class.bg-[#7F1D1D]]="item.availableQuantity <= 2"
                      [class.text-[#FCA5A5]]="item.availableQuantity <= 2"
                      [class.bg-[#78350F]]="item.availableQuantity > 2"
                      [class.text-[#FCD34D]]="item.availableQuantity > 2"
                    >
                      {{ item.availableQuantity }} ق
                    </span>
                    <button
                      type="button"
                      (click)="navigateTo('/purchases/create')"
                      class="p-1 rounded-lg bg-[#453157] text-[#F2BE45] hover:bg-[#F2BE45] hover:text-[#100B18] text-xs transition-colors cursor-pointer"
                      title="توريد مشتريات للمنتج"
                    >
                      <svg class="w-3 h-3 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
                    </button>
                  </div>
                </div>
              }
            </div>
          }

          <button
            type="button"
            (click)="navigateTo('/inventory')"
            class="w-full py-2 rounded-xl bg-[#30213D] border border-[#453157] hover:border-[#F2BE45] text-xs font-bold text-[#E5DEEC] transition-colors cursor-pointer"
          >
            عرض سجل المخزون الشامل
          </button>
        </div>
        } <!-- end @if Inventory -->

        <!-- Left Section in RTL: POS Drafts — Sales section only -->
        @if (authService.hasSection('Sales')) {
        <div class="p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl space-y-3" [class.md:col-span-2]="!authService.hasSection('Inventory')">
          <div class="flex items-center justify-between pb-2 border-b border-[#453157]">
            <div class="flex items-center gap-2">
              <h3 class="text-sm font-bold text-[#F4EFF8]">مسودات نقطة البيع</h3>
            </div>
            <span class="px-2 py-0.5 rounded-full bg-[#78350F] text-[#FCD34D] text-xs font-mono font-bold">
              {{ dashboardService.activeDraftsCount() }}
            </span>
          </div>

          <p class="text-[11px] text-[#A69AA8]">
            مسودات معلقة محفوظة على السيرفر (DEC-04). لا تؤثر على المخزون أو إيرادات اليوم حتى إتمامها.
          </p>

          @if (dashboardService.activeDrafts().length === 0) {
            <div class="p-4 rounded-xl bg-[#30213D]/40 text-center text-xs text-[#A69AA8] space-y-1">
              <p>لا توجد مسودات مبيعات معلقة حالياً</p>
            </div>
          } @else {
            <div class="space-y-2 max-h-56 overflow-y-auto pr-1 touch-scroll hide-scrollbar">
              @for (draft of dashboardService.activeDrafts(); track draft.id) {
                <div class="p-3 rounded-xl bg-[#30213D] border border-[#453157] hover:border-[#F2BE45]/60 transition-colors flex items-center justify-between gap-2">
                  <div class="space-y-0.5">
                    <div class="inline-flex items-center gap-1.5 text-xs font-bold text-[#F4EFF8] font-mono">
                      <span>{{ draft.invoiceNumber }}</span>
                      <app-copy-invoice-button [invoiceNumber]="draft.invoiceNumber" />
                    </div>
                    <div class="text-[10px] text-[#B9AFC2]">
                      {{ draft.totalItems }} أصناف • {{ draft.totalAmount | number:'1.2-2' }} ج.م
                    </div>
                  </div>
                  <button
                    type="button"
                    (click)="onResumeDraft(draft.id)"
                    class="px-2.5 py-1 rounded-lg bg-[#F2BE45] text-[#100B18] text-[11px] font-bold hover:bg-[#D99B32] transition-colors cursor-pointer"
                  >
                    استكمال
                  </button>
                </div>
              }
            </div>
          }

          <button
            type="button"
            (click)="openDraftsDrawer()"
            class="w-full py-2 rounded-xl bg-[#30213D] border border-[#453157] hover:border-[#F2BE45] text-xs font-bold text-[#E5DEEC] transition-colors cursor-pointer"
          >
            إدارة جميع المسودات المفتوحة
          </button>
        </div>
        } <!-- end @if Sales drafts -->
      </div>
      } <!-- end @if Sales || Inventory -->
    </div>

    <!-- Active Drafts Drawer Modal — Only rendered for operators with Sales permission -->
    @if (authService.hasSection('Sales')) {
      <app-active-drafts-drawer
        [isOpen]="isDraftsDrawerOpen()"
        (closed)="closeDraftsDrawer()"
        (selectDraft)="onResumeDraft($event)"
      />
    }

    <!-- Approved 9-Field Thermal Receipt Modal (DEC-07) -->
    <app-simple-receipt-modal
      [isOpen]="isReceiptModalOpen()"
      [receipt]="activeReceipt()"
      (closed)="closeReceiptModal()"
    />

    <!-- Dedicated 80mm Daily Sales Operations Report Modal (Workflow A) -->
    <app-daily-sales-report-modal
      [isOpen]="isDailyReportModalOpen()"
      [summary]="dashboardService.summary()"
      [invoices]="filteredTodayInvoices()"
      (closed)="closeDailyReportModal()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DashboardOverviewComponent implements OnInit, OnDestroy {
  readonly dashboardService = inject(DashboardService);
  readonly authService = inject(AuthService);
  private readonly ngZone = inject(NgZone);
  private readonly posService = inject(PosService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly searchQuery = signal<string>('');
  readonly isDraftsDrawerOpen = signal<boolean>(false);
  readonly isReceiptModalOpen = signal<boolean>(false);
  readonly isDailyReportModalOpen = signal<boolean>(false);
  readonly activeReceipt = signal<SimpleSalesReceiptDto | null>(null);

  private refreshSubscription?: Subscription;

  // Filtered today invoices computed signal
  readonly filteredTodayInvoices = computed<TodaySalesInvoiceSummaryDto[]>(() => {
    const invoices = this.dashboardService.todayInvoices();
    const query = this.searchQuery().trim().toLowerCase();
    if (!query) {
      return invoices;
    }
    return invoices.filter(
      (inv) =>
        inv.invoiceNumber.toLowerCase().includes(query) ||
        (inv.customerName && inv.customerName.toLowerCase().includes(query))
    );
  });

  @HostListener('window:keydown', ['$event'])
  handleKeyboardEvent(event: KeyboardEvent): void {
    if (event.key === 'F2' && this.authService.hasSection('Sales')) {
      event.preventDefault();
      this.navigateTo('/pos');
    }
  }

  ngOnInit(): void {
    this.loadData();
    this.setupSilentRefresh();
  }

  ngOnDestroy(): void {
    if (this.refreshSubscription) {
      this.refreshSubscription.unsubscribe();
    }
  }

  loadData(): void {
    this.dashboardService.loadDashboardData(false).subscribe({
      error: () => {
        // Handled via dashboardService.error signal
      }
    });
  }

  refreshData(): void {
    this.dashboardService.loadDashboardData(true).subscribe({
      next: () => {
        this.toast.showSuccess('تم تحديث بيانات لوحة العمليات بنجاح');
      },
      error: () => {
        // Handled via dashboardService.error signal
      }
    });
  }

  private setupSilentRefresh(): void {
    // 30-second silent periodic refresh outside NgZone to eliminate background event churn
    this.ngZone.runOutsideAngular(() => {
      this.refreshSubscription = interval(30000).subscribe(() => {
        // Only poll if tab is active/visible and document is focused
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
          this.dashboardService.loadDashboardData(true).subscribe({
            error: () => {
              // Silent polling errors do not disrupt the operator
            }
          });
        }
      });
    });
  }

  navigateTo(path: string): void {
    this.router.navigateByUrl(path);
  }

  openDraftsDrawer(): void {
    if (this.authService.hasSection('Sales')) {
      this.isDraftsDrawerOpen.set(true);
    }
  }

  closeDraftsDrawer(): void {
    this.isDraftsDrawerOpen.set(false);
  }

  onResumeDraft(draftId: number): void {
    this.closeDraftsDrawer();
    this.router.navigate(['/pos', draftId]);
  }

  printInvoiceReceipt(invoiceId: number): void {
    this.posService.getSimpleReceipt(invoiceId).subscribe({
      next: (receipt) => {
        this.activeReceipt.set(receipt);
        this.isReceiptModalOpen.set(true);
      },
      error: (err) => {
        const errorMsg = err.parsedError?.detail || 'فشل في استرجاع إيصال البيع الحراري';
        this.toast.showError(errorMsg);
      }
    });
  }

  closeReceiptModal(): void {
    this.isReceiptModalOpen.set(false);
    this.activeReceipt.set(null);
  }

  openDailyReportModal(): void {
    this.isDailyReportModalOpen.set(true);
  }

  closeDailyReportModal(): void {
    this.isDailyReportModalOpen.set(false);
  }
}
