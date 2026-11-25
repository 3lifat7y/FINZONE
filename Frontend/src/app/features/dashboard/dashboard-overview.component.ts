import { Component, OnInit, OnDestroy, inject, signal, computed, effect, HostListener, NgZone, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DecimalPipe, DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { interval, Subscription } from 'rxjs';
import { DashboardService } from '../../core/services/dashboard.service';
import { PosService } from '../../core/services/pos.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { InventoryService } from '../../core/services/inventory.service';
import { IndustryContextService } from '../../core/services/industry-context.service';
import { InventoryBatchDto } from '../../core/models/inventory.models';
import { TodaySalesInvoiceSummaryDto, LowStockAlertItemDto } from '../../core/models/dashboard.models';
import { SalesInvoiceDraftSummaryDto, SimpleSalesReceiptDto } from '../../core/models/pos.models';
import { SimpleReceiptModalComponent } from '../pos/simple-receipt-modal.component';
import { ActiveDraftsDrawerComponent } from '../pos/active-drafts-drawer.component';
import { DailySalesReportModalComponent } from './daily-sales-report-modal.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { CopyInvoiceButtonComponent } from '../../shared/components/copy-invoice-button/copy-invoice-button.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
export interface DashboardDestination {
  id: string;
  title: string;
  subtitle: string;
  route: string;
  iconSvg: string;
  safeIconSvg?: SafeHtml;
  section: string;
  adminOnly?: boolean;
}

export interface DashboardGroup {
  id: string;
  title: string;
  iconSvg: string;
  safeIconSvg?: SafeHtml;
  destinations: DashboardDestination[];
}

/**
 * Operational Dashboard Overview Component
 * FINZONE POS System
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
    CopyInvoiceButtonComponent, StoreCurrencyPipe],
  template: `
    <div class="space-y-6 select-none" dir="rtl">
      <!-- Dashboard Header -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm">
        <div class="space-y-1">
          <div class="flex items-center gap-3">
            <h1 class="text-xl md:text-2xl font-black text-[#111315] dark:text-[#F4EFF8] tracking-tight">
              لوحة العمليات اليومية
            </h1>
            <span class="px-2.5 py-0.5 rounded-full bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-xs font-mono text-amber-700 dark:text-[#D99B32] font-semibold whitespace-nowrap flex-shrink-0">
              توقيت القاهرة (DEC-12)
            </span>
          </div>
          <p class="text-xs md:text-sm text-[#555E57] dark:text-[#B9AFC2]">
            ملخص مبيعات ونشاط المتجر لهذا اليوم
          </p>
        </div>

        <!-- Quick Action & Status Controls -->
        <div class="flex flex-wrap items-center gap-2.5">
          <!-- Refresh Status Pill -->
          <button
            type="button"
            (click)="refreshData()"
            [disabled]="dashboardService.isRefreshing() || dashboardService.isLoading()"
            class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] hover:border-[#E9FF78] dark:hover:border-[#E9FF78]/60 text-xs text-[#111315] dark:text-[#E5DEEC] flex items-center gap-2 transition-all disabled:opacity-50 cursor-pointer shadow-sm"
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
              <span class="text-[10px] text-[#737C75] dark:text-[#A69AA8] font-mono hidden md:inline">
                ({{ lr | date:'HH:mm:ss' }})
              </span>
            }
          </button>

          <!-- Primary Shortcut: New Sale (F2) — visible only when Sales section is assigned -->
          @if (authService.hasSection('Sales')) {
            <button
              type="button"
              (click)="onQuickSale()"
              title="بدء فاتورة بيع جديدة (F2)"
              class="min-h-[40px] px-4 py-2 rounded-xl bg-[#E9FF78] hover:bg-[#d8f060] active:bg-[#c8e050] text-[#111315] text-xs sm:text-sm font-bold shadow-sm transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap"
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
              class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-xs font-semibold text-[#111315] dark:text-[#F4EFF8] transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-sm"
            >
              <svg class="w-4 h-4 text-amber-700 dark:text-[#D99B32]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"/></svg>
              <span>فاتورة مشتريات</span>
            </button>
          }

          <!-- Tertiary Shortcut: Stock Check — visible only when Inventory section is assigned -->
          @if (authService.hasSection('Inventory')) {
            <button
              type="button"
              (click)="navigateTo('/inventory')"
              class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-xs font-semibold text-[#111315] dark:text-[#F4EFF8] transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-sm"
            >
              <svg class="w-4 h-4 text-[#737C75] dark:text-[#A69AA8]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>
              <span>فحص المخزون</span>
            </button>
          }
        </div>
      </div>

      <!-- Error Banner with Retry -->
      @if (dashboardService.error()) {
        <div class="p-4 rounded-xl bg-red-50 dark:bg-[#450A0A]/80 border border-red-300 dark:border-[#EF4444] text-xs text-red-700 dark:text-[#FCA5A5] flex items-center justify-between gap-3 animate-fade-in shadow-sm">
          <div class="flex items-center gap-2">
            <svg class="w-4 h-4 text-red-600 dark:text-[#EF4444] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
            <span>{{ dashboardService.error() }}</span>
          </div>
          <button
            type="button"
            (click)="refreshData()"
            class="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-red-600 text-white font-bold hover:bg-red-700 transition-colors cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      }

      <!-- ========================================================================= -->
      <!-- OPERATIONAL HUBS & CORE DESTINATIONS (Tablet Redesign - All 11 Sections)  -->
      <!-- ========================================================================= -->
      <div class="space-y-4" data-testid="dashboard-operational-destinations">
        <div class="flex items-center justify-between px-1">
          <div class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-[#E9FF78] shadow-[0_0_8px_rgba(233,255,120,0.8)]"></span>
            <h2 class="text-base sm:text-lg font-bold text-[#111315] dark:text-[#F4EFF8] tracking-tight">
              أقسام ووجهات النظام التشغيلية
            </h2>
          </div>
          <span class="text-xs text-[#5A6860] dark:text-[#9BAAA0] font-medium hidden sm:inline">
            الوصول المباشر لكافة وحدات إدارة المتجر
          </span>
        </div>

        <!-- Groups Grid (2 groups per row on large tablet/desktop, 1 per row on small/standard tablet) -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          @for (group of visibleOperationalGroups(); track group.id) {
            <div class="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-xs space-y-3 flex flex-col justify-between">
              <!-- Group Header -->
              <div class="flex items-center justify-between border-b border-[#E2E8E3] dark:border-[#2D3339] pb-2.5 px-0.5">
                <div class="flex items-center gap-2">
                  <span class="w-6 h-6 rounded-lg bg-[#E9EFEB] dark:bg-[#25292E] text-[#111315] dark:text-[#E9FF78] flex items-center justify-center text-xs flex-shrink-0" [innerHTML]="group.safeIconSvg"></span>
                  <h3 class="text-xs sm:text-sm font-bold text-[#111315] dark:text-[#F3F5F3]">{{ group.title }}</h3>
                </div>
                <span class="text-[10px] sm:text-xs font-mono font-semibold text-[#5A6860] dark:text-[#9BAAA0] bg-[#F3F5F3] dark:bg-[#25292E] px-2 py-0.5 rounded-full border border-[#D0DCD2] dark:border-[#2D3339]">
                  {{ group.destinations.length }} وجهات
                </span>
              </div>

              <!-- Destination Cards Responsive Grid -->
              <div
                class="grid gap-2.5 sm:gap-3"
                [ngClass]="group.destinations.length === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'"
              >
                @for (card of group.destinations; track card.route; let cardIdx = $index) {
                  <a
                    [routerLink]="card.route"
                    class="group p-3 sm:p-3.5 rounded-xl bg-[#F8FAF9] dark:bg-[#242A30] border border-[#E2E8E3] dark:border-[#2D3339] hover:border-amber-400 dark:hover:border-[#E9FF78] hover:shadow-md active:scale-[0.98] transition-all flex flex-col justify-between min-h-[100px] sm:min-h-[110px] cursor-pointer"
                    [class.sm:col-span-2]="group.destinations.length === 3 && cardIdx === 2"
                    [class.md:col-span-1]="group.destinations.length === 3 && cardIdx === 2"
                    data-testid="dashboard-destination-card" [attr.data-card-id]="card.id"
                  >
                    <!-- Card Top: Icon & Arrow -->
                    <div class="flex items-center justify-between mb-2">
                      <div class="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-white dark:bg-[#1C1F23] text-[#111315] dark:text-[#E9FF78] group-hover:bg-[#E9FF78] group-hover:text-[#111315] flex items-center justify-center transition-colors shadow-2xs border border-[#E2E8E3] dark:border-[#2D3339]" [innerHTML]="card.safeIconSvg">
                      </div>
                      <span class="w-5 h-5 rounded-full text-[#8B9690] group-hover:text-[#111315] dark:group-hover:text-[#E9FF78] flex items-center justify-center transition-transform group-hover:translate-x-[-2px]">
                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/></svg>
                      </span>
                    </div>

                    <!-- Card Bottom: Title & Subtitle (Complete description without clipping) -->
                    <div>
                      <h4 class="text-xs sm:text-sm font-bold text-[#111315] dark:text-[#F4EFF8] group-hover:text-amber-700 dark:group-hover:text-[#E9FF78] transition-colors leading-snug">
                        {{ card.title }}
                      </h4>
                      <p class="text-[10px] sm:text-[11px] text-[#555E57] dark:text-[#9BAAA0] mt-0.5 leading-relaxed line-clamp-2">
                        {{ card.subtitle }}
                      </p>
                    </div>
                  </a>
                }
              </div>
            </div>
          }
        </div>
      </div>

      <!-- Daily Cairo Summary Metrics Cards (Responsive Tablet Grid) -->
      @if (dashboardService.isLoading() && !dashboardService.summary()) {
        <!-- Skeleton Loading Grid -->
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-3.5">
          @for (i of (authService.hasSection('Sales') ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5]); track i) {
            <div class="h-28 rounded-2xl bg-[#F3F5F3] dark:bg-[#25292E]/40 border border-[#D0DCD2] dark:border-[#2D3339] p-4 animate-pulse space-y-3">
              <div class="h-3 w-16 bg-[#D0DCD2] dark:bg-[#2D3339] rounded"></div>
              <div class="h-6 w-24 bg-[#D0DCD2] dark:bg-[#2D3339] rounded"></div>
              <div class="h-2 w-20 bg-[#D0DCD2] dark:bg-[#2D3339] rounded"></div>
            </div>
          }
        </div>
      } @else {
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-3.5">
          <!-- Card 1: Total Sales Today (Cairo) -->
          <div class="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] border-t-4 border-t-amber-500 shadow-sm flex flex-col justify-between hover:scale-[1.01] transition-transform">
            <div class="text-[11px] font-bold text-[#555E57] dark:text-[#B9AFC2]">إجمالي مبيعات اليوم</div>
            <div class="my-2 min-w-0">
              <span class="text-xl lg:text-2xl font-black text-amber-700 dark:text-[#E9FF78] font-mono tracking-tight truncate block">
                {{ dashboardService.summary()?.totalSalesAmount || 0 | number:'1.2-2' }}
                <span class="text-xs text-amber-800 dark:text-[#D99B32] font-bold mr-1">{{ '' | storeCurrency }}</span>
              </span>
            </div>
            <div class="text-[10px] text-[#737C75] dark:text-[#A69AA8] flex items-center justify-between">
              <span>صافي اليوم</span>
              <span class="text-amber-700 dark:text-[#E9FF78] font-semibold">بتوقيت القاهرة</span>
            </div>
          </div>

          <!-- Card 2: Cash Tenders -->
          <div class="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] border-t-4 border-t-emerald-600 shadow-sm flex flex-col justify-between hover:scale-[1.01] transition-transform">
            <div class="text-[11px] font-bold text-[#555E57] dark:text-[#B9AFC2]">المقبوضات النقدية</div>
            <div class="my-2 min-w-0">
              <span class="text-xl lg:text-2xl font-black text-emerald-700 dark:text-[#4ADE80] font-mono tracking-tight truncate block">
                {{ dashboardService.summary()?.cashPaymentsTotal || 0 | number:'1.2-2' }}
                <span class="text-xs text-emerald-700 dark:text-[#22C55E] font-bold mr-1">{{ '' | storeCurrency }}</span>
              </span>
            </div>
            <div class="text-[10px] text-[#737C75] dark:text-[#A69AA8] flex items-center justify-between">
              <span>سيولة الخزينة</span>
              <span class="text-emerald-700 dark:text-[#4ADE80] font-semibold">نقدًا (كاش)</span>
            </div>
          </div>

          <!-- Card 3: Electronic Wallet Tenders -->
          <div class="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] border-t-4 border-t-blue-600 shadow-sm flex flex-col justify-between hover:scale-[1.01] transition-transform">
            <div class="text-[11px] font-bold text-[#555E57] dark:text-[#B9AFC2]">المحافظ الإلكترونية</div>
            <div class="my-2 min-w-0">
              <span class="text-xl lg:text-2xl font-black text-blue-700 dark:text-[#60A5FA] font-mono tracking-tight truncate block">
                {{ dashboardService.summary()?.electronicWalletPaymentsTotal || 0 | number:'1.2-2' }}
                <span class="text-xs text-blue-700 dark:text-[#3B82F6] font-bold mr-1">{{ '' | storeCurrency }}</span>
              </span>
            </div>
            <div class="text-[10px] text-[#737C75] dark:text-[#A69AA8] flex items-center justify-between">
              <span>إنستاباي / المحفظة الإلكترونية</span>
              <span class="text-blue-700 dark:text-[#60A5FA] font-semibold">إلكتروني</span>
            </div>
          </div>

          <!-- Card 4: Remaining Credit Today -->
          <div class="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] border-t-4 border-t-amber-600 shadow-sm flex flex-col justify-between hover:scale-[1.01] transition-transform">
            <div class="text-[11px] font-bold text-[#555E57] dark:text-[#B9AFC2]">المتبقي الآجل اليوم</div>
            <div class="my-2 min-w-0">
              <span class="text-xl lg:text-2xl font-black text-amber-800 dark:text-[#FCD34D] font-mono tracking-tight truncate block">
                {{ dashboardService.summary()?.totalRemainingAmount || 0 | number:'1.2-2' }}
                <span class="text-xs text-amber-700 dark:text-[#F59E0B] font-bold mr-1">{{ '' | storeCurrency }}</span>
              </span>
            </div>
            <div class="text-[10px] text-[#737C75] dark:text-[#A69AA8] flex items-center justify-between">
              <span>فواتير آجلة</span>
              <span class="text-amber-800 dark:text-[#FCD34D] font-semibold">ديون اليوم</span>
            </div>
          </div>

          <!-- Card 5: Invoices Count Today -->
          <div class="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] border-t-4 border-t-purple-600 shadow-sm flex flex-col justify-between hover:scale-[1.01] transition-transform">
            <div class="text-[11px] font-bold text-[#555E57] dark:text-[#B9AFC2]">عدد فواتير اليوم</div>
            <div class="my-2 min-w-0">
              <span class="text-xl lg:text-2xl font-black text-purple-700 dark:text-[#C084FC] font-mono tracking-tight truncate block">
                {{ dashboardService.summary()?.totalInvoicesCount || 0 }}
                <span class="text-xs text-purple-700 dark:text-[#A855F7] font-bold mr-1">فاتورة</span>
              </span>
            </div>
            <div class="text-[10px] text-[#737C75] dark:text-[#A69AA8] flex items-center justify-between">
              <span>عمليات مكتملة</span>
              <span class="text-purple-700 dark:text-[#C084FC] font-semibold">100% ناجحة</span>
            </div>
          </div>

          <!-- Card 6: Active Sales Drafts (DEC-04) — Only visible for operators with Sales permission -->
          @if (authService.hasSection('Sales')) {
            <div
              (click)="openDraftsDrawer()"
              class="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] border-t-4 border-t-orange-500 shadow-sm flex flex-col justify-between cursor-pointer hover:border-orange-500 hover:scale-[1.01] transition-all group"
              title="انقر لاستعراض أو استكمال المسودات المفتوحة"
            >
              <div class="text-[11px] font-bold text-[#555E57] dark:text-[#B9AFC2] flex items-center justify-between">
                <span>المسودات المعلقة</span>
                <svg class="w-4 h-4 text-orange-600 dark:text-[#FB923C] group-hover:translate-x-[-2px] transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 19a2 2 0 01-2-2V7a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1M5 19h14a2 2 0 002-2v-5a2 2 0 00-2-2H9a2 2 0 00-2 2v5a2 2 0 01-2 2z"/></svg>
              </div>
              <div class="my-2 min-w-0">
                <span class="text-xl lg:text-2xl font-black text-orange-700 dark:text-[#FDBA74] font-mono tracking-tight truncate block">
                  {{ dashboardService.activeDraftsCount() }}
                  <span class="text-xs text-orange-700 dark:text-[#FB923C] font-bold mr-1">مسودة</span>
                </span>
              </div>
              <div class="text-[10px] text-[#737C75] dark:text-[#A69AA8] flex items-center justify-between">
                <span>قيد الانتظار</span>
                <span class="text-orange-700 dark:text-[#FDBA74] underline font-semibold">استعراض المسودات</span>
              </div>
            </div>
          }
        </div>
      }

      <!-- Role-Scoped Profit & Margin Executive Banner (DEC-07-03) -->
      @if (dashboardService.summary()?.totalProfit != null) {
        <div class="p-4 sm:p-5 rounded-2xl bg-[#F8FAF8] dark:bg-[#1C1F23] border border-emerald-500/30 dark:border-emerald-500/30 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400 flex-shrink-0">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
            </div>
            <div>
              <div class="flex items-center gap-2">
                <span class="text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-400">مؤشرات الأرباح التشغيلية لليوم (صلاحية إدارية)</span>
                <span class="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 border border-emerald-300 dark:border-emerald-800 text-[10px] font-mono font-bold text-emerald-800 dark:text-emerald-300">DEC-07-03</span>
              </div>
              <p class="text-[11px] text-[#555E57] dark:text-[#B9AFC2]">محسوبة استنادًا لتكلفة الشراء التاريخية المجمدة وقت البيع بعد خصم المرتجعات</p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-4 sm:gap-6 bg-white dark:bg-[#25292E] p-3 rounded-xl border border-[#D0DCD2] dark:border-[#2D3339]">
            <div class="text-right">
              <span class="text-[11px] text-[#555E57] dark:text-[#B9AFC2] block">تكلفة البضاعة المباعة</span>
              <span class="text-base sm:text-lg font-black font-mono text-[#111315] dark:text-[#F4EFF8]">
                {{ dashboardService.summary()?.totalCost || 0 | number:'1.2-2' }} <span class="text-xs font-sans text-[#737C75]">{{ '' | storeCurrency }}</span>
              </span>
            </div>
            <div class="h-8 w-px bg-[#D0DCD2] dark:bg-[#2D3339] hidden sm:block"></div>
            <div class="text-right">
              <span class="text-[11px] text-emerald-700 dark:text-emerald-400 block font-bold">صافي أرباح اليوم</span>
              <span class="text-lg sm:text-xl font-black font-mono text-emerald-600 dark:text-[#4ADE80]">
                {{ dashboardService.summary()?.totalProfit || 0 | number:'1.2-2' }} <span class="text-xs font-sans text-emerald-700">{{ '' | storeCurrency }}</span>
              </span>
            </div>
            <div class="h-8 w-px bg-[#D0DCD2] dark:bg-[#2D3339] hidden sm:block"></div>
            <div class="text-right">
              <span class="text-[11px] text-emerald-700 dark:text-emerald-400 block font-bold">هامش الربح</span>
              <span class="text-base sm:text-lg font-black font-mono text-emerald-600 dark:text-[#4ADE80]">
                %{{ dashboardService.summary()?.profitMarginPercentage || 0 | number:'1.1-2' }}
              </span>
            </div>
          </div>
        </div>
      }

      <!-- Row 2: Today's Invoices Feed (Full-Width) — Sales section only -->
      @if (authService.hasSection('Sales')) {
      <div class="w-full space-y-4">
        <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm space-y-4">
            <!-- Table Header Bar -->
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#D0DCD2] dark:border-[#2D3339]">
              <div class="flex items-center gap-2.5">
                <h2 class="text-base font-bold text-[#111315] dark:text-[#F4EFF8]">فواتير اليوم المكتملة</h2>
                <span class="px-2 py-0.5 rounded-full bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-xs font-mono font-bold text-amber-700 dark:text-[#E9FF78]">
                  {{ filteredTodayInvoices().length }}
                </span>
                @if (dashboardService.isRefreshing()) {
                  <span class="text-[11px] text-amber-700 dark:text-[#E9FF78] animate-pulse flex items-center gap-1 mr-2">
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
                  class="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-xs text-white flex items-center gap-1.5 font-bold transition-all shadow-sm cursor-pointer"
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
                    class="w-full px-3 py-2 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-xs text-[#111315] dark:text-[#F4EFF8] placeholder-[#737C75] dark:placeholder-[#A69AA8] focus:border-amber-400 focus:outline-none transition-colors"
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
                  (action)="onQuickSale()"
                />
              </div>
            } @else {
              <!-- Desktop Table View with Controlled Horizontal Scroll -->
              <div class="hidden lg:block overflow-x-auto rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] touch-scroll">
                <table class="w-full text-xs text-right select-text">
                  <thead class="bg-[#F3F5F3] dark:bg-[#25292E] text-[#555E57] dark:text-[#D99B32] font-bold border-b border-[#D0DCD2] dark:border-[#2D3339]">
                    <tr>
                      <th class="px-2.5 py-3 whitespace-nowrap">رقم الفاتورة</th>
                      <th class="px-2.5 py-3 whitespace-nowrap">الوقت المحلي</th>
                      <th class="px-2.5 py-3">العميل</th>
                      <th class="px-2.5 py-3 text-left whitespace-nowrap">الإجمالي</th>
                      <th class="px-2.5 py-3 text-left whitespace-nowrap">المدفوع</th>
                      <th class="px-2.5 py-3 text-left whitespace-nowrap">المتبقي</th>
                      <th class="px-2.5 py-3 text-center whitespace-nowrap">حالة السداد</th>
                      <th class="px-2.5 py-3 text-center whitespace-nowrap">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[#D0DCD2] dark:divide-[#2D3339] text-[#111315] dark:text-[#E5DEEC]">
                    @for (inv of filteredTodayInvoices(); track inv.id) {
                      <tr class="hover:bg-[#F8FAF8] dark:hover:bg-[#25292E]/60 transition-colors">
                        <!-- Invoice Number -->
                        <td class="p-3 font-mono font-bold text-[#111315] dark:text-[#F4EFF8] whitespace-nowrap">
                          <div class="inline-flex items-center gap-1.5">
                            <a
                              [routerLink]="['/sales', inv.id]"
                              class="hover:text-amber-700 dark:hover:text-[#E9FF78] underline transition-colors"
                              title="عرض تفاصيل الفاتورة"
                            >
                              {{ inv.invoiceNumber }}
                            </a>
                            <app-copy-invoice-button [invoiceNumber]="inv.invoiceNumber" />
                          </div>
                        </td>

                        <!-- Local Cairo Time -->
                        <td class="p-3 font-mono text-[11px] text-[#555E57] dark:text-[#B9AFC2] whitespace-nowrap">
                          {{ inv.dateTimeLocal }}
                        </td>

                        <!-- Customer -->
                        <td class="p-3 text-[#111315] dark:text-[#F4EFF8] font-medium">
                          {{ inv.customerName || 'عميل نقدي' }}
                        </td>

                        <!-- Total Amount -->
                        <td class="p-3 font-mono font-bold text-amber-700 dark:text-[#E9FF78] text-left whitespace-nowrap">
                          {{ inv.totalAmount | number:'1.2-2' }} {{ '' | storeCurrency }}
                        </td>

                        <!-- Paid Amount -->
                        <td class="p-3 font-mono text-emerald-700 dark:text-[#4ADE80] font-bold text-left whitespace-nowrap">
                          {{ inv.paidAmount | number:'1.2-2' }} {{ '' | storeCurrency }}
                        </td>

                        <!-- Remaining Amount -->
                        <td class="p-3 font-mono text-left whitespace-nowrap font-bold" [class.text-red-600]="inv.remainingAmount > 0" [class.text-[#555E57]]="inv.remainingAmount === 0" [class.dark:text-[#A69AA8]]="inv.remainingAmount === 0">
                          {{ inv.remainingAmount | number:'1.2-2' }} {{ '' | storeCurrency }}
                        </td>

                        <!-- Payment Status Badge -->
                        <td class="p-3 text-center whitespace-nowrap">
                          @if (inv.paymentStatus === 'Paid') {
                            <span class="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-[#14532D]/60 text-emerald-800 dark:text-[#86EFAC] text-[10px] font-bold border border-emerald-300 dark:border-[#22C55E]/40 whitespace-nowrap inline-block">
                              مسددة بالكامل
                            </span>
                          } @else if (inv.paymentStatus === 'PartiallyPaid') {
                            <span class="px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-[#78350F]/60 text-amber-800 dark:text-[#FCD34D] text-[10px] font-bold border border-amber-300 dark:border-[#F59E0B]/40 whitespace-nowrap inline-block">
                              مسددة جزئياً
                            </span>
                          } @else {
                            <span class="px-2.5 py-0.5 rounded-full bg-red-50 dark:bg-[#7F1D1D]/60 text-red-800 dark:text-[#FCA5A5] text-[10px] font-bold border border-red-300 dark:border-[#EF4444]/40 whitespace-nowrap inline-block">
                              غير مسددة
                            </span>
                          }
                        </td>

                        <!-- Actions -->
                        <td class="p-3 text-center whitespace-nowrap">
                          <div class="flex items-center justify-center gap-1.5">
                            <!-- Details View -->
                            <button
                              type="button"
                              (click)="navigateTo('/sales/' + inv.id)"
                              class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] hover:border-amber-400 dark:hover:border-[#E9FF78] text-[#111315] dark:text-[#F4EFF8] text-xs transition-colors cursor-pointer"
                              title="عرض تفاصيل الفاتورة والمواد"
                            >
                              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                            </button>

                            <!-- Simple 9-Field Thermal Receipt Print (DEC-07) -->
                            <button
                              type="button"
                              (click)="printInvoiceReceipt(inv.id)"
                              class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] inline-flex items-center justify-center p-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs transition-colors cursor-pointer shadow-sm"
                              title="طباعة الإيصال البسيط (DEC-07)"
                            >
                              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                            </button>

                            <!-- Debt Collection Shortcut (If Remaining > 0) -->
                            @if (inv.remainingAmount > 0) {
                              <button
                                type="button"
                                (click)="navigateTo('/sales/credit/' + inv.id + '/pay')"
                                class="min-h-[36px] sm:min-h-[38px] px-3 py-1.5 inline-flex items-center justify-center rounded-lg bg-amber-100 dark:bg-[#78350F]/60 border border-amber-400 dark:border-[#F59E0B] hover:bg-amber-400 hover:text-[#100B18] text-amber-900 dark:text-[#FCD34D] text-xs font-bold transition-all cursor-pointer"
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

              <!-- Mobile & Tablet Cards View (< 1024px) -->
              <div class="block lg:hidden space-y-3">
                @for (inv of filteredTodayInvoices(); track inv.id) {
                  <div class="rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-white dark:bg-[#1C1F23] p-4 shadow-sm space-y-3 transition-colors">
                    <!-- Top Row: Invoice Number + Badge -->
                    <div class="flex items-center justify-between gap-2 border-b border-[#D0DCD2] dark:border-[#2D3339] pb-2.5">
                      <div class="inline-flex items-center gap-1.5 font-mono font-bold text-sm text-[#111315] dark:text-[#F4EFF8]">
                        <a
                          [routerLink]="['/sales', inv.id]"
                          class="hover:text-amber-700 dark:hover:text-[#E9FF78] underline transition-colors"
                        >
                          {{ inv.invoiceNumber }}
                        </a>
                        <app-copy-invoice-button [invoiceNumber]="inv.invoiceNumber" />
                      </div>
                      <div>
                        @if (inv.paymentStatus === 'Paid') {
                          <span class="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-[#14532D]/60 text-emerald-800 dark:text-[#86EFAC] text-[11px] font-bold border border-emerald-300 dark:border-[#22C55E]/40">
                            مسددة بالكامل
                          </span>
                        } @else if (inv.paymentStatus === 'PartiallyPaid') {
                          <span class="px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-[#78350F]/60 text-amber-800 dark:text-[#FCD34D] text-[11px] font-bold border border-amber-300 dark:border-[#F59E0B]/40">
                            مسددة جزئياً
                          </span>
                        } @else {
                          <span class="px-2.5 py-0.5 rounded-full bg-red-50 dark:bg-[#7F1D1D]/60 text-red-800 dark:text-[#FCA5A5] text-[11px] font-bold border border-red-300 dark:border-[#EF4444]/40">
                            غير مسددة
                          </span>
                        }
                      </div>
                    </div>

                    <!-- Customer & Time -->
                    <div class="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span class="text-[#555E57] dark:text-[#B9AFC2] block text-[11px] mb-0.5">العميل</span>
                        <span class="text-[#111315] dark:text-[#F4EFF8] font-medium">{{ inv.customerName || 'عميل نقدي' }}</span>
                      </div>
                      <div>
                        <span class="text-[#555E57] dark:text-[#B9AFC2] block text-[11px] mb-0.5">الوقت المحلي</span>
                        <span class="text-[#111315] dark:text-[#F4EFF8] font-mono text-[11px]">{{ inv.dateTimeLocal }}</span>
                      </div>
                    </div>

                    <!-- Financials 3-column Grid -->
                    <div class="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-[#F8FAF8] dark:bg-[#25292E]/50 border border-[#D0DCD2] dark:border-[#2D3339] text-center text-xs">
                      <div>
                        <span class="text-[#555E57] dark:text-[#B9AFC2] block text-[10px] mb-0.5">الإجمالي</span>
                        <span class="font-mono font-bold text-amber-700 dark:text-[#E9FF78]">{{ inv.totalAmount | number:'1.2-2' }}</span>
                      </div>
                      <div>
                        <span class="text-[#555E57] dark:text-[#B9AFC2] block text-[10px] mb-0.5">المدفوع</span>
                        <span class="font-mono font-bold text-emerald-700 dark:text-[#4ADE80]">{{ inv.paidAmount | number:'1.2-2' }}</span>
                      </div>
                      <div>
                        <span class="text-[#555E57] dark:text-[#B9AFC2] block text-[10px] mb-0.5">المتبقي</span>
                        <span class="font-mono font-bold" [class.text-red-600]="inv.remainingAmount > 0" [class.text-[#555E57]]="inv.remainingAmount === 0" [class.dark:text-[#A69AA8]]="inv.remainingAmount === 0">
                          {{ inv.remainingAmount | number:'1.2-2' }}
                        </span>
                      </div>
                    </div>

                    <!-- Action Buttons: Touch-friendly -->
                    <div class="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        (click)="navigateTo('/sales/' + inv.id)"
                        class="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F4EFF8] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 border border-[#D0DCD2] dark:border-[#2D3339] cursor-pointer"
                      >
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                        <span>تفاصيل</span>
                      </button>

                      <button
                        type="button"
                        (click)="printInvoiceReceipt(inv.id)"
                        class="min-h-[40px] px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                        title="طباعة الإيصال"
                      >
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                        <span>طباعة</span>
                      </button>

                      @if (inv.remainingAmount > 0) {
                        <button
                          type="button"
                          (click)="navigateTo('/sales/credit/' + inv.id + '/pay')"
                          class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#E9FF78] hover:bg-[#d8f060] text-[#111315] text-xs font-bold transition-all flex items-center justify-center gap-1 shadow-sm cursor-pointer"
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
        <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm space-y-3" [class.md:col-span-2]="!authService.hasSection('Sales')">
          <div class="flex items-center justify-between pb-2 border-b border-[#D0DCD2] dark:border-[#2D3339]">
            <div class="flex items-center gap-2">
              <svg class="w-4 h-4 text-red-600 dark:text-[#EF4444] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
              <h3 class="text-sm font-bold text-[#111315] dark:text-[#F4EFF8]">تنبيهات المخزون الحرج</h3>
            </div>
            <span
              class="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold"
              [class.bg-red-100]="dashboardService.lowStockItems().length > 0"
              [class.text-red-700]="dashboardService.lowStockItems().length > 0"
              [class.dark:bg-[#7F1D1D]]="dashboardService.lowStockItems().length > 0"
              [class.dark:text-[#FCA5A5]]="dashboardService.lowStockItems().length > 0"
              [class.bg-[#F3F5F3]]="dashboardService.lowStockItems().length === 0"
              [class.text-[#555E57]]="dashboardService.lowStockItems().length === 0"
              [class.dark:bg-[#25292E]]="dashboardService.lowStockItems().length === 0"
              [class.dark:text-[#A69AA8]]="dashboardService.lowStockItems().length === 0"
            >
              {{ dashboardService.lowStockItems().length }}
            </span>
          </div>

          <p class="text-[11px] text-[#555E57] dark:text-[#A69AA8]">
            منتجات انخفض رصيدها الفعلي إلى 5 قطع أو أقل تتطلب إعادة توريد فوري.
          </p>

          @if (dashboardService.lowStockItems().length === 0) {
            <div class="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-center text-xs text-emerald-800 dark:text-[#86EFAC] space-y-1 border border-emerald-200 dark:border-emerald-800">
              <p>جميع المنتجات متوفرة بمستويات مخزون آمنة</p>
            </div>
          } @else {
            <div class="space-y-2 max-h-64 overflow-y-auto pr-1 touch-scroll hide-scrollbar">
              @for (item of dashboardService.lowStockItems(); track item.productId) {
                <div class="p-3 rounded-xl bg-[#F8FAF8] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] hover:border-red-400 dark:hover:border-[#EF4444]/60 transition-colors flex items-center justify-between gap-3">
                  <div class="space-y-0.5 min-w-0 flex-1">
                    <div class="text-xs font-bold text-[#111315] dark:text-[#F4EFF8] truncate" [title]="item.productName">
                      {{ item.productName }}
                    </div>
                    <div class="text-[10px] text-[#555E57] dark:text-[#A69AA8]">
                      {{ item.categoryName || 'بدون تصنيف' }}
                    </div>
                  </div>
                  <div class="flex items-center gap-2 flex-shrink-0">
                    <span
                      class="px-2 py-0.5 rounded-md font-mono font-bold text-xs"
                      [class.bg-red-100]="item.availableQuantity <= 2"
                      [class.text-red-700]="item.availableQuantity <= 2"
                      [class.border]="item.availableQuantity <= 2"
                      [class.border-red-300]="item.availableQuantity <= 2"
                      [class.dark:bg-[#7F1D1D]]="item.availableQuantity <= 2"
                      [class.dark:text-[#FCA5A5]]="item.availableQuantity <= 2"
                      [class.bg-amber-100]="item.availableQuantity > 2"
                      [class.text-amber-800]="item.availableQuantity > 2"
                      [class.dark:bg-[#78350F]]="item.availableQuantity > 2"
                      [class.dark:text-[#FCD34D]]="item.availableQuantity > 2"
                    >
                      {{ item.availableQuantity }} ق
                    </span>
                    <button
                      type="button"
                      (click)="navigateTo('/purchases/create')"
                      class="p-1.5 rounded-lg bg-[#F3F5F3] dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] text-amber-700 dark:text-[#E9FF78] hover:bg-[#E9FF78] hover:text-[#111315] text-xs transition-colors cursor-pointer"
                      title="توريد مشتريات للمنتج"
                    >
                      <svg class="w-3.5 h-3.5 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
                    </button>
                  </div>
                </div>
              }
            </div>
          }

          <button
            type="button"
            (click)="navigateTo('/inventory')"
            class="w-full py-2.5 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-xs font-bold text-[#111315] dark:text-[#E5DEEC] transition-colors cursor-pointer"
          >
            عرض سجل المخزون الشامل
          </button>
        </div>
        } <!-- end @if Inventory -->

        <!-- Left Section in RTL: POS Drafts — Sales section only -->
        @if (authService.hasSection('Sales')) {
        <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm space-y-3" [class.md:col-span-2]="!authService.hasSection('Inventory')">
          <div class="flex items-center justify-between pb-2 border-b border-[#D0DCD2] dark:border-[#2D3339]">
            <div class="flex items-center gap-2">
              <h3 class="text-sm font-bold text-[#111315] dark:text-[#F4EFF8]">مسودات نقطة البيع</h3>
            </div>
            <span class="px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-[#78350F] text-amber-800 dark:text-[#FCD34D] text-xs font-mono font-bold">
              {{ dashboardService.activeDraftsCount() }}
            </span>
          </div>

          <p class="text-[11px] text-[#555E57] dark:text-[#A69AA8]">
            مسودات معلقة محفوظة على السيرفر (DEC-04). لا تؤثر على المخزون أو إيرادات اليوم حتى إتمامها.
          </p>

          @if (dashboardService.activeDrafts().length === 0) {
            <div class="p-4 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E]/40 text-center text-xs text-[#555E57] dark:text-[#A69AA8] space-y-1">
              <p>لا توجد مسودات مبيعات معلقة حالياً</p>
            </div>
          } @else {
            <div class="space-y-2 max-h-56 overflow-y-auto pr-1 touch-scroll hide-scrollbar">
              @for (draft of dashboardService.activeDrafts(); track draft.id) {
                <div class="p-3 rounded-xl bg-[#F8FAF8] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] hover:border-[#E9FF78] dark:hover:border-[#E9FF78]/60 transition-colors flex items-center justify-between gap-3">
                  <div class="space-y-0.5 min-w-0 flex-1">
                    <div class="inline-flex items-center gap-1.5 text-xs font-bold text-[#111315] dark:text-[#F4EFF8] font-mono truncate">
                      <span>{{ draft.invoiceNumber }}</span>
                      <app-copy-invoice-button [invoiceNumber]="draft.invoiceNumber" />
                    </div>
                    <div class="text-[10px] text-[#555E57] dark:text-[#B9AFC2] truncate">
                      {{ draft.totalItems }} أصناف • {{ draft.totalAmount | number:'1.2-2' }} {{ '' | storeCurrency }}
                    </div>
                  </div>
                  <button
                    type="button"
                    (click)="onResumeDraft(draft.id)"
                    class="px-3 py-1.5 rounded-lg bg-[#E9FF78] text-[#111315] text-xs font-bold hover:bg-[#d8f060] transition-colors cursor-pointer flex-shrink-0 shadow-sm"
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
            class="w-full py-2.5 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-xs font-bold text-[#111315] dark:text-[#E5DEEC] transition-colors cursor-pointer"
          >
            إدارة جميع المسودات المفتوحة
          </button>
        </div>
        } <!-- end @if Sales drafts -->
      </div>
      } <!-- end @if Sales || Inventory -->

      <!-- Pharmacy Expiry & Batch Alerts Widget -->
      @if (industryContext.industryCode() === 'HEALTHCARE_PHARMACY' && authService.hasSection('Inventory')) {
        <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm space-y-3">
          <div class="flex items-center justify-between pb-2 border-b border-[#D0DCD2] dark:border-[#2D3339]">
            <div class="flex items-center gap-2">
              <h3 class="text-sm font-bold text-[#111315] dark:text-[#F4EFF8]">⏰ تنبيهات صلاحية التشغيلات (خلال 90 يوماً)</h3>
            </div>
            <span class="px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-[#78350F] text-amber-800 dark:text-[#FCD34D] text-xs font-mono font-bold">
              {{ expiringBatches().length }}
            </span>
          </div>

          @if (expiringBatches().length === 0) {
            <div class="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-center text-xs text-emerald-800 dark:text-[#86EFAC] border border-emerald-200 dark:border-emerald-800">
              جميع التشغيلات الدوائية ضمن نطاق الصلاحية الآمن (أكثر من 90 يوماً).
            </div>
          } @else {
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              @for (b of expiringBatches().slice(0, 6); track b.id) {
                <a
                  [routerLink]="['/inventory', b.productId]"
                  class="p-3 rounded-xl bg-[#F8FAF8] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] hover:border-amber-400 transition-colors flex items-center justify-between gap-2 text-xs"
                >
                  <div class="min-w-0">
                    <div class="font-bold text-[#111315] dark:text-[#F4EFF8] truncate">{{ b.productName }}</div>
                    <div class="text-[10px] font-mono text-[#555E57] dark:text-[#A69AA8]">تشغيلة: {{ b.batchNumber }}</div>
                  </div>
                  <span
                    class="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap"
                    [ngClass]="b.isExpired ? 'bg-red-100 text-red-800 dark:bg-[#7F1D1D] dark:text-[#FCA5A5]' : 'bg-amber-100 text-amber-800 dark:bg-[#78350F] dark:text-[#FCD34D]'"
                  >
                    {{ b.isExpired ? 'منتهي' : ('متبقي ' + b.daysUntilExpiry + ' يوم') }}
                  </span>
                </a>
              }
            </div>
          }

          <a
            routerLink="/pharmacy/batches"
            class="block w-full text-center py-2.5 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-xs font-bold text-[#111315] dark:text-[#E5DEEC] transition-colors"
          >
            عرض سجل التشغيلات والصلاحية الكامل
          </a>
        </div>
      }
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
      [isCompletedSale]="true"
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
  readonly industryContext = inject(IndustryContextService);
  private readonly inventoryService = inject(InventoryService);
  private readonly ngZone = inject(NgZone);
  private readonly posService = inject(PosService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly expiringBatches = signal<InventoryBatchDto[]>([]);

  readonly searchQuery = signal<string>('');
  readonly isDraftsDrawerOpen = signal<boolean>(false);
  readonly isReceiptModalOpen = signal<boolean>(false);
  readonly isDailyReportModalOpen = signal<boolean>(false);
  readonly activeReceipt = signal<SimpleSalesReceiptDto | null>(null);

  private refreshSubscription?: Subscription;
  readonly allOperationalGroups: DashboardGroup[] = [
    {
      id: 'sales-group',
      title: 'المبيعات',
      iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"/></svg>',
      destinations: [
        {
          id: 'sales-history',
          title: 'سجل المبيعات',
          subtitle: 'مراجعة وتدقيق فواتير المبيعات السابقة والإيرادات',
          route: '/sales',
          section: 'Sales',
          iconSvg: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"/></svg>'
        },
        {
          id: 'sales-credit',
          title: 'أجل المبيعات',
          subtitle: 'متابعة وتحصيل الفواتير والديون الآجلة للعملاء',
          route: '/sales/credit',
          section: 'Sales',
          iconSvg: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"/></svg>'
        },
        {
          id: 'sales-returns',
          title: 'المرتجعات',
          subtitle: 'إدارة واستبدال مرتجعات مبيعات العملاء',
          route: '/returns',
          section: 'Sales',
          iconSvg: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6"/></svg>'
        }
      ]
    },
    {
      id: 'products-inventory-group',
      title: 'المنتجات والمخزون',
      iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>',
      destinations: [
        {
          id: 'products-catalog',
          title: 'دليل المنتجات',
          subtitle: 'كتالوج المنتجات والباركود وقوائم الأسعار',
          route: '/products',
          section: 'Products',
          iconSvg: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>'
        },
        {
          id: 'categories-master',
          title: 'التصنيفات',
          subtitle: 'تبويب وتصنيف الأقسام والمنتجات لتسهيل الفرز',
          route: '/categories',
          section: 'Categories',
          iconSvg: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"/></svg>'
        },
        {
          id: 'stock-adjustment',
          title: 'ضبط المخزون',
          subtitle: 'مراقبة وجرد وتعديل الأرصدة الفعلية وضبط الفروقات',
          route: '/inventory',
          section: 'Inventory',
          iconSvg: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2m0 10V7m6 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2"/></svg>'
        }
      ]
    },
    {
      id: 'purchases-group',
      title: 'المشتريات',
      iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 4H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-2m-4-1v8m0 0l3-3m-3 3L9 8m-5 5h2.586a1 1 0 01.707.293l2.414 2.414a1 1 0 00.707.293h3.172a1 1 0 00.707-.293l2.414-2.414A1 1 0 0116.586 13H19"/></svg>',
      destinations: [
        {
          id: 'purchases-intake',
          title: 'المشتريات والتوريد',
          subtitle: 'تسجيل واستلام فواتير المشتريات وتوريد البضاعة',
          route: '/purchases',
          section: 'Purchases',
          iconSvg: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 4H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-2m-4-1v8m0 0l3-3m-3 3L9 8m-5 5h2.586a1 1 0 01.707.293l2.414 2.414a1 1 0 00.707.293h3.172a1 1 0 00.707-.293l2.414-2.414A1 1 0 0116.586 13H19"/></svg>'
        },
        {
          id: 'suppliers-registry',
          title: 'الموردون',
          subtitle: 'سجل الموردين وبيانات الاتصال والأرصدة الدائنة',
          route: '/suppliers',
          section: 'Suppliers',
          iconSvg: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/></svg>'
        }
      ]
    },
    {
      id: 'system-management-group',
      title: 'إدارة النظام',
      iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>',
      destinations: [
        {
          id: 'customers-registry',
          title: 'سجل العملاء',
          subtitle: 'إدارة بيانات العملاء والديون والأرصدة',
          route: '/customers',
          section: 'Customers',
          iconSvg: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/></svg>'
        },
        {
          id: 'system-settings',
          title: 'إعداد النظام',
          subtitle: 'تكوين بيانات المتجر والطباعة والفرع',
          route: '/settings',
          section: 'Settings',
          iconSvg: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>'
        },
        {
          id: 'user-management',
          title: 'إعداد المستخدمين',
          subtitle: 'إدارة حسابات المشغلين وصلاحيات الأقسام',
          route: '/settings/users',
          section: 'Users',
          adminOnly: true,
          iconSvg: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"/></svg>'
        }
      ]
    }
  ];

  readonly visibleOperationalGroups = computed<DashboardGroup[]>(() => {
    const isAdmin = this.authService.isAdmin();
    return this.allOperationalGroups
      .map(group => ({
        ...group,
        destinations: group.destinations.filter(item => {
          if (item.adminOnly) {
            return isAdmin;
          }
          if (item.section === 'Suppliers') {
            return this.authService.hasSection('Suppliers') || this.authService.hasSection('Purchases');
          }
          return this.authService.hasSection(item.section);
        })
      }))
      .filter(group => group.destinations.length > 0);
  });

  constructor() {
    for (const group of this.allOperationalGroups) {
      group.safeIconSvg = this.sanitizer.bypassSecurityTrustHtml(group.iconSvg);
      for (const dest of group.destinations) {
        dest.safeIconSvg = this.sanitizer.bypassSecurityTrustHtml(dest.iconSvg);
      }
    }

    effect(() => {
      if (this.industryContext.industryCode() === 'HEALTHCARE_PHARMACY' && this.authService.hasSection('Inventory')) {
        this.inventoryService.getBatches(90, true).subscribe({
          next: (batches) => this.expiringBatches.set(batches || []),
          error: () => {}
        });
      }
    });
  }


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
      this.onQuickSale();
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
    if (this.industryContext.industryCode() === 'HEALTHCARE_PHARMACY' && this.authService.hasSection('Inventory')) {
      this.inventoryService.getBatches(90, true).subscribe({
        next: (batches) => this.expiringBatches.set(batches || []),
        error: () => {}
      });
    }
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

  onQuickSale(): void {
    this.router.navigate(['/pos'], { queryParams: { mode: 'invoice', newSale: 'true' } });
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
