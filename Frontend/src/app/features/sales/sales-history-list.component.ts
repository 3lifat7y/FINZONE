import {
  Component,
  inject,
  OnInit,
  OnDestroy,
  signal,
  computed,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { SalesService } from '../../core/services/sales.service';
import { ToastService } from '../../core/services/toast.service';
import {
  HistoricalSalesInvoiceDto,
  SalesFilterParams,
  SalesPeriodFilter,
  SalesReportDto
} from '../../core/models/sales.models';
import { SimpleSalesReceiptDto } from '../../core/models/pos.models';
import { SimpleReceiptModalComponent } from '../pos/simple-receipt-modal.component';
import { SalesReportPrintModalComponent } from './sales-report-print-modal.component';
import { CopyInvoiceButtonComponent } from '../../shared/components/copy-invoice-button/copy-invoice-button.component';

/**
 * Helper to get current date in YYYY-MM-DD according to Africa/Cairo timezone
 */
export function getCairoTodayIso(): string {
  try {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
  } catch {
    return new Date().toISOString().split('T')[0];
  }
}

/**
 * Sales History & Historical Auditing Screen
 * Provides chronological interval filtering (Daily, Weekly, Monthly, Custom) in Cairo local time,
 * financial aggregate summary calculations, completed sales listings, and 9-field thermal receipt reprinting.
 * Reference: Implementation-Plans/Frontend/08-SALES/SCREENS/SALES-HISTORY-LIST-SCREEN.md
 */
@Component({
  selector: 'app-sales-history-list',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    FormsModule,
    RouterLink,
    SimpleReceiptModalComponent,
    SalesReportPrintModalComponent,
    CopyInvoiceButtonComponent
  ],
  template: `
    <div class="space-y-4" dir="rtl">
      <!-- Screen Header -->
      <div class="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-[#1C1426] border border-[#453157] shadow-md">
        <div>
          <h1 class="text-xl font-bold text-[#F4EFF8] flex items-center gap-2">
            <span>سجل المبيعات والتدقيق الزمني</span>
          </h1>
          <p class="text-xs text-[#B9AFC2] mt-1">
            استعراض الفواتير المكتملة وتدقيق الإيرادات بتوقيت القاهرة (Africa/Cairo) - استبعاد تلقائي للمسودات (DEC-04)
          </p>
        </div>

        <div class="flex items-center flex-wrap gap-2.5 sm:gap-3">
          <!-- Printable Sales & Profit Report Button -->
          <button
            type="button"
            id="print-sales-history-report-btn"
            (click)="openSalesReportModal()"
            class="px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
            title="طباعة تقرير سجل المبيعات والأرباح للفترة المحددة (A4)"
          >
            <svg class="w-4 h-4 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/>
            </svg>
            <span>طباعة سجل المبيعات</span>
          </button>

          <a
            routerLink="/pos"
            class="px-4 py-2 rounded-lg bg-[#F2BE45] hover:bg-[#D99B32] text-[#1C1426] text-xs font-bold transition-colors shadow-md flex items-center gap-1.5 cursor-pointer"
          >
            <span>الانتقال لنقطة البيع (POS)</span>
          </a>
        </div>
      </div>

      <!-- Chronological Period Filter Tabs (Cairo Time) -->
      <div class="p-4 rounded-xl bg-[#1C1426] border border-[#453157] shadow-md space-y-4">
        <!-- Tab Navigation Buttons & Invoice Number Search Bar -->
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#453157] pb-3">
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              (click)="selectPeriod('daily')"
              [ngClass]="activePeriod() === 'daily' ? 'bg-[#F2BE45] text-[#1C1426] font-bold shadow' : 'bg-[#30213D] text-[#B9AFC2] hover:text-[#F4EFF8]'"
              class="px-4 py-2 rounded-lg text-xs transition-colors cursor-pointer"
            >
              اليومي (Daily)
            </button>
            <button
              type="button"
              (click)="selectPeriod('weekly')"
              [ngClass]="activePeriod() === 'weekly' ? 'bg-[#F2BE45] text-[#1C1426] font-bold shadow' : 'bg-[#30213D] text-[#B9AFC2] hover:text-[#F4EFF8]'"
              class="px-4 py-2 rounded-lg text-xs transition-colors cursor-pointer"
            >
              الأسبوعي (Weekly)
            </button>
            <button
              type="button"
              (click)="selectPeriod('monthly')"
              [ngClass]="activePeriod() === 'monthly' ? 'bg-[#F2BE45] text-[#1C1426] font-bold shadow' : 'bg-[#30213D] text-[#B9AFC2] hover:text-[#F4EFF8]'"
              class="px-4 py-2 rounded-lg text-xs transition-colors cursor-pointer"
            >
              الشهري (Monthly)
            </button>
            <button
              type="button"
              (click)="selectPeriod('custom')"
              [ngClass]="activePeriod() === 'custom' ? 'bg-[#F2BE45] text-[#1C1426] font-bold shadow' : 'bg-[#30213D] text-[#B9AFC2] hover:text-[#F4EFF8]'"
              class="px-4 py-2 rounded-lg text-xs transition-colors cursor-pointer"
            >
              مخصص (Custom Range)
            </button>
          </div>

          <!-- Invoice Number Search Input (Debounced) -->
          <div class="relative w-full sm:w-72">
            <span class="absolute inset-y-0 right-3 flex items-center text-[#B9AFC2] pointer-events-none">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
              </svg>
            </span>
            <input
              id="invoiceNumberSearchInput"
              type="text"
              [ngModel]="searchInvoiceQuery()"
              (ngModelChange)="onInvoiceSearchChange($event)"
              placeholder="بحث برقم الفاتورة (كامل أو جزئي)..."
              class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] placeholder-[#8E829B] pr-9 pl-8 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45] transition-all"
            />
            @if (searchInvoiceQuery()) {
              <button
                type="button"
                id="clearInvoiceSearchBtn"
                (click)="clearInvoiceSearch()"
                class="absolute inset-y-0 left-2.5 flex items-center text-[#B9AFC2] hover:text-[#F4EFF8] cursor-pointer"
                title="مسح البحث"
                aria-label="مسح البحث"
              >
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            }
          </div>
        </div>

        <!-- Period Specific Date Controls -->
        <div class="flex flex-wrap items-center gap-4 text-xs">
          <!-- Daily Control -->
          @if (activePeriod() === 'daily') {
            <div class="flex items-center gap-2">
              <label for="dailyDate" class="text-[#B9AFC2] font-medium">تاريخ اليوم:</label>
              <input
                id="dailyDate"
                type="date"
                [ngModel]="dailyDate()"
                (ngModelChange)="onDailyDateChange($event)"
                class="rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#F2BE45]"
              />
            </div>
          }

          <!-- Weekly Control -->
          @if (activePeriod() === 'weekly') {
            <div class="flex items-center gap-2">
              <label for="weeklyDate" class="text-[#B9AFC2] font-medium">بداية الأسبوع:</label>
              <input
                id="weeklyDate"
                type="date"
                [ngModel]="weeklyStartDate()"
                (ngModelChange)="onWeeklyDateChange($event)"
                class="rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#F2BE45]"
              />
              <span class="text-[11px] text-[#B9AFC2]">(يمتد 7 أيام من التاريخ المحدد)</span>
            </div>
          }

          <!-- Monthly Controls -->
          @if (activePeriod() === 'monthly') {
            <div class="flex items-center flex-wrap gap-2.5 sm:gap-3">
              <div class="flex items-center gap-2">
                <label for="monthlyMonth" class="text-[#B9AFC2] font-medium">الشهر:</label>
                <select
                  id="monthlyMonth"
                  [ngModel]="monthlyMonth()"
                  (ngModelChange)="onMonthlyMonthChange($event)"
                  class="rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#F2BE45]"
                >
                  @for (m of arabicMonths; track m.value) {
                    <option [value]="m.value">{{ m.name }}</option>
                  }
                </select>
              </div>

              <div class="flex items-center gap-2">
                <label for="monthlyYear" class="text-[#B9AFC2] font-medium">السنة:</label>
                <select
                  id="monthlyYear"
                  [ngModel]="monthlyYear()"
                  (ngModelChange)="onMonthlyYearChange($event)"
                  class="rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#F2BE45]"
                >
                  @for (yr of availableYears; track yr) {
                    <option [value]="yr">{{ yr }}</option>
                  }
                </select>
              </div>
            </div>
          }

          <!-- Custom Date Range Controls -->
          @if (activePeriod() === 'custom') {
            <div class="flex flex-wrap items-center gap-3">
              <div class="flex items-center gap-2">
                <label for="customStart" class="text-[#B9AFC2] font-medium">من تاريخ:</label>
                <input
                  id="customStart"
                  type="date"
                  [ngModel]="customStartDate()"
                  (ngModelChange)="onCustomStartChange($event)"
                  class="rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#F2BE45]"
                />
              </div>

              <div class="flex items-center gap-2">
                <label for="customEnd" class="text-[#B9AFC2] font-medium">إلى تاريخ:</label>
                <input
                  id="customEnd"
                  type="date"
                  [ngModel]="customEndDate()"
                  (ngModelChange)="onCustomEndChange($event)"
                  class="rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#F2BE45]"
                />
              </div>

              <button
                type="button"
                (click)="applyCustomFilter()"
                class="min-h-[40px] px-4 py-2 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] text-[#1C1426] font-bold text-xs sm:text-sm transition-colors cursor-pointer"
              >
                تطبيق الفلتر
              </button>
            </div>
          }

          <!-- Range Error Alert -->
          @if (dateRangeError()) {
            <span class="text-xs text-[#EF4444] font-semibold flex items-center gap-1.5">
              <svg class="w-4 h-4 text-[#EF4444] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
              <span>{{ dateRangeError() }}</span>
            </span>
          }
        </div>
      </div>

      <!-- Period Aggregate Summary Cards (Responsive Grid) -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <!-- Card 1: Total Sales -->
        <div class="p-4 rounded-xl bg-[#1C1426] border-2 border-[#D99B32]/70 shadow-lg space-y-1.5 flex flex-col justify-between">
          <div class="flex items-center justify-between text-xs text-[#B9AFC2]">
            <span class="font-semibold">إجمالي المبيعات (الفترة):</span>
            <span class="text-[10px] px-1.5 py-0.5 rounded bg-[#30213D] text-[#D99B32] font-mono">صفر ضريبة</span>
          </div>
          <div class="flex items-baseline gap-2">
            <span id="periodTotalSalesAmount" class="text-2xl sm:text-3xl font-black text-[#F2BE45] font-mono tracking-tight">
              {{ periodTotalAmount() | number:'1.2-2' }}
            </span>
            <span class="text-xs sm:text-sm font-bold text-[#D99B32]">ج.م</span>
          </div>
          <p class="text-[10px] text-[#B9AFC2]">صافي إيرادات الفواتير المكتملة</p>
        </div>

        <!-- Card 2: Total Profit (New Required Summary Card) -->
        <div
          class="p-4 rounded-xl bg-[#1C1426] shadow-lg space-y-1.5 flex flex-col justify-between transition-all"
          [ngClass]="periodTotalProfit() >= 0 ? 'border-2 border-[#22C55E]/70' : 'border-2 border-[#EF4444]/70'"
        >
          <div class="flex items-center justify-between text-xs text-[#B9AFC2]">
            <span class="font-semibold">إجمالي الأرباح (الفترة):</span>
            @if (periodTotalProfit() >= 0) {
              <span class="text-[10px] px-1.5 py-0.5 rounded bg-[#14532D]/60 text-[#4ADE80] font-bold border border-[#22C55E]/40">صافي ربح</span>
            } @else {
              <span class="text-[10px] px-1.5 py-0.5 rounded bg-[#7F1D1D]/60 text-[#FCA5A5] font-bold border border-[#EF4444]/40">صافي خسارة</span>
            }
          </div>
          <div class="flex items-baseline gap-2">
            <span
              id="periodTotalProfitAmount"
              class="text-2xl sm:text-3xl font-black font-mono tracking-tight"
              [ngClass]="periodTotalProfit() >= 0 ? 'text-[#4ADE80]' : 'text-[#EF4444]'"
            >
              {{ (periodTotalProfit() > 0 ? '+' : '') + (periodTotalProfit() | number:'1.2-2') }}
            </span>
            <span class="text-xs sm:text-sm font-bold" [ngClass]="periodTotalProfit() >= 0 ? 'text-[#4ADE80]' : 'text-[#EF4444]'">ج.م</span>
          </div>
          @if (invoicesWithMissingCostCount() > 0) {
            <p class="text-[10px] text-[#FCD34D] truncate flex items-center gap-1" title="يوجد {{ invoicesWithMissingCostCount() }} فاتورة سابقة تفتقر لسجل التكلفة تم استبعادها منعاً للتقدير الجزافي">
              <svg class="w-3.5 h-3.5 text-[#FCD34D] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
              <span>مستبعد {{ invoicesWithMissingCostCount() }} فاتورة لغياب التكلفة</span>
            </p>
          } @else {
            <p class="text-[10px] text-[#4ADE80]">محسوبة من تكلفة الشراء التاريخية المجمدة</p>
          }
        </div>

        <!-- Card 3: Completed Invoices Count -->
        <div class="p-4 rounded-xl bg-[#1C1426] border border-[#453157] shadow-md space-y-1.5 flex flex-col justify-between">
          <p class="text-xs text-[#B9AFC2] font-semibold">عدد الفواتير المكتملة:</p>
          <div class="flex items-baseline gap-2">
            <span id="periodTotalInvoicesCount" class="text-2xl sm:text-3xl font-black text-[#F4EFF8] font-mono tracking-tight">
              {{ totalCount() }}
            </span>
            <span class="text-xs text-[#B9AFC2]">فاتورة</span>
          </div>
          <p class="text-[10px] text-[#B9AFC2]">فواتير مكتملة مستبعد منها المسودات</p>
        </div>

        <!-- Card 4: Average Invoice Value -->
        <div class="p-4 rounded-xl bg-[#1C1426] border border-[#453157] shadow-md space-y-1.5 flex flex-col justify-between">
          <p class="text-xs text-[#B9AFC2] font-semibold">متوسط قيمة الفاتورة:</p>
          <div class="flex items-baseline gap-2">
            <span id="periodAverageInvoiceAmount" class="text-2xl sm:text-3xl font-black text-[#38BDF8] font-mono tracking-tight">
              {{ averageInvoiceAmount() | number:'1.2-2' }}
            </span>
            <span class="text-xs sm:text-sm font-bold text-[#38BDF8]">ج.م</span>
          </div>
          <p class="text-[10px] text-[#B9AFC2]">معدل القيمة الإجمالية لكل فاتورة</p>
        </div>
      </div>

      <!-- Completed Sales Invoices Data Table -->
      <div class="rounded-xl bg-[#1C1426] border border-[#453157] shadow-md overflow-hidden">
        <!-- Error State -->
        @if (error()) {
          <div class="p-4 bg-[#7F1D1D]/30 border-b border-[#EF4444]/40 text-xs text-[#FCA5A5] flex items-center justify-between">
            <div class="flex items-center gap-2">
              <svg class="w-4 h-4 text-[#EF4444] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
              <span>{{ error() }}</span>
            </div>
            <button
              type="button"
              (click)="loadInvoices()"
              class="px-2.5 py-1 rounded bg-[#EF4444] text-white font-semibold hover:bg-[#DC2626] cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        }

        <!-- Loading State -->
        @if (isLoading() && invoices().length === 0) {
          <div class="p-12 flex flex-col items-center justify-center text-center space-y-3">
            <div class="w-8 h-8 border-4 border-[#F2BE45] border-t-transparent rounded-full animate-spin"></div>
            <p class="text-xs text-[#B9AFC2]">جاري تحميل سجل المبيعات والتدقيق الزمني...</p>
          </div>
        } @else if (invoices().length === 0) {
          <!-- Empty State -->
          <div class="p-12 flex flex-col items-center justify-center text-center space-y-2 text-[#B9AFC2]">
            <p class="text-sm font-bold text-[#F4EFF8]">
              @if (searchInvoiceQuery()) {
                لا توجد فواتير مبيعات تطابق رقم الفاتورة "{{ searchInvoiceQuery() }}"
              } @else {
                لا توجد فواتير مبيعات مكتملة خلال الفترة الزمنية المحددة
              }
            </p>
            <p class="text-xs max-w-md">
              @if (searchInvoiceQuery()) {
                يرجى التأكد من كتابة رقم الفاتورة بشكل صحيح أو تجربة البحث بجزء آخر من الرقم.
              } @else {
                لم تسجل أية مبيعات نهائية في الفترة المختارة بتوقيت القاهرة. يمكنك تغيير نوع الفترة أو اختيار تاريخ آخر.
              }
            </p>
            @if (searchInvoiceQuery()) {
              <button
                type="button"
                id="emptyStateClearSearchBtn"
                (click)="clearInvoiceSearch()"
                class="mt-2 px-3 py-1.5 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#F2BE45] text-xs font-semibold border border-[#453157] transition-colors cursor-pointer"
              >
                مسح البحث وعرض كل فواتير الفترة
              </button>
            }
          </div>
        } @else {
          <!-- Desktop & Tablet Table View -->
          <div class="hidden md:block overflow-x-auto touch-scroll hide-scrollbar">
            <table class="w-full text-right text-xs min-w-[680px]">
              <thead class="bg-[#30213D] text-[#B9AFC2] font-semibold border-b border-[#453157]">
                <tr>
                  <th class="px-4 py-3 w-12 text-center">#</th>
                  <th class="px-4 py-3">رقم الفاتورة</th>
                  <th class="px-4 py-3">تاريخ ووقت الفاتورة (توقيت القاهرة)</th>
                  <th class="px-4 py-3">سجلت بواسطة</th>
                  <th class="px-4 py-3">العميل</th>
                  <th class="px-4 py-3 text-center">الإجمالي (ج.م)</th>
                  <th class="px-4 py-3 text-center">المدفوع (ج.م)</th>
                  <th class="px-4 py-3 text-center">المتبقي (ج.م)</th>
                  <th class="px-4 py-3 text-center">ربح الفاتورة (ج.م)</th>
                  <th class="px-4 py-3 text-center">حالة السداد</th>
                  <th class="px-4 py-3 text-center w-28">إجراءات</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#453157]/40 bg-[#1C1426]">
                @for (inv of invoices(); track inv.id; let idx = $index) {
                  <tr class="hover:bg-[#30213D]/40 transition-colors">
                    <td class="px-4 py-3 text-center text-[#B9AFC2] font-mono">
                      {{ (currentPage() - 1) * pageSize() + idx + 1 }}
                    </td>
                    <td class="px-4 py-3 font-mono font-bold text-[#F2BE45]">
                      <div class="inline-flex items-center gap-1.5">
                        <span>{{ inv.invoiceNumber }}</span>
                        <app-copy-invoice-button [invoiceNumber]="inv.invoiceNumber" />
                      </div>
                    </td>
                    <td class="px-4 py-3 text-[#F4EFF8] font-mono text-[11px]">
                      {{ inv.invoiceDateTimeLocal }}
                    </td>
                    <td class="px-4 py-3 text-[#F2BE45] font-semibold text-xs">
                      {{ inv.recordedByUserName || 'غير معروف' }}
                    </td>
                    <td class="px-4 py-3 text-[#F4EFF8]">
                      {{ inv.customerName || 'عميل نقدي' }}
                    </td>
                    <td class="px-4 py-3 text-center font-mono font-bold text-[#F4EFF8]">
                      {{ inv.totalAmount | number:'1.2-2' }}
                    </td>
                    <td class="px-4 py-3 text-center font-mono text-[#4ADE80]">
                      {{ inv.paidAmount | number:'1.2-2' }}
                    </td>
                    <td class="px-4 py-3 text-center font-mono" [ngClass]="inv.remainingAmount > 0 ? 'text-[#F59E0B] font-bold' : 'text-[#B9AFC2]'">
                      {{ inv.remainingAmount | number:'1.2-2' }}
                    </td>
                    <td class="px-4 py-3 text-center font-mono">
                      @if (inv.hasUndeterminedCost || inv.profit == null) {
                        <span class="text-[#8E829B] text-[11px] font-sans" title="تكلفة الشراء التاريخية غير متوفرة لهذه الفاتورة">غير محدد</span>
                      } @else if (inv.profit > 0) {
                        <span class="inline-block px-2 py-0.5 rounded bg-[#14532D]/30 border border-[#22C55E]/30 text-[#4ADE80] font-bold text-xs">
                          +{{ inv.profit | number:'1.2-2' }}
                        </span>
                      } @else if (inv.profit < 0) {
                        <span class="inline-block px-2 py-0.5 rounded bg-[#7F1D1D]/30 border border-[#EF4444]/30 text-[#FCA5A5] font-bold text-xs">
                          {{ inv.profit | number:'1.2-2' }}
                        </span>
                      } @else {
                        <span class="text-[#B9AFC2] font-semibold">0.00</span>
                      }
                    </td>
                    <td class="px-4 py-3 text-center">
                      @if (inv.paymentStatus === 'Paid') {
                        <span class="px-2 py-0.5 rounded-full bg-[#14532D] text-[#4ADE80] text-[10px] font-bold border border-[#22C55E]/40">
                          مسددة بالكامل
                        </span>
                      } @else if (inv.paymentStatus === 'PartiallyPaid') {
                        <span class="px-2 py-0.5 rounded-full bg-[#78350F] text-[#FCD34D] text-[10px] font-bold border border-[#F59E0B]/40">
                          مسددة جزئياً
                        </span>
                      } @else {
                        <span class="px-2 py-0.5 rounded-full bg-[#7F1D1D] text-[#FCA5A5] text-[10px] font-bold border border-[#EF4444]/40">
                          غير مسددة
                        </span>
                      }
                    </td>
                    <td class="px-4 py-3 text-center">
                      <div class="inline-flex items-center gap-1.5">
                        <!-- Details View Button -->
                        <a
                          [routerLink]="['/sales', inv.id]"
                          class="min-w-[32px] min-h-[32px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] hover:text-[#F2BE45] transition-colors cursor-pointer"
                          title="عرض تفاصيل الفاتورة والبنود المجمدة"
                        >
                          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                        </a>
                        <!-- Thermal Receipt Print Button -->
                        <button
                          type="button"
                          (click)="reprintReceipt(inv.id)"
                          class="min-w-[32px] min-h-[32px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white transition-colors cursor-pointer"
                          title="إعادة طباعة الإيصال البسيط (DEC-07)"
                        >
                          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Mobile Card-Based Responsive View (DEC-15) -->
          <div class="block md:hidden p-3 space-y-3">
            @for (inv of invoices(); track inv.id; let idx = $index) {
              <div class="p-4 rounded-xl bg-[#1C1426] border border-[#453157] shadow-sm space-y-3 hover:border-[#F2BE45]/40 transition-colors">
                <!-- Header: # + Invoice Number + Copy Button + Status Badge -->
                <div class="flex items-center justify-between gap-2 border-b border-[#453157]/60 pb-2.5">
                  <div class="flex items-center gap-1.5 font-mono">
                    <span class="text-xs text-[#B9AFC2]">#{{ (currentPage() - 1) * pageSize() + idx + 1 }}</span>
                    <span class="font-bold text-[#F2BE45] text-sm">{{ inv.invoiceNumber }}</span>
                    <app-copy-invoice-button [invoiceNumber]="inv.invoiceNumber" />
                  </div>
                  <div>
                    @if (inv.paymentStatus === 'Paid') {
                      <span class="px-2.5 py-0.5 rounded-full bg-[#14532D] text-[#4ADE80] text-[10px] font-bold border border-[#22C55E]/40">
                        مسددة بالكامل
                      </span>
                    } @else if (inv.paymentStatus === 'PartiallyPaid') {
                      <span class="px-2.5 py-0.5 rounded-full bg-[#78350F] text-[#FCD34D] text-[10px] font-bold border border-[#F59E0B]/40">
                        مسددة جزئياً
                      </span>
                    } @else {
                      <span class="px-2.5 py-0.5 rounded-full bg-[#7F1D1D] text-[#FCA5A5] text-[10px] font-bold border border-[#EF4444]/40">
                        غير مسددة
                      </span>
                    }
                  </div>
                </div>

                <!-- Customer & Date -->
                <div class="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span class="text-[#B9AFC2] block text-[11px]">العميل</span>
                    <span class="font-bold text-[#F4EFF8] mt-0.5 block truncate">{{ inv.customerName || 'عميل نقدي' }}</span>
                  </div>
                  <div class="text-left font-mono">
                    <span class="text-[#B9AFC2] block text-[11px]">التاريخ والوقت</span>
                    <span class="text-[#F4EFF8] text-[11px] mt-0.5 block">{{ inv.invoiceDateTimeLocal }}</span>
                  </div>
                </div>

                <!-- Creator Attribution (DEC-15) -->
                <div class="flex items-center justify-between text-xs px-1 py-1 rounded bg-[#30213D]/25 border border-[#453157]/30">
                  <span class="text-[#B9AFC2]">سجلت بواسطة:</span>
                  <span class="font-bold text-[#F2BE45]">{{ inv.recordedByUserName || 'غير معروف' }}</span>
                </div>

                <!-- Financials Grid (4 metrics: Total, Paid, Remaining, Profit) -->
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 rounded-lg bg-[#30213D]/40 border border-[#453157]/40 text-center text-xs">
                  <div class="p-1 rounded bg-[#1C1426]/50">
                    <span class="text-[10px] text-[#B9AFC2] block">الإجمالي</span>
                    <span class="font-bold font-mono text-[#F2BE45] text-sm mt-0.5 block">{{ inv.totalAmount | number:'1.2-2' }}</span>
                    <span class="text-[9px] text-[#D99B32]">ج.م</span>
                  </div>
                  <div class="p-1 rounded bg-[#1C1426]/50">
                    <span class="text-[10px] text-[#B9AFC2] block">المدفوع</span>
                    <span class="font-bold font-mono text-[#4ADE80] text-sm mt-0.5 block">{{ inv.paidAmount | number:'1.2-2' }}</span>
                    <span class="text-[9px] text-[#B9AFC2]">ج.م</span>
                  </div>
                  <div class="p-1 rounded bg-[#1C1426]/50">
                    <span class="text-[10px] text-[#B9AFC2] block">المتبقي</span>
                    <span class="font-bold font-mono text-sm mt-0.5 block" [ngClass]="inv.remainingAmount > 0 ? 'text-[#F59E0B]' : 'text-[#B9AFC2]'">
                      {{ inv.remainingAmount | number:'1.2-2' }}
                    </span>
                    <span class="text-[9px] text-[#B9AFC2]">ج.م</span>
                  </div>
                  <div class="p-1 rounded bg-[#1C1426]/50">
                    <span class="text-[10px] text-[#B9AFC2] block">ربح الفاتورة</span>
                    @if (inv.hasUndeterminedCost || inv.profit == null) {
                      <span class="font-bold text-xs mt-1 block text-[#8E829B]">غير محدد</span>
                    } @else if (inv.profit > 0) {
                      <span class="font-bold font-mono text-[#4ADE80] text-sm mt-0.5 block">+{{ inv.profit | number:'1.2-2' }}</span>
                      <span class="text-[9px] text-[#4ADE80]">ج.م</span>
                    } @else if (inv.profit < 0) {
                      <span class="font-bold font-mono text-[#FCA5A5] text-sm mt-0.5 block">{{ inv.profit | number:'1.2-2' }}</span>
                      <span class="text-[9px] text-[#FCA5A5]">ج.م</span>
                    } @else {
                      <span class="font-bold font-mono text-[#B9AFC2] text-sm mt-0.5 block">0.00</span>
                      <span class="text-[9px] text-[#B9AFC2]">ج.م</span>
                    }
                  </div>
                </div>

                <!-- Action Buttons Footer -->
                <div class="flex items-center gap-2 pt-1 border-t border-[#453157]/40">
                  <a
                    [routerLink]="['/sales', inv.id]"
                    class="flex-1 min-h-[40px] py-2 px-3.5 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                    <span>عرض التفاصيل</span>
                  </a>
                  <button
                    type="button"
                    (click)="reprintReceipt(inv.id)"
                    class="min-h-[40px] py-2 px-3.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                    <span>طباعة الإيصال</span>
                  </button>
                </div>
              </div>
            }
          </div>

          <!-- Pagination Bar -->
          <div class="px-4 py-3 border-t border-[#453157] bg-[#30213D]/30 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div class="flex items-center gap-2 text-[#B9AFC2]">
              <span>إجمالي السجلات: <strong class="text-[#F2BE45] font-mono">{{ totalCount() }}</strong></span>
              <span>|</span>
              <span>صفحة <strong class="text-[#F4EFF8] font-mono">{{ currentPage() }}</strong> من <strong class="text-[#F4EFF8] font-mono">{{ totalPages() }}</strong></span>
            </div>

            <div class="flex items-center gap-2">
              <div class="flex items-center gap-1 text-[#B9AFC2]">
                <label for="pageSizeSelect">السطور:</label>
                <select
                  id="pageSizeSelect"
                  [ngModel]="pageSize()"
                  (ngModelChange)="onPageSizeChange($event)"
                  class="rounded bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-2 py-1 focus:outline-none"
                >
                  <option [value]="10">10</option>
                  <option [value]="20">20</option>
                  <option [value]="50">50</option>
                </select>
              </div>

              <div class="inline-flex items-center gap-1">
                <button
                  type="button"
                  (click)="goToPage(currentPage() - 1)"
                  [disabled]="currentPage() <= 1"
                  class="px-2.5 py-1 rounded bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  السابق
                </button>
                <button
                  type="button"
                  (click)="goToPage(currentPage() + 1)"
                  [disabled]="currentPage() >= totalPages()"
                  class="px-2.5 py-1 rounded bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  التالي
                </button>
              </div>
            </div>
          </div>
        }
      </div>

      <!-- Thermal Receipt Modal for Reprinting (DEC-07) -->
      <app-simple-receipt-modal
        [isOpen]="receiptModalOpen()"
        [receipt]="activeReceipt()"
        (closed)="closeReceiptModal()"
      />

      <!-- Sales Report Print & Financial Summary Modal (DEC-08) -->
      <app-sales-report-print-modal
        [isOpen]="reportModalOpen()"
        [report]="salesReport()"
        [isLoading]="isReportLoading()"
        (closed)="closeSalesReportModal()"
        (refresh)="loadSalesReport()"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SalesHistoryListComponent implements OnInit, OnDestroy {
  private readonly salesService = inject(SalesService);
  private readonly toastService = inject(ToastService);

  readonly invoices = this.salesService.invoices;
  readonly periodTotalAmount = this.salesService.periodTotalAmount;
  readonly periodTotalProfit = this.salesService.periodTotalProfit;
  readonly totalCount = this.salesService.totalCount;
  readonly invoicesWithMissingCostCount = this.salesService.invoicesWithMissingCostCount;
  readonly hasAnyUndeterminedCost = this.salesService.hasAnyUndeterminedCost;
  readonly isLoading = this.salesService.isLoading;
  readonly error = this.salesService.error;

  // Filter State
  readonly activePeriod = signal<SalesPeriodFilter>('daily');
  readonly dailyDate = signal<string>(getCairoTodayIso());
  readonly weeklyStartDate = signal<string>(getCairoTodayIso());
  readonly monthlyMonth = signal<number>(new Date().getMonth() + 1);
  readonly monthlyYear = signal<number>(new Date().getFullYear());
  readonly customStartDate = signal<string>(getCairoTodayIso());
  readonly customEndDate = signal<string>(getCairoTodayIso());
  readonly dateRangeError = signal<string | null>(null);

  // Invoice Number Search State (Debounced 350ms)
  readonly searchInvoiceQuery = signal<string>('');
  private readonly searchSubject = new Subject<string>();
  private searchSub?: Subscription;

  // Pagination State
  readonly currentPage = signal<number>(1);
  readonly pageSize = signal<number>(20);

  // Receipt Modal State
  readonly receiptModalOpen = signal<boolean>(false);
  readonly activeReceipt = signal<SimpleSalesReceiptDto | null>(null);

  // Sales Report Modal State (DEC-08)
  readonly reportModalOpen = signal<boolean>(false);
  readonly salesReport = signal<SalesReportDto | null>(null);
  readonly isReportLoading = signal<boolean>(false);

  readonly availableYears: number[] = [2024, 2025, 2026, 2027, 2028, 2029, 2030];

  readonly arabicMonths: { value: number; name: string }[] = [
    { value: 1, name: 'يناير' },
    { value: 2, name: 'فبراير' },
    { value: 3, name: 'مارس' },
    { value: 4, name: 'أبريل' },
    { value: 5, name: 'مايو' },
    { value: 6, name: 'يونيو' },
    { value: 7, name: 'يوليو' },
    { value: 8, name: 'أغسطس' },
    { value: 9, name: 'سبتمبر' },
    { value: 10, name: 'أكتوبر' },
    { value: 11, name: 'نوفمبر' },
    { value: 12, name: 'ديسمبر' }
  ];

  readonly totalPages = computed(() => {
    const total = this.totalCount();
    const size = this.pageSize();
    return Math.max(1, Math.ceil(total / size));
  });

  readonly averageInvoiceAmount = computed(() => {
    const count = this.totalCount();
    const sum = this.periodTotalAmount();
    return count > 0 ? sum / count : 0;
  });

  ngOnInit(): void {
    this.searchSub = this.searchSubject
      .pipe(
        debounceTime(350),
        distinctUntilChanged()
      )
      .subscribe(() => {
        this.currentPage.set(1);
        this.loadInvoices();
      });

    this.loadInvoices();
  }

  ngOnDestroy(): void {
    this.searchSub?.unsubscribe();
  }

  onInvoiceSearchChange(val: string): void {
    this.searchInvoiceQuery.set(val);
    this.searchSubject.next(val);
  }

  clearInvoiceSearch(): void {
    this.searchInvoiceQuery.set('');
    this.currentPage.set(1);
    this.loadInvoices();
  }

  selectPeriod(period: SalesPeriodFilter): void {
    this.activePeriod.set(period);
    this.currentPage.set(1);
    this.dateRangeError.set(null);
    this.loadInvoices();
    if (this.reportModalOpen()) {
      this.loadSalesReport();
    }
  }

  onDailyDateChange(val: string): void {
    this.dailyDate.set(val);
    this.currentPage.set(1);
    this.loadInvoices();
    if (this.reportModalOpen()) {
      this.loadSalesReport();
    }
  }

  onWeeklyDateChange(val: string): void {
    this.weeklyStartDate.set(val);
    this.currentPage.set(1);
    this.loadInvoices();
    if (this.reportModalOpen()) {
      this.loadSalesReport();
    }
  }

  onMonthlyMonthChange(val: number | string): void {
    this.monthlyMonth.set(Number(val));
    this.currentPage.set(1);
    this.loadInvoices();
    if (this.reportModalOpen()) {
      this.loadSalesReport();
    }
  }

  onMonthlyYearChange(val: number | string): void {
    this.monthlyYear.set(Number(val));
    this.currentPage.set(1);
    this.loadInvoices();
    if (this.reportModalOpen()) {
      this.loadSalesReport();
    }
  }

  onCustomStartChange(val: string): void {
    this.customStartDate.set(val);
    this.dateRangeError.set(null);
  }

  onCustomEndChange(val: string): void {
    this.customEndDate.set(val);
    this.dateRangeError.set(null);
  }

  applyCustomFilter(): void {
    const start = this.customStartDate();
    const end = this.customEndDate();

    if (start && end && start > end) {
      this.dateRangeError.set('تاريخ البداية يجب أن يكون قبل أو يساوي تاريخ النهاية');
      return;
    }

    this.activePeriod.set('custom');
    this.dateRangeError.set(null);
    this.currentPage.set(1);
    this.loadInvoices();
    if (this.reportModalOpen()) {
      this.loadSalesReport();
    }
  }

  onPageSizeChange(val: number | string): void {
    this.pageSize.set(Number(val));
    this.currentPage.set(1);
    this.loadInvoices();
  }

  goToPage(p: number): void {
    if (p >= 1 && p <= this.totalPages()) {
      this.currentPage.set(p);
      this.loadInvoices();
    }
  }

  private getCurrentFilterParams(): SalesFilterParams {
    const params: SalesFilterParams = {
      period: this.activePeriod()
    };

    const trimmedSearch = this.searchInvoiceQuery().trim();
    if (trimmedSearch) {
      params.invoiceNumber = trimmedSearch;
    }

    switch (this.activePeriod()) {
      case 'daily':
        params.date = this.dailyDate();
        break;
      case 'weekly':
        params.startDate = this.weeklyStartDate();
        break;
      case 'monthly':
        params.year = this.monthlyYear();
        params.month = this.monthlyMonth();
        break;
      case 'custom':
        params.startDate = this.customStartDate();
        params.endDate = this.customEndDate();
        break;
    }

    return params;
  }

  loadInvoices(): void {
    const baseParams = this.getCurrentFilterParams();
    const params: SalesFilterParams = {
      ...baseParams,
      page: this.currentPage(),
      pageSize: this.pageSize()
    };

    this.salesService.getSalesInvoices(params).subscribe();
  }

  openSalesReportModal(): void {
    this.reportModalOpen.set(true);
    this.loadSalesReport();
  }

  closeSalesReportModal(): void {
    this.reportModalOpen.set(false);
  }

  loadSalesReport(): void {
    this.isReportLoading.set(true);
    const params = this.getCurrentFilterParams();
    this.salesService.getSalesReport(params).subscribe({
      next: (report) => {
        this.salesReport.set(report);
        this.isReportLoading.set(false);
      },
      error: () => {
        this.isReportLoading.set(false);
        this.toastService.showError('فشل في جلب تقرير سجل المبيعات والأرباح');
      }
    });
  }

  reprintReceipt(invoiceId: number): void {
    this.salesService.printSalesReceipt(invoiceId).subscribe({
      next: (receipt) => {
        this.activeReceipt.set(receipt);
        this.receiptModalOpen.set(true);
      },
      error: () => this.toastService.showError('فشل في جلب بيانات الإيصال لإعادة الطباعة')
    });
  }

  closeReceiptModal(): void {
    this.receiptModalOpen.set(false);
    this.activeReceipt.set(null);
  }
}
