import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ReturnsService } from '../../core/services/returns.service';
import { ToastService } from '../../core/services/toast.service';
import { TenantStateService } from '../../core/services/tenant-state.service';
import { PrintManagerService } from '../../core/services/print-manager.service';
import { IndustryContextService } from '../../core/services/industry-context.service';
import { IndustrySpecializationService, ProductVariantDto } from '../../core/services/industry-specialization.service';
import { ReturnableInvoiceItemDto, ProcessSaleReturnRequest, SaleReturnResultDto, ReturnReceiptDto } from '../../core/models/returns.models';
import { ProductSearchComponent } from '../../shared/components/product-search/product-search.component';
import { CopyInvoiceButtonComponent } from '../../shared/components/copy-invoice-button/copy-invoice-button.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Returns Workflow & Refund Management Component
 * FINZONE POS System
 * Route: /returns
 * Features: Atomic stock restoral, historical sales price snapshots,
 * partial invoice remaining balance reductions, and thermal receipt printing.
 */
@Component({
  selector: 'app-returns-workflow',
  standalone: true,
  imports: [CommonModule, DecimalPipe, FormsModule, ProductSearchComponent, CopyInvoiceButtonComponent, StoreCurrencyPipe],
  template: `
    <div class="space-y-6 select-none" dir="rtl">
      <!-- Screen Header -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl">
        <div class="space-y-1">
          <div class="flex items-center gap-3">
            
            <h1 class="text-xl md:text-2xl font-black text-[#F4EFF8] tracking-tight">
              مرتجعات المبيعات واسترداد المبالغ
            </h1>
            <span class="px-2.5 py-0.5 rounded-full bg-[#14532D]/70 text-[#86EFAC] border border-[#22C55E]/40 text-xs font-mono font-bold flex items-center gap-1">
              <svg class="w-3.5 h-3.5 text-[#86EFAC]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
              <span>النظام متصل وجاهز</span>
            </span>
          </div>
          <p class="text-xs md:text-sm text-[#B9AFC2]">
            مسار عمل استرجاع المنتجات المباعة واستعادة المخزون المتوفر ورد المدفوعات للعملاء
          </p>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            (click)="navigateTo('/sales')"
            class="min-h-[40px] px-4 py-2 rounded-xl bg-[#30213D] border border-[#453157] hover:border-[#F2BE45] text-xs sm:text-sm font-semibold text-[#F4EFF8] transition-all flex items-center gap-2 self-start md:self-auto cursor-pointer"
          >
            
            <span>سجل فواتير المبيعات</span>
          </button>
        </div>
      </div>

      <!-- SUCCESS MODAL / RECEIPT PREVIEW (When Return Processed Successfully) -->
      @if (returnsService.lastReturnResult(); as result) {
        <div class="p-6 rounded-2xl bg-[#14532D]/20 border-2 border-[#22C55E]/60 shadow-2xl space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#22C55E]/30">
            <div class="flex items-center gap-2 text-sm font-bold text-[#86EFAC]">
              
              <span>تم تسجيل عملية الإرجاع بنجاح واستعادة المخزون المتوفر</span>
            </div>
            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="printReceipt()"
                class="px-4 py-2 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] text-[#100B18] text-xs font-bold transition-all flex items-center gap-1.5 shadow-md"
              >
                
                <span>طباعة إيصال المرتجع</span>
              </button>
              <button
                type="button"
                (click)="resetWorkflow()"
                class="px-4 py-2 rounded-xl bg-[#30213D] border border-[#453157] hover:border-[#F2BE45] text-[#F4EFF8] text-xs font-bold transition-all flex items-center gap-1.5"
              >
                
                <span>عملية إرجاع جديدة</span>
              </button>
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div class="p-3 rounded-xl bg-[#1C1426]/60 border border-[#22C55E]/30 space-y-1">
              <span class="text-[#B9AFC2]">رقم المرتجع:</span>
              <p class="font-mono font-bold text-[#F4EFF8] text-sm">{{ result.returnNumber }}</p>
            </div>
            <div class="p-3 rounded-xl bg-[#1C1426]/60 border border-[#22C55E]/30 space-y-1">
              <span class="text-[#B9AFC2]">الفاتورة الأصلية:</span>
              <div class="inline-flex items-center gap-1.5">
                <p class="font-mono font-bold text-[#F4EFF8] text-sm">{{ result.salesInvoiceNumber }}</p>
                <app-copy-invoice-button [invoiceNumber]="result.salesInvoiceNumber" />
              </div>
            </div>
            <div class="p-3 rounded-xl bg-[#1C1426]/60 border border-[#22C55E]/30 space-y-1">
              <span class="text-[#B9AFC2]">إجمالي قيمة الإرجاع:</span>
              <p class="font-mono font-bold text-[#F2BE45] text-sm">{{ result.totalRefundAmount | number:'1.2-2' }} {{ '' | storeCurrency }}</p>
            </div>
            <div class="p-3 rounded-xl bg-[#1C1426]/60 border border-[#22C55E]/30 space-y-1">
              <span class="text-[#B9AFC2]">المسترد نقداً / إلكترونياً:</span>
              <p class="font-mono font-bold text-[#86EFAC] text-sm">{{ result.cashRefundAmount | number:'1.2-2' }} {{ '' | storeCurrency }}</p>
            </div>
          </div>

          @if (result.balanceReductionAmount > 0) {
            <div class="p-3 rounded-xl bg-[#1E1B4B]/70 border border-[#F2BE45]/40 text-xs text-[#E0E7FF] flex items-center gap-2">
              <span>ℹ️</span>
              <span>تم خصم <strong>{{ result.balanceReductionAmount | number:'1.2-2' }} {{ '' | storeCurrency }}</strong> من المبلغ المتبقي الآجل على الفاتورة الأصلية.</span>
            </div>
          }
        </div>
      }

      <!-- STEP 1: Lookup Original Sales Invoice -->
      <div class="p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl space-y-4">
        <div class="flex items-center gap-2 pb-2 border-b border-[#453157]">
          <span class="w-6 h-6 rounded-full bg-[#F2BE45] text-[#100B18] font-black text-xs flex items-center justify-center">1</span>
          <h2 class="text-sm font-bold text-[#F4EFF8]">البحث عن فاتورة المبيعات الأصلية</h2>
        </div>

        <div class="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <div class="flex-1">
            <input
              type="text"
              [(ngModel)]="searchInvoiceQuery"
              (keyup.enter)="lookupInvoice()"
              placeholder="أدخل رقم الفاتورة الموحد (مثال: INV-20261105-0001) أو المعرّف الرقمي (مثال: 1, 2)..."
              class="w-full px-4 py-2.5 rounded-xl bg-[#30213D] border border-[#453157] text-xs text-[#F4EFF8] placeholder-[#A69AA8] focus:border-[#F2BE45] focus:outline-none transition-colors font-mono"
            />
          </div>
          <button
            type="button"
            (click)="lookupInvoice()"
            [disabled]="!searchInvoiceQuery || returnsService.isLoading()"
            class="min-h-[40px] px-5 py-2 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] text-[#100B18] text-xs sm:text-sm font-bold transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-md cursor-pointer"
          >
            @if (returnsService.isLoading()) {
              <span class="w-4 h-4 border-2 border-[#100B18] border-t-transparent rounded-full animate-spin"></span>
              <span>جاري الفحص...</span>
            } @else {
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
              <span>فحص الفاتورة الأصلية</span>
            }
          </button>
        </div>

        <!-- Invoice Details Snapshot if Found -->
        @if (returnsService.selectedInvoice(); as inv) {
          <div class="p-4 rounded-xl bg-[#30213D] border border-[#453157] flex flex-wrap items-center justify-between gap-4 text-xs">
            <div class="space-y-0.5">
              <span class="text-[#B9AFC2]">رقم الفاتورة:</span>
              <div class="inline-flex items-center gap-1.5 mr-1.5">
                <strong class="font-mono text-[#F4EFF8]">{{ inv.invoiceNumber }}</strong>
                <app-copy-invoice-button [invoiceNumber]="inv.invoiceNumber" />
              </div>
            </div>
            <div class="space-y-0.5">
              <span class="text-[#B9AFC2]">العميل:</span>
              <span class="text-[#F4EFF8] mr-1.5 font-bold">{{ inv.customerName || 'عميل نقدي' }}</span>
            </div>
            <div class="space-y-0.5">
              <span class="text-[#B9AFC2]">إجمالي الفاتورة:</span>
              <strong class="text-[#F2BE45] font-mono mr-1.5">{{ inv.totalAmount | number:'1.2-2' }} {{ '' | storeCurrency }}</strong>
            </div>
            <div class="space-y-0.5">
              <span class="text-[#B9AFC2]">المسدد:</span>
              <span class="font-mono text-[#86EFAC] mr-1.5">{{ inv.paidAmount | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
            </div>
            <div class="space-y-0.5">
              <span class="text-[#B9AFC2]">المتبقي الآجل:</span>
              <span class="font-mono text-[#F87171] mr-1.5">{{ inv.remainingAmount | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
            </div>
            <div class="space-y-0.5">
              <span class="text-[#B9AFC2]">حالة السداد:</span>
              <span
                class="px-2 py-0.5 rounded-full text-[10px] font-bold mr-1.5"
                [ngClass]="{
                  'bg-[#14532D] text-[#86EFAC]': inv.paymentStatus === 'Paid',
                  'bg-[#78350F] text-[#FCD34D]': inv.paymentStatus === 'PartiallyPaid',
                  'bg-[#7F1D1D] text-[#FCA5A5]': inv.paymentStatus === 'Unpaid'
                }"
              >
                {{ inv.paymentStatus === 'Paid' ? 'مسددة بالكامل' : (inv.paymentStatus === 'PartiallyPaid' ? 'مسددة جزئياً' : 'غير مسددة') }}
              </span>
            </div>
          </div>

          @if (inv.isReturnWindowExpired && industryContext.industryCode() === 'RETAIL_FASHION') {
            <div class="p-3 rounded-xl bg-amber-950/70 border border-amber-500/60 text-xs text-amber-200 flex items-center justify-between gap-2">
              <span>⚠️ تنبيه سياسة الأزياء (14 يوماً): مضى على إصدار هذه الفاتورة {{ inv.daysSinceSale }} يوماً.</span>
            </div>
          }
        }
      </div>

      <!-- STEP 2: Select Returnable Line Items -->
      @if (returnsService.selectedInvoice(); as inv) {
        @if (inv.items.length > 0) {
          <div class="p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl space-y-4">
            <div class="flex items-center justify-between pb-2 border-b border-[#453157]">
              <div class="flex items-center gap-2">
                <span class="w-6 h-6 rounded-full bg-[#F2BE45] text-[#100B18] font-black text-xs flex items-center justify-center">2</span>
                <h2 class="text-sm font-bold text-[#F4EFF8]">تحديد الأصناف والكميات المراد إرجاعها</h2>
              </div>
              <span class="text-xs text-[#B9AFC2]">
                اختر المنتجات المراد إرجاعها وحدد الكمية (بحد أقصى الكمية المؤهلة)
              </span>
            </div>

            <!-- Rapid Barcode / Product Search for Returns Identification -->
            <div class="p-3 rounded-xl bg-[#30213D]/60 border border-[#453157]">
              <app-product-search
                placeholder="امسح باركود الصنف أو اكتب اسمه لتحديد الصنف المرتجع فوراً..."
                [autoClearOnSelect]="true"
                (productSelect)="onReturnProductScanned($event)"
              />
            </div>

            <div class="overflow-x-auto rounded-xl border border-[#453157] touch-scroll hide-scrollbar">
              <table class="w-full text-xs text-right select-text min-w-[650px]">
                <thead class="bg-[#30213D] text-[#D99B32] font-bold border-b border-[#453157]">
                  <tr>
                    <th class="p-3 text-center">اختيار</th>
                    <th class="p-3">اسم المنتج</th>
                    <th class="p-3 text-center">الكمية المباعة</th>
                    <th class="p-3 text-center">أُرجع سابقاً</th>
                    <th class="p-3 text-center">المؤهل للإرجاع</th>
                    <th class="p-3 text-center">كمية الإرجاع</th>
                    <th class="p-3 text-left">سعر الوحدة</th>
                    <th class="p-3 text-left">إجمالي المسترد</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#453157] text-[#E5DEEC]">
                  @for (item of inv.items; track item.salesInvoiceItemId) {
                    <tr class="hover:bg-[#30213D]/40 transition-colors" [class.bg-purple-950]="item.selected">
                      <!-- Checkbox -->
                      <td class="p-3 text-center">
                        <input
                          type="checkbox"
                          [(ngModel)]="item.selected"
                          [disabled]="item.eligibleQuantity <= 0"
                          (ngModelChange)="onItemToggle(item)"
                          class="w-4 h-4 rounded text-[#F2BE45] focus:ring-[#F2BE45] bg-[#30213D] border-[#453157] disabled:opacity-30 cursor-pointer"
                        />
                      </td>

                      <!-- Product Name + Industry Metadata -->
                      <td class="p-3 font-bold text-[#F4EFF8]">
                        <div>{{ item.productName }}</div>
                        @if (item.variantLabel) {
                          <span class="inline-block mt-1 px-2 py-0.5 rounded bg-[#30213D] border border-[#453157] text-[10px] text-[#E9FF78]">
                            {{ item.variantLabel }}
                          </span>
                        }
                        @if (item.isMenuDish) {
                          <span class="inline-block mt-1 px-2 py-0.5 rounded bg-amber-950/70 border border-amber-600/50 text-[10px] text-amber-300">
                            وجبة مطبخ — هالك (لا يُعاد للمخزون القابل للبيع)
                          </span>
                        }
                        @if (item.isColdChain) {
                          <span class="inline-block mt-1 px-2 py-0.5 rounded bg-red-950/70 border border-red-500/50 text-[10px] text-red-300">
                            ❄️ سلسلة تبريد / حقن — يتطلب موافقة مدير
                          </span>
                        }
                        @if (item.requiresSerial || item.serialNumber) {
                          <div class="mt-2 flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              [(ngModel)]="item.inputSerialNumber"
                              [disabled]="!item.selected"
                              placeholder="امسح السيريال للتحقق..."
                              class="px-2 py-1 rounded bg-[#1C1426] border border-[#453157] text-[11px] font-mono text-[#F4EFF8] w-44"
                            />
                            <select
                              [(ngModel)]="item.disposition"
                              [disabled]="!item.selected"
                              class="px-2 py-1 rounded bg-[#1C1426] border border-[#453157] text-[11px] text-[#E5DEEC]"
                            >
                              <option value="Restock">سليم — يعود للمخزن</option>
                              <option value="Defective">معيب — للصيانة</option>
                            </select>
                          </div>
                        }
                        @if (item.eligibleQuantity <= 0) {
                          <span class="mr-2 px-1.5 py-0.5 rounded bg-[#7F1D1D] text-[#FCA5A5] text-[10px] font-normal">
                            تم استرجاع كامل الكمية
                          </span>
                        }
                      </td>

                      <!-- Quantity Sold -->
                      <td class="p-3 text-center font-mono font-bold text-[#B9AFC2]">
                        {{ item.quantitySold }}
                      </td>

                      <!-- Previously Returned -->
                      <td class="p-3 text-center font-mono text-[#F87171]">
                        {{ item.previouslyReturnedQuantity }}
                      </td>

                      <!-- Eligible Quantity -->
                      <td class="p-3 text-center font-mono font-bold text-[#86EFAC]">
                        {{ item.eligibleQuantity }}
                      </td>

                      <!-- Return Quantity Steppers -->
                      <td class="p-3 text-center">
                        <div class="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            [disabled]="!item.selected || (item.returnQuantity || 0) <= 1"
                            (click)="decreaseQty(item)"
                            class="w-6 h-6 rounded bg-[#453157] text-[#F4EFF8] font-bold disabled:opacity-30 hover:bg-[#F2BE45] hover:text-[#100B18] transition-colors"
                          >
                            -
                          </button>
                          <span class="w-8 text-center font-mono font-bold" [class.text-amber-400]="item.selected">
                            {{ item.selected ? (item.returnQuantity || 1) : 0 }}
                          </span>
                          <button
                            type="button"
                            [disabled]="!item.selected || (item.returnQuantity || 0) >= item.eligibleQuantity"
                            (click)="increaseQty(item)"
                            class="w-6 h-6 rounded bg-[#453157] text-[#F4EFF8] font-bold disabled:opacity-30 hover:bg-[#F2BE45] hover:text-[#100B18] transition-colors"
                          >
                            +
                          </button>
                        </div>
                      </td>

                      <!-- Unit Price -->
                      <td class="p-3 text-left font-mono">
                        {{ item.sellingPricePerUnit | number:'1.2-2' }} {{ '' | storeCurrency }}
                      </td>

                      <!-- Line Refund Total -->
                      <td class="p-3 text-left font-mono font-bold text-[#F2BE45]">
                        {{ (item.selected ? (item.returnQuantity || 1) * item.sellingPricePerUnit : 0) | number:'1.2-2' }} {{ '' | storeCurrency }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>

          <!-- STEP 3: Refund Method, Reason & Submission -->
          <div class="p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl space-y-5">
            <div class="flex items-center gap-2 pb-2 border-b border-[#453157]">
              <span class="w-6 h-6 rounded-full bg-[#F2BE45] text-[#100B18] font-black text-xs flex items-center justify-center">3</span>
              <h2 class="text-sm font-bold text-[#F4EFF8]">طريقة استرداد المبلغ وسبب الإرجاع</h2>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
              <!-- Refund Method Radio Toggle -->
              <div class="space-y-3">
                <label class="block text-xs font-bold text-[#E5DEEC]">طريقة رد السيولة للعميل:</label>
                <div class="space-y-2">
                  <label class="flex items-center gap-2.5 p-3 rounded-xl bg-[#30213D] border border-[#453157] cursor-pointer hover:border-[#F2BE45]/60 transition-colors">
                    <input
                      type="radio"
                      name="refundMethod"
                      value="Cash"
                      [(ngModel)]="refundMethod"
                      class="text-[#F2BE45] focus:ring-[#F2BE45]"
                    />
                    <div class="text-xs">
                      <span class="font-bold text-[#F4EFF8]">نقداً من الخزينة (Cash)</span>
                      <p class="text-[10px] text-[#A69AA8]">رد السيولة فورياً من درج الكاشير</p>
                    </div>
                  </label>

                  <label class="flex items-center gap-2.5 p-3 rounded-xl bg-[#30213D] border border-[#453157] cursor-pointer hover:border-[#F2BE45]/60 transition-colors">
                    <input
                      type="radio"
                      name="refundMethod"
                      value="ElectronicWallet"
                      [(ngModel)]="refundMethod"
                      class="text-[#F2BE45] focus:ring-[#F2BE45]"
                    />
                    <div class="text-xs">
                      <span class="font-bold text-[#F4EFF8]">تحويل إلكتروني (InstaPay / Electronic Wallet)</span>
                      <p class="text-[10px] text-[#A69AA8]">تحويل لمحفظة العميل الإلكترونية أو إنستاباي</p>
                    </div>
                  </label>
                </div>

                <!-- Predefined Reasons Selector -->
                <div class="space-y-1.5 pt-2">
                  <label class="block text-xs font-bold text-[#E5DEEC]">سبب الإرجاع:</label>
                  <select
                    [(ngModel)]="presetReason"
                    (ngModelChange)="onPresetReasonChange($event)"
                    class="w-full px-3 py-2 rounded-xl bg-[#30213D] border border-[#453157] text-xs text-[#F4EFF8] focus:border-[#F2BE45] focus:outline-none"
                  >
                    <option value="منتج معيب أو به تلف مصنعي">منتج معيب أو به تلف مصنعي (Damaged/Defective)</option>
                    <option value="طلب العميل / رغبة في استبدال الصنف">طلب العميل / رغبة في استبدال الصنف</option>
                    <option value="خطأ في تسجيل الصنف أثناء البيع">خطأ في تسجيل الصنف أثناء البيع</option>
                    <option value="أخرى">سبب آخر (كتابة يدوية)</option>
                  </select>
                </div>
              </div>

              <!-- Reason Notes & Financial Breakdown Card -->
              <div class="space-y-3 flex flex-col justify-between">
                <div>
                  <label class="block text-xs font-bold text-[#E5DEEC] mb-1">تفاصيل وملاحظات الإرجاع (اختياري):</label>
                  <textarea
                    [(ngModel)]="returnReason"
                    rows="3"
                    placeholder="اكتب ملاحظات إضافية حول سبب الإرجاع..."
                    class="w-full px-3 py-2 rounded-xl bg-[#30213D] border border-[#453157] text-xs text-[#F4EFF8] placeholder-[#A69AA8] focus:border-[#F2BE45] focus:outline-none transition-colors resize-none"
                  ></textarea>
                </div>

                <!-- Financial Breakdown Card -->
                <div class="p-4 rounded-xl bg-[#30213D] border border-[#453157] space-y-2">
                  <div class="flex items-center justify-between text-xs text-[#B9AFC2]">
                    <span>إجمالي قيمة الأصناف المرتجعة:</span>
                    <strong class="font-mono text-[#F4EFF8] text-sm">{{ totalReturnValue() | number:'1.2-2' }} {{ '' | storeCurrency }}</strong>
                  </div>

                  @if (balanceReduction() > 0) {
                    <div class="flex items-center justify-between text-xs text-[#FCD34D] pt-1 border-t border-[#453157]">
                      <span>خصم من المتبقي الآجل على الفاتورة:</span>
                      <strong class="font-mono text-sm">-{{ balanceReduction() | number:'1.2-2' }} {{ '' | storeCurrency }}</strong>
                    </div>
                  }

                  <div class="flex items-center justify-between text-xs pt-2 border-t border-[#453157]">
                    <span class="font-bold text-[#F4EFF8]">المبلغ المسترد فعلياً للعميل:</span>
                    <div>
                      <span class="text-2xl font-black text-[#F2BE45] font-mono">{{ cashRefundAmount() | number:'1.2-2' }}</span>
                      <span class="text-xs text-[#D99B32] font-bold mr-1">{{ '' | storeCurrency }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Submit Action -->
            <div class="pt-4 border-t border-[#453157] flex flex-col sm:flex-row items-center justify-between gap-3">
              <div class="text-[11px] text-[#B9AFC2] space-y-1">
                <div>
                  <span>الأصناف المحددة: <strong class="text-[#F2BE45]">{{ selectedCount() }}</strong> صنف</span>
                  <span class="mx-2">•</span>
                  <span>يُحدَّث المخزون آلياً حسب سياسة النشاط (إعادة للمخزون أو هالك/معيب).</span>
                </div>
                @if (hasColdChainSelected()) {
                  <label class="inline-flex items-center gap-2 text-red-300 font-bold cursor-pointer">
                    <input type="checkbox" [(ngModel)]="managerOverride" class="rounded bg-[#30213D] border-red-500 text-red-500" />
                    <span>موافقة مدير الصيدلية الاستثنائية لإرجاع صنف سلسلة تبريد / حقن</span>
                  </label>
                }
              </div>

              <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                @if (industryContext.industryCode() === 'RETAIL_FASHION' && selectedCount() === 1) {
                  <button
                    type="button"
                    (click)="openExchangeModal()"
                    class="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-bold transition-all cursor-pointer"
                  >
                    استبدال مقاس / موديل مباشر
                  </button>
                }
                <button
                  type="button"
                  (click)="openConfirmationModal()"
                  [disabled]="selectedCount() === 0 || returnsService.isLoading()"
                  class="w-full sm:w-auto min-h-[40px] px-6 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs sm:text-sm font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  @if (returnsService.isLoading()) {
                    <span class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>جاري تسجيل المرتجع...</span>
                  } @else {
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                    <span>تأكيد وتسجيل المرتجع</span>
                  }
                </button>
              </div>
            </div>

      @if (showExchangeModal) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div class="w-full max-w-md rounded-2xl bg-[#1C1426] border border-[#F2BE45] p-5 space-y-4 text-right">
            <h3 class="text-base font-bold text-[#F4EFF8]">استبدال مباشر للأزياء (Exchange)</h3>
            <p class="text-xs text-[#B9AFC2]">اختر الموديل والمقاس البديل لإتمام الاستبدال وحساب فرق السعر آلياً.</p>
            <div class="relative z-30">
              <label class="block text-xs text-[#B9AFC2] mb-1">بحث عن الصنف البديل:</label>
              <app-product-search
                placeholder="اكتب اسم الموديل أو امسح الباركود..."
                (productSelect)="onReplacementProductSelected($event)"
              />
            </div>
            @if (replacementProductName) {
              <div class="p-3 rounded-xl bg-[#30213D] border border-[#453157] space-y-2 text-xs">
                <p class="font-bold text-[#111315] dark:text-[#E9FF78]">البديل المختار: {{ replacementProductName }}</p>
                @if (replacementVariants.length > 0) {
                  <label class="block text-[#B9AFC2]">المقاس / اللون البديل:</label>
                  <select [(ngModel)]="replacementVariantId" class="w-full px-3 py-2 rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8]">
                    @for (v of replacementVariants; track v.id) {
                      <option [ngValue]="v.id">{{ v.size }} / {{ v.color }} (متاح: {{ v.availableQuantity }})</option>
                    }
                  </select>
                }
              </div>
            }
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" (click)="showExchangeModal = false" class="px-4 py-2 rounded-xl bg-[#30213D] text-xs font-bold text-[#F4EFF8]">إلغاء</button>
              <button type="button" (click)="executeExchange()" [disabled]="!replacementProductId || returnsService.isLoading()" class="px-4 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-bold disabled:opacity-40">تنفيذ الاستبدال</button>
            </div>
          </div>
        </div>
      }
          </div>
        }
      }

      <!-- CONFIRMATION MODAL -->
      @if (showConfirmModal) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto bg-black/75">
          <div class="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto touch-scroll rounded-2xl bg-[#1C1426] border-2 border-[#F2BE45] shadow-md p-5 sm:p-6 space-y-5 text-right my-auto">
            <div class="flex items-center gap-2.5 pb-3 border-b border-[#453157]">
              <svg class="w-6 h-6 text-[#F2BE45] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
              <h3 class="text-base font-bold text-[#F4EFF8]">تأكيد عملية إرجاع المبيعات</h3>
            </div>

            <p class="text-xs text-[#E5DEEC] leading-relaxed">
              هل أنت متأكد من رغبتك في تسجيل عملية الإرجاع واستعادة الكميات للمخزون المتوفر؟
            </p>

            <div class="p-3.5 rounded-xl bg-[#30213D] border border-[#453157] space-y-1.5 text-xs">
              <div class="flex justify-between">
                <span class="text-[#B9AFC2]">الأصناف المرتجعة:</span>
                <span class="font-bold text-[#F4EFF8]">{{ selectedCount() }} صنف</span>
              </div>
              <div class="flex justify-between">
                <span class="text-[#B9AFC2]">إجمالي قيمة الإرجاع:</span>
                <span class="font-bold text-[#F2BE45]">{{ totalReturnValue() | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
              </div>
              @if (balanceReduction() > 0) {
                <div class="flex justify-between text-[#FCD34D]">
                  <span>تخفيض من الآجل:</span>
                  <span class="font-bold">-{{ balanceReduction() | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
                </div>
              }
              <div class="flex justify-between font-bold text-[#86EFAC] pt-1 border-t border-[#453157]">
                <span>المبلغ المسترد للعميل:</span>
                <span>{{ cashRefundAmount() | number:'1.2-2' }} {{ '' | storeCurrency }} ({{ refundMethod === 'Cash' ? 'نقداً' : 'محفظة إلكترونية' }})</span>
              </div>
            </div>

            <div class="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                (click)="showConfirmModal = false"
                class="min-h-[40px] px-4 py-2 rounded-xl bg-[#30213D] border border-[#453157] text-[#B9AFC2] hover:text-[#F4EFF8] text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                (click)="executeReturn()"
                [disabled]="returnsService.isLoading()"
                class="min-h-[40px] px-6 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm disabled:opacity-50"
              >
                @if (returnsService.isLoading()) {
                  <span class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                  <span>جاري التنفيذ...</span>
                } @else {
                  <span>تأكيد الإرجاع</span>
                }
              </button>
            </div>
          </div>
        </div>
      }

      <!-- PRINTABLE THERMAL RECEIPT (Rendered in Modal on Screen) -->
      @if (showReceiptModal && returnsService.lastReceipt(); as receipt) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto bg-black/75 screen-only">
          <div class="w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto touch-scroll rounded-2xl bg-white text-black p-5 sm:p-6 space-y-4 font-mono shadow-md text-right my-auto">
            <div class="text-center space-y-1 pb-3 border-b border-dashed border-gray-300">
              <h2 class="text-base font-bold text-gray-900">{{ receipt.storeName }}</h2>
              <p class="text-[11px] text-gray-600">{{ receipt.storeSubtitle }}</p>
              <span class="inline-block px-2 py-0.5 mt-1 rounded bg-gray-100 text-[10px] font-bold text-gray-800">
                {{ receipt.receiptTitle }}
              </span>
            </div>

            <div class="text-[11px] space-y-1 text-gray-700">
              <div class="flex justify-between">
                <span>رقم المرتجع:</span>
                <span class="font-bold">{{ receipt.returnNumber }}</span>
              </div>
              <div class="flex justify-between">
                <span>الفاتورة الأصلية:</span>
                <span>{{ receipt.originalInvoiceNumber }}</span>
              </div>
              <div class="flex justify-between">
                <span>التاريخ والوقت:</span>
                <span>{{ receipt.returnDateTimeCairo }}</span>
              </div>
              <div class="flex justify-between">
                <span>الكاشير:</span>
                <span>{{ receipt.cashierName }}</span>
              </div>
              <div class="flex justify-between">
                <span>طريقة الرد:</span>
                <span>{{ receipt.refundPaymentMethod === 'Cash' ? 'نقداً' : 'محفظة إلكترونية' }}</span>
              </div>
              @if (receipt.reason) {
                <div class="flex justify-between text-gray-500">
                  <span>السبب:</span>
                  <span>{{ receipt.reason }}</span>
                </div>
              }
            </div>

            <!-- Receipt Line Items -->
            <div class="border-t border-b border-dashed border-gray-300 py-2 space-y-1.5 text-xs">
              @for (item of receipt.items; track item.productName) {
                <div class="flex justify-between items-center">
                  <div class="text-right">
                    <p class="font-bold text-gray-900">{{ item.productName }}</p>
                    <p class="text-[10px] text-gray-500">{{ item.quantityReturned }} × {{ item.unitRefundPrice | number:'1.2-2' }}</p>
                  </div>
                  <span class="font-bold text-gray-900">{{ item.lineTotalRefund | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
                </div>
              }
            </div>

            <!-- Receipt Totals -->
            <div class="space-y-1 text-xs">
              <div class="flex justify-between font-black text-sm text-gray-900">
                <span>إجمالي المسترد:</span>
                <span>{{ receipt.totalRefundAmount | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
              </div>
              @if (receipt.remainingInvoiceBalance > 0) {
                <div class="flex justify-between text-[11px] text-gray-600">
                  <span>المتبقي على الفاتورة:</span>
                  <span>{{ receipt.remainingInvoiceBalance | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
                </div>
              }
            </div>

            <div class="text-center text-[10px] text-gray-500 pt-2 border-t border-dashed border-gray-300">
              شكراً لتعاملكم معنا
            </div>

            <div class="flex items-center gap-2 pt-2">
              <button
                type="button"
                (click)="triggerBrowserPrint()"
                class="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                <span>طباعة الإيصال الحراري</span>
              </button>
              <button
                type="button"
                (click)="showReceiptModal = false"
                class="min-h-[40px] px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold transition-colors cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      }

      <!-- DEDICATED ISOLATED 80mm RETURNS RECEIPT CONTAINER (PRINT ONLY) -->
      @if (returnsService.lastReceipt(); as receipt) {
        <div id="returns-receipt-isolated-container" class="returns-receipt-isolated-print" dir="rtl">
          <div class="isolated-header">
            <h1 class="store-brand-name">{{ receipt.storeName }}</h1>
            <div class="receipt-badge-title">{{ receipt.receiptTitle }}</div>
          </div>

          <div class="isolated-divider-dashed"></div>

          <div class="isolated-meta-block">
            <div class="meta-row">
              <span class="meta-label">رقم المرتجع:</span>
              <span class="meta-value font-mono">{{ receipt.returnNumber }}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">الفاتورة الأصلية:</span>
              <span class="meta-value font-mono">{{ receipt.originalInvoiceNumber }}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">التاريخ والوقت:</span>
              <span class="meta-value font-mono">{{ receipt.returnDateTimeCairo }}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">الكاشير:</span>
              <span class="meta-value">{{ receipt.cashierName }}</span>
            </div>
            <div class="meta-row">
              <span class="meta-label">طريقة الرد:</span>
              <span class="meta-value">{{ receipt.refundPaymentMethod === 'Cash' ? 'نقداً' : 'محفظة إلكترونية' }}</span>
            </div>
            @if (receipt.reason) {
              <div class="meta-row">
                <span class="meta-label">السبب:</span>
                <span class="meta-value">{{ receipt.reason }}</span>
              </div>
            }
          </div>

          <div class="isolated-divider-dashed"></div>

          <table class="isolated-items-table">
            <thead>
              <tr>
                <th class="th-name">الصنف</th>
                <th class="th-qty">الكمية</th>
                <th class="th-price">السعر</th>
                <th class="th-total">المسترد</th>
              </tr>
            </thead>
            <tbody>
              @for (item of receipt.items; track item.productName) {
                <tr class="item-row">
                  <td class="td-name">{{ item.productName }}</td>
                  <td class="td-qty font-mono">{{ item.quantityReturned }}</td>
                  <td class="td-price font-mono">{{ item.unitRefundPrice | number:'1.2-2' }}</td>
                  <td class="td-total font-mono">{{ item.lineTotalRefund | number:'1.2-2' }}</td>
                </tr>
              }
            </tbody>
          </table>

          <div class="isolated-divider-solid"></div>

          <div class="isolated-totals-block">
            <div class="total-line grand-total">
              <span>إجمالي المسترد:</span>
              <span class="font-mono font-black">{{ receipt.totalRefundAmount | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
            </div>
            @if (receipt.remainingInvoiceBalance > 0) {
              <div class="total-line remaining-total">
                <span>المتبقي على الفاتورة:</span>
                <span class="font-mono">{{ receipt.remainingInvoiceBalance | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
              </div>
            }
          </div>

          <div class="isolated-divider-dashed"></div>

          <div class="isolated-footer">
            <p>شكراً لاختياركم • نسعد بخدمتكم دائماً</p>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    #returns-receipt-isolated-container {
      display: none;
      writing-mode: horizontal-tb;
      transform: none;
    }

    @media print {
      body.printing-returns-receipt #returns-receipt-isolated-container {
        display: block !important;
        position: static !important;
        width: 80mm !important;
        max-width: 80mm !important;
        min-width: 80mm !important;
        box-sizing: border-box !important;
        padding: 3mm 4mm !important;
        margin: 0 !important;
        font-family: 'IBM Plex Sans Arabic', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
        color: #000000 !important;
        background: #ffffff !important;
        line-height: 1.35 !important;
        direction: rtl !important;
        text-align: right !important;
        writing-mode: horizontal-tb !important;
        transform: none !important;
        break-inside: avoid !important;
        page-break-inside: avoid !important;
        page-break-after: avoid !important;
        break-after: avoid !important;
      }

      .isolated-header {
        text-align: center;
        padding-bottom: 3px;
      }

      .store-brand-name {
        margin: 0 0 2px 0;
        font-size: 14px;
        font-weight: 900;
        line-height: 1.25;
        color: #000000;
      }

      .receipt-badge-title {
        font-size: 9.5px;
        font-weight: 700;
        color: #000000;
      }

      .isolated-divider-dashed {
        border-top: 1px dashed #000000;
        margin: 4px 0;
        height: 0;
      }

      .isolated-divider-solid {
        border-top: 1.5px solid #000000;
        margin: 4px 0;
        height: 0;
      }

      .isolated-meta-block {
        font-size: 9px;
        line-height: 1.4;
      }

      .meta-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }

      .meta-label {
        font-weight: 600;
      }

      .meta-value {
        font-weight: 700;
      }

      .isolated-items-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 9px;
        margin: 2px 0;
      }

      .isolated-items-table thead tr {
        border-bottom: 1px solid #000000;
      }

      .th-name {
        text-align: right;
        padding: 2px 0;
        font-weight: 800;
      }

      .th-qty {
        text-align: center;
        padding: 2px 0;
        width: 32px;
        font-weight: 800;
      }

      .th-price {
        text-align: left;
        padding: 2px 0;
        width: 44px;
        font-weight: 800;
      }

      .th-total {
        text-align: left;
        padding: 2px 0;
        width: 50px;
        font-weight: 800;
      }

      .item-row {
        break-inside: avoid;
        page-break-inside: avoid;
      }

      .td-name {
        padding: 2px 0;
        font-weight: 700;
      }

      .td-qty {
        text-align: center;
        padding: 2px 0;
        font-weight: 700;
      }

      .td-price {
        text-align: left;
        padding: 2px 0;
        font-weight: 700;
      }

      .td-total {
        text-align: left;
        padding: 2px 0;
        font-weight: 700;
      }

      .isolated-totals-block {
        font-size: 9.5px;
        line-height: 1.45;
        padding-top: 2px;
      }

      .total-line {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }

      .grand-total {
        font-size: 12px;
        font-weight: 900;
        margin-bottom: 2px;
      }

      .remaining-total {
        font-weight: 700;
      }

      .isolated-footer {
        text-align: center;
        font-size: 8.5px;
        font-weight: 700;
        padding-top: 3px;
        margin-top: 4px;
      }
    }
  `]
})
export class ReturnsWorkflowComponent {
  readonly returnsService = inject(ReturnsService);
  readonly industryContext = inject(IndustryContextService);
  private readonly industrySpec = inject(IndustrySpecializationService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly printManager = inject(PrintManagerService);
  private readonly tenantState = inject(TenantStateService, { optional: true });

  searchInvoiceQuery: string = '';
  refundMethod: 'Cash' | 'ElectronicWallet' = 'Cash';
  presetReason: string = 'منتج معيب أو به تلف مصنعي';
  returnReason: string = '';
  managerOverride: boolean = false;
  showConfirmModal: boolean = false;
  showReceiptModal: boolean = false;
  showExchangeModal: boolean = false;
  replacementProductId: number | null = null;
  replacementProductName: string = '';
  replacementVariantId: number | null = null;
  replacementVariants: ProductVariantDto[] = [];

  readonly hasColdChainSelected = computed<boolean>(() => {
    const inv = this.returnsService.selectedInvoice();
    return !!inv?.items?.some((i) => i.selected && i.isColdChain);
  });

  readonly selectedCount = computed<number>(() => {
    const inv = this.returnsService.selectedInvoice();
    if (!inv || !inv.items) return 0;
    return inv.items.filter((i) => i.selected && (i.returnQuantity || 0) > 0).length;
  });

  readonly totalReturnValue = computed<number>(() => {
    const inv = this.returnsService.selectedInvoice();
    if (!inv || !inv.items) return 0;
    return inv.items
      .filter((i) => i.selected)
      .reduce((sum, item) => sum + (item.returnQuantity || 1) * item.sellingPricePerUnit, 0);
  });

  readonly balanceReduction = computed<number>(() => {
    const inv = this.returnsService.selectedInvoice();
    if (!inv || inv.remainingAmount <= 0) return 0;
    return Math.min(inv.remainingAmount, this.totalReturnValue());
  });

  readonly cashRefundAmount = computed<number>(() => {
    return Math.max(0, this.totalReturnValue() - this.balanceReduction());
  });

  lookupInvoice(): void {
    if (!this.searchInvoiceQuery.trim()) {
      return;
    }

    this.returnsService.lookupOriginalInvoice(this.searchInvoiceQuery.trim()).subscribe({
      next: (invoice) => {
        this.toast.showSuccess(`تم جلب الفاتورة رقم ${invoice.invoiceNumber}`);
      },
      error: (err) => {
        const msg = err?.error?.detail || 'تعذر العثور على الفاتورة المطلوبة أو أنها غير مكتملة.';
        this.toast.showError(msg);
      }
    });
  }

  onItemToggle(item: ReturnableInvoiceItemDto): void {
    if (item.selected && (!item.returnQuantity || item.returnQuantity < 1)) {
      item.returnQuantity = Math.min(1, item.eligibleQuantity);
    }
    const inv = this.returnsService.selectedInvoice();
    if (inv && typeof (this.returnsService.selectedInvoice as any).set === 'function') {
      (this.returnsService.selectedInvoice as any).set({ ...inv });
    }
  }

  increaseQty(item: ReturnableInvoiceItemDto): void {
    if ((item.returnQuantity || 0) < item.eligibleQuantity) {
      item.returnQuantity = (item.returnQuantity || 0) + 1;
      const inv = this.returnsService.selectedInvoice();
      if (inv && typeof (this.returnsService.selectedInvoice as any).set === 'function') {
        (this.returnsService.selectedInvoice as any).set({ ...inv });
      }
    }
  }

  decreaseQty(item: ReturnableInvoiceItemDto): void {
    if ((item.returnQuantity || 0) > 1) {
      item.returnQuantity = (item.returnQuantity || 0) - 1;
      const inv = this.returnsService.selectedInvoice();
      if (inv && typeof (this.returnsService.selectedInvoice as any).set === 'function') {
        (this.returnsService.selectedInvoice as any).set({ ...inv });
      }
    }
  }

  onPresetReasonChange(val: string): void {
    if (val !== 'أخرى') {
      this.returnReason = val;
    } else {
      this.returnReason = '';
    }
  }

  onReturnProductScanned(product: any): void {
    const inv = this.returnsService.selectedInvoice();
    if (!inv || !inv.items) return;

    const target = inv.items.find((i) => i.productId === product.id);
    if (target) {
      if (target.eligibleQuantity <= 0) {
        this.toast.showWarning(`المنتج ${target.productName} تم إرجاع كامل كميته مسبقاً.`);
        return;
      }
      target.selected = true;
      if (!target.returnQuantity || target.returnQuantity < 1) {
        target.returnQuantity = 1;
      }
      this.toast.showSuccess(`تم تحديد الصنف المرتجع: ${target.productName}`);
    } else {
      this.toast.showWarning(`المنتج ${product.name} غير مدرج في أصناف الفاتورة الأصلية.`);
    }
  }

  openConfirmationModal(): void {
    if (this.selectedCount() === 0) {
      this.toast.showWarning('يرجى اختيار صنف واحد على الأقل للإرجاع.');
      return;
    }
    this.showConfirmModal = true;
  }

  openExchangeModal(): void {
    this.replacementProductId = null;
    this.replacementProductName = '';
    this.replacementVariantId = null;
    this.replacementVariants = [];
    this.showExchangeModal = true;
  }

  onReplacementProductSelected(evt: any): void {
    const product = evt?.product || evt;
    if (!product?.id) return;
    this.replacementProductId = product.id;
    this.replacementProductName = product.name;
    this.replacementVariantId = null;
    this.replacementVariants = [];
    this.industrySpec.getProductVariants(product.id).subscribe({
      next: (variants) => {
        this.replacementVariants = variants || [];
        if (this.replacementVariants.length > 0) {
          this.replacementVariantId = this.replacementVariants[0].id;
        }
      }
    });
  }

  executeExchange(): void {
    const inv = this.returnsService.selectedInvoice();
    if (!inv || !this.replacementProductId) return;
    const selectedItem = inv.items.find((i) => i.selected && (i.returnQuantity || 0) > 0);
    if (!selectedItem) return;

    this.returnsService.exchangeFashionItem({
      originalSalesInvoiceId: inv.salesInvoiceId,
      originalSalesInvoiceItemId: selectedItem.salesInvoiceItemId,
      quantity: selectedItem.returnQuantity || 1,
      replacementProductId: this.replacementProductId,
      replacementVariantId: this.replacementVariantId,
      settlementPaymentMethod: this.refundMethod,
      reason: this.returnReason.trim() || 'استبدال مباشر',
      allowExpiredWindowOverride: !!inv.isReturnWindowExpired
    }).subscribe({
      next: (res) => {
        this.showExchangeModal = false;
        const currency = this.tenantState?.currencyLabel() || 'ج.م';
        const diffMsg =
          res.settlementDirection === 'CustomerPays'
            ? `فرق السعر على العميل: ${res.netDifferenceAmount} ${currency}`
            : res.settlementDirection === 'StoreRefunds'
              ? `مسترد للعميل: ${res.netDifferenceAmount} ${currency}`
              : 'متساوي السعر';
        this.toast.showSuccess(`تم الاستبدال المباشر (${res.exchangeInvoiceNumber}) • ${diffMsg}`);
        this.lookupInvoice();
      },
      error: (err) => {
        this.toast.showError(err?.error?.detail || 'فشلت عملية الاستبدال المباشر.');
      }
    });
  }

  executeReturn(): void {
    const inv = this.returnsService.selectedInvoice();
    if (!inv) return;

    const selectedItems = inv.items
      .filter((i) => i.selected && (i.returnQuantity || 0) > 0)
      .map((i) => ({
        salesInvoiceItemId: i.salesInvoiceItemId,
        quantityReturned: i.returnQuantity || 1,
        productVariantId: i.productVariantId ?? null,
        serialNumber: i.inputSerialNumber?.trim() || null,
        disposition: i.disposition || (i.isMenuDish ? 'Waste' : 'Restock')
      }));

    if (selectedItems.length === 0) {
      this.toast.showWarning('يرجى اختيار صنف واحد على الأقل للإرجاع.');
      return;
    }

    const finalReason = this.returnReason.trim() || this.presetReason;

    const request: ProcessSaleReturnRequest = {
      salesInvoiceId: inv.salesInvoiceId,
      refundPaymentMethod: this.refundMethod,
      reason: finalReason,
      items: selectedItems,
      managerOverride: this.managerOverride
    };

    this.returnsService.processReturn(request).subscribe({
      next: (result) => {
        this.showConfirmModal = false;
        this.toast.showSuccess(`تم تسجيل المرتجع رقم ${result.returnNumber} بنجاح.`);

        // Refresh original invoice eligibility counts immediately
        this.returnsService.lookupOriginalInvoice(inv.invoiceNumber).subscribe();

        // Automatically load thermal receipt
        this.returnsService.getReceipt(result.returnId).subscribe({
          next: () => {
            // Receipt ready
          }
        });
      },
      error: (err) => {
        const msg = err?.error?.detail || 'فشلت معالجة عملية الإرجاع.';
        this.toast.showError(msg);
      }
    });
  }

  printReceipt(): void {
    const lastResult = this.returnsService.lastReturnResult();
    if (!lastResult) return;

    if (this.returnsService.lastReceipt()) {
      this.showReceiptModal = true;
    } else {
      this.returnsService.getReceipt(lastResult.returnId).subscribe({
        next: () => {
          this.showReceiptModal = true;
        }
      });
    }
  }

  triggerBrowserPrint(): void {
    this.printManager.printReturnsReceipt('returns-receipt-isolated-container');
  }

  resetWorkflow(): void {
    this.returnsService.clearSelection();
    this.searchInvoiceQuery = '';
    this.returnReason = '';
    this.showReceiptModal = false;
    this.showConfirmModal = false;
  }

  navigateTo(path: string): void {
    this.router.navigateByUrl(path);
  }
}
