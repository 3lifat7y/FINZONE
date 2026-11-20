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
import { SalesInvoiceDetailsDto } from '../../core/models/sales.models';
import { SimpleSalesReceiptDto } from '../../core/models/pos.models';
import { SimpleReceiptModalComponent } from '../pos/simple-receipt-modal.component';
import { CopyInvoiceButtonComponent } from '../../shared/components/copy-invoice-button/copy-invoice-button.component';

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
    CopyInvoiceButtonComponent
  ],
  template: `
    <div class="space-y-4 max-w-5xl mx-auto" dir="rtl">
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="p-16 flex flex-col items-center justify-center text-center space-y-3 rounded-xl bg-[#1C1426] border border-[#453157]">
          <div class="w-10 h-10 border-4 border-[#F2BE45] border-t-transparent rounded-full animate-spin"></div>
          <p class="text-xs text-[#B9AFC2]">جاري تحميل لقطة الفاتورة المجمدة...</p>
        </div>
      } @else if (errorMessage()) {
        <!-- Error State (404 or Failure) -->
        <div class="p-8 rounded-xl bg-[#1C1426] border border-[#EF4444]/50 text-center space-y-4">
          <div class="w-12 h-12 mx-auto rounded-full bg-[#EF4444]/20 flex items-center justify-center text-[#EF4444]">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
          </div>
          <h2 class="text-base font-bold text-[#F4EFF8]">{{ errorMessage() }}</h2>
          <p class="text-xs text-[#B9AFC2]">
            قد تكون الفاتورة غير موجودة، أو تم حذف مسودتها قبل اكتمالها، أو حدث خطأ في الاتصال بالخادم.
          </p>
          <a
            routerLink="/sales"
            class="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F2BE45] text-xs sm:text-sm font-bold transition-colors cursor-pointer"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
            <span>العودة إلى سجل المبيعات</span>
          </a>
        </div>
      } @else if (invoice()) {
        <!-- Header & Action Controls Bar -->
        <div class="p-4 rounded-xl bg-[#1C1426] border border-[#453157] shadow-md flex flex-wrap items-center justify-between gap-4">
          <div class="space-y-1">
            <div class="flex items-center flex-wrap gap-2">
              <a
                routerLink="/sales"
                class="text-xs text-[#B9AFC2] hover:text-[#F2BE45] transition-colors flex items-center gap-1"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
                <span>العودة لسجل المبيعات</span>
              </a>
              <span class="text-[#453157]">|</span>
              <div class="inline-flex items-center gap-1.5">
                <span class="text-xs font-mono font-bold text-[#F2BE45]">
                  {{ invoice()?.invoiceNumber }}
                </span>
                <app-copy-invoice-button [invoiceNumber]="invoice()!.invoiceNumber" />
              </div>
            </div>
            <h1 class="text-xl font-bold text-[#F4EFF8] flex items-center gap-2">
              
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
                class="min-h-[40px] px-4 py-2 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] text-[#1C1426] text-xs sm:text-sm font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                title="تحصيل المبلغ المتبقي على الفاتورة"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/></svg>
                <span>تحصيل المبلغ المتبقي</span>
              </a>
            }
          </div>
        </div>

        <!-- Invoice Metadata Overview Panel -->
        <div class="p-5 rounded-xl bg-[#1C1426] border border-[#453157] shadow-md grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
          <!-- Cairo Local Date & Time -->
          <div class="space-y-1">
            <span class="text-[#B9AFC2] font-medium">تاريخ ووقت الفاتورة (القاهرة):</span>
            <p class="font-mono font-bold text-[#F4EFF8] text-sm">
              {{ invoice()?.invoiceDateTimeLocal }}
            </p>
            <p class="text-[10px] text-[#B9AFC2]">بتوقيت مصر (Africa/Cairo)</p>
          </div>

          <!-- Customer Name -->
          <div class="space-y-1">
            <span class="text-[#B9AFC2] font-medium">العميل المرتبط:</span>
            <p class="font-bold text-[#F4EFF8] text-sm">
              {{ invoice()?.customerName || 'عميل نقدي' }}
            </p>
            @if (invoice()?.customerName) {
              <p class="text-[10px] text-[#4ADE80]">عميل مسجل في الدليل</p>
            } @else {
              <p class="text-[10px] text-[#B9AFC2]">مبيعات نقدية فورية</p>
            }
          </div>

          <!-- Recorded By (Creator Audit Trail) -->
          <div class="space-y-1">
            <span class="text-[#B9AFC2] font-medium">سجل الفاتورة بواسطة:</span>
            <p class="font-bold text-[#F2BE45] text-sm flex items-center gap-1.5">
              <svg class="w-4 h-4 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg>
              <span id="invoiceRecordedBy">{{ invoice()?.recordedByUserName || 'غير معروف' }}</span>
            </p>
            <p class="text-[10px] text-[#B9AFC2]">المسجل المعتمد في سجل التدقيق</p>
          </div>

          <!-- Cashier / Attributed Operator -->
          <div class="space-y-1">
            <span class="text-[#B9AFC2] font-medium">مسؤول البيع (الكاشير):</span>
            <p class="font-bold text-[#F4EFF8] text-sm flex items-center gap-1.5">
              <svg class="w-4 h-4 text-[#B9AFC2]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
              <span>{{ invoice()?.completedByUserName || invoice()?.cashierUserName || 'غير معروف' }}</span>
            </p>
            @if (invoice()?.cashierPhoneNumber) {
              <p class="text-[10px] text-[#B9AFC2] font-mono">
                <span dir="ltr">{{ invoice()?.cashierPhoneNumber }}</span>
              </p>
            } @else {
              <p class="text-[10px] text-[#B9AFC2]">حساب تشغيل</p>
            }
          </div>

          <!-- Modifier Attribution (if modified during draft lifecycle) -->
          @if (invoice()?.lastModifiedByUserName) {
            <div class="space-y-1">
              <span class="text-[#B9AFC2] font-medium">آخر تعديل بواسطة:</span>
              <p class="font-bold text-[#E2D9EC] text-sm flex items-center gap-1.5">
                <svg class="w-4 h-4 text-[#B9AFC2]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                <span>{{ invoice()?.lastModifiedByUserName }}</span>
              </p>
              <p class="text-[10px] text-[#B9AFC2]">تحديث بيانات المسودة</p>
            </div>
          }

          <!-- Payment Status -->
          <div class="space-y-1">
            <span class="text-[#B9AFC2] font-medium">حالة السداد:</span>
            <div>
              @if (invoice()?.paymentStatus === 'Paid') {
                <span class="inline-block px-2.5 py-1 rounded-full bg-[#14532D] text-[#4ADE80] font-bold border border-[#22C55E]/40">
                  مسددة بالكامل
                </span>
              } @else if (invoice()?.paymentStatus === 'PartiallyPaid') {
                <span class="inline-block px-2.5 py-1 rounded-full bg-[#78350F] text-[#FCD34D] font-bold border border-[#F59E0B]/40">
                  مسددة جزئياً (آجل)
                </span>
              } @else {
                <span class="inline-block px-2.5 py-1 rounded-full bg-[#7F1D1D] text-[#FCA5A5] font-bold border border-[#EF4444]/40">
                  غير مسددة (آجل كامل)
                </span>
              }
            </div>
          </div>
        </div>

        <!-- Customer Balance Notice Alert -->
        <div class="p-3.5 rounded-xl bg-[#30213D]/70 border border-[#453157] text-xs text-[#B9AFC2] flex items-center gap-2.5">
          <svg class="w-4 h-4 text-[#F2BE45] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
          <span>
            <strong>تنبيه مالي:</strong> المبالغ المتبقية على الفواتير الآجلة تُحتسب تلقائياً ضمن رصيد مديونية العميل، ويتم تخفيضها فورياً عند تحصيل الدفعات أو تسجيل المردودات.
          </span>
        </div>

        <!-- Frozen Line Items Section (DEC-09) -->
        <div class="rounded-xl bg-[#1C1426] border border-[#453157] shadow-md overflow-hidden">
          <div class="px-4 py-3 bg-[#30213D]/50 border-b border-[#453157] flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-bold text-[#F4EFF8] flex items-center gap-1.5">
              <span>أصناف الفاتورة المجمدة (أسعار بيع ثابتة وقت الشراء لا تتأثر بتعديل الكتالوج - REQ-SAL-09)</span>
            </span>
            <span class="text-xs text-[#B9AFC2] whitespace-nowrap">
              عدد البنود: <strong class="text-[#F2BE45] font-mono">{{ invoice()?.items?.length || 0 }}</strong>
            </span>
          </div>

          <!-- Desktop Table View (>= 768px) -->
          <div class="hidden md:block overflow-x-auto touch-scroll hide-scrollbar" data-testid="invoice-items-table">
            <table class="w-full min-w-[720px] text-right text-xs">
              <thead class="bg-[#30213D] text-[#B9AFC2] font-semibold">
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
              <tbody class="divide-y divide-[#453157]/40 bg-[#1C1426]">
                @for (item of invoice()?.items || []; track item.productId; let idx = $index) {
                  <tr class="hover:bg-[#30213D]/30 transition-colors">
                    <td class="px-4 py-3 text-center text-[#B9AFC2] font-mono whitespace-nowrap">{{ idx + 1 }}</td>
                    <td class="px-4 py-3 font-bold text-[#F4EFF8] break-words">
                      {{ item.productName }}
                    </td>
                    <td class="px-4 py-3 text-center font-mono font-bold text-[#F4EFF8] whitespace-nowrap">
                      {{ item.sellingPricePerUnit | number:'1.2-2' }} <span class="text-[10px] text-[#B9AFC2]">ج.م</span>
                    </td>
                    <td class="px-4 py-3 text-center font-mono whitespace-nowrap">
                      @if (item.unitPurchaseCost != null) {
                        <span class="text-[#B9AFC2]">{{ item.unitPurchaseCost | number:'1.2-2' }} <span class="text-[10px]">ج.م</span></span>
                      } @else {
                        <span class="text-[#8E829B] text-[11px]">غير محدد</span>
                      }
                    </td>
                    <td class="px-4 py-3 text-center font-mono font-bold text-[#F2BE45] whitespace-nowrap">
                      {{ item.quantitySold }}
                      @if ((item.quantityReturned ?? 0) > 0) {
                        <span class="text-[10px] text-[#F59E0B] block font-normal">(مرتجع: {{ item.quantityReturned }})</span>
                      }
                    </td>
                    <td class="px-4 py-3 text-center font-mono font-bold text-[#F2BE45] whitespace-nowrap">
                      {{ item.lineTotal | number:'1.2-2' }} <span class="text-[10px] text-[#B9AFC2]">ج.م</span>
                    </td>
                    <td class="px-4 py-3 text-center font-mono whitespace-nowrap">
                      @if (item.lineProfit == null) {
                        <span class="text-[#8E829B] text-[11px]">غير محدد</span>
                      } @else if (item.lineProfit > 0) {
                        <span class="text-[#4ADE80] font-bold">+{{ item.lineProfit | number:'1.2-2' }}</span>
                      } @else if (item.lineProfit < 0) {
                        <span class="text-[#FCA5A5] font-bold">{{ item.lineProfit | number:'1.2-2' }}</span>
                      } @else {
                        <span class="text-[#B9AFC2]">0.00</span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Mobile Cards View (< 768px) -->
          <div class="block md:hidden p-3 space-y-3 bg-[#1C1426]" data-testid="invoice-items-mobile-cards">
            @for (item of invoice()?.items || []; track item.productId; let idx = $index) {
              <div class="p-3.5 rounded-xl bg-[#251B33] border border-[#453157] shadow-sm space-y-3">
                <!-- Card Header: Item Number + Product Name + Return badge if any -->
                <div class="flex items-start justify-between gap-2.5 pb-2.5 border-b border-[#453157]/60">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="px-2 py-0.5 rounded-md bg-[#30213D] border border-[#453157] text-[#B9AFC2] text-xs font-mono font-bold flex-shrink-0">
                      #{{ idx + 1 }}
                    </span>
                    <h4 class="font-bold text-[#F4EFF8] text-sm break-words leading-snug">
                      {{ item.productName }}
                    </h4>
                  </div>
                  @if ((item.quantityReturned ?? 0) > 0) {
                    <span class="text-[10px] text-[#F59E0B] font-bold bg-[#78350F]/40 border border-[#F59E0B]/40 px-2 py-0.5 rounded-full whitespace-nowrap flex-shrink-0">
                      مرتجع: {{ item.quantityReturned }}
                    </span>
                  }
                </div>

                <!-- Financial & Quantity Details Grid -->
                <div class="grid grid-cols-2 gap-2 text-xs">
                  <!-- Selling Price -->
                  <div class="p-2.5 rounded-lg bg-[#1C1426]/70 border border-[#453157]/40 space-y-0.5">
                    <span class="text-[11px] text-[#B9AFC2] block">سعر البيع للوحدة</span>
                    <span class="font-mono font-bold text-[#F4EFF8] text-xs block whitespace-nowrap">
                      {{ item.sellingPricePerUnit | number:'1.2-2' }} <span class="text-[10px] text-[#B9AFC2]">ج.م</span>
                    </span>
                  </div>

                  <!-- Purchase Cost -->
                  <div class="p-2.5 rounded-lg bg-[#1C1426]/70 border border-[#453157]/40 space-y-0.5">
                    <span class="text-[11px] text-[#B9AFC2] block">تكلفة الشراء للوحدة</span>
                    <span class="font-mono text-xs block whitespace-nowrap">
                      @if (item.unitPurchaseCost != null) {
                        <span class="text-[#B9AFC2] font-semibold">{{ item.unitPurchaseCost | number:'1.2-2' }} <span class="text-[10px]">ج.م</span></span>
                      } @else {
                        <span class="text-[#8E829B] text-[11px]">غير محدد</span>
                      }
                    </span>
                  </div>

                  <!-- Quantity Sold -->
                  <div class="p-2.5 rounded-lg bg-[#1C1426]/70 border border-[#453157]/40 space-y-0.5">
                    <span class="text-[11px] text-[#B9AFC2] block">الكمية المباعة</span>
                    <span class="font-mono font-bold text-[#F2BE45] text-xs block whitespace-nowrap">
                      {{ item.quantitySold }}
                    </span>
                  </div>

                  <!-- Item Profit / Loss -->
                  <div class="p-2.5 rounded-lg bg-[#1C1426]/70 border border-[#453157]/40 space-y-0.5">
                    <span class="text-[11px] text-[#B9AFC2] block">ربح البند</span>
                    <span class="font-mono font-bold text-xs block whitespace-nowrap">
                      @if (item.lineProfit == null) {
                        <span class="text-[#8E829B] text-[11px] font-normal">غير محدد</span>
                      } @else if (item.lineProfit > 0) {
                        <span class="text-[#4ADE80]">+{{ item.lineProfit | number:'1.2-2' }} <span class="text-[10px]">ج.م</span></span>
                      } @else if (item.lineProfit < 0) {
                        <span class="text-[#FCA5A5]">{{ item.lineProfit | number:'1.2-2' }} <span class="text-[10px]">ج.م</span></span>
                      } @else {
                        <span class="text-[#B9AFC2]">0.00 <span class="text-[10px]">ج.م</span></span>
                      }
                    </span>
                  </div>
                </div>

                <!-- Item Total Footer Bar -->
                <div class="flex items-center justify-between p-2.5 rounded-lg bg-[#30213D]/70 border border-[#453157]/60 text-xs">
                  <span class="font-bold text-[#F4EFF8]">إجمالي البند:</span>
                  <span class="font-mono font-black text-[#F2BE45] text-sm whitespace-nowrap">
                    {{ item.lineTotal | number:'1.2-2' }} <span class="text-[10px] text-[#B9AFC2]">ج.م</span>
                  </span>
                </div>
              </div>
            }
          </div>
        </div>

        <!-- Financial Breakdown Summary Card -->
        <div class="p-5 rounded-xl bg-[#1C1426] border border-[#453157] shadow-lg flex flex-col items-end space-y-2 text-xs">
          <div class="w-full md:w-80 space-y-2">
            <div class="flex items-center justify-between text-[#B9AFC2]">
              <span>إجمالي الفاتورة (بدون ضريبة - REQ-POS-04):</span>
              <span class="text-base font-black text-[#F2BE45] font-mono">
                {{ invoice()?.totalAmount | number:'1.2-2' }} ج.م
              </span>
            </div>

            <div class="flex items-center justify-between text-[#B9AFC2]">
              <span>المبلغ المدفوع:</span>
              <span class="font-bold text-[#4ADE80] font-mono">
                {{ invoice()?.paidAmount | number:'1.2-2' }} ج.م
              </span>
            </div>

            <div class="flex items-center justify-between border-t border-[#453157] pt-2">
              <span class="font-bold text-[#F4EFF8]">المبلغ المتبقي (آجل):</span>
              <span
                class="text-base font-black font-mono"
                [ngClass]="(invoice()?.remainingAmount ?? 0) > 0 ? 'text-[#F59E0B]' : 'text-[#4ADE80]'"
              >
                {{ invoice()?.remainingAmount | number:'1.2-2' }} ج.م
              </span>
            </div>

            <!-- Net Profit / Loss of Invoice -->
            <div class="flex items-center justify-between border-t border-[#453157] pt-2">
              <span class="font-bold text-[#F4EFF8]">صافي ربح الفاتورة:</span>
              @if (invoice()?.hasUndeterminedCost || invoice()?.totalProfit == null) {
                <span class="text-xs font-semibold text-[#8E829B]">غير محدد (غياب التكلفة التاريخية)</span>
              } @else if ((invoice()?.totalProfit ?? 0) >= 0) {
                <span class="text-base font-black font-mono text-[#4ADE80]">
                  +{{ invoice()?.totalProfit | number:'1.2-2' }} ج.م
                </span>
              } @else {
                <span class="text-base font-black font-mono text-[#EF4444]">
                  {{ invoice()?.totalProfit | number:'1.2-2' }} ج.م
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
}
