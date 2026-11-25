import { Component, inject, input, output, signal, computed, ViewEncapsulation } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { SimpleSalesReceiptDto } from '../../core/models/pos.models';
import { PrintManagerService } from '../../core/services/print-manager.service';
import { ToastService } from '../../core/services/toast.service';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { CopyInvoiceButtonComponent } from '../../shared/components/copy-invoice-button/copy-invoice-button.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Standardized 80mm Thermal Sales Receipt Component
 * Strictly enforces Decision 07 & Section 4 requirements:
 * 1. Store Name (Configured per Tenant)
 * 2. Invoice Number
 * 3. Date and Time (Cairo Local)
 * 4. Product Names
 * 5. Quantities
 * 6. Unit Selling Prices
 * 7. Total Amount
 * 8. Paid Amount
 * 9. Remaining Amount
 *
 * Implements an isolated 80mm thermal print container with dynamic page-height sizing,
 * eliminating the "tiny receipt centered on A4" issue and isolating strictly the receipt.
 */
@Component({
  selector: 'app-simple-receipt-modal',
  standalone: true,
  imports: [CommonModule, DecimalPipe, ModalComponent, ButtonComponent, CopyInvoiceButtonComponent, StoreCurrencyPipe],
  encapsulation: ViewEncapsulation.None,
  template: `
    <app-modal
      [isOpen]="isOpen()"
      [title]="isCompletedSale() ? 'إيصال المبيعات المعتمد' : 'معاينة إيصال المبيعات (80مم)'"
      [size]="'md'"
      (closed)="onClose()"
    >
      <div class="space-y-4 select-none" dir="rtl">
        <!-- Success Confirmation Banner or In-Progress Preview Banner -->
        @if (isCompletedSale()) {
          <div class="p-3.5 rounded-xl bg-[#14532D]/40 border border-[#22C55E]/60 text-xs text-[#BBF7D0] flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <svg class="w-5 h-5 text-[#4ADE80] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7" />
              </svg>
              <div class="flex items-center gap-2">
                <span class="font-bold">{{ completedBannerText() }}</span>
                @if (receipt()?.invoiceNumber) {
                  <span class="inline-flex items-center gap-1 font-mono text-emerald-800 dark:text-[#E9FF78] bg-emerald-100 dark:bg-[#1C1F23] px-2 py-0.5 rounded border border-emerald-300 dark:border-[#2D3339]">
                    <span>{{ receipt()?.invoiceNumber }}</span>
                    <app-copy-invoice-button [invoiceNumber]="receipt()!.invoiceNumber" />
                  </span>
                }
              </div>
            </div>
            <span class="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-[#E9FF78]/20 text-emerald-800 dark:text-[#E9FF78] font-semibold border border-emerald-300 dark:border-[#E9FF78]/30">
              {{ resolvedStoreName() }}
            </span>
          </div>
        } @else {
          <div class="p-3.5 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] border border-amber-300 dark:border-[#E9FF78]/40 text-xs text-[#111315] dark:text-[#E5DEEC] flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <svg class="w-5 h-5 text-amber-700 dark:text-[#E9FF78] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span class="font-bold">معاينة إيصال المبيعات الحراري (80مم)</span>
            </div>
            <span class="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-[#E9FF78]/20 text-amber-800 dark:text-[#E9FF78] font-semibold border border-amber-300 dark:border-[#E9FF78]/30">
              قيد التعديل
            </span>
          </div>
        }

        <!-- On-Screen Visual Receipt Preview (Screen Only) -->
        <div
          id="printable-thermal-receipt"
          class="receipt-screen-preview p-5 rounded-xl bg-white text-gray-900 font-sans text-xs shadow-lg space-y-3.5 border-t-4 border-t-[#E9FF78] border-x border-b border-[#E5E7EB]"
          dir="rtl"
        >
          <!-- 1. Store Name with Brand Accent -->
          <div class="text-center pb-2.5 border-b-2 border-gray-900">
            @if (isCompletedSale()) {
              <div class="inline-block px-2.5 py-0.5 mb-1 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                فاتورة مبيعات معتمدة
              </div>
            } @else {
              <div class="inline-block px-2.5 py-0.5 mb-1 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                إيصال مبدئي (غير معتمد)
              </div>
            }
            <h2 class="text-base font-black text-gray-900 tracking-tight leading-snug">
              {{ resolvedStoreName() }}
            </h2>
            <div class="w-16 h-0.5 bg-[#E9FF78] mx-auto mt-1"></div>
          </div>

          <!-- 2. Invoice Number & 3. Cairo Date/Time -->
          <div class="flex justify-between items-center text-[11px] pb-2 border-b border-dashed border-gray-400">
            <div class="flex items-center gap-1.5">
              <span class="text-gray-600 font-medium">رقم الفاتورة:</span>
              <strong class="font-mono text-gray-900">{{ receipt()?.invoiceNumber }}</strong>
              @if (receipt()?.invoiceNumber) {
                <app-copy-invoice-button [invoiceNumber]="receipt()!.invoiceNumber" />
              }
            </div>
            <div class="flex items-center gap-1">
              <span class="text-gray-600 font-medium">التاريخ:</span>
              <span class="font-mono text-gray-800">{{ receipt()?.dateTimeLocal }}</span>
            </div>
          </div>

          @if (receipt()?.orderType || receipt()?.notes) {
            <div class="p-2 rounded-lg bg-gray-50 border border-gray-200 text-[11px] space-y-1">
              @if (receipt()?.orderType) {
                <div class="flex items-center justify-between">
                  <span class="text-gray-600 font-medium">نوع الطلب:</span>
                  <span class="font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px]">
                    {{ formatOrderType(receipt()?.orderType) }}
                  </span>
                </div>
              }
              @if (receipt()?.notes) {
                <div class="text-gray-700">
                  <span class="text-gray-500 font-medium">ملاحظات:</span>
                  <span class="font-medium mr-1">{{ receipt()?.notes }}</span>
                </div>
              }
            </div>
          }

          <!-- 4. Products Table (4 Columns: Product, Qty, Unit Price, Line Total) -->
          <table class="w-full text-right text-[11px] border-collapse">
            <thead>
              <tr class="border-b-2 border-gray-900 text-gray-800 font-bold">
                <th class="py-1.5 text-right font-bold">الصنف</th>
                <th class="py-1.5 text-center font-bold w-12">الكمية</th>
                <th class="py-1.5 text-left font-bold w-16">السعر</th>
                <th class="py-1.5 text-left font-bold w-18">الإجمالي</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
              @for (item of receipt()?.items; track $index) {
                <tr>
                  <td class="py-1.5 font-semibold text-gray-900 leading-tight break-words">
                    <div>{{ item.productName }}</div>
                    @if (formatAttributes(item.attributesJson); as formattedAttrs) {
                      <div class="text-[9.5px] text-gray-600 font-normal mt-0.5">{{ formattedAttrs }}</div>
                    }
                  </td>
                  <td class="py-1.5 text-center font-bold font-mono text-gray-800">{{ item.quantity | number:'1.0-3' }}</td>
                  <td class="py-1.5 text-left font-bold font-mono text-gray-900">{{ item.unitSellingPrice | number:'1.2-2' }}</td>
                  <td class="py-1.5 text-left font-bold font-mono text-gray-900">{{ (item.quantity * item.unitSellingPrice) | number:'1.2-2' }}</td>
                </tr>
              }
            </tbody>
          </table>

          <!-- Financial Totals Block -->
          <div class="pt-2.5 border-t-2 border-gray-900 space-y-1.5 text-xs">
            <div class="flex justify-between items-center text-gray-700">
              <span>المجموع الفرعي:</span>
              <span class="font-mono font-bold">{{ subtotal() | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
            </div>
            <div class="flex justify-between items-center text-gray-500 text-[11px]">
              <span>ضريبة المبيعات (0% معتمد):</span>
              <span class="font-mono font-semibold">0.00 {{ '' | storeCurrency }}</span>
            </div>
            <div class="flex justify-between items-center font-black text-sm text-gray-900 pt-1 border-t border-gray-200">
              <span>إجمالي الفاتورة:</span>
              <span class="font-mono text-base">{{ receipt()?.totalAmount | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
            </div>
            @if (isCompletedSale()) {
              <div class="flex justify-between items-center text-gray-700 font-semibold">
                <span>المدفوع:</span>
                <span class="font-mono">{{ receipt()?.paidAmount | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
              </div>
              <div
                class="flex justify-between items-center font-bold pt-1 border-t border-dashed border-gray-300"
                [ngClass]="(receipt()?.remainingAmount || 0) > 0 ? 'text-[#DC2626]' : 'text-gray-900'"
              >
                <span>المتبقي الآجل:</span>
                <span class="font-mono text-sm">{{ receipt()?.remainingAmount | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
              </div>
            } @else {
              <div class="flex justify-between items-center text-amber-700 font-bold pt-1 border-t border-dashed border-gray-300 text-[11px]">
                <span>حالة الدفع:</span>
                <span>مسودة بيع قيد التعديل (غير مدفوعة)</span>
              </div>
            }
          </div>

          <!-- Multi-Industry Warranty & Return Policy Extensions -->
          @if (warrantyDetails(); as w) {
            <div class="p-2 rounded-lg bg-amber-50 border border-amber-300 text-[10px] space-y-0.5 text-gray-800">
              <div class="font-bold text-amber-950 flex items-center gap-1">
                <span>🛡️</span>
                <span>شهادة الضمان المعتمدة:</span>
              </div>
              <div>السيريال نمبر: <strong class="font-mono text-gray-950">{{ w.serialNumber }}</strong></div>
              @if (w.imei) {
                <div>رقم الـ IMEI: <strong class="font-mono text-gray-950">{{ w.imei }}</strong></div>
              }
              <div>مدة الضمان: <strong>{{ w.warrantyMonths }} شهراً</strong> (حتى تاريخ: {{ w.warrantyExpiry }})</div>
              <div class="text-[9px] text-gray-500">مراكز الخدمة المعتمدة لدى الوكيل الرسمي للعلامة التجارية</div>
            </div>
          }

          @if (hasReturnPolicy()) {
            <div class="p-1.5 rounded bg-gray-50 border border-gray-200 text-[10px] text-gray-600 flex items-center gap-1">
              <span>🏷️</span>
              <span>سياسة الاستبدال: يحق للعميل الاستبدال أو الاسترجاع خلال 14 يوماً مع إحضار أصل الفاتورة والبطاقة السعرية.</span>
            </div>
          }

          <!-- Professional Brand Footer -->
          <div class="text-center pt-2.5 border-t border-gray-300 text-[10px] text-gray-600 space-y-0.5">
            <p class="font-bold text-gray-800">شكراً لزيارتكم • نسعد بخدمتكم دائماً</p>
            <p class="text-[9px] text-gray-500">{{ resolvedStoreName() }} • نظام إدارة المبيعات</p>
          </div>
        </div>
      </div>

      <div modal-footer class="flex items-center justify-between w-full">
        <div class="flex items-center gap-2">
          @if (isCompletedSale()) {
            <app-button
              variant="secondary"
              size="sm"
              [title]="completedActionLabel()"
              [attr.aria-label]="completedActionLabel()"
              (btnClick)="onNewSale()"
            >
              {{ completedActionLabel() }}
            </app-button>
          } @else {
            <app-button
              variant="secondary"
              size="sm"
              (btnClick)="onClose()"
            >
              العودة للفاتورة
            </app-button>
          }

        </div>

        <button
          type="button"
          id="confirm-print-thermal-receipt-btn"
          (click)="printReceipt()"
          class="min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#0D9488] hover:bg-[#0F766E] active:bg-[#115E59] transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
          </svg>
          <span>طباعة الفاتورة (80مم)</span>
        </button>
      </div>
    </app-modal>

    @if (receipt()) {
      <!-- DEDICATED ISOLATED 80mm THERMAL RECEIPT CONTAINER (PRINT ONLY) -->
      <!-- Strictly formatted for 80mm Continuous Thermal Printers (Xprinter XP-80) -->
      <div id="thermal-receipt-isolated-container" class="thermal-receipt-isolated-print" dir="rtl">
        <!-- 1. Store Branding Header -->
        <div class="isolated-header">
          <h1 class="store-brand-name">{{ resolvedStoreName() }}</h1>
          @if (isCompletedSale()) {
            <div class="receipt-badge-title">فاتورة مبيعات معتمدة</div>
          } @else {
            <div class="receipt-badge-title provisional-badge">إيصال مبدئي (غير معتمد ماليًا)</div>
          }
        </div>

        <div class="isolated-divider-dashed"></div>

        <!-- 2. Invoice Metadata (Number & Cairo Date/Time) -->
        <div class="isolated-meta-block">
          <div class="meta-row">
            <span class="meta-label">رقم الفاتورة:</span>
            <span class="meta-value font-mono">{{ receipt()?.invoiceNumber }}</span>
          </div>
          <div class="meta-row">
            <span class="meta-label">التاريخ والوقت:</span>
            <span class="meta-value font-mono">{{ receipt()?.dateTimeLocal }}</span>
          </div>
          @if (receipt()?.orderType) {
            <div class="meta-row">
              <span class="meta-label">نوع الطلب:</span>
              <span class="meta-value font-bold">{{ formatOrderType(receipt()?.orderType) }}</span>
            </div>
          }
          @if (receipt()?.notes) {
            <div class="meta-row">
              <span class="meta-label">ملاحظات:</span>
              <span class="meta-value">{{ receipt()?.notes }}</span>
            </div>
          }
        </div>

        <div class="isolated-divider-dashed"></div>

        <!-- 3. Items Table (4 Columns: Product, Qty, Unit Price, Line Total) -->
        <table class="isolated-items-table">
          <thead>
            <tr>
              <th class="th-name">الصنف</th>
              <th class="th-qty">الكمية</th>
              <th class="th-price">السعر</th>
              <th class="th-total">الإجمالي</th>
            </tr>
          </thead>
          <tbody>
            @for (item of receipt()?.items; track $index) {
              <tr class="item-row">
                <td class="td-name">
                  <div>{{ item.productName }}</div>
                  @if (formatAttributes(item.attributesJson); as formattedAttrs) {
                    <div style="font-size: 8pt; font-weight: normal; color: #222;">{{ formattedAttrs }}</div>
                  }
                </td>
                <td class="td-qty font-mono">{{ item.quantity | number:'1.0-3' }}</td>
                <td class="td-price font-mono">{{ item.unitSellingPrice | number:'1.2-2' }}</td>
                <td class="td-total font-mono">{{ (item.quantity * item.unitSellingPrice) | number:'1.2-2' }}</td>
              </tr>
            }
          </tbody>
        </table>

        <div class="isolated-divider-solid"></div>

        <!-- 4. Totals Block: Subtotal, Zero Tax, Grand Total, Payments -->
        <div class="isolated-totals-block">
          <div class="total-line subtotal-line">
            <span>المجموع الفرعي:</span>
            <span class="font-mono font-bold">{{ subtotal() | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
          </div>
          <div class="total-line tax-line">
            <span>ضريبة المبيعات (0%):</span>
            <span class="font-mono">0.00 {{ '' | storeCurrency }}</span>
          </div>
          <div class="total-line grand-total">
            <span>الإجمالي الكلي:</span>
            <span class="font-mono font-black">{{ receipt()?.totalAmount | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
          </div>
          @if (isCompletedSale()) {
            <div class="total-line paid-total">
              <span>المدفوع:</span>
              <span class="font-mono">{{ receipt()?.paidAmount | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
            </div>
            <div class="total-line remaining-total">
              <span>المتبقي الآجل:</span>
              <span class="font-mono font-bold">{{ receipt()?.remainingAmount | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
            </div>
          } @else {
            <div class="total-line provisional-note">
              <span>حالة الفاتورة:</span>
              <span class="font-bold">مسودة بيع (غير معتمدة)</span>
            </div>
          }
        </div>

        <!-- Multi-Industry Extensions (Print) -->
        @if (warrantyDetails(); as w) {
          <div style="margin: 2mm 0; padding: 1.5mm; border: 1px dashed #000; font-size: 8pt; line-height: 1.25;">
            <div style="font-weight: bold; text-align: center;">*** شهادة الضمان المعتمدة ***</div>
            <div>السيريال: <span style="font-family: monospace; font-weight: bold;">{{ w.serialNumber }}</span></div>
            <div>مدة الضمان: {{ w.warrantyMonths }} شهراً (حتى {{ w.warrantyExpiry }})</div>
            <div style="font-size: 7pt; color: #333;">الصيانة لدى مراكز الوكيل المعتمدة</div>
          </div>
        }
        @if (hasReturnPolicy()) {
          <div style="margin: 1.5mm 0; font-size: 7.5pt; text-align: center; border-top: 1px dotted #666; padding-top: 1mm;">
            * الاستبدال والاسترجاع متاح خلال 14 يوماً مع الفاتورة *
          </div>
        }

        <div class="isolated-divider-dashed"></div>

        <!-- 5. Professional Arabic Brand Footer -->
        <div class="isolated-footer">
          <p class="footer-msg">شكراً لزيارتكم • نسعد بخدمتكم دائماً</p>
          <p class="footer-sub">{{ resolvedStoreName() }} • نظام إدارة المبيعات</p>
        </div>
      </div>
    }
  `,
  styles: [`
    /* Hidden on standard screen view; activated strictly during print isolation */
    #thermal-receipt-isolated-container {
      display: none;
      box-sizing: border-box;
      width: 76mm;
      max-width: 76mm;
      padding: 2mm 3mm 3mm 3mm;
      font-family: 'IBM Plex Sans Arabic', 'Tajawal', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #000000;
      background: #ffffff;
      line-height: 1.35;
      direction: rtl;
      writing-mode: horizontal-tb;
      transform: none;
    }

    #thermal-receipt-isolated-container .isolated-header {
      text-align: center;
      padding-bottom: 2px;
    }

    #thermal-receipt-isolated-container .store-brand-name {
      margin: 0 0 2px 0;
      font-size: 16px;
      font-weight: 900;
      letter-spacing: -0.02em;
      line-height: 1.2;
      color: #000000;
    }

    #thermal-receipt-isolated-container .receipt-badge-title {
      font-size: 11px;
      font-weight: 800;
      color: #000000;
      letter-spacing: 0.5px;
    }

    #thermal-receipt-isolated-container .provisional-badge {
      font-size: 10px;
      font-weight: 800;
      border: 1px dashed #000000;
      padding: 1px 4px;
      display: inline-block;
      margin-top: 1px;
    }

    #thermal-receipt-isolated-container .isolated-divider-dashed {
      border-top: 1px dashed #000000;
      margin: 4px 0;
      height: 0;
    }

    #thermal-receipt-isolated-container .isolated-divider-solid {
      border-top: 1.5px solid #000000;
      margin: 4px 0;
      height: 0;
    }

    #thermal-receipt-isolated-container .isolated-meta-block {
      font-size: 10.5px;
      line-height: 1.4;
    }

    #thermal-receipt-isolated-container .meta-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    #thermal-receipt-isolated-container .meta-label {
      font-weight: 600;
    }

    #thermal-receipt-isolated-container .meta-value {
      font-weight: 700;
    }

    #thermal-receipt-isolated-container .isolated-items-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10.5px;
      margin: 2px 0;
    }

    #thermal-receipt-isolated-container .isolated-items-table thead tr {
      border-bottom: 1.5px solid #000000;
    }

    #thermal-receipt-isolated-container .th-name {
      text-align: right;
      padding: 2.5px 0;
      font-weight: 800;
      width: 40%;
    }

    #thermal-receipt-isolated-container .th-qty {
      text-align: center;
      padding: 2.5px 0;
      width: 14%;
      font-weight: 800;
    }

    #thermal-receipt-isolated-container .th-price {
      text-align: left;
      padding: 2.5px 0;
      width: 23%;
      font-weight: 800;
    }

    #thermal-receipt-isolated-container .th-total {
      text-align: left;
      padding: 2.5px 0;
      width: 23%;
      font-weight: 800;
    }

    #thermal-receipt-isolated-container .item-row {
      break-inside: avoid;
      page-break-inside: avoid;
      border-bottom: 0.5px dotted #cccccc;
    }

    #thermal-receipt-isolated-container .td-name {
      padding: 2.5px 0;
      font-weight: 700;
      line-height: 1.25;
      word-break: break-word;
      overflow-wrap: break-word;
      vertical-align: top;
    }

    #thermal-receipt-isolated-container .td-qty {
      text-align: center;
      padding: 2.5px 0;
      font-weight: 700;
      vertical-align: top;
    }

    #thermal-receipt-isolated-container .td-price {
      text-align: left;
      padding: 2.5px 0;
      font-weight: 700;
      vertical-align: top;
    }

    #thermal-receipt-isolated-container .td-total {
      text-align: left;
      padding: 2.5px 0;
      font-weight: 800;
      vertical-align: top;
    }

    #thermal-receipt-isolated-container .isolated-totals-block {
      font-size: 11px;
      line-height: 1.45;
      padding-top: 2px;
    }

    #thermal-receipt-isolated-container .total-line {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1.5px;
    }

    #thermal-receipt-isolated-container .subtotal-line {
      font-size: 10.5px;
      color: #222222;
    }

    #thermal-receipt-isolated-container .tax-line {
      font-size: 9.5px;
      color: #444444;
    }

    #thermal-receipt-isolated-container .grand-total {
      font-size: 13.5px;
      font-weight: 900;
      margin: 3px 0 2px 0;
      padding: 2px 0;
      border-top: 1px solid #000000;
      border-bottom: 1px solid #000000;
    }

    #thermal-receipt-isolated-container .paid-total {
      font-weight: 700;
    }

    #thermal-receipt-isolated-container .remaining-total {
      font-weight: 800;
    }

    #thermal-receipt-isolated-container .provisional-note {
      font-size: 10px;
      font-weight: 700;
    }

    #thermal-receipt-isolated-container .isolated-footer {
      text-align: center;
      padding-top: 3px;
      margin-top: 3px;
    }

    #thermal-receipt-isolated-container .footer-msg {
      margin: 0;
      font-size: 10px;
      font-weight: 800;
    }

    #thermal-receipt-isolated-container .footer-sub {
      margin: 1px 0 0 0;
      font-size: 8.5px;
      color: #444444;
    }

    @media print {
      body.printing-thermal-receipt #thermal-receipt-isolated-container {
        display: block !important;
        position: static !important;
        width: 76mm !important;
        max-width: 76mm !important;
        min-width: 76mm !important;
        box-sizing: border-box !important;
        padding: 2mm 3mm 3mm 3mm !important;
        margin: 0 auto !important;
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
export class SimpleReceiptModalComponent {
  private readonly printManager = inject(PrintManagerService);
  private readonly toast = inject(ToastService, { optional: true });

  private static readonly HIDDEN_ATTR_KEYS = new Set([
    'returnEligibleDays',
    'isScaleItem',
    'warrantyTerms',
    'productKind',
    'allowOpenPrice',
    'isService',
    'hasModifiers',
    'requiresSerial',
    'requiresExpiry',
    'stripsPerBox',
    'expiryAlertDays',
    'boxSize',
    'unitType',
    'productVariantId',
    'preparationStation',
    'icon',
    'unitOfMeasure',
    'requiresExpiryTracking',
    'pluCode',
    'defaultTareGrams',
    'quickKey',
    'isQuickKey',
    'isBestSeller',
    'category',
    'colorHex'
  ]);

  readonly isOpen = input<boolean>(false);
  readonly receipt = input<SimpleSalesReceiptDto | null>(null);
  readonly storeName = input<string | null>(null);
  readonly isCompletedSale = input<boolean>(false);
  readonly completedBannerText = input<string>('تم إتمام عملية البيع وخصم المخزون بنجاح');
  readonly completedActionLabel = input<string>('معاملة بيع جديدة');

  readonly closed = output<void>();
  readonly newSale = output<void>();

  readonly isPrinting = signal<boolean>(false);

  readonly resolvedStoreName = computed(() => {
    const receiptStore = this.receipt()?.storeName?.trim();
    if (receiptStore && receiptStore !== 'MONO') {
      return receiptStore;
    }
    const inputStore = this.storeName()?.trim();
    if (inputStore && inputStore !== 'MONO') {
      return inputStore;
    }
    return receiptStore || inputStore || 'نقطة البيع';
  });

  readonly subtotal = computed(() => {
    const r = this.receipt();
    if (!r || !r.items) return 0;
    return r.items.reduce((sum, item) => sum + (item.quantity * item.unitSellingPrice), 0);
  });

  readonly warrantyDetails = computed(() => {
    const r = this.receipt();
    if (!r?.items) return null;
    const item = r.items.find(i => i.attributesJson && i.attributesJson.includes('warrantyMonths'));
    if (!item?.attributesJson) return null;
    try {
      return JSON.parse(item.attributesJson);
    } catch {
      return null;
    }
  });

  readonly hasReturnPolicy = computed(() => {
    const r = this.receipt();
    if (!r?.items) return false;
    return r.items.some(i => i.attributesJson && i.attributesJson.includes('returnEligibleDays'));
  });

  onClose(): void {
    this.closed.emit();
  }

  onNewSale(): void {
    this.newSale.emit();
  }

  printReceipt(onAfterPrint?: () => void, jobTitle?: string): void {
    const data = this.receipt();
    if (!data) return;

    if (onAfterPrint || jobTitle) {
      const title = jobTitle || (this.isCompletedSale()
        ? `فاتورة-${data.invoiceNumber}`
        : `إيصال-مبدئي-${data.invoiceNumber}`);
      this.printManager.printThermalReceipt('thermal-receipt-isolated-container', onAfterPrint, title);
    } else {
      this.printManager.printThermalReceipt('thermal-receipt-isolated-container');
    }
  }

  manualBrowserPrint(): void {
    this.printReceipt();
  }

  formatOrderType(type?: string | null): string {
    if (!type) return '';
    const map: Record<string, string> = {
      DineIn: 'صالة',
      Takeaway: 'تيك أواي',
      Delivery: 'توصيل'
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
        const labelMap: Record<string, string> = {
          size: 'المقاس',
          color: 'اللون',
          variantSku: 'كود SKU',
          serialNumber: 'السيريال',
          imei: 'IMEI',
          warrantyMonths: 'فترة الضمان (شهراً)',
          warrantyExpiry: 'انتهاء الضمان',
          dispenseUnit: 'الوحدة المصروفة',
          activeIngredient: 'المادة الفعالة',
          batchNumber: 'التشغيلة',
          expiryDate: 'تاريخ الصلاحية',
          weightKg: 'الوزن (كجم)',
          tareGrams: 'العبوة (جم)',
          pricePerKg: 'سعر الكيلو',
          kitchenNotes: 'ملاحظات المطبخ',
          prepNote: 'ملاحظة التحضير',
          addOns: 'الإضافات',
          flavor: 'النكهة',
          spiceLevel: 'مستوى الحرارة',
          serviceType: 'نوع الخدمة'
        };
        return Object.entries(parsed)
          .filter(([k, v]) => {
            if (SimpleReceiptModalComponent.HIDDEN_ATTR_KEYS.has(k)) return false;
            if (v === null || v === undefined || v === '' || v === false) return false;
            if (Array.isArray(v) && v.length === 0) return false;
            return true;
          })
          .map(([k, v]) => `${labelMap[k] || k}: ${Array.isArray(v) ? v.join(', ') : v}`)
          .join(' | ');
      }
      return String(parsed);
    } catch {
      return json;
    }
  }
}
