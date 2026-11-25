import { Component, inject, input, output, ViewEncapsulation } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { SalesReportDto } from '../../core/models/sales.models';
import { PrintManagerService } from '../../core/services/print-manager.service';
import { CairoDateService } from '../../core/services/cairo-date.service';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ButtonComponent } from '../../shared/components/button/button.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Printable Sales & Profit Financial Report Modal (A4 Multi-Page Layout)
 * Implements:
 * - Strict period-filtered completed sales auditing (Daily, Weekly, Monthly, Custom) in Cairo local time.
 * - 4 Key Financial Summary Metrics: Total Sales, Total Collected, Total Outstanding, and Total Profit.
 * - Verified historical frozen cost snapshots: Profit = (Unit Selling Price - Unit Purchase Cost) * Quantity.
 * - Transparent flagging of invoices missing historical purchase cost without guessing.
 * - Full isolation during A4 printing: table-header-group repeat, row page-break protection, and black-and-white readability.
 */
@Component({
  selector: 'app-sales-report-print-modal',
  standalone: true,
  imports: [CommonModule, DecimalPipe, ModalComponent, ButtonComponent, StoreCurrencyPipe],
  encapsulation: ViewEncapsulation.None,
  template: `
    <app-modal
      [isOpen]="isOpen()"
      [title]="'تقرير سجل المبيعات والأرباح المعتمد (A4)'"
      [size]="'xl'"
      (closed)="onClose()"
    >
      <div class="space-y-4 select-none" dir="rtl">
        <!-- Control Header & Period Pill -->
        <div class="p-3.5 rounded-xl bg-white dark:bg-[#242A30] border border-[#D0DCD2] dark:border-[#2D3339] text-xs text-[#111315] dark:text-[#F3F5F3] flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div class="flex items-center gap-2">
            <svg class="w-5 h-5 text-[#17191C] dark:text-[#E9FF78] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>
            <div>
              <span class="font-bold text-[#111315] dark:text-[#F3F5F3]">سجل المبيعات والتدقيق المالي</span>
              <p class="text-[11px] text-[#5A6860] dark:text-[#AAB8AF]">تقرير شامل للأرباح والمتحصلات ({{ cairoDateService.getActiveTimeZoneLabel() }})</p>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <span class="px-3 py-1 rounded-full bg-[#E9EFEB] dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#E9FF78] font-mono font-bold text-xs">
              {{ report()?.periodLabel || 'الفترة المحددة' }}
            </span>
            <button
              type="button"
              (click)="refresh.emit()"
              [disabled]="isLoading()"
              class="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#E9EFEB] dark:bg-[#1C1F23] hover:bg-[#DFE7E1] dark:hover:bg-[#2D353D] text-[#111315] dark:text-[#F3F5F3] border border-[#D0DCD2] dark:border-[#2D3339] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
              title="تحديث بيانات التقرير"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
              <span>تحديث</span>
            </button>
          </div>
        </div>

        @if (isLoading()) {
          <div class="p-16 flex flex-col items-center justify-center text-center space-y-3">
            <div class="w-9 h-9 border-4 border-[#F2BE45] border-t-transparent rounded-full animate-spin"></div>
            <p class="text-xs text-[#B9AFC2]">جاري تجميع وحساب بيانات تقرير المبيعات والأرباح...</p>
          </div>
        } @else if (!report() || report()!.invoices.length === 0) {
          <div class="p-12 text-center text-[#B9AFC2] space-y-2">
            <p class="text-sm font-bold text-[#F4EFF8]">لا توجد فواتير مبيعات مكتملة في الفترة المحددة</p>
            <p class="text-xs">لم تسجل عمليات بيع نهائية ضمن نطاق التواريخ المختار بتوقيت القاهرة.</p>
          </div>
        } @else {
          <!-- On-Screen Visual Report Preview (Screen Only) -->
          <div
            id="sales-report-screen-preview"
            class="report-screen-preview p-6 rounded-xl bg-white text-gray-900 font-sans text-xs shadow-lg space-y-4 border border-gray-200"
            dir="rtl"
          >
            <!-- Store Header -->
            <div class="text-center pb-3 border-b-2 border-gray-900">
              <div class="inline-block px-2.5 py-0.5 mb-1 rounded bg-[#F2BE45]/15 text-[#B45309] text-[10px] font-bold">
                تقرير معتمد • إدارة المبيعات
              </div>
              <h2 class="text-xl font-black text-gray-900 tracking-tight leading-snug">
                {{ getStoreName() }}
              </h2>
              <div class="text-xs font-bold text-gray-700 mt-0.5">
                تقرير سجل المبيعات والأرباح (Sales History & Profit Report)
              </div>
              <div class="text-[11px] text-gray-500 font-mono mt-1 flex items-center justify-center gap-3">
                <span>الفترة: <strong class="text-gray-800">{{ report()?.periodLabel }}</strong></span>
                <span>•</span>
                <span>تاريخ الاستخراج: {{ report()?.generatedAtCairo }}</span>
                <span>•</span>
                <span>بتوقيت القاهرة</span>
              </div>
            </div>

            <!-- Financial Summary 4-Grid Cards -->
            <div class="grid grid-cols-2 md:grid-cols-4 gap-3 bg-gray-50 p-3.5 rounded-xl border border-gray-200">
              <!-- Card 1: Total Sales -->
              <div class="p-2.5 rounded-lg bg-white border border-gray-200 shadow-sm">
                <span class="text-gray-500 text-[11px] font-semibold block">إجمالي المبيعات (Net Sales)</span>
                <p class="font-black font-mono text-gray-900 text-base mt-1">
                  {{ report()?.totalSalesAmount || 0 | number:'1.2-2' }} <span class="text-xs font-bold text-gray-600">{{ '' | storeCurrency }}</span>
                </p>
                <span class="text-[10px] text-gray-400 font-mono">{{ report()?.totalInvoicesCount }} فاتورة مكتملة</span>
              </div>

              <!-- Card 2: Total Collected -->
              <div class="p-2.5 rounded-lg bg-white border border-green-200 shadow-sm">
                <span class="text-green-700 text-[11px] font-semibold block">إجمالي المحصل (Collected)</span>
                <p class="font-black font-mono text-green-700 text-base mt-1">
                  {{ report()?.totalCollectedAmount || 0 | number:'1.2-2' }} <span class="text-xs font-bold text-green-800">{{ '' | storeCurrency }}</span>
                </p>
                <span class="text-[10px] text-gray-400">سيولة المقبوضات الفعلية</span>
              </div>

              <!-- Card 3: Total Outstanding -->
              <div class="p-2.5 rounded-lg bg-white border border-amber-200 shadow-sm">
                <span class="text-amber-700 text-[11px] font-semibold block">المتبقي الآجل (Outstanding)</span>
                <p class="font-black font-mono text-amber-700 text-base mt-1">
                  {{ report()?.totalOutstandingAmount || 0 | number:'1.2-2' }} <span class="text-xs font-bold text-amber-800">{{ '' | storeCurrency }}</span>
                </p>
                <span class="text-[10px] text-gray-400">ديون فواتير الفترة</span>
              </div>

              <!-- Card 4: Total Gross Profit -->
              <div class="p-2.5 rounded-lg bg-white border border-blue-200 shadow-sm">
                <span class="text-blue-700 text-[11px] font-semibold block">إجمالي الأرباح (Gross Profit)</span>
                <p class="font-black font-mono text-blue-700 text-base mt-1">
                  {{ report()?.totalProfit || 0 | number:'1.2-2' }} <span class="text-xs font-bold text-blue-800">{{ '' | storeCurrency }}</span>
                </p>
                <span class="text-[10px] text-gray-400 font-mono">ربح التكلفة التاريخية</span>
              </div>
            </div>

            <!-- Historical Cost Verification & Data Integrity Notice -->
            <div class="p-2.5 rounded-lg text-[11px] leading-relaxed border"
              [ngClass]="report()?.hasAnyUndeterminedCost ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-emerald-50 border-emerald-200 text-emerald-900'">
              <div class="flex items-start gap-2">
                @if (report()?.hasAnyUndeterminedCost) {
                  <svg class="w-4 h-4 text-amber-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
                } @else {
                  <svg class="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                }
                <div>
                  <p class="font-bold">{{ report()?.profitStatusMessage }}</p>
                  @if (report()?.hasAnyUndeterminedCost) {
                    <p class="text-[10px] text-amber-700 mt-0.5">
                      الفواتير التي تفتقر لسعر التكلفة موضح أمامها (غير محدد*) حفاظاً على الأمانة المحاسبية وعدم تقدير الأرباح جزافياً.
                    </p>
                  }
                </div>
              </div>
            </div>

            <!-- Invoices Table Preview -->
            <div class="overflow-x-auto max-h-72 touch-scroll">
              <table class="w-full text-right text-[11px] border border-gray-200">
                <thead class="bg-gray-100 text-gray-800 font-bold border-b border-gray-200 sticky top-0">
                  <tr>
                    <th class="p-2 text-center w-8">#</th>
                    <th class="p-2">رقم الفاتورة</th>
                    <th class="p-2">تاريخ الفاتورة</th>
                    <th class="p-2">العميل</th>
                    <th class="p-2 text-center">الكمية</th>
                    <th class="p-2 text-left">الإجمالي ({{ '' | storeCurrency }})</th>
                    <th class="p-2 text-left">المحصل ({{ '' | storeCurrency }})</th>
                    <th class="p-2 text-left">المتبقي ({{ '' | storeCurrency }})</th>
                    <th class="p-2 text-left">الربح ({{ '' | storeCurrency }})</th>
                    <th class="p-2 text-center">حالة السداد</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-200 text-gray-700">
                  @for (inv of report()?.invoices; track inv.id; let idx = $index) {
                    <tr class="hover:bg-gray-50">
                      <td class="p-2 text-center font-mono text-gray-500">{{ idx + 1 }}</td>
                      <td class="p-2 font-mono font-bold text-gray-900">{{ inv.invoiceNumber }}</td>
                      <td class="p-2 font-mono text-gray-600">{{ inv.invoiceDateTimeLocal }}</td>
                      <td class="p-2 font-medium">{{ inv.customerName || 'عميل نقدي عام' }}</td>
                      <td class="p-2 text-center font-mono">{{ inv.netQuantitySold | number:'1.0-3' }}</td>
                      <td class="p-2 font-mono font-bold text-gray-900 text-left">{{ inv.invoiceTotal | number:'1.2-2' }}</td>
                      <td class="p-2 font-mono text-green-700 text-left">{{ inv.paidAmount | number:'1.2-2' }}</td>
                      <td class="p-2 font-mono text-left" [class.text-amber-700]="inv.remainingAmount > 0" [class.text-gray-400]="inv.remainingAmount === 0">
                        {{ inv.remainingAmount | number:'1.2-2' }}
                      </td>
                      <td class="p-2 font-mono text-left font-bold" [class.text-blue-700]="inv.profit !== null" [class.text-gray-400]="inv.profit === null">
                        {{ inv.profit !== null ? (inv.profit | number:'1.2-2') : 'غير محدد*' }}
                      </td>
                      <td class="p-2 text-center">
                        @if (inv.paymentStatus === 'Paid') {
                          <span class="px-1.5 py-0.5 rounded text-[9px] bg-green-100 text-green-800 font-bold">مسددة</span>
                        } @else if (inv.paymentStatus === 'PartiallyPaid') {
                          <span class="px-1.5 py-0.5 rounded text-[9px] bg-amber-100 text-amber-800 font-bold">جزئياً</span>
                        } @else {
                          <span class="px-1.5 py-0.5 rounded text-[9px] bg-red-100 text-red-800 font-bold">غير مسددة</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }
      </div>

      <!-- Modal Footer -->
      <div modal-footer class="flex items-center justify-between w-full">
        <app-button
          variant="secondary"
          size="md"
          (btnClick)="onClose()"
        >
          إغلاق
        </app-button>

        <button
          type="button"
          id="confirm-print-sales-history-btn"
          (click)="printReport()"
          [disabled]="isLoading() || !report() || report()!.invoices.length === 0"
          class="min-h-[40px] px-5 py-2 rounded-xl text-xs sm:text-sm font-bold text-white bg-[#0D9488] hover:bg-[#0F766E] active:bg-[#115E59] transition-all shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
          <span>طباعة التقرير الرسمي (A4)</span>
        </button>
      </div>
    </app-modal>

    @if (report()) {
      <!-- =================================================================================== -->
      <!-- DEDICATED ISOLATED MULTI-PAGE A4 PRINT CONTAINER (PRINT ONLY - NEVER ON SCREEN)     -->
      <!-- Strictly prints the official report with recurring thead and zero application chrome -->
      <!-- =================================================================================== -->
      <div id="sales-history-report-isolated-container" class="sales-history-isolated-print" dir="rtl">
      <!-- Printable Page Header -->
      <div class="print-header-block">
        <div class="print-brand-row">
          <div class="print-brand-info">
            <h1 class="print-store-name">{{ getStoreName() }}</h1>
            <p class="print-store-subtitle">نظام نقاط البيع وإدارة الأعمال • تقرير مالي وإداري معتمد</p>
          </div>
          <div class="print-badge-box">
            <div class="print-badge-title">تقرير سجل المبيعات والأرباح</div>
            <div class="print-badge-period">{{ report()?.periodLabel }}</div>
          </div>
        </div>

        <div class="print-meta-row">
          <span>نطاق التقرير: <strong>{{ report()?.startDateCairo }}</strong> إلى <strong>{{ report()?.endDateCairo }}</strong></span>
          <span>•</span>
          <span>تاريخ الاستخراج: <strong>{{ report()?.generatedAtCairo }}</strong> (توقيت القاهرة)</span>
          <span>•</span>
          <span>ضريبة المبيعات: <strong>معفى (0% - REQ-POS-04)</strong></span>
        </div>
      </div>

      <div class="print-divider-solid"></div>

      <!-- Financial Summary Cards (A4 B&W Grid) -->
      <div class="print-summary-grid">
        <div class="print-summary-card">
          <div class="print-card-label">إجمالي المبيعات (Net Sales)</div>
          <div class="print-card-value font-mono">{{ report()?.totalSalesAmount || 0 | number:'1.2-2' }} {{ '' | storeCurrency }}</div>
          <div class="print-card-sub font-mono">{{ report()?.totalInvoicesCount }} فاتورة مكتملة ({{ report()?.totalUnitsSold }} قطعة)</div>
        </div>

        <div class="print-summary-card">
          <div class="print-card-label">إجمالي المحصل (Collected)</div>
          <div class="print-card-value font-mono">{{ report()?.totalCollectedAmount || 0 | number:'1.2-2' }} {{ '' | storeCurrency }}</div>
          <div class="print-card-sub">المقبوضات النقدية والإلكترونية</div>
        </div>

        <div class="print-summary-card">
          <div class="print-card-label">المتبقي الآجل (Outstanding)</div>
          <div class="print-card-value font-mono">{{ report()?.totalOutstandingAmount || 0 | number:'1.2-2' }} {{ '' | storeCurrency }}</div>
          <div class="print-card-sub">ديون مستحقة على فواتير الفترة</div>
        </div>

        <div class="print-summary-card">
          <div class="print-card-label">إجمالي الأرباح (Gross Profit)</div>
          <div class="print-card-value font-mono">{{ report()?.totalProfit || 0 | number:'1.2-2' }} {{ '' | storeCurrency }}</div>
          <div class="print-card-sub font-mono">ربح التكلفة التاريخية الفعلية</div>
        </div>
      </div>

      <!-- Profit Integrity Note -->
      <div class="print-integrity-note">
        <span class="print-note-badge">ملاحظة التدقيق المالي:</span>
        {{ report()?.profitStatusMessage }}
      </div>

      <!-- Invoices Details Table (Repeating thead across printed A4 pages) -->
      <table class="print-invoices-table">
        <thead>
          <tr>
            <th class="th-num">#</th>
            <th class="th-inv">رقم الفاتورة</th>
            <th class="th-date">تاريخ ووقت الفاتورة</th>
            <th class="th-cust">العميل</th>
            <th class="th-qty">الكمية</th>
            <th class="th-amt">الإجمالي ({{ '' | storeCurrency }})</th>
            <th class="th-amt">المدفوع ({{ '' | storeCurrency }})</th>
            <th class="th-amt">المتبقي ({{ '' | storeCurrency }})</th>
            <th class="th-amt">الربح ({{ '' | storeCurrency }})</th>
            <th class="th-status">الحالة</th>
          </tr>
        </thead>
        <tbody>
          @for (inv of report()?.invoices; track inv.id; let idx = $index) {
            <tr class="print-inv-row">
              <td class="td-num font-mono">{{ idx + 1 }}</td>
              <td class="td-inv font-mono font-bold">{{ inv.invoiceNumber }}</td>
              <td class="td-date font-mono">{{ inv.invoiceDateTimeLocal }}</td>
              <td class="td-cust">{{ inv.customerName || 'عميل نقدي عام' }}</td>
              <td class="td-qty font-mono">{{ inv.netQuantitySold | number:'1.0-3' }}</td>
              <td class="td-amt font-mono font-bold">{{ inv.invoiceTotal | number:'1.2-2' }}</td>
              <td class="td-amt font-mono">{{ inv.paidAmount | number:'1.2-2' }}</td>
              <td class="td-amt font-mono">{{ inv.remainingAmount | number:'1.2-2' }}</td>
              <td class="td-amt font-mono font-bold">{{ inv.profit !== null ? (inv.profit | number:'1.2-2') : 'غير محدد*' }}</td>
              <td class="td-status font-bold">
                {{ inv.paymentStatus === 'Paid' ? 'مسددة' : (inv.paymentStatus === 'PartiallyPaid' ? 'جزئي' : 'آجل') }}
              </td>
            </tr>
          }
        </tbody>
        <tfoot>
          <tr class="print-tfoot-row">
            <td colspan="4" class="tfoot-label">الإجمالي العام للفترة المحددة:</td>
            <td class="tfoot-val font-mono">{{ report()?.totalUnitsSold }} ق</td>
            <td class="tfoot-val font-mono">{{ report()?.totalSalesAmount || 0 | number:'1.2-2' }}</td>
            <td class="tfoot-val font-mono">{{ report()?.totalCollectedAmount || 0 | number:'1.2-2' }}</td>
            <td class="tfoot-val font-mono">{{ report()?.totalOutstandingAmount || 0 | number:'1.2-2' }}</td>
            <td class="tfoot-val font-mono font-bold">{{ report()?.totalProfit || 0 | number:'1.2-2' }}</td>
            <td class="tfoot-status font-mono">{{ report()?.totalInvoicesCount }} فاتورة</td>
          </tr>
        </tfoot>
      </table>

      <!-- Printable Sign-off & Audit Footer -->
      <div class="print-footer-block">
        <div class="print-signatures-grid">
          <div class="print-sign-box">
            <span>توقيع الكاشير / المسؤول: _______________________</span>
          </div>
          <div class="print-sign-box">
            <span>اعتماد إدارة المتجر: _______________________</span>
          </div>
        </div>
        <div class="print-footer-copyright">
          <span>{{ getStoreName() }} • نظام إدارة نقاط البيع (POS) • تقرير مالي معتمد مستخرج آلياً بتوقيت القاهرة</span>
        </div>
      </div>
    </div>
  }
`,
  styles: [`
    #sales-history-report-isolated-container {
      display: none;
      writing-mode: horizontal-tb;
      transform: none;
    }

    @media print {
      body.printing-sales-history-report {
        background: #ffffff !important;
        color: #000000 !important;
        width: 100% !important;
      }

      body.printing-sales-history-report #sales-history-report-isolated-container {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        padding: 0 !important;
        margin: 0 !important;
        direction: rtl !important;
        writing-mode: horizontal-tb !important;
        transform: none !important;
        font-family: 'IBM Plex Sans Arabic', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
        color: #000000 !important;
        background: #ffffff !important;
        line-height: 1.4 !important;
      }

      .print-header-block {
        padding-bottom: 10px;
        margin-bottom: 10px;
      }

      .print-brand-row {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        padding-bottom: 8px;
      }

      .print-store-name {
        margin: 0;
        font-size: 20px;
        font-weight: 900;
        letter-spacing: -0.02em;
        color: #000000;
      }

      .print-store-subtitle {
        margin: 3px 0 0 0;
        font-size: 11px;
        color: #4b5563;
      }

      .print-badge-box {
        border: 2px solid #1f2937;
        border-radius: 8px;
        padding: 6px 14px;
        text-align: center;
        background: #f9fafb;
      }

      .print-badge-title {
        font-size: 13px;
        font-weight: 900;
        color: #111827;
      }

      .print-badge-period {
        font-size: 11px;
        font-weight: 700;
        color: #374151;
        font-family: monospace;
        margin-top: 2px;
      }

      .print-meta-row {
        display: flex;
        justify-content: flex-start;
        gap: 12px;
        font-size: 10px;
        color: #4b5563;
        margin-top: 4px;
      }

      .print-divider-solid {
        height: 2px;
        background: #111827;
        margin: 8px 0 12px 0;
      }

      .print-summary-grid {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 8px;
        margin-bottom: 12px;
      }

      .print-summary-card {
        border: 1.5px solid #d1d5db;
        border-radius: 6px;
        padding: 8px;
        background: #f9fafb;
        page-break-inside: avoid;
      }

      .print-card-label {
        font-size: 10px;
        font-weight: 700;
        color: #4b5563;
      }

      .print-card-value {
        font-size: 14px;
        font-weight: 900;
        color: #111827;
        margin: 3px 0;
      }

      .print-card-sub {
        font-size: 9px;
        color: #6b7280;
      }

      .print-integrity-note {
        font-size: 9.5px;
        padding: 6px 10px;
        background: #f3f4f6;
        border: 1px solid #e5e7eb;
        border-radius: 6px;
        margin-bottom: 12px;
        color: #374151;
        page-break-inside: avoid;
      }

      .print-note-badge {
        font-weight: 800;
        color: #111827;
        margin-left: 4px;
      }

      .print-invoices-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 9.5px;
        page-break-inside: auto;
      }

      .print-invoices-table thead {
        display: table-header-group; /* Repeats table header on every printed page */
      }

      .print-invoices-table th {
        background: #e5e7eb !important;
        color: #111827 !important;
        font-weight: 800;
        padding: 6px 5px;
        border: 1px solid #9ca3af;
        text-align: right;
      }

      .print-invoices-table th.th-num { width: 28px; text-align: center; }
      .print-invoices-table th.th-inv { width: 110px; }
      .print-invoices-table th.th-date { width: 115px; }
      .print-invoices-table th.th-qty { width: 45px; text-align: center; }
      .print-invoices-table th.th-amt { text-align: left; }
      .print-invoices-table th.th-status { width: 50px; text-align: center; }

      .print-inv-row {
        page-break-inside: avoid;
        page-break-after: auto;
      }

      .print-invoices-table td {
        padding: 5px;
        border: 1px solid #d1d5db;
        color: #1f2937;
        vertical-align: middle;
      }

      .print-invoices-table td.td-num { text-align: center; color: #6b7280; }
      .print-invoices-table td.td-qty { text-align: center; }
      .print-invoices-table td.td-amt { text-align: left; }
      .print-invoices-table td.td-status { text-align: center; font-size: 9px; }

      .print-invoices-table tfoot {
        display: table-footer-group;
      }

      .print-tfoot-row td {
        background: #f3f4f6 !important;
        border-top: 2px solid #111827;
        font-weight: 800;
        padding: 6px 5px;
      }

      .tfoot-label {
        font-weight: 900;
        text-align: right;
      }

      .tfoot-val {
        text-align: left;
      }

      .tfoot-status {
        text-align: center;
      }

      .print-footer-block {
        margin-top: 25px;
        page-break-inside: avoid;
      }

      .print-signatures-grid {
        display: flex;
        justify-content: space-between;
        margin-bottom: 20px;
        font-size: 11px;
        color: #374151;
      }

      .print-footer-copyright {
        text-align: center;
        font-size: 9px;
        color: #6b7280;
        border-top: 1px dashed #d1d5db;
        padding-top: 8px;
      }
    }
  `]
})
export class SalesReportPrintModalComponent {
  private readonly printManager = inject(PrintManagerService);
  protected readonly cairoDateService = inject(CairoDateService);

  readonly storeName = input<string>('MONO');

  getStoreName(): string {
    const inputName = this.storeName();
    if (inputName && inputName !== 'MONO') return inputName;
    try {
      const data = sessionStorage.getItem('finzone_pos_user_info') || localStorage.getItem('finzone_pos_user_info');
      if (data) {
        const parsed = JSON.parse(data);
        if (parsed?.availableStores?.[0]?.storeName) {
          return parsed.availableStores[0].storeName;
        }
      }
    } catch {
      // ignore
    }
    return inputName || 'MONO';
  }

  readonly isOpen = input<boolean>(false);
  readonly report = input<SalesReportDto | null>(null);
  readonly isLoading = input<boolean>(false);

  readonly closed = output<void>();
  readonly refresh = output<void>();

  onClose(): void {
    this.closed.emit();
  }

  printReport(): void {
    if (!this.report()) return;
    this.printManager.printA4SalesReport();
  }
}
