import { Component, inject, input, output, ViewEncapsulation } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { DailySalesSummaryDto, TodaySalesInvoiceSummaryDto } from '../../core/models/dashboard.models';
import { PrintManagerService } from '../../core/services/print-manager.service';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ButtonComponent } from '../../shared/components/button/button.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Standardized 80mm Daily Sales Report Component (Workflow A)
 * Prints the daily sales summary and completed invoice breakdown for the store admin
 * on an 80mm thermal receipt roll with exact page dimensions and print isolation.
 */
@Component({
  selector: 'app-daily-sales-report-modal',
  standalone: true,
  imports: [CommonModule, DecimalPipe, ModalComponent, ButtonComponent, StoreCurrencyPipe],
  encapsulation: ViewEncapsulation.None,
  template: `
    <app-modal
      [isOpen]="isOpen()"
      [title]="'تقرير العمليات والمبيعات اليومية'"
      [size]="'lg'"
      (closed)="onClose()"
    >
      <div class="space-y-4 select-none" dir="rtl">
        <!-- Header Info Pill -->
        <div class="p-3.5 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-xs text-[#111315] dark:text-[#E5DEEC] flex items-center justify-between">
          <div class="flex items-center gap-2">
            <svg class="w-4 h-4 text-amber-700 dark:text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>
            <span class="font-bold text-[#111315] dark:text-[#F4EFF8]">ملخص حركة مبيعات اليوم (توقيت القاهرة)</span>
          </div>
          <span class="px-2.5 py-0.5 rounded-full bg-white dark:bg-[#1C1F23] border border-amber-300 dark:border-[#F2BE45]/40 text-amber-800 dark:text-[#F2BE45] font-mono font-bold text-xs">
            {{ summary()?.dateLocal || 'اليوم' }}
          </span>
        </div>

        <!-- On-Screen Visual Report Preview (Screen Only) -->
        <div
          id="daily-report-screen-preview"
          class="receipt-screen-preview p-5 rounded-xl bg-white text-gray-900 font-sans text-xs shadow-lg space-y-3.5 border-t-4 border-t-[#D99B32] border-x border-b border-[#E5E7EB]"
          dir="rtl"
        >
          <!-- Store Header -->
          <div class="text-center pb-2.5 border-b-2 border-gray-900">
            <h2 class="text-base font-black text-gray-900 tracking-tight leading-snug">
              {{ getStoreName() }}
            </h2>
            <div class="text-[11px] font-bold text-gray-700 mt-0.5">
              تقرير العمليات والمبيعات اليومية
            </div>
            <div class="text-[10px] text-gray-500 font-mono mt-0.5">
              تاريخ التقرير: {{ summary()?.dateLocal }} • توقيت القاهرة
            </div>
            <div class="w-16 h-0.5 bg-[#D99B32] mx-auto mt-1.5"></div>
          </div>

          <!-- Summary Metrics 4-Grid -->
          <div class="grid grid-cols-2 gap-2 text-xs bg-gray-50 p-2.5 rounded-lg border border-gray-200">
            <div>
              <span class="text-gray-500 text-[10px]">إجمالي المبيعات:</span>
              <p class="font-bold font-mono text-gray-900 text-sm">{{ summary()?.totalSalesAmount || 0 | number:'1.2-2' }} {{ '' | storeCurrency }}</p>
            </div>
            <div>
              <span class="text-gray-500 text-[10px]">عدد الفواتير المكتملة:</span>
              <p class="font-bold font-mono text-gray-900 text-sm">{{ summary()?.totalInvoicesCount || 0 }} فاتورة</p>
            </div>
            <div>
              <span class="text-gray-500 text-[10px]">السداد النقدي (كاش):</span>
              <p class="font-bold font-mono text-gray-800">{{ summary()?.cashPaymentsTotal || 0 | number:'1.2-2' }} {{ '' | storeCurrency }}</p>
            </div>
            <div>
              <span class="text-gray-500 text-[10px]">السداد الإلكتروني:</span>
              <p class="font-bold font-mono text-gray-800">{{ summary()?.electronicWalletPaymentsTotal || 0 | number:'1.2-2' }} {{ '' | storeCurrency }}</p>
            </div>
            <div>
              <span class="text-gray-500 text-[10px]">إجمالي المحصل:</span>
              <p class="font-bold font-mono text-green-700">{{ summary()?.totalPaidAmount || 0 | number:'1.2-2' }} {{ '' | storeCurrency }}</p>
            </div>
            <div>
              <span class="text-gray-500 text-[10px]">المتبقي الآجل:</span>
              <p class="font-bold font-mono" [class.text-red-600]="(summary()?.totalRemainingAmount || 0) > 0">
                {{ summary()?.totalRemainingAmount || 0 | number:'1.2-2' }} {{ '' | storeCurrency }}
              </p>
            </div>
          </div>

          <!-- Detailed Invoices Feed Table -->
          <div class="space-y-1.5 pt-1">
            <h3 class="text-[11px] font-bold text-gray-800 border-b border-gray-300 pb-1">
              بيان الفواتير المكتملة اليوم ({{ invoices().length }})
            </h3>

            @if (invoices().length === 0) {
              <p class="text-center text-gray-500 py-3 text-[11px]">لا توجد فواتير مبيعات مسجلة في هذا اليوم.</p>
            } @else {
              <table class="w-full text-right text-[10px] border-collapse">
                <thead>
                  <tr class="border-b border-gray-400 text-gray-700 font-bold">
                    <th class="py-1 text-right">رقم الفاتورة</th>
                    <th class="py-1 text-center">الوقت</th>
                    <th class="py-1 text-left">الإجمالي</th>
                    <th class="py-1 text-left">المدفوع</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-200">
                  @for (inv of invoices(); track inv.id) {
                    <tr>
                      <td class="py-1 font-mono font-bold text-gray-900">{{ inv.invoiceNumber }}</td>
                      <td class="py-1 text-center font-mono text-gray-600">{{ inv.dateTimeLocal.slice(-8) }}</td>
                      <td class="py-1 text-left font-mono font-bold text-gray-900">{{ inv.totalAmount | number:'1.2-2' }}</td>
                      <td class="py-1 text-left font-mono text-gray-700">{{ inv.paidAmount | number:'1.2-2' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          </div>

          <!-- Professional Report Footer -->
          <div class="text-center pt-2.5 border-t border-gray-300 text-[10px] text-gray-600 space-y-0.5">
            <p class="font-bold text-gray-800">نظام MONO لإدارة نقاط البيع • تقرير إداري معتمد</p>
          </div>
        </div>
      </div>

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
          id="confirm-print-daily-report-btn"
          (click)="printDailyReport()"
          class="min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-white bg-[#0D9488] hover:bg-[#0F766E] active:bg-[#115E59] transition-colors shadow-sm flex items-center gap-2 cursor-pointer"
        >
          <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
          <span>طباعة التقرير الحراري 80مم</span>
        </button>
      </div>
    </app-modal>

    @if (summary()) {
      <!-- DEDICATED ISOLATED 80mm DAILY SALES REPORT CONTAINER (PRINT ONLY) -->
      <div id="daily-report-isolated-container" class="daily-report-isolated-print" dir="rtl">
        <!-- Store Header -->
        <div class="isolated-header">
          <h1 class="store-brand-name">{{ getStoreName() }}</h1>
          <div class="report-badge-title">تقرير العمليات والمبيعات اليومية</div>
          <div class="report-meta-date">تاريخ التقرير: {{ summary()?.dateLocal }} • توقيت القاهرة</div>
        </div>

        <div class="isolated-divider-dashed"></div>

        <!-- Financial Aggregate Summary -->
        <div class="isolated-summary-box">
          <div class="summary-line highlight-line">
            <span>إجمالي المبيعات:</span>
            <span class="font-mono font-black">{{ summary()?.totalSalesAmount || 0 | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
          </div>
          <div class="summary-line">
            <span>عدد الفواتير:</span>
            <span class="font-mono font-bold">{{ summary()?.totalInvoicesCount || 0 }} فاتورة</span>
          </div>
          <div class="summary-line">
            <span>سداد نقدي (كاش):</span>
            <span class="font-mono">{{ summary()?.cashPaymentsTotal || 0 | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
          </div>
          <div class="summary-line">
            <span>سداد إلكتروني (محفظة):</span>
            <span class="font-mono">{{ summary()?.electronicWalletPaymentsTotal || 0 | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
          </div>
          <div class="summary-line">
            <span>إجمالي المحصل:</span>
            <span class="font-mono font-bold">{{ summary()?.totalPaidAmount || 0 | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
          </div>
          <div class="summary-line">
            <span>المتبقي الآجل:</span>
            <span class="font-mono font-bold">{{ summary()?.totalRemainingAmount || 0 | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
          </div>
        </div>

        <div class="isolated-divider-solid"></div>

        <!-- Invoices Breakdown Header -->
        <div class="invoices-section-title">
          <span>بيان الفواتير المكتملة ({{ invoices().length }})</span>
        </div>

        <table class="isolated-invoices-table">
          <thead>
            <tr>
              <th class="th-inv">الفاتورة</th>
              <th class="th-time">الوقت</th>
              <th class="th-total">الإجمالي</th>
              <th class="th-paid">المدفوع</th>
            </tr>
          </thead>
          <tbody>
            @for (inv of invoices(); track inv.id) {
              <tr class="inv-row">
                <td class="td-inv font-mono font-bold">{{ inv.invoiceNumber }}</td>
                <td class="td-time font-mono">{{ inv.dateTimeLocal.slice(-8) }}</td>
                <td class="td-total font-mono font-bold">{{ inv.totalAmount | number:'1.2-2' }}</td>
                <td class="td-paid font-mono">{{ inv.paidAmount | number:'1.2-2' }}</td>
              </tr>
            }
          </tbody>
        </table>

        <div class="isolated-divider-dashed"></div>

        <!-- Report Footer -->
        <div class="isolated-footer">
          <p>نظام MONO لإدارة نقاط البيع • تقرير إداري معتمد</p>
        </div>
      </div>
    }
  `,
  styles: [`
    /* Hidden on standard screen view; activated strictly during print isolation */
    #daily-report-isolated-container {
      display: none;
      box-sizing: border-box;
      font-family: 'IBM Plex Sans Arabic', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #000000;
      background: #ffffff;
      line-height: 1.35;
      direction: rtl;
      writing-mode: horizontal-tb;
      transform: none;
    }

    #daily-report-isolated-container .isolated-header {
      text-align: center;
      padding-bottom: 3px;
    }

    #daily-report-isolated-container .store-brand-name {
      margin: 0 0 2px 0;
      font-size: 15px;
      font-weight: 900;
      letter-spacing: -0.02em;
      line-height: 1.25;
      color: #000000;
    }

    #daily-report-isolated-container .report-badge-title {
      font-size: 11px;
      font-weight: 800;
      color: #000000;
    }

    #daily-report-isolated-container .report-meta-date {
      font-size: 9.5px;
      color: #000000;
      margin-top: 1px;
    }

    #daily-report-isolated-container .isolated-divider-dashed {
      border-top: 1px dashed #000000;
      margin: 4px 0;
      height: 0;
    }

    #daily-report-isolated-container .isolated-divider-solid {
      border-top: 1.5px solid #000000;
      margin: 4px 0;
      height: 0;
    }

    #daily-report-isolated-container .isolated-summary-box {
      font-size: 10px;
      line-height: 1.45;
      padding: 2px 0;
    }

    #daily-report-isolated-container .summary-line {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    #daily-report-isolated-container .highlight-line {
      font-size: 11.5px;
      font-weight: 900;
      border-bottom: 1px dashed #000000;
      padding-bottom: 2px;
      margin-bottom: 3px;
    }

    #daily-report-isolated-container .invoices-section-title {
      font-size: 10px;
      font-weight: 800;
      padding: 2px 0;
    }

    #daily-report-isolated-container .isolated-invoices-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9.5px;
      margin: 2px 0;
    }

    #daily-report-isolated-container .isolated-invoices-table thead tr {
      border-bottom: 1px solid #000000;
    }

    #daily-report-isolated-container .th-inv { text-align: right; padding: 2px 0; font-weight: 800; }
    #daily-report-isolated-container .th-time { text-align: center; padding: 2px 0; width: 44px; font-weight: 800; }
    #daily-report-isolated-container .th-total { text-align: left; padding: 2px 0; width: 52px; font-weight: 800; }
    #daily-report-isolated-container .th-paid { text-align: left; padding: 2px 0; width: 48px; font-weight: 800; }

    #daily-report-isolated-container .inv-row {
      break-inside: avoid;
      page-break-inside: avoid;
    }

    #daily-report-isolated-container .td-inv { padding: 2px 0; }
    #daily-report-isolated-container .td-time { text-align: center; padding: 2px 0; }
    #daily-report-isolated-container .td-total { text-align: left; padding: 2px 0; }
    #daily-report-isolated-container .td-paid { text-align: left; padding: 2px 0; }

    #daily-report-isolated-container .isolated-footer {
      text-align: center;
      font-size: 9px;
      font-weight: 700;
      padding-top: 3px;
      margin-top: 4px;
    }

    @media print {
      body.printing-daily-report #daily-report-isolated-container {
        display: block !important;
        position: static !important;
        width: 80mm !important;
        max-width: 80mm !important;
        min-width: 80mm !important;
        box-sizing: border-box !important;
        padding: 3mm 4mm !important;
        margin: 0 !important;
        direction: rtl !important;
        text-align: right !important;
        writing-mode: horizontal-tb !important;
        transform: none !important;
        break-inside: avoid !important;
        page-break-inside: avoid !important;
        page-break-after: avoid !important;
        break-after: avoid !important;
      }
    }
  `]
})
export class DailySalesReportModalComponent {
  private readonly printManager = inject(PrintManagerService);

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
  readonly summary = input<DailySalesSummaryDto | null>(null);
  readonly invoices = input<TodaySalesInvoiceSummaryDto[]>([]);

  readonly closed = output<void>();

  onClose(): void {
    this.closed.emit();
  }

  printDailyReport(): void {
    this.printManager.printDailyReport('daily-report-isolated-container');
  }
}
