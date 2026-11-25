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
import { CairoDateService } from '../../core/services/cairo-date.service';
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

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Helper to get current date in YYYY-MM-DD according to Africa/Cairo timezone
 */
export function getCairoTodayIso(timeZone?: string): string {
  try {
    let tz = timeZone;
    if (!tz) {
      const raw = sessionStorage.getItem('finzone_store_preferences') || localStorage.getItem('finzone_store_preferences');
      if (raw) {
        tz = JSON.parse(raw)?.timezone;
      }
    }
    return new Date().toLocaleDateString('en-CA', { timeZone: tz || 'Africa/Cairo' });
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
    CopyInvoiceButtonComponent, StoreCurrencyPipe],
  template: `
    <div class="space-y-4" dir="rtl">
      <!-- Screen Header -->
      <div class="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm">
        <div>
          <h1 class="text-xl font-bold text-[#111315] dark:text-[#F3F5F3] flex items-center gap-2">
            <span>سجل المبيعات والتدقيق الزمني</span>
          </h1>
          <p class="text-xs text-[#5A6860] dark:text-[#AAB8AF] mt-1">
            استعراض الفواتير المكتملة وتدقيق الإيرادات ({{ cairoDateService.getActiveTimeZoneLabel() }}) - استبعاد تلقائي للمسودات (DEC-04)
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
            class="px-4 py-2 rounded-lg bg-[#17191C] dark:bg-[#E9FF78] text-white dark:text-[#111315] hover:bg-[#2A2E33] dark:hover:bg-[#D7EE58] text-xs font-bold transition-colors shadow-sm flex items-center gap-1.5 cursor-pointer"
          >
            <span>الانتقال لنقطة البيع (POS)</span>
          </a>
        </div>
      </div>

      <!-- Chronological Period Filter Tabs (Cairo Time) -->
      <div class="p-4 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm space-y-4">
        <!-- Tab Navigation Buttons & Invoice Number Search Bar -->
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8E3] dark:border-[#2D3339] pb-3">
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              (click)="selectPeriod('daily')"
              [ngClass]="activePeriod() === 'daily' ? 'bg-[#17191C] dark:bg-[#E9FF78] text-white dark:text-[#111315] font-bold shadow-sm' : 'bg-[#E9EFEB] dark:bg-[#242A30] text-[#5A6860] dark:text-[#AAB8AF] hover:bg-[#DFE7E1] dark:hover:bg-[#2D353D]'"
              class="px-4 py-2 rounded-lg text-xs transition-colors cursor-pointer"
            >
              اليومي (Daily)
            </button>
            <button
              type="button"
              (click)="selectPeriod('weekly')"
              [ngClass]="activePeriod() === 'weekly' ? 'bg-[#17191C] dark:bg-[#E9FF78] text-white dark:text-[#111315] font-bold shadow-sm' : 'bg-[#E9EFEB] dark:bg-[#242A30] text-[#5A6860] dark:text-[#AAB8AF] hover:bg-[#DFE7E1] dark:hover:bg-[#2D353D]'"
              class="px-4 py-2 rounded-lg text-xs transition-colors cursor-pointer"
            >
              الأسبوعي (Weekly)
            </button>
            <button
              type="button"
              (click)="selectPeriod('monthly')"
              [ngClass]="activePeriod() === 'monthly' ? 'bg-[#17191C] dark:bg-[#E9FF78] text-white dark:text-[#111315] font-bold shadow-sm' : 'bg-[#E9EFEB] dark:bg-[#242A30] text-[#5A6860] dark:text-[#AAB8AF] hover:bg-[#DFE7E1] dark:hover:bg-[#2D353D]'"
              class="px-4 py-2 rounded-lg text-xs transition-colors cursor-pointer"
            >
              الشهري (Monthly)
            </button>
            <button
              type="button"
              (click)="selectPeriod('custom')"
              [ngClass]="activePeriod() === 'custom' ? 'bg-[#17191C] dark:bg-[#E9FF78] text-white dark:text-[#111315] font-bold shadow-sm' : 'bg-[#E9EFEB] dark:bg-[#242A30] text-[#5A6860] dark:text-[#AAB8AF] hover:bg-[#DFE7E1] dark:hover:bg-[#2D353D]'"
              class="px-4 py-2 rounded-lg text-xs transition-colors cursor-pointer"
            >
              مخصص (Custom Range)
            </button>
          </div>

          <!-- Invoice Number Search Input (Debounced) -->
          <div class="relative w-full sm:w-72">
            <span class="absolute inset-y-0 right-3 flex items-center text-[#8B9690] pointer-events-none">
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
              class="w-full rounded-lg bg-[#F8FAF9] dark:bg-[#242A30] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] placeholder-[#8B9690] pr-9 pl-8 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#17191C] dark:focus:ring-[#E9FF78] transition-all"
            />
            @if (searchInvoiceQuery()) {
              <button
                type="button"
                id="clearInvoiceSearchBtn"
                (click)="clearInvoiceSearch()"
                class="absolute inset-y-0 left-2.5 flex items-center text-[#8B9690] hover:text-[#EF4444] cursor-pointer"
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
              <label for="dailyDate" class="text-[#5A6860] dark:text-[#AAB8AF] font-medium">تاريخ اليوم:</label>
              <input
                id="dailyDate"
                type="date"
                [ngModel]="dailyDate()"
                (ngModelChange)="onDailyDateChange($event)"
                class="rounded-lg bg-white dark:bg-[#242A30] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#17191C] dark:focus:ring-[#E9FF78]"
              />
            </div>
          }

          <!-- Weekly Control -->
          @if (activePeriod() === 'weekly') {
            <div class="flex items-center gap-2">
              <label for="weeklyDate" class="text-[#5A6860] dark:text-[#AAB8AF] font-medium">بداية الأسبوع:</label>
              <input
                id="weeklyDate"
                type="date"
                [ngModel]="weeklyStartDate()"
                (ngModelChange)="onWeeklyDateChange($event)"
                class="rounded-lg bg-white dark:bg-[#242A30] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#17191C] dark:focus:ring-[#E9FF78]"
              />
              <span class="text-[11px] text-[#5A6860] dark:text-[#AAB8AF]">(يمتد 7 أيام من التاريخ المحدد)</span>
            </div>
          }

          <!-- Monthly Controls -->
          @if (activePeriod() === 'monthly') {
            <div class="flex items-center flex-wrap gap-2.5 sm:gap-3">
              <div class="flex items-center gap-2">
                <label for="monthlyMonth" class="text-[#5A6860] dark:text-[#AAB8AF] font-medium">الشهر:</label>
                <select
                  id="monthlyMonth"
                  [ngModel]="monthlyMonth()"
                  (ngModelChange)="onMonthlyMonthChange($event)"
                  class="rounded-lg bg-white dark:bg-[#242A30] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#17191C] dark:focus:ring-[#E9FF78]"
                >
                  @for (m of arabicMonths; track m.value) {
                    <option [value]="m.value">{{ m.name }}</option>
                  }
                </select>
              </div>

              <div class="flex items-center gap-2">
                <label for="monthlyYear" class="text-[#5A6860] dark:text-[#AAB8AF] font-medium">السنة:</label>
                <select
                  id="monthlyYear"
                  [ngModel]="monthlyYear()"
                  (ngModelChange)="onMonthlyYearChange($event)"
                  class="rounded-lg bg-white dark:bg-[#242A30] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#17191C] dark:focus:ring-[#E9FF78]"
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
                <label for="customStart" class="text-[#5A6860] dark:text-[#AAB8AF] font-medium">من تاريخ:</label>
                <input
                  id="customStart"
                  type="date"
                  [ngModel]="customStartDate()"
                  (ngModelChange)="onCustomStartChange($event)"
                  class="rounded-lg bg-white dark:bg-[#242A30] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#17191C] dark:focus:ring-[#E9FF78]"
                />
              </div>

              <div class="flex items-center gap-2">
                <label for="customEnd" class="text-[#5A6860] dark:text-[#AAB8AF] font-medium">إلى تاريخ:</label>
                <input
                  id="customEnd"
                  type="date"
                  [ngModel]="customEndDate()"
                  (ngModelChange)="onCustomEndChange($event)"
                  class="rounded-lg bg-white dark:bg-[#242A30] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#17191C] dark:focus:ring-[#E9FF78]"
                />
              </div>

              <button
                type="button"
                (click)="applyCustomFilter()"
                class="min-h-[38px] px-4 py-2 rounded-lg bg-[#17191C] dark:bg-[#E9FF78] hover:bg-[#2A2E33] dark:hover:bg-[#D7EE58] text-white dark:text-[#111315] font-bold text-xs sm:text-sm transition-colors cursor-pointer shadow-sm"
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
        <div class="p-4 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] border-t-4 border-t-[#D99B32] shadow-sm space-y-1.5 flex flex-col justify-between">
          <div class="flex items-center justify-between text-xs text-[#5A6860] dark:text-[#AAB8AF]">
            <span class="font-semibold">إجمالي المبيعات (الفترة):</span>
            <span class="text-[10px] px-1.5 py-0.5 rounded bg-[#E9EFEB] dark:bg-[#242A30] text-[#111315] dark:text-[#E9FF78] font-mono font-bold">صفر ضريبة</span>
          </div>
          <div class="flex items-baseline gap-2">
            <span id="periodTotalSalesAmount" class="text-2xl sm:text-3xl font-black text-[#111315] dark:text-[#E9FF78] font-mono tracking-tight">
              {{ periodTotalAmount() | number:'1.2-2' }}
            </span>
            <span class="text-xs sm:text-sm font-bold text-[#5A6860] dark:text-[#AAB8AF]">{{ '' | storeCurrency }}</span>
          </div>
          <p class="text-[10px] text-[#5A6860] dark:text-[#AAB8AF]">صافي إيرادات الفواتير المكتملة</p>
        </div>

        <!-- Card 2: Total Profit (Critical High-Contrast Green/Red) -->
        <div
          class="p-4 rounded-xl bg-white dark:bg-[#1C1F23] shadow-sm space-y-1.5 flex flex-col justify-between transition-all border-t-4"
          [ngClass]="periodTotalProfit() >= 0 ? 'border border-[#D0DCD2] dark:border-[#2D3339] border-t-emerald-600 dark:border-t-emerald-500' : 'border border-[#D0DCD2] dark:border-[#2D3339] border-t-red-600 dark:border-t-red-500'"
        >
          <div class="flex items-center justify-between text-xs text-[#5A6860] dark:text-[#AAB8AF]">
            <span class="font-semibold">إجمالي الأرباح (الفترة):</span>
            @if (periodTotalProfit() >= 0) {
              <span class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 font-bold border border-emerald-300 dark:border-emerald-700">صافي ربح</span>
            } @else {
              <span class="text-[10px] px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/70 text-red-800 dark:text-red-300 font-bold border border-red-300 dark:border-red-700">صافي خسارة</span>
            }
          </div>
          <div class="flex items-baseline gap-2">
            <span
              id="periodTotalProfitAmount"
              class="text-2xl sm:text-3xl font-black font-mono tracking-tight"
              [ngClass]="periodTotalProfit() >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'"
            >
              {{ (periodTotalProfit() > 0 ? '+' : '') + (periodTotalProfit() | number:'1.2-2') }}
            </span>
            <span class="text-xs sm:text-sm font-bold" [ngClass]="periodTotalProfit() >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'">{{ '' | storeCurrency }}</span>
          </div>
          @if (invoicesWithMissingCostCount() > 0) {
            <p class="text-[10px] text-amber-700 dark:text-amber-400 truncate flex items-center gap-1" title="يوجد {{ invoicesWithMissingCostCount() }} فاتورة سابقة تفتقر لسجل التكلفة تم استبعادها منعاً للتقدير الجزافي">
              <svg class="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
              <span>مستبعد {{ invoicesWithMissingCostCount() }} فاتورة لغياب التكلفة</span>
            </p>
          } @else {
            <p class="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium">محسوبة من تكلفة الشراء التاريخية المجمدة</p>
          }
        </div>

        <!-- Card 3: Completed Invoices Count -->
        <div class="p-4 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] border-t-4 border-t-[#3B82F6] shadow-sm space-y-1.5 flex flex-col justify-between">
          <p class="text-xs text-[#5A6860] dark:text-[#AAB8AF] font-semibold">عدد الفواتير المكتملة:</p>
          <div class="flex items-baseline gap-2">
            <span id="periodTotalInvoicesCount" class="text-2xl sm:text-3xl font-black text-[#111315] dark:text-[#F3F5F3] font-mono tracking-tight">
              {{ totalCount() }}
            </span>
            <span class="text-xs text-[#5A6860] dark:text-[#AAB8AF]">فاتورة</span>
          </div>
          <p class="text-[10px] text-[#5A6860] dark:text-[#AAB8AF]">فواتير مكتملة مستبعد منها المسودات</p>
        </div>

        <!-- Card 4: Average Invoice Value -->
        <div class="p-4 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] border-t-4 border-t-[#8B5CF6] shadow-sm space-y-1.5 flex flex-col justify-between">
          <p class="text-xs text-[#5A6860] dark:text-[#AAB8AF] font-semibold">متوسط قيمة الفاتورة:</p>
          <div class="flex items-baseline gap-2">
            <span id="periodAverageInvoiceAmount" class="text-2xl sm:text-3xl font-black text-[#2563EB] dark:text-[#60A5FA] font-mono tracking-tight">
              {{ averageInvoiceAmount() | number:'1.2-2' }}
            </span>
            <span class="text-xs sm:text-sm font-bold text-[#2563EB] dark:text-[#60A5FA]">{{ '' | storeCurrency }}</span>
          </div>
          <p class="text-[10px] text-[#5A6860] dark:text-[#AAB8AF]">معدل القيمة الإجمالية لكل فاتورة</p>
        </div>
      </div>

      <!-- Completed Sales Invoices Data Table -->
      <div class="rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm overflow-hidden">
        <!-- Error State -->
        @if (error()) {
          <div class="p-4 bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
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
            <div class="w-8 h-8 border-4 border-[#17191C] dark:border-[#E9FF78] border-t-transparent rounded-full animate-spin"></div>
            <p class="text-xs text-[#5A6860] dark:text-[#AAB8AF]">جاري تحميل سجل المبيعات والتدقيق الزمني...</p>
          </div>
        } @else if (invoices().length === 0) {
          <!-- Empty State -->
          <div class="p-12 flex flex-col items-center justify-center text-center space-y-2 text-[#5A6860] dark:text-[#AAB8AF]">
            <p class="text-sm font-bold text-[#111315] dark:text-[#F3F5F3]">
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
                class="mt-2 px-3 py-1.5 rounded-lg bg-[#E9EFEB] dark:bg-[#242A30] hover:bg-[#DFE7E1] dark:hover:bg-[#2D353D] text-[#111315] dark:text-[#E9FF78] text-xs font-semibold border border-[#D0DCD2] dark:border-[#2D3339] transition-colors cursor-pointer"
              >
                مسح البحث وعرض كل فواتير الفترة
              </button>
            }
          </div>
        } @else {
          <!-- Desktop Table View -->
          <div class="hidden lg:block overflow-x-auto touch-scroll">
            <table class="w-full text-right text-xs border-collapse">
              <thead class="bg-[#E9EFEB] dark:bg-[#242A30] text-[#111315] dark:text-[#F3F5F3] font-bold border-b border-[#D0DCD2] dark:border-[#2D3339]">
                <tr>
                  <th class="px-2 py-3 w-8 text-center">#</th>
                  <th class="px-2 py-3 whitespace-nowrap">رقم الفاتورة</th>
                  <th class="px-2 py-3 whitespace-nowrap">التاريخ والوقت</th>
                  <th class="px-2 py-3 whitespace-nowrap">سجلت بواسطة</th>
                  <th class="px-2 py-3 whitespace-nowrap">العميل</th>
                  <th class="px-2 py-3 text-center whitespace-nowrap">الإجمالي ({{ '' | storeCurrency }})</th>
                  <th class="px-2 py-3 text-center whitespace-nowrap">حالة السداد</th>
                  <th class="px-2 py-3 text-center whitespace-nowrap">الإجراءات</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#E2E8E3] dark:divide-[#2D3339] bg-white dark:bg-[#1C1F23]">
                @for (inv of invoices(); track inv.id; let idx = $index) {
                  <tr class="hover:bg-[#F3F5F3] dark:hover:bg-[#242A30]/60 transition-colors">
                    <td class="px-2 py-3 text-center text-[#5A6860] dark:text-[#AAB8AF] font-mono whitespace-nowrap">
                      {{ (currentPage() - 1) * pageSize() + idx + 1 }}
                    </td>
                    <td class="px-2 py-3 font-mono font-bold text-[#111315] dark:text-[#E9FF78] whitespace-nowrap">
                      <div class="inline-flex items-center gap-1.5">
                        <span>{{ inv.invoiceNumber }}</span>
                        <app-copy-invoice-button [invoiceNumber]="inv.invoiceNumber" />
                      </div>
                    </td>
                    <td class="px-2 py-3 text-[#5A6860] dark:text-[#AAB8AF] font-mono text-[11px] whitespace-nowrap">
                      {{ inv.invoiceDateTimeLocal }}
                    </td>
                    <td class="px-2 py-3 text-[#111315] dark:text-[#F3F5F3] font-semibold text-xs whitespace-nowrap max-w-[110px] truncate" [title]="inv.recordedByUserName || 'غير معروف'">
                      {{ inv.recordedByUserName || 'غير معروف' }}
                    </td>
                    <td class="px-2 py-3 text-[#111315] dark:text-[#F3F5F3] max-w-[140px] truncate" [title]="inv.customerName || 'عميل نقدي'">
                      {{ inv.customerName || 'عميل نقدي' }}
                    </td>
                    <td class="px-2 py-3 text-center font-mono font-bold text-[#111315] dark:text-[#F3F5F3] whitespace-nowrap">
                      {{ inv.totalAmount | number:'1.2-2' }}
                    </td>
                    <td class="px-2 py-3 text-center whitespace-nowrap">
                      @if (inv.paymentStatus === 'Paid') {
                        <span class="inline-block px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold border border-emerald-300 dark:border-emerald-700 whitespace-nowrap">
                          مسددة بالكامل
                        </span>
                      } @else if (inv.paymentStatus === 'PartiallyPaid') {
                        <span class="inline-block px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-bold border border-amber-300 dark:border-amber-700 whitespace-nowrap">
                          مسددة جزئياً
                        </span>
                      } @else {
                        <span class="inline-block px-2 py-0.5 rounded-full bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300 text-[10px] font-bold border border-red-300 dark:border-red-700 whitespace-nowrap">
                          غير مسددة
                        </span>
                      }
                    </td>
                    <td class="px-2 py-3 text-center whitespace-nowrap">
                      <div class="inline-flex items-center justify-center gap-1">
                        <!-- Details View Button -->
                        <a
                          [routerLink]="['/sales', inv.id]"
                          id="view-invoice-btn-{{ inv.id }}"
                          class="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#E9EFEB] dark:bg-[#242A30] hover:bg-[#DFE7E1] dark:hover:bg-[#2D353D] text-[#111315] dark:text-[#F3F5F3] border border-[#D0DCD2] dark:border-[#2D3339] text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
                          title="عرض تفاصيل الفاتورة"
                          aria-label="عرض تفاصيل الفاتورة"
                        >
                          <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>
                          </svg>
                          <span>عرض</span>
                        </a>
                        <!-- Thermal Receipt Print Button -->
                        <button
                          type="button"
                          (click)="reprintReceipt(inv.id)"
                          id="print-receipt-btn-{{ inv.id }}"
                          class="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
                          title="إعادة طباعة الإيصال (DEC-07)"
                          aria-label="طباعة إيصال الفاتورة"
                        >
                          <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/>
                          </svg>
                          <span>طباعة</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Mobile & Tablet Card-Based Responsive View (DEC-15) -->
          <div class="block lg:hidden p-3 space-y-3">
            @for (inv of invoices(); track inv.id; let idx = $index) {
              <div class="p-4 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm space-y-3 hover:border-[#17191C] dark:hover:border-[#E9FF78]/60 transition-colors">
                <!-- Header: # + Invoice Number + Copy Button + Status Badge -->
                <div class="flex items-center justify-between gap-2 border-b border-[#E2E8E3] dark:border-[#2D3339] pb-2.5">
                  <div class="flex items-center gap-1.5 font-mono">
                    <span class="text-xs text-[#5A6860] dark:text-[#AAB8AF]">#{{ (currentPage() - 1) * pageSize() + idx + 1 }}</span>
                    <span class="font-bold text-[#111315] dark:text-[#E9FF78] text-sm">{{ inv.invoiceNumber }}</span>
                    <app-copy-invoice-button [invoiceNumber]="inv.invoiceNumber" />
                  </div>
                  <div>
                    @if (inv.paymentStatus === 'Paid') {
                      <span class="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold border border-emerald-300 dark:border-emerald-700 whitespace-nowrap">
                        مسددة بالكامل
                      </span>
                    } @else if (inv.paymentStatus === 'PartiallyPaid') {
                      <span class="px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-bold border border-amber-300 dark:border-amber-700 whitespace-nowrap">
                        مسددة جزئياً
                      </span>
                    } @else {
                      <span class="px-2.5 py-0.5 rounded-full bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300 text-[10px] font-bold border border-red-300 dark:border-red-700 whitespace-nowrap">
                        غير مسددة
                      </span>
                    }
                  </div>
                </div>

                <!-- Customer & Date -->
                <div class="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span class="text-[#5A6860] dark:text-[#AAB8AF] block text-[11px]">العميل</span>
                    <span class="font-bold text-[#111315] dark:text-[#F3F5F3] mt-0.5 block truncate">{{ inv.customerName || 'عميل نقدي' }}</span>
                  </div>
                  <div class="text-left font-mono">
                    <span class="text-[#5A6860] dark:text-[#AAB8AF] block text-[11px]">التاريخ والوقت</span>
                    <span class="text-[#111315] dark:text-[#F3F5F3] text-[11px] mt-0.5 block">{{ inv.invoiceDateTimeLocal }}</span>
                  </div>
                </div>

                <!-- Creator Attribution (DEC-15) -->
                <div class="flex items-center justify-between text-xs px-2 py-1.5 rounded bg-[#F8FAF9] dark:bg-[#242A30] border border-[#E2E8E3] dark:border-[#2D3339]">
                  <span class="text-[#5A6860] dark:text-[#AAB8AF]">سجلت بواسطة:</span>
                  <span class="font-bold text-[#111315] dark:text-[#F3F5F3]">{{ inv.recordedByUserName || 'غير معروف' }}</span>
                </div>

                <!-- Financials Grid (4 metrics: Total, Paid, Remaining, Profit) -->
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 rounded-lg bg-[#F8FAF9] dark:bg-[#242A30] border border-[#E2E8E3] dark:border-[#2D3339] text-center text-xs">
                  <div class="p-1 rounded bg-white dark:bg-[#1C1F23]">
                    <span class="text-[10px] text-[#5A6860] dark:text-[#AAB8AF] block">الإجمالي</span>
                    <span class="font-bold font-mono text-[#111315] dark:text-[#F3F5F3] text-sm mt-0.5 block">{{ inv.totalAmount | number:'1.2-2' }}</span>
                    <span class="text-[9px] text-[#5A6860] dark:text-[#AAB8AF]">{{ '' | storeCurrency }}</span>
                  </div>
                  <div class="p-1 rounded bg-white dark:bg-[#1C1F23]">
                    <span class="text-[10px] text-[#5A6860] dark:text-[#AAB8AF] block">المدفوع</span>
                    <span class="font-bold font-mono text-emerald-700 dark:text-emerald-400 text-sm mt-0.5 block">{{ inv.paidAmount | number:'1.2-2' }}</span>
                    <span class="text-[9px] text-[#5A6860] dark:text-[#AAB8AF]">{{ '' | storeCurrency }}</span>
                  </div>
                  <div class="p-1 rounded bg-white dark:bg-[#1C1F23]">
                    <span class="text-[10px] text-[#5A6860] dark:text-[#AAB8AF] block">المتبقي</span>
                    <span class="font-bold font-mono text-sm mt-0.5 block" [ngClass]="inv.remainingAmount > 0 ? 'text-amber-700 dark:text-amber-400 font-bold' : 'text-[#5A6860] dark:text-[#AAB8AF]'">
                      {{ inv.remainingAmount | number:'1.2-2' }}
                    </span>
                    <span class="text-[9px] text-[#5A6860] dark:text-[#AAB8AF]">{{ '' | storeCurrency }}</span>
                  </div>
                  <div class="p-1 rounded bg-white dark:bg-[#1C1F23]">
                    <span class="text-[10px] text-[#5A6860] dark:text-[#AAB8AF] block">ربح الفاتورة</span>
                    @if (inv.hasUndeterminedCost || inv.profit == null) {
                      <span class="font-bold text-xs mt-1 block text-[#8B9690]">غير محدد</span>
                    } @else if (inv.profit > 0) {
                      <span class="font-bold font-mono text-emerald-700 dark:text-emerald-400 text-sm mt-0.5 block">+{{ inv.profit | number:'1.2-2' }}</span>
                      <span class="text-[9px] text-emerald-700 dark:text-emerald-400">{{ '' | storeCurrency }}</span>
                    } @else if (inv.profit < 0) {
                      <span class="font-bold font-mono text-red-700 dark:text-red-400 text-sm mt-0.5 block">{{ inv.profit | number:'1.2-2' }}</span>
                      <span class="text-[9px] text-red-700 dark:text-red-400">{{ '' | storeCurrency }}</span>
                    } @else {
                      <span class="font-bold font-mono text-[#5A6860] dark:text-[#AAB8AF] text-sm mt-0.5 block">0.00</span>
                      <span class="text-[9px] text-[#5A6860] dark:text-[#AAB8AF]">{{ '' | storeCurrency }}</span>
                    }
                  </div>
                </div>

                <!-- Action Buttons Footer -->
                <div class="flex items-center gap-2 pt-1 border-t border-[#E2E8E3] dark:border-[#2D3339]">
                  <a
                    [routerLink]="['/sales', inv.id]"
                    class="flex-1 min-h-[40px] py-2 px-3.5 rounded-xl bg-[#E9EFEB] dark:bg-[#242A30] hover:bg-[#DFE7E1] dark:hover:bg-[#2D353D] text-[#111315] dark:text-[#F3F5F3] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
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
          <div class="px-4 py-3 border-t border-[#D0DCD2] dark:border-[#2D3339] bg-[#F8FAF9] dark:bg-[#242A30] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div class="flex items-center gap-2 text-[#5A6860] dark:text-[#AAB8AF]">
              <span>إجمالي السجلات: <strong class="text-[#111315] dark:text-[#E9FF78] font-mono">{{ totalCount() }}</strong></span>
              <span>|</span>
              <span>صفحة <strong class="text-[#111315] dark:text-[#F3F5F3] font-mono">{{ currentPage() }}</strong> من <strong class="text-[#111315] dark:text-[#F3F5F3] font-mono">{{ totalPages() }}</strong></span>
            </div>

            <div class="flex items-center gap-2">
              <div class="flex items-center gap-1 text-[#5A6860] dark:text-[#AAB8AF]">
                <label for="pageSizeSelect">السطور:</label>
                <select
                  id="pageSizeSelect"
                  [ngModel]="pageSize()"
                  (ngModelChange)="onPageSizeChange($event)"
                  class="rounded bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] px-2 py-1 focus:outline-none"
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
                  class="px-2.5 py-1 rounded bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] hover:bg-[#E9EFEB] dark:hover:bg-[#2D3339] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  السابق
                </button>
                <button
                  type="button"
                  (click)="goToPage(currentPage() + 1)"
                  [disabled]="currentPage() >= totalPages()"
                  class="px-2.5 py-1 rounded bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] hover:bg-[#E9EFEB] dark:hover:bg-[#2D3339] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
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
        [isCompletedSale]="true"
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
  protected readonly cairoDateService = inject(CairoDateService);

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
