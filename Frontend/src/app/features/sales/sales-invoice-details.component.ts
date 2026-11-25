import {
  Component,
  inject,
  OnInit,
  signal
} from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SalesService } from '../../core/services/sales.service';
import { ToastService } from '../../core/services/toast.service';
import { CairoDateService } from '../../core/services/cairo-date.service';
import { SalesInvoiceDetailsDto } from '../../core/models/sales.models';
import { SimpleSalesReceiptDto } from '../../core/models/pos.models';
import { SimpleReceiptModalComponent } from '../pos/simple-receipt-modal.component';
import { CopyInvoiceButtonComponent } from '../../shared/components/copy-invoice-button/copy-invoice-button.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Completed Sales Invoice Details Screen
 * Exposes the immutable frozen snapshot of a completed sales invoice (DEC-09),
 * frozen unit selling prices, zero-tax financial breakdown (REQ-POS-04),
 * decoupled customer debt notice (DEC-08), thermal receipt reprinting (DEC-07),
 * and subsequent credit collection link.
 * Reference: Implementation-Plans/Frontend/08-SALES/SCREENS/SALES-INVOICE-DETAILS-SCREEN.md
 */
@Component({
  selector: 'app-sales-invoice-details',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    RouterLink,
    SimpleReceiptModalComponent,
    CopyInvoiceButtonComponent, StoreCurrencyPipe],
  template: `
    <div class="space-y-4 max-w-5xl mx-auto" dir="rtl">
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="p-16 flex flex-col items-center justify-center text-center space-y-3 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm">
          <div class="w-10 h-10 border-4 border-[#111315] dark:border-[#E9FF78] border-t-transparent rounded-full animate-spin"></div>
          <p class="text-xs text-[#5A665D] dark:text-[#9BA3AF]">جاري تحميل لقطة الفاتورة المجمدة...</p>
        </div>
      } @else if (errorMessage()) {
        <!-- Error State (404 or Failure) -->
        <div class="p-8 rounded-2xl bg-white dark:bg-[#1C1F23] border border-red-300 dark:border-red-900/50 text-center space-y-4 shadow-sm">
          <div class="w-12 h-12 mx-auto rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center text-red-600 dark:text-red-400">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
          </div>
          <h2 class="text-base font-bold text-[#111315] dark:text-[#F3F5F3]">{{ errorMessage() }}</h2>
          <p class="text-xs text-[#5A665D] dark:text-[#9BA3AF]">
            قد تكون الفاتورة غير موجودة، أو تم حذف مسودتها قبل اكتمالها، أو حدث خطأ في الاتصال بالخادم.
          </p>
          <a
            routerLink="/sales"
            class="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] text-xs sm:text-sm font-bold transition-colors cursor-pointer shadow-sm"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
            <span>العودة إلى سجل المبيعات</span>
          </a>
        </div>
      } @else if (invoice()) {
        <!-- Header & Action Controls Bar -->
        <div class="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div class="space-y-1">
            <div class="flex items-center flex-wrap gap-2">
              <a
                routerLink="/sales"
                class="text-xs text-[#5A665D] dark:text-[#9BA3AF] hover:text-[#111315] dark:hover:text-[#E9FF78] transition-colors flex items-center gap-1 font-medium"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
                <span>العودة لسجل المبيعات</span>
              </a>
              <span class="text-[#D0DCD2] dark:text-[#2D3339]">|</span>
              <div class="inline-flex items-center gap-1.5">
                <span class="text-xs font-mono font-bold text-[#111315] dark:text-[#E9FF78]">
                  {{ invoice()?.invoiceNumber }}
                </span>
                <app-copy-invoice-button [invoiceNumber]="invoice()!.invoiceNumber" />
              </div>
            </div>
            <h1 class="text-lg sm:text-xl font-bold text-[#111315] dark:text-[#F3F5F3] flex items-center gap-2">
              <span>تفاصيل فاتورة المبيعات (لقطة مجمدة - DEC-09)</span>
            </h1>
          </div>

          <div class="flex items-center flex-wrap gap-2">
            <!-- Thermal Receipt Reprint Button (DEC-07) -->
            <button
              type="button"
              (click)="reprintReceipt()"
              class="min-h-[40px] px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] border border-[#14B8A6]/40 text-white text-xs sm:text-sm font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
              title="إعادة طباعة الإيصال البسيط (9 بنود معتمدة)"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
              <span>إعادة طباعة الإيصال البسيط</span>
            </button>

            <!-- Collect Remaining Payment (if credit invoice) -->
            @if ((invoice()?.remainingAmount ?? 0) > 0) {
              <a
                [routerLink]="['/sales/credit', invoice()?.id, 'pay']"
                class="min-h-[40px] px-4 py-2 rounded-xl bg-[#111315] hover:bg-[#2D3339] dark:bg-[#E9FF78] dark:hover:bg-[#d6eb6a] text-white dark:text-[#111315] text-xs sm:text-sm font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                title="تحصيل المبلغ المتبقي على الفاتورة"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/></svg>
                <span>تحصيل المبلغ المتبقي</span>
              </a>
            }
          </div>
        </div>

        <!-- Invoice Metadata Overview Panel -->
        <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
          <div class="space-y-1">
            <span class="text-[#5A665D] dark:text-[#9BA3AF] font-medium">تاريخ ووقت الفاتورة:</span>
            <p class="font-mono font-bold text-[#111315] dark:text-[#F3F5F3] text-sm">
              {{ invoice()?.invoiceDateTimeLocal }}
            </p>
            <p class="text-[10px] text-[#5A665D] dark:text-[#9BA3AF]">{{ cairoDateService.getActiveTimeZoneLabel() }}</p>
          </div>

          <!-- Customer Name -->
          <div class="space-y-1">
            <span class="text-[#5A665D] dark:text-[#9BA3AF] font-medium">العميل المرتبط:</span>
            <p class="font-bold text-[#111315] dark:text-[#F3F5F3] text-sm">
              {{ invoice()?.customerName || 'عميل نقدي' }}
            </p>
            @if (invoice()?.customerName) {
              <p class="text-[10px] text-emerald-600 dark:text-[#4ADE80] font-semibold">عميل مسجل في الدليل</p>
            } @else {
              <p class="text-[10px] text-[#5A665D] dark:text-[#9BA3AF]">مبيعات نقدية فورية</p>
            }
          </div>

          <!-- Recorded By (Creator Audit Trail) -->
          <div class="space-y-1">
            <span class="text-[#5A665D] dark:text-[#9BA3AF] font-medium">سجل الفاتورة بواسطة:</span>
            <p class="font-bold text-[#111315] dark:text-[#E9FF78] text-sm flex items-center gap-1.5">
              <svg class="w-4 h-4 text-[#111315] dark:text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg>
              <span id="invoiceRecordedBy">{{ invoice()?.recordedByUserName || 'غير معروف' }}</span>
            </p>
            <p class="text-[10px] text-[#5A665D] dark:text-[#9BA3AF]">المسجل المعتمد في سجل التدقيق</p>
          </div>

          <!-- Cashier / Attributed Operator -->
          <div class="space-y-1">
            <span class="text-[#5A665D] dark:text-[#9BA3AF] font-medium">مسؤول البيع (الكاشير):</span>
            <p class="font-bold text-[#111315] dark:text-[#F3F5F3] text-sm flex items-center gap-1.5">
              <svg class="w-4 h-4 text-[#5A665D] dark:text-[#9BA3AF]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
              <span>{{ invoice()?.completedByUserName || invoice()?.cashierUserName || 'غير معروف' }}</span>
            </p>
            @if (invoice()?.cashierPhoneNumber) {
              <p class="text-[10px] text-[#5A665D] dark:text-[#9BA3AF] font-mono">
                <span dir="ltr">{{ invoice()?.cashierPhoneNumber }}</span>
              </p>
            } @else {
              <p class="text-[10px] text-[#5A665D] dark:text-[#9BA3AF]">حساب تشغيل</p>
            }
          </div>

          <!-- Modifier Attribution (if modified during draft lifecycle) -->
          @if (invoice()?.lastModifiedByUserName) {
            <div class="space-y-1">
              <span class="text-[#5A665D] dark:text-[#9BA3AF] font-medium">آخر تعديل بواسطة:</span>
              <p class="font-bold text-[#111315] dark:text-[#F3F5F3] text-sm flex items-center gap-1.5">
                <svg class="w-4 h-4 text-[#5A665D] dark:text-[#9BA3AF]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                <span>{{ invoice()?.lastModifiedByUserName }}</span>
              </p>
              <p class="text-[10px] text-[#5A665D] dark:text-[#9BA3AF]">تحديث بيانات المسودة</p>
            </div>
          }

          <!-- Payment Status -->
          <div class="space-y-1">
            <span class="text-[#5A665D] dark:text-[#9BA3AF] font-medium">حالة السداد:</span>
            <div>
              @if (invoice()?.paymentStatus === 'Paid') {
                <span class="inline-block px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-[#14532D] text-emerald-800 dark:text-[#4ADE80] font-bold border border-emerald-300 dark:border-[#22C55E]/40">
                  مسددة بالكامل
                </span>
              } @else if (invoice()?.paymentStatus === 'PartiallyPaid') {
                <span class="inline-block px-2.5 py-1 rounded-full bg-amber-100 dark:bg-[#78350F] text-amber-800 dark:text-[#FCD34D] font-bold border border-amber-300 dark:border-[#F59E0B]/40">
                  مسددة جزئياً (آجل)
                </span>
              } @else {
                <span class="inline-block px-2.5 py-1 rounded-full bg-red-100 dark:bg-[#7F1D1D] text-red-800 dark:text-[#FCA5A5] font-bold border border-red-300 dark:border-[#EF4444]/40">
                  غير مسددة (آجل كامل)
                </span>
              }
            </div>
          </div>

          <!-- Order Type (if present) -->
          @if (invoice()?.orderType) {
            <div class="space-y-1">
              <span class="text-[#5A665D] dark:text-[#9BA3AF] font-medium">نوع الطلب:</span>
              <p class="font-bold text-[#111315] dark:text-[#F3F5F3] text-sm">
                {{ formatOrderType(invoice()?.orderType) }}
              </p>
              <p class="text-[10px] text-amber-700 dark:text-[#E9FF78]">خدمة مطعم/كافيه</p>
            </div>
          }
        </div>

        <!-- Invoice Notes (if present) -->
        @if (invoice()?.notes) {
          <div class="p-3.5 rounded-2xl bg-[#F8FAF8] dark:bg-[#1E2226] border border-[#D0DCD2] dark:border-[#2D3339] text-xs space-y-1 shadow-sm">
            <span class="text-[#5A665D] dark:text-[#9BA3AF] font-bold flex items-center gap-1.5">
              <svg class="w-4 h-4 text-amber-700 dark:text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z"/></svg>
              <span>ملاحظات الفاتورة:</span>
            </span>
            <p class="text-[#111315] dark:text-[#F3F5F3] font-medium pr-5">{{ invoice()?.notes }}</p>
          </div>
        }

        <!-- Customer Balance Notice Alert -->
        <div class="p-3.5 rounded-2xl bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-xs text-[#5A665D] dark:text-[#9BA3AF] flex items-center gap-2.5 shadow-sm">
          <svg class="w-4 h-4 text-[#111315] dark:text-[#E9FF78] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
          <span>
            <strong>تنبيه مالي:</strong> المبالغ المتبقية على الفواتير الآجلة تُحتسب تلقائياً ضمن رصيد مديونية العميل، ويتم تخفيضها فورياً عند تحصيل الدفعات أو تسجيل المردودات.
          </span>
        </div>

        <!-- Frozen Line Items Section (DEC-09) -->
        <div class="rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm overflow-hidden">
          <div class="px-4 py-3 bg-[#F3F5F3] dark:bg-[#25292E] border-b border-[#D0DCD2] dark:border-[#2D3339] flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-bold text-[#111315] dark:text-[#F3F5F3] flex items-center gap-1.5">
              <span>أصناف الفاتورة المجمدة (أسعار بيع ثابتة وقت الشراء لا تتأثر بتعديل الكتالوج - REQ-SAL-09)</span>
            </span>
            <span class="text-xs text-[#5A665D] dark:text-[#9BA3AF] whitespace-nowrap">
              عدد البنود: <strong class="text-[#111315] dark:text-[#E9FF78] font-mono">{{ invoice()?.items?.length || 0 }}</strong>
            </span>
          </div>

          <!-- Desktop Table View (>= 768px) -->
          <div class="hidden md:block overflow-x-auto touch-scroll hide-scrollbar" data-testid="invoice-items-table">
            <table class="w-full min-w-[720px] text-right text-xs">
              <thead class="bg-[#F3F5F3] dark:bg-[#181B1E] text-[#5A665D] dark:text-[#9BA3AF] font-semibold border-b border-[#D0DCD2] dark:border-[#2D3339]">
                <tr>
                  <th class="px-4 py-3 w-12 text-center whitespace-nowrap">#</th>
                  <th class="px-4 py-3">اسم المنتج (لقطة تاريخية مجمدة)</th>
                  <th class="px-4 py-3 text-center w-28 whitespace-nowrap">سعر البيع</th>
                  <th class="px-4 py-3 text-center w-28 whitespace-nowrap">تكلفة الشراء</th>
                  <th class="px-4 py-3 text-center w-24 whitespace-nowrap">الكمية المباعة</th>
                  <th class="px-4 py-3 text-center w-28 whitespace-nowrap">إجمالي البند</th>
                  <th class="px-4 py-3 text-center w-28 whitespace-nowrap">ربح البند</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#E4ECE5] dark:divide-[#2D3339] bg-white dark:bg-[#1C1F23]">
                @for (item of invoice()?.items || []; track item.productId; let idx = $index) {
                  <tr class="hover:bg-[#F3F5F3] dark:hover:bg-[#25292E] transition-colors">
                    <td class="px-4 py-3 text-center text-[#5A665D] dark:text-[#9BA3AF] font-mono whitespace-nowrap">{{ idx + 1 }}</td>
                    <td class="px-4 py-3 font-bold text-[#111315] dark:text-[#F3F5F3] break-words">
                      <div>{{ item.productName }}</div>
                      @if (item.attributesJson) {
                        <div class="text-[11px] text-indigo-600 dark:text-indigo-400 font-normal mt-0.5">
                          {{ formatAttributes(item.attributesJson) }}
                        </div>
                      }
                    </td>
                    <td class="px-4 py-3 text-center font-mono font-bold text-[#111315] dark:text-[#F3F5F3] whitespace-nowrap">
                      {{ item.sellingPricePerUnit | number:'1.2-2' }} <span class="text-[10px] text-[#5A665D] dark:text-[#9BA3AF]">{{ '' | storeCurrency }}</span>
                    </td>
                    <td class="px-4 py-3 text-center font-mono whitespace-nowrap">
                      @if (item.unitPurchaseCost != null) {
                        <span class="text-[#5A665D] dark:text-[#9BA3AF]">{{ item.unitPurchaseCost | number:'1.2-2' }} <span class="text-[10px]">{{ '' | storeCurrency }}</span></span>
                      } @else {
                        <span class="text-[#829185] dark:text-[#6B7280] text-[11px]">غير محدد</span>
                      }
                    </td>
                    <td class="px-4 py-3 text-center font-mono font-bold text-[#111315] dark:text-[#E9FF78] whitespace-nowrap">
                      {{ item.quantitySold | number:'1.0-3' }}
                      @if ((item.quantityReturned ?? 0) > 0) {
                        <span class="text-[10px] text-amber-600 dark:text-[#F59E0B] block font-normal">(مرتجع: {{ item.quantityReturned | number:'1.0-3' }})</span>
                      }
                    </td>
                    <td class="px-4 py-3 text-center font-mono font-bold text-[#111315] dark:text-[#E9FF78] whitespace-nowrap">
                      {{ item.lineTotal | number:'1.2-2' }} <span class="text-[10px] text-[#5A665D] dark:text-[#9BA3AF]">{{ '' | storeCurrency }}</span>
                    </td>
                    <td class="px-4 py-3 text-center font-mono whitespace-nowrap">
                      @if (item.lineProfit == null) {
                        <span class="text-[#829185] dark:text-[#6B7280] text-[11px]">غير محدد</span>
                      } @else if (item.lineProfit > 0) {
                        <span class="text-emerald-600 dark:text-[#4ADE80] font-bold">+{{ item.lineProfit | number:'1.2-2' }}</span>
                      } @else if (item.lineProfit < 0) {
                        <span class="text-red-600 dark:text-[#FCA5A5] font-bold">{{ item.lineProfit | number:'1.2-2' }}</span>
                      } @else {
                        <span class="text-[#5A665D] dark:text-[#9BA3AF]">0.00</span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Mobile Cards View (< 768px) -->
          <div class="block md:hidden p-3 space-y-3 bg-white dark:bg-[#1C1F23]" data-testid="invoice-items-mobile-cards">
            @for (item of invoice()?.items || []; track item.productId; let idx = $index) {
              <div class="p-3.5 rounded-xl bg-[#F9FAF9] dark:bg-[#24272C] border border-[#D0DCD2] dark:border-[#2D3339] shadow-xs space-y-3">
                <!-- Card Header: Item Number + Product Name + Return badge if any -->
                <div class="flex items-start justify-between gap-2.5 pb-2.5 border-b border-[#E4ECE5] dark:border-[#2D3339]">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="px-2 py-0.5 rounded-md bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-[#5A665D] dark:text-[#9BA3AF] text-xs font-mono font-bold flex-shrink-0">
                      #{{ idx + 1 }}
                    </span>
                    <div>
                      <h4 class="font-bold text-[#111315] dark:text-[#F3F5F3] text-sm break-words leading-snug">
                        {{ item.productName }}
                      </h4>
                      @if (item.attributesJson) {
                        <div class="text-[11px] text-indigo-600 dark:text-indigo-400 font-normal mt-0.5">
                          {{ formatAttributes(item.attributesJson) }}
                        </div>
                      }
                    </div>
                  </div>
                  @if ((item.quantityReturned ?? 0) > 0) {
                    <span class="text-[10px] text-amber-800 dark:text-[#F59E0B] font-bold bg-amber-100 dark:bg-[#78350F]/40 border border-amber-300 dark:border-[#F59E0B]/40 px-2 py-0.5 rounded-full whitespace-nowrap flex-shrink-0">
                      مرتجع: {{ item.quantityReturned | number:'1.0-3' }}
                    </span>
                  }
                </div>

                <!-- Financial & Quantity Details Grid -->
                <div class="grid grid-cols-2 gap-2 text-xs">
                  <!-- Selling Price -->
                  <div class="p-2.5 rounded-lg bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] space-y-0.5">
                    <span class="text-[11px] text-[#5A665D] dark:text-[#9BA3AF] block">سعر البيع للوحدة</span>
                    <span class="font-mono font-bold text-[#111315] dark:text-[#F3F5F3] text-xs block whitespace-nowrap">
                      {{ item.sellingPricePerUnit | number:'1.2-2' }} <span class="text-[10px] text-[#5A665D] dark:text-[#9BA3AF]">{{ '' | storeCurrency }}</span>
                    </span>
                  </div>

                  <!-- Purchase Cost -->
                  <div class="p-2.5 rounded-lg bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] space-y-0.5">
                    <span class="text-[11px] text-[#5A665D] dark:text-[#9BA3AF] block">تكلفة الشراء للوحدة</span>
                    <span class="font-mono text-xs block whitespace-nowrap">
                      @if (item.unitPurchaseCost != null) {
                        <span class="text-[#5A665D] dark:text-[#9BA3AF] font-semibold">{{ item.unitPurchaseCost | number:'1.2-2' }} <span class="text-[10px]">{{ '' | storeCurrency }}</span></span>
                      } @else {
                        <span class="text-[#829185] dark:text-[#6B7280] text-[11px]">غير محدد</span>
                      }
                    </span>
                  </div>

                  <!-- Quantity Sold -->
                  <div class="p-2.5 rounded-lg bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] space-y-0.5">
                    <span class="text-[11px] text-[#5A665D] dark:text-[#9BA3AF] block">الكمية المباعة</span>
                    <span class="font-mono font-bold text-[#111315] dark:text-[#E9FF78] text-xs block whitespace-nowrap">
                      {{ item.quantitySold | number:'1.0-3' }}
                    </span>
                  </div>

                  <!-- Item Profit / Loss -->
                  <div class="p-2.5 rounded-lg bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] space-y-0.5">
                    <span class="text-[11px] text-[#5A665D] dark:text-[#9BA3AF] block">ربح البند</span>
                    <span class="font-mono font-bold text-xs block whitespace-nowrap">
                      @if (item.lineProfit == null) {
                        <span class="text-[#829185] dark:text-[#6B7280] text-[11px] font-normal">غير محدد</span>
                      } @else if (item.lineProfit > 0) {
                        <span class="text-emerald-600 dark:text-[#4ADE80]">+{{ item.lineProfit | number:'1.2-2' }} <span class="text-[10px]">{{ '' | storeCurrency }}</span></span>
                      } @else if (item.lineProfit < 0) {
                        <span class="text-red-600 dark:text-[#FCA5A5]">{{ item.lineProfit | number:'1.2-2' }} <span class="text-[10px]">{{ '' | storeCurrency }}</span></span>
                      } @else {
                        <span class="text-[#5A665D] dark:text-[#9BA3AF]">0.00 <span class="text-[10px]">{{ '' | storeCurrency }}</span></span>
                      }
                    </span>
                  </div>
                </div>

                <!-- Item Total Footer Bar -->
                <div class="flex items-center justify-between p-2.5 rounded-lg bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-xs">
                  <span class="font-bold text-[#111315] dark:text-[#F3F5F3]">إجمالي البند:</span>
                  <span class="font-mono font-black text-[#111315] dark:text-[#E9FF78] text-sm whitespace-nowrap">
                    {{ item.lineTotal | number:'1.2-2' }} <span class="text-[10px] text-[#5A665D] dark:text-[#9BA3AF]">{{ '' | storeCurrency }}</span>
                  </span>
                </div>
              </div>
            }
          </div>
        </div>

        <!-- Financial Breakdown Summary Card -->
        <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm flex flex-col items-end space-y-2 text-xs">
          <div class="w-full md:w-80 space-y-2">
            <div class="flex items-center justify-between text-[#5A665D] dark:text-[#9BA3AF]">
              <span>إجمالي الفاتورة (بدون ضريبة - REQ-POS-04):</span>
              <span class="text-base font-black text-[#111315] dark:text-[#E9FF78] font-mono">
                {{ invoice()?.totalAmount | number:'1.2-2' }} {{ '' | storeCurrency }}
              </span>
            </div>

            <div class="flex items-center justify-between text-[#5A665D] dark:text-[#9BA3AF]">
              <span>المبلغ المدفوع:</span>
              <span class="font-bold text-emerald-600 dark:text-[#4ADE80] font-mono">
                {{ invoice()?.paidAmount | number:'1.2-2' }} {{ '' | storeCurrency }}
              </span>
            </div>

            <div class="flex items-center justify-between border-t border-[#E4ECE5] dark:border-[#2D3339] pt-2">
              <span class="font-bold text-[#111315] dark:text-[#F4EFF8]">المبلغ المتبقي (آجل):</span>
              <span
                class="text-base font-black font-mono"
                [ngClass]="(invoice()?.remainingAmount ?? 0) > 0 ? 'text-amber-600 dark:text-[#F59E0B]' : 'text-emerald-600 dark:text-[#4ADE80]'"
              >
                {{ invoice()?.remainingAmount | number:'1.2-2' }} {{ '' | storeCurrency }}
              </span>
            </div>

            <!-- Net Profit / Loss of Invoice -->
            <div class="flex items-center justify-between border-t border-[#E4ECE5] dark:border-[#2D3339] pt-2">
              <span class="font-bold text-[#111315] dark:text-[#F4EFF8]">صافي ربح الفاتورة:</span>
              @if (invoice()?.hasUndeterminedCost || invoice()?.totalProfit == null) {
                <span class="text-xs font-semibold text-[#8E829B]">غير محدد (غياب التكلفة التاريخية)</span>
              } @else if ((invoice()?.totalProfit ?? 0) >= 0) {
                <span class="text-base font-black font-mono text-[#4ADE80]">
                  +{{ invoice()?.totalProfit | number:'1.2-2' }} {{ '' | storeCurrency }}
                </span>
              } @else {
                <span class="text-base font-black font-mono text-[#EF4444]">
                  {{ invoice()?.totalProfit | number:'1.2-2' }} {{ '' | storeCurrency }}
                </span>
              }
            </div>
          </div>
        </div>
      }

      <!-- Simple Thermal Receipt Modal (DEC-07) -->
      <app-simple-receipt-modal
        [isOpen]="receiptModalOpen()"
        [receipt]="activeReceipt()"
        (closed)="closeReceiptModal()"
      />
    </div>
  `
})
export class SalesInvoiceDetailsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly salesService = inject(SalesService);
  private readonly toastService = inject(ToastService);
  protected readonly cairoDateService = inject(CairoDateService);

  readonly invoice = signal<SalesInvoiceDetailsDto | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  // Receipt Modal State
  readonly receiptModalOpen = signal<boolean>(false);
  readonly activeReceipt = signal<SimpleSalesReceiptDto | null>(null);

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    const invoiceId = Number(idParam);

    if (!idParam || isNaN(invoiceId) || invoiceId <= 0) {
      this.errorMessage.set('معرّف الفاتورة غير صحيح');
      this.isLoading.set(false);
      return;
    }

    this.loadInvoiceDetails(invoiceId);
  }

  loadInvoiceDetails(id: number): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.salesService.getSalesInvoiceDetails(id).subscribe({
      next: (data) => {
        this.invoice.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        if (err.status === 404) {
          this.errorMessage.set('الفاتورة المطلوبة غير موجودة');
        } else {
          this.errorMessage.set(err.error?.detail || err.error?.message || 'فشل في تحميل تفاصيل الفاتورة');
        }
      }
    });
  }

  reprintReceipt(): void {
    const inv = this.invoice();
    if (!inv) return;

    this.salesService.printSalesReceipt(inv.id).subscribe({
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

  formatOrderType(type?: string | null): string {
    if (!type) return '';
    const map: Record<string, string> = {
      DineIn: 'صالة (داخلي)',
      Takeaway: 'سفري (تيك أواي)',
      Delivery: 'توصيل (دليفري)'
    };
    return map[type] || type;
  }

  formatAttributes(json?: string | null): string {
    if (!json || !json.trim()) return '';
    try {
      const parsed = JSON.parse(json);
      if (typeof parsed === 'object' && parsed !== null) {
        if (Array.isArray(parsed)) {
          return parsed.join(', ');
        }
        const hiddenKeys = new Set([
          'returnEligibleDays', 'isScaleItem', 'warrantyTerms', 'productKind',
          'allowOpenPrice', 'isService', 'hasModifiers', 'requiresSerial',
          'requiresExpiry', 'stripsPerBox', 'expiryAlertDays', 'boxSize',
          'unitType', 'productVariantId', 'preparationStation', 'icon',
          'unitOfMeasure', 'requiresExpiryTracking', 'pluCode', 'defaultTareGrams',
          'quickKey', 'isQuickKey', 'isBestSeller', 'category', 'colorHex'
        ]);
        const labelMap: Record<string, string> = {
          size: 'المقاس',
          color: 'اللون',
          variantSku: 'SKU',
          serialNumber: 'السيريال',
          imei: 'IMEI',
          dispenseUnit: 'الوحدة',
          weightKg: 'الوزن (كجم)',
          tareGrams: 'العبوة (جم)',
          pricePerKg: 'سعر الكيلو',
          kitchenNotes: 'ملاحظات المطبخ',
          addOns: 'الإضافات'
        };
        return Object.entries(parsed)
          .filter(([k, v]) => !hiddenKeys.has(k) && v !== null && v !== undefined && v !== '' && v !== false && (!Array.isArray(v) || v.length > 0))
          .map(([k, v]) => `${labelMap[k] || k}: ${Array.isArray(v) ? v.join('، ') : v}`)
          .join(' | ');
      }
      return String(parsed);
    } catch {
      return json;
    }
  }
}
