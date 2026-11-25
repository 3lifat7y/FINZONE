import {
  Component,
  inject,
  OnInit,
  signal
} from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SalesCreditService } from '../../core/services/sales-credit.service';
import { HistoricalSalesInvoiceDto } from '../../core/models/sales.models';
import { CopyInvoiceButtonComponent } from '../../shared/components/copy-invoice-button/copy-invoice-button.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Outstanding Sales Invoices & Credit List Screen
 * Displays completed sales invoices that carry an unpaid or partially paid balance (remainingAmount > 0).
 * Enforces decoupled customer ledger invariants (DEC-08).
 * Reference: Implementation-Plans/Frontend/09-SALES-CREDIT/SCREENS/OUTSTANDING-INVOICES-LIST-SCREEN.md
 */
@Component({
  selector: 'app-outstanding-invoices-list',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    FormsModule,
    RouterLink,
    CopyInvoiceButtonComponent, StoreCurrencyPipe],
  template: `
    <div class="space-y-4" dir="rtl">
      <!-- Screen Header -->
      <div class="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-[#1C1426] border border-[#453157] shadow-md">
        <div>
          <h1 class="text-xl font-bold text-[#F4EFF8] flex items-center gap-2">
            
            <span>آجل المبيعات والفواتير غير المسددة</span>
          </h1>
          <p class="text-xs text-[#B9AFC2] mt-1">
            متابعة المبالغ المستحقة على فواتير المبيعات وتحصيل الدفعات اللاحقة وتحديث أرصدة العملاء
          </p>
        </div>

        <div class="flex items-center gap-2">
          <a
            routerLink="/sales"
            class="px-3.5 py-2 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#B9AFC2] hover:text-[#F4EFF8] text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            
            <span>سجل كافة المبيعات</span>
          </a>
          <a
            routerLink="/pos"
            class="px-3.5 py-2 rounded-lg bg-[#F2BE45] hover:bg-[#D99B32] text-[#1C1426] text-xs font-bold transition-colors shadow-sm flex items-center gap-1.5 cursor-pointer"
          >
            
            <span>نقطة البيع (POS)</span>
          </a>
        </div>
      </div>

      <!-- Outstanding Metrics Summary Bar -->
      <div class="p-4 rounded-xl bg-[#1C1426] border-2 border-[#F59E0B]/70 shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div class="space-y-1">
          <p class="text-xs text-[#B9AFC2] font-semibold">إجمالي الآجل المستحق على فواتير المبيعات:</p>
          <div class="flex items-baseline gap-2">
            <span class="text-2xl lg:text-3xl font-black text-[#F2BE45] font-mono tracking-tight">
              {{ totalOutstandingAmount() | number:'1.2-2' }}
            </span>
            <span class="text-sm font-bold text-[#D99B32]">{{ '' | storeCurrency }}</span>
          </div>
        </div>

        <div class="flex items-center gap-6 text-xs text-[#B9AFC2]">
          <div class="text-center">
            <p>عدد الفواتير غير المسددة</p>
            <p class="text-lg font-black text-[#F4EFF8] font-mono mt-0.5">{{ outstandingCount() }}</p>
          </div>
          <div class="h-8 w-[1px] bg-[#453157]"></div>
          <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#30213D] border border-[#453157] text-[11px] text-[#FCD34D]">
            <span>ℹ️</span>
            <span>الآجل يخص الفاتورة ولا يعدل رصيد العميل العام</span>
          </div>
        </div>
      </div>

      <!-- Filter & Search Bar -->
      <div class="p-3.5 rounded-xl bg-[#1C1426] border border-[#453157] shadow-md flex flex-wrap items-center justify-between gap-3 text-xs">
        <div class="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <!-- Search input -->
          <div class="relative flex-1 max-w-sm">
            <input
              type="text"
              [ngModel]="searchQuery()"
              (ngModelChange)="onSearchQueryChange($event)"
              placeholder="بحث برقم الفاتورة أو اسم العميل..."
              class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] placeholder-[#8E829B] px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#F2BE45]"
            />
          </div>

          <!-- Status filter -->
          <div class="flex items-center gap-2">
            <label for="creditStatusSelect" class="text-[#B9AFC2]">حالة السداد:</label>
            <select
              id="creditStatusSelect"
              [ngModel]="statusFilter()"
              (ngModelChange)="onStatusFilterChange($event)"
              class="rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#F2BE45]"
            >
              <option value="all">الكل (جميع الفواتير الآجلة)</option>
              <option value="PartiallyPaid">مسددة جزئياً (Partially Paid)</option>
              <option value="Unpaid">غير مسددة (Unpaid)</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          (click)="loadInvoices()"
          class="min-h-[40px] px-4 py-2 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
          <span>تحديث</span>
        </button>
      </div>

      <!-- Outstanding Invoices Data Table -->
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
        @if (isLoading() && outstandingInvoices().length === 0) {
          <div class="p-12 flex flex-col items-center justify-center text-center space-y-3">
            <div class="w-8 h-8 border-4 border-[#F2BE45] border-t-transparent rounded-full animate-spin"></div>
            <p class="text-xs text-[#B9AFC2]">جاري فحص الفواتير الآجلة والديون المستحقة...</p>
          </div>
        } @else if (outstandingInvoices().length === 0) {
          <!-- Celebration Zero-Credit State -->
          <div class="p-12 flex flex-col items-center justify-center text-center space-y-3 text-[#B9AFC2]">
            
            <p class="text-base font-bold text-[#4ADE80]">رائع! لا توجد فواتير مبيعات آجلة مستحقة</p>
            <p class="text-xs max-w-md">
              جميع فواتير المبيعات الصادرة مسددة بالكامل (100% Paid). لا توجد مستحقات معلقة حالياً على أية فاتورة.
            </p>
          </div>
        } @else {
          <!-- Desktop Invoices Table View -->
          <div class="hidden md:block overflow-x-auto touch-scroll hide-scrollbar">
            <table class="w-full text-right text-xs min-w-[680px]">
              <thead class="bg-[#30213D] text-[#B9AFC2] font-semibold border-b border-[#453157]">
                <tr>
                  <th class="px-4 py-3 w-12 text-center">#</th>
                  <th class="px-4 py-3">رقم الفاتورة</th>
                  <th class="px-4 py-3">تاريخ ووقت الفاتورة (القاهرة)</th>
                  <th class="px-4 py-3">العميل المرتبط</th>
                  <th class="px-4 py-3 text-center">إجمالي الفاتورة</th>
                  <th class="px-4 py-3 text-center">المدفوع سابقاً</th>
                  <th class="px-4 py-3 text-center">المتبقي (الآجل المستحق)</th>
                  <th class="px-4 py-3 text-center">حالة السداد</th>
                  <th class="px-4 py-3 text-center w-36">إجراءات</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#453157]/40 bg-[#1C1426]">
                @for (inv of outstandingInvoices(); track inv.id; let idx = $index) {
                  <tr class="hover:bg-[#30213D]/40 transition-colors">
                    <td class="px-4 py-3.5 text-center text-[#B9AFC2] font-mono">{{ idx + 1 }}</td>
                    <td class="px-4 py-3.5 font-mono font-bold text-[#F2BE45]">
                      <div class="inline-flex items-center gap-1.5">
                        <span>{{ inv.invoiceNumber }}</span>
                        <app-copy-invoice-button [invoiceNumber]="inv.invoiceNumber" />
                      </div>
                    </td>
                    <td class="px-4 py-3.5 text-[#F4EFF8] font-mono text-[11px]">
                      {{ inv.invoiceDateTimeLocal }}
                    </td>
                    <td class="px-4 py-3.5 text-[#F4EFF8]">
                      {{ inv.customerName || 'عميل نقدي (معلق)' }}
                    </td>
                    <td class="px-4 py-3.5 text-center font-mono font-bold text-[#F4EFF8]">
                      {{ inv.totalAmount | number:'1.2-2' }} <span class="text-[10px] text-[#B9AFC2]">{{ '' | storeCurrency }}</span>
                    </td>
                    <td class="px-4 py-3.5 text-center font-mono text-[#4ADE80]">
                      {{ inv.paidAmount | number:'1.2-2' }} <span class="text-[10px] text-[#B9AFC2]">{{ '' | storeCurrency }}</span>
                    </td>
                    <!-- Highlighted Remaining Amount Column -->
                    <td class="px-4 py-3.5 text-center font-mono font-black text-sm text-[#FCD34D]">
                      {{ inv.remainingAmount | number:'1.2-2' }} <span class="text-[10px]">{{ '' | storeCurrency }}</span>
                    </td>
                    <td class="px-4 py-3.5 text-center">
                      @if (inv.paymentStatus === 'PartiallyPaid') {
                        <span class="px-2.5 py-0.5 rounded-full bg-[#78350F] text-[#FCD34D] text-[10px] font-bold border border-[#F59E0B]/40">
                          مسددة جزئياً
                        </span>
                      } @else {
                        <span class="px-2.5 py-0.5 rounded-full bg-[#7F1D1D] text-[#FCA5A5] text-[10px] font-bold border border-[#EF4444]/40">
                          غير مسددة
                        </span>
                      }
                    </td>
                    <td class="px-4 py-3.5 text-center">
                      <div class="inline-flex items-center gap-1.5">
                        <!-- Direct Payment Collection Button -->
                        <a
                          [routerLink]="['/sales/credit', inv.id, 'pay']"
                          class="min-h-[36px] sm:min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#F2BE45] hover:bg-[#D99B32] text-[#1C1426] font-bold text-xs transition-colors inline-flex items-center justify-center gap-1 cursor-pointer shadow-sm"
                          title="تحصيل دفعة لاحقة على هذه الفاتورة (DEC-04)"
                        >
                          <span>تحصيل</span>
                        </a>

                        <!-- View Frozen Invoice Details Button -->
                        <a
                          [routerLink]="['/sales', inv.id]"
                          class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] hover:text-[#F2BE45] transition-colors cursor-pointer"
                          title="عرض تفاصيل الفاتورة المجمدة"
                        >
                          <svg class="w-3.5 h-3.5 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                        </a>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Mobile Cards View (< 768px) -->
          <div class="block md:hidden p-3 space-y-3">
            @for (inv of outstandingInvoices(); track inv.id; let idx = $index) {
              <div class="rounded-xl border border-[#453157] bg-[#1C1426] p-4 shadow-sm space-y-3 transition-colors">
                <!-- Card Header: Number + Status Badge -->
                <div class="flex items-center justify-between gap-2 border-b border-[#453157]/50 pb-2.5">
                  <div class="flex items-center gap-2">
                    <span class="text-xs text-[#B9AFC2] font-mono">#{{ idx + 1 }}</span>
                    <div class="inline-flex items-center gap-1.5 font-mono font-bold text-sm text-[#F2BE45]">
                      <span>{{ inv.invoiceNumber }}</span>
                      <app-copy-invoice-button [invoiceNumber]="inv.invoiceNumber" />
                    </div>
                  </div>
                  <div>
                    @if (inv.paymentStatus === 'PartiallyPaid') {
                      <span class="px-2.5 py-0.5 rounded-full bg-[#78350F] text-[#FCD34D] text-[11px] font-bold border border-[#F59E0B]/40">
                        مسددة جزئياً
                      </span>
                    } @else {
                      <span class="px-2.5 py-0.5 rounded-full bg-[#7F1D1D] text-[#FCA5A5] text-[11px] font-bold border border-[#EF4444]/40">
                        غير مسددة
                      </span>
                    }
                  </div>
                </div>

                <!-- Card Body: Customer & Date -->
                <div class="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span class="text-[#B9AFC2] block text-[11px] mb-0.5">العميل المرتبط</span>
                    <span class="text-[#F4EFF8] font-medium">{{ inv.customerName || 'عميل نقدي (معلق)' }}</span>
                  </div>
                  <div>
                    <span class="text-[#B9AFC2] block text-[11px] mb-0.5">التاريخ والوقت</span>
                    <span class="text-[#F4EFF8] font-mono text-[11px]">{{ inv.invoiceDateTimeLocal }}</span>
                  </div>
                </div>

                <!-- Financials Grid -->
                <div class="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-[#30213D]/50 border border-[#453157]/40 text-center text-xs">
                  <div>
                    <span class="text-[#B9AFC2] block text-[10px] mb-0.5">الإجمالي</span>
                    <span class="font-mono font-bold text-[#F4EFF8]">{{ inv.totalAmount | number:'1.2-2' }}</span>
                  </div>
                  <div>
                    <span class="text-[#B9AFC2] block text-[10px] mb-0.5">المدفوع</span>
                    <span class="font-mono font-bold text-[#4ADE80]">{{ inv.paidAmount | number:'1.2-2' }}</span>
                  </div>
                  <div>
                    <span class="text-[#FCD34D] block text-[10px] font-bold mb-0.5">المستحق الآجل</span>
                    <span class="font-mono font-black text-[#FCD34D]">{{ inv.remainingAmount | number:'1.2-2' }}</span>
                  </div>
                </div>

                <!-- Action Buttons: Touch-friendly -->
                <div class="flex items-center gap-2 pt-1">
                  <a
                    [routerLink]="['/sales/credit', inv.id, 'pay']"
                    class="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] text-[#1C1426] font-bold text-xs transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/></svg>
                    <span>تحصيل دفعة</span>
                  </a>
                  <a
                    [routerLink]="['/sales', inv.id]"
                    class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] hover:text-[#F2BE45] text-xs font-semibold transition-colors flex items-center justify-center gap-1 border border-[#453157]"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                    <span>تفاصيل</span>
                  </a>
                </div>
              </div>
            }
          </div>
        }
      </div>
    </div>
  `
})
export class OutstandingInvoicesListComponent implements OnInit {
  private readonly creditService = inject(SalesCreditService);

  readonly outstandingInvoices = this.creditService.outstandingInvoices;
  readonly totalOutstandingAmount = this.creditService.totalOutstandingAmount;
  readonly outstandingCount = this.creditService.outstandingCount;
  readonly isLoading = this.creditService.isLoading;
  readonly error = this.creditService.error;

  readonly searchQuery = signal<string>('');
  readonly statusFilter = signal<'all' | 'PartiallyPaid' | 'Unpaid'>('all');

  ngOnInit(): void {
    this.loadInvoices();
  }

  onSearchQueryChange(query: string): void {
    this.searchQuery.set(query);
    this.loadInvoices();
  }

  onStatusFilterChange(status: 'all' | 'PartiallyPaid' | 'Unpaid'): void {
    this.statusFilter.set(status);
    this.loadInvoices();
  }

  loadInvoices(): void {
    this.creditService.getOutstandingInvoices(this.searchQuery(), this.statusFilter()).subscribe();
  }
}
