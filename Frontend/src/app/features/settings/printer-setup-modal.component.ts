import {
  Component,
  input,
  output,
  signal,
  computed,
  inject,
  effect,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { PrintingConfigurationService } from '../../core/services/printing-configuration.service';
import { PrinterDiscoveryService } from '../../core/services/printer-discovery.service';
import { QzTrayService } from '../../core/services/qz-tray.service';
import { ToastService } from '../../core/services/toast.service';
import { DiscoveredPrinter, PrinterSetupState, MissingPrinterRole } from '../../core/models/printing.models';

/**
 * First-Time Printer Setup & Hardware Reconfiguration Modal
 * Younes Perfumes & Cosmetics POS System
 *
 * Responsibilities:
 * - Guides the cashier through explicit one-time printer role assignment (Receipt vs Barcode).
 * - Discovers installed Windows printers through QZ Tray API.
 * - Prevents automatic silent assignment without cashier confirmation.
 * - Detects missing or renamed printers (Scenario C) and allows re-selection preserving valid printers.
 * - Handles QZ Tray offline (Scenario D) and empty spooler (Scenario E) with dedicated recovery states.
 * - Validates and saves confirmed configuration to workstation localStorage.
 */
@Component({
  selector: 'app-printer-setup-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, ModalComponent],
  template: `
    <app-modal
      [isOpen]="isOpen()"
      [size]="'lg'"
      title="إعداد الطابعات — محطة نقطة البيع"
      (closed)="onClose()"
    >
      <div class="space-y-6 text-xs text-[#F4EFF8]" dir="rtl">
        <!-- Header Info & Explanation -->
        <div class="p-3.5 rounded-xl bg-[#1C1426] border border-[#453157] flex items-center justify-between gap-3 flex-wrap">
          <div class="flex items-center gap-2.5">
            <div class="w-10 h-10 rounded-xl bg-[#30213D] text-[#F2BE45] flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
            </div>
            <div>
              <h3 class="text-sm font-bold text-[#F4EFF8]">تهيئة طابعات نقطة البيع</h3>
              <p class="text-[11px] text-[#B9AFC2]">
                يتم هذا الإعداد لمرة واحدة فقط على هذا الجهاز لتحديد طابعة الفواتير وطابعة الباركود.
              </p>
            </div>
          </div>

          <!-- QZ Tray Status Badge -->
          <div class="flex items-center gap-2">
            @if (qzStatus() === 'connected') {
              <span class="px-2.5 py-1 rounded-full bg-[#14532D] text-[#4ADE80] text-[11px] font-bold border border-[#22C55E]/40 flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse"></span>
                <span>خدمة الطباعة متصلة</span>
              </span>
            } @else if (qzStatus() === 'connecting') {
              <span class="px-2.5 py-1 rounded-full bg-[#78350F] text-[#FCD34D] text-[11px] font-bold border border-[#F59E0B]/40 flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-[#FCD34D] animate-ping"></span>
                <span>جاري الاتصال...</span>
              </span>
            } @else {
              <span class="px-2.5 py-1 rounded-full bg-[#7F1D1D]/40 text-[#FCA5A5] text-[11px] font-bold border border-[#EF4444]/40 flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-[#EF4444]"></span>
                <span>خدمة الطباعة غير متصلة</span>
              </span>
            }

            <button
              type="button"
              (click)="onRefreshPrinters()"
              [disabled]="isRefreshing()"
              title="تحديث قائمة الطابعات المكتشفة"
              class="min-w-[32px] min-h-[32px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#F2BE45] border border-[#453157] transition-all cursor-pointer disabled:opacity-50"
            >
              <svg class="w-4 h-4" [class.animate-spin]="isRefreshing()" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
            </button>
          </div>
        </div>

        <!-- Scenario D: QZ Tray Offline Alert -->
        @if (setupState() === 'DISCOVERY_ERROR') {
          <div class="p-4 rounded-xl bg-[#7F1D1D]/30 border border-[#EF4444] text-[#FCA5A5] space-y-3">
            <div class="flex items-center gap-2 text-sm font-bold text-red-200">
              <svg class="w-4 h-4 text-[#EF4444] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
              <span>برنامج QZ Tray غير متصل</span>
            </div>
            <p class="text-xs text-[#FCA5A5] leading-relaxed">
              {{ qzStatusMessage() }}
            </p>
            <div class="pt-1">
              <button
                type="button"
                id="btn-retry-qz-connection"
                (click)="onRetryConnection()"
                [disabled]="isRetrying()"
                class="min-h-[40px] px-4 py-2 rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-white text-xs sm:text-sm font-bold transition-all shadow inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                @if (isRetrying()) {
                  <span class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                  <span>جاري إعادة المحاولة...</span>
                } @else {
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                  <span>إعادة الاتصال والمحاولة</span>
                }
              </button>
            </div>
          </div>
        }

        <!-- Scenario E: No Printers Detected Alert -->
        @if (setupState() === 'NO_PRINTERS_FOUND') {
          <div class="p-4 rounded-xl bg-[#78350F]/30 border border-[#F59E0B] text-[#FCD34D] space-y-3">
            <div class="flex items-center gap-2 text-sm font-bold text-amber-200">
              <svg class="w-4 h-4 text-[#F59E0B] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
              <span>لم يتم العثور على أي طابعات مثبتة</span>
            </div>
            <p class="text-xs text-[#FCD34D] leading-relaxed">
              نجح الاتصال ببرنامج الطباعة، ولكن لم يتم العثور على أي طابعات مثبتة في نظام التشغيل (Windows Spooler). يرجى التأكد من توصيل الطابعة عبر منفذ USB وتثبيت التعريف الخاص بها.
            </p>
            <div class="pt-1">
              <button
                type="button"
                id="btn-refresh-no-printers"
                (click)="onRefreshPrinters()"
                [disabled]="isRefreshing()"
                class="min-h-[40px] px-4 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#1C1426] text-xs sm:text-sm font-bold transition-all shadow inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                <span>تحديث قائمة الطابعات</span>
              </button>
            </div>
          </div>
        }

        <!-- Scenario C: Saved Printer Missing Alert -->
        @if (setupState() === 'PRINTER_MISSING') {
          <div class="p-4 rounded-xl bg-[#B45309]/20 border border-[#F59E0B] text-[#FDE68A] space-y-2">
            <div class="flex items-center gap-2 text-sm font-bold text-amber-300">
              <svg class="w-4 h-4 text-[#F59E0B] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
              <span>تنبيه: طابعة مثبتة مسبقاً غير متصلة</span>
            </div>
            <p class="text-xs leading-relaxed text-[#FDE68A]">
              @if (missingRole() === 'receipt') {
                طابعة الفواتير المحفوظة سابقاً (<strong class="text-white">{{ missingDetails().receiptName }}</strong>) غير متصلة أو تم تغيير اسمها في النظام. تم الاحتفاظ بطابعة الباركود الحالية. يرجى اختيار طابعة بديلة للفواتير.
              } @else if (missingRole() === 'barcode') {
                طابعة الباركود المحفوظة سابقاً (<strong class="text-white">{{ missingDetails().barcodeName }}</strong>) غير متصلة أو تم تغيير اسمها في النظام. تم الاحتفاظ بطابعة الفواتير الحالية. يرجى اختيار طابعة بديلة للباركود.
              } @else {
                كلا الطابعتين المحفوظتين سابقاً غير متصلتين بهذا الجهاز. يرجى إعادة تعيين الطابعات المتاحة وتأكيد الحفظ.
              }
            </p>
          </div>
        }

        <!-- Dual Printer Selection Form (Always displayed when printers are discovered) -->
        @if (discoveredPrinters().length > 0) {
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <!-- 1. Receipt Printer Card -->
            <div
              class="p-4 rounded-xl bg-[#1C1426] border transition-all space-y-3"
              [class.border-[#EF4444]]="missingRole() === 'receipt' || missingRole() === 'both'"
              [class.border-[#453157]]="missingRole() !== 'receipt' && missingRole() !== 'both'"
            >
              <div class="flex items-center justify-between border-b border-[#453157]/40 pb-2">
                <div class="flex items-center gap-2">
                  <svg class="w-4 h-4 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                  <h4 class="font-bold text-[#F4EFF8] text-xs sm:text-sm">طابعة الفواتير (Thermal Receipt 80mm)</h4>
                </div>
                <span class="text-[10px] px-2 py-0.5 rounded bg-[#F2BE45]/15 text-[#F2BE45] font-bold border border-[#F2BE45]/30">
                  DEC-07
                </span>
              </div>

              <div class="space-y-1.5">
                <label for="modalReceiptSelect" class="block text-[11px] font-semibold text-[#B9AFC2]">
                  اختر طابعة إيصالات المبيعات:
                </label>
                <select
                  id="modalReceiptSelect"
                  [value]="selectedReceiptPrinter() || ''"
                  (change)="onReceiptChange($event)"
                  class="w-full px-3 py-2 rounded-xl bg-[#100B18] border border-[#453157] text-[#F4EFF8] text-xs font-semibold focus:border-[#F2BE45] focus:outline-none"
                >
                  <option value="" disabled>-- حدد طابعة الفواتير --</option>
                  @if (selectedReceiptPrinter() && !isPrinterInDiscovered(selectedReceiptPrinter())) {
                    <option [value]="selectedReceiptPrinter()">
                      {{ selectedReceiptPrinter() }} (غير متصلة حالياً)
                    </option>
                  }
                  @for (printer of discoveredPrinters(); track printer.name) {
                    <option [value]="printer.name">
                      {{ printer.name }} {{ printer.isVirtual ? '(طابعة افتراضية / تجريبية)' : '' }} {{ printer.suggestedRole === 'receipt' ? '[مقترحة للفواتير]' : '' }}
                    </option>
                  }
                </select>

                @if (selectedReceiptPrinter()) {
                  <div class="flex items-center justify-between text-[11px] pt-1">
                    <span class="text-[#B9AFC2]">
                      المحددة: <strong class="text-[#F2BE45]">{{ selectedReceiptPrinter() }}</strong>
                    </span>
                    @if (isReceiptVirtual()) {
                      <span class="text-sky-400 font-semibold">(وضع افتراضي / تجريبي)</span>
                    }
                  </div>
                } @else {
                  <span class="text-[11px] text-[#EF4444] font-medium block pt-1">
                    * يجب اختيار طابعة الفواتير لإتمام الإعداد
                  </span>
                }
              </div>

              <!-- Options -->
              <div class="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <div>
                  <label class="block text-[#B9AFC2] mb-1">عرض الورق:</label>
                  <input
                    type="text"
                    readonly
                    value="80 مم (المعتمد)"
                    class="w-full px-2 py-1.5 rounded-lg bg-[#100B18] border border-[#453157] text-[#B9AFC2] text-xs cursor-not-allowed"
                  />
                </div>
                <div>
                  <label for="modalReceiptCopies" class="block text-[#B9AFC2] mb-1">عدد النسخ:</label>
                  <input
                    id="modalReceiptCopies"
                    type="number"
                    min="1"
                    max="5"
                    [value]="selectedReceiptCopies()"
                    (input)="onReceiptCopiesChange($event)"
                    class="w-full px-2 py-1.5 rounded-lg bg-[#100B18] border border-[#453157] text-[#F4EFF8] text-xs font-bold focus:border-[#F2BE45] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <!-- 2. Barcode Printer Card -->
            <div
              class="p-4 rounded-xl bg-[#1C1426] border transition-all space-y-3"
              [class.border-[#EF4444]]="missingRole() === 'barcode' || missingRole() === 'both'"
              [class.border-[#453157]]="missingRole() !== 'barcode' && missingRole() !== 'both'"
            >
              <div class="flex items-center justify-between border-b border-[#453157]/40 pb-2">
                <div class="flex items-center gap-2">
                  <svg class="w-4 h-4 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"/></svg>
                  <h4 class="font-bold text-[#F4EFF8] text-xs sm:text-sm">طابعة الباركود (Thermal Label)</h4>
                </div>
                <span class="text-[10px] px-2 py-0.5 rounded bg-[#F2BE45]/15 text-[#F2BE45] font-bold border border-[#F2BE45]/30">
                  DEC-01
                </span>
              </div>

              <div class="space-y-1.5">
                <label for="modalBarcodeSelect" class="block text-[11px] font-semibold text-[#B9AFC2]">
                  اختر طابعة ملصقات الباركود:
                </label>
                <select
                  id="modalBarcodeSelect"
                  [value]="selectedBarcodePrinter() || ''"
                  (change)="onBarcodeChange($event)"
                  class="w-full px-3 py-2 rounded-xl bg-[#100B18] border border-[#453157] text-[#F4EFF8] text-xs font-semibold focus:border-[#F2BE45] focus:outline-none"
                >
                  <option value="" disabled>-- حدد طابعة الباركود --</option>
                  @if (selectedBarcodePrinter() && !isPrinterInDiscovered(selectedBarcodePrinter())) {
                    <option [value]="selectedBarcodePrinter()">
                      {{ selectedBarcodePrinter() }} (غير متصلة حالياً)
                    </option>
                  }
                  @for (printer of discoveredPrinters(); track printer.name) {
                    <option [value]="printer.name">
                      {{ printer.name }} {{ printer.isVirtual ? '(طابعة افتراضية / تجريبية)' : '' }} {{ printer.suggestedRole === 'barcode' ? '[مقترحة للباركود]' : '' }}
                    </option>
                  }
                </select>

                @if (selectedBarcodePrinter()) {
                  <div class="flex items-center justify-between text-[11px] pt-1">
                    <span class="text-[#B9AFC2]">
                      المحددة: <strong class="text-[#F2BE45]">{{ selectedBarcodePrinter() }}</strong>
                    </span>
                    @if (isBarcodeVirtual()) {
                      <span class="text-sky-400 font-semibold">(وضع افتراضي / تجريبي)</span>
                    }
                  </div>
                } @else {
                  <span class="text-[11px] text-[#EF4444] font-medium block pt-1">
                    * يجب اختيار طابعة الباركود لإتمام الإعداد
                  </span>
                }
              </div>

              <!-- Options -->
              <div class="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <div>
                  <label for="modalRollSizeSelect" class="block text-[#B9AFC2] mb-1">مقاس الملصق:</label>
                  <select
                    id="modalRollSizeSelect"
                    [value]="selectedBarcodeRollSize()"
                    (change)="onRollSizeChange($event)"
                    class="w-full px-2 py-1.5 rounded-lg bg-[#100B18] border border-[#453157] text-[#F4EFF8] text-xs font-semibold focus:border-[#F2BE45] focus:outline-none"
                  >
                    <option value="38x25-double">38×25 مم (ملصقان)</option>
                    <option value="38x25-single">38×25 مم (فردي)</option>
                    <option value="50x30">50×30 مم (كرتون)</option>
                  </select>
                </div>
                <div>
                  <label for="modalBarcodeCopies" class="block text-[#B9AFC2] mb-1">العدد الافتراضي:</label>
                  <input
                    id="modalBarcodeCopies"
                    type="number"
                    min="1"
                    max="100"
                    [value]="selectedBarcodeCopies()"
                    (input)="onBarcodeCopiesChange($event)"
                    class="w-full px-2 py-1.5 rounded-lg bg-[#100B18] border border-[#453157] text-[#F4EFF8] text-xs font-bold focus:border-[#F2BE45] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          <!-- Confirmation Summary Box -->
          <div class="p-3.5 rounded-xl bg-[#1C1426]/70 border border-[#F2BE45]/30 space-y-2">
            <div class="text-[11px] font-bold text-[#F2BE45] flex items-center gap-1.5">
              <svg class="w-4 h-4 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"/></svg>
              <span>ملخص التعيينات المطلوب تأكيدها:</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div class="p-2 rounded-lg bg-[#100B18] border border-[#453157] flex items-center justify-between">
                <span class="text-[#B9AFC2]">طابعة الفواتير:</span>
                <span class="font-bold" [class.text-[#F2BE45]="selectedReceiptPrinter()" [class.text-[#EF4444]="!selectedReceiptPrinter()">
                  {{ selectedReceiptPrinter() || 'لم يتم التحديد' }}
                </span>
              </div>
              <div class="p-2 rounded-lg bg-[#100B18] border border-[#453157] flex items-center justify-between">
                <span class="text-[#B9AFC2]">طابعة الباركود:</span>
                <span class="font-bold" [class.text-[#F2BE45]="selectedBarcodePrinter()" [class.text-[#EF4444]="!selectedBarcodePrinter()">
                  {{ selectedBarcodePrinter() || 'لم يتم التحديد' }}
                </span>
              </div>
            </div>
            @if (selectedReceiptPrinter() && selectedBarcodePrinter() && selectedReceiptPrinter() === selectedBarcodePrinter()) {
              <div class="text-[11px] text-amber-300 font-semibold flex items-center gap-1 pt-1">
                <svg class="w-3.5 h-3.5 text-amber-300 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                <span>تنبيه: تم اختيار نفس الطابعة لكلا الدورين (الفواتير والباركود).</span>
              </div>
            }
          </div>
        }
      </div>

      <!-- Modal Footer -->
      <div modal-footer class="flex items-center justify-between w-full">
        <button
          type="button"
          (click)="onClose()"
          class="min-h-[40px] px-4 py-2 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#B9AFC2] hover:text-white text-xs sm:text-sm font-semibold transition-all border border-[#453157] cursor-pointer"
        >
          إلغاء / لاحقاً
        </button>

        <button
          type="button"
          id="btn-confirm-save-printers"
          (click)="onSave()"
          [disabled]="!canSave()"
          class="min-h-[40px] px-5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] active:bg-[#166534] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold transition-all shadow-md inline-flex items-center gap-2 cursor-pointer"
        >
          @if (isSaving()) {
            <span class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
            <span>جاري حفظ وتأكيد الإعدادات...</span>
          } @else {
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4"/></svg>
            <span>حفظ إعدادات الطابعات</span>
          }
        </button>
      </div>
    </app-modal>
  `
})
export class PrinterSetupModalComponent {
  private readonly configService = inject(PrintingConfigurationService);
  private readonly discoveryService = inject(PrinterDiscoveryService);
  private readonly qzTrayService = inject(QzTrayService);
  private readonly toastService = inject(ToastService);

  readonly isOpen = input<boolean>(false);
  readonly closed = output<void>();
  readonly confirmed = output<void>();

  readonly setupState = this.configService.setupState;
  readonly missingRole = this.configService.missingPrinterRole;
  readonly missingDetails = this.configService.missingPrinterDetails;
  readonly discoveredPrinters = this.discoveryService.printers;
  readonly qzStatus = this.qzTrayService.status;
  readonly qzStatusMessage = this.qzTrayService.statusMessage;

  readonly selectedReceiptPrinter = signal<string | null>(null);
  readonly selectedBarcodePrinter = signal<string | null>(null);
  readonly selectedReceiptCopies = signal<number>(1);
  readonly selectedBarcodeCopies = signal<number>(1);
  readonly selectedBarcodeRollSize = signal<string>('38x25-double');

  readonly isSaving = signal<boolean>(false);
  readonly isRetrying = signal<boolean>(false);
  readonly isRefreshing = this.discoveryService.isLoading;

  readonly isReceiptVirtual = computed(() => {
    const name = this.selectedReceiptPrinter();
    return name ? this.discoveryService.isVirtualPrinterName(name) : false;
  });

  readonly isBarcodeVirtual = computed(() => {
    const name = this.selectedBarcodePrinter();
    return name ? this.discoveryService.isVirtualPrinterName(name) : false;
  });

  readonly canSave = computed(() =>
    !!this.selectedReceiptPrinter() &&
    !!this.selectedBarcodePrinter() &&
    !this.isSaving()
  );

  constructor() {
    effect(() => {
      const open = this.isOpen();
      if (open) {
        this.initializeSelections();
      }
    });
  }

  private initializeSelections(): void {
    const current = this.configService.settings();
    const printers = this.discoveryService.printers();

    // 1. Receipt selection initialization: strictly preserve saved receipt printer even if currently offline
    let receipt = current.receiptPrinterName;
    if (!receipt) {
      const candidate = printers.find(p => p.suggestedRole === 'receipt' && !p.isVirtual);
      receipt = candidate ? candidate.name : (printers.find(p => !p.isVirtual)?.name || null);
    }
    this.selectedReceiptPrinter.set(receipt);
    this.selectedReceiptCopies.set(current.receiptCopies || 1);

    // 2. Barcode selection initialization: strictly preserve saved barcode printer even if currently offline
    let barcode = current.barcodePrinterName;
    if (!barcode) {
      const candidate = printers.find(p => p.suggestedRole === 'barcode' && !p.isVirtual);
      barcode = candidate ? candidate.name : (printers.filter(p => !p.isVirtual)[1]?.name || null);
    }
    this.selectedBarcodePrinter.set(barcode);
    this.selectedBarcodeCopies.set(current.barcodeCopies || 1);
    this.selectedBarcodeRollSize.set(current.barcodeRollSize || '38x25-double');
  }

  isPrinterInDiscovered(name: string | null): boolean {
    if (!name) return false;
    const target = name.trim().toLowerCase();
    return this.discoveredPrinters().some(p => p && p.name && p.name.trim().toLowerCase() === target);
  }

  onReceiptChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.selectedReceiptPrinter.set(select.value || null);
  }

  onBarcodeChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.selectedBarcodePrinter.set(select.value || null);
  }

  onReceiptCopiesChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const val = Math.max(1, Math.min(5, parseInt(input.value, 10) || 1));
    this.selectedReceiptCopies.set(val);
  }

  onBarcodeCopiesChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const val = Math.max(1, Math.min(100, parseInt(input.value, 10) || 1));
    this.selectedBarcodeCopies.set(val);
  }

  onRollSizeChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.selectedBarcodeRollSize.set(select.value);
  }

  async onRetryConnection(): Promise<void> {
    this.isRetrying.set(true);
    try {
      await this.qzTrayService.reconnect();
      await this.configService.initializeSetupWorkflow(true);
      this.initializeSelections();
    } catch (e: any) {
      this.toastService.showError('تعذر الاتصال بخدمة الطباعة: ' + (e?.message || 'تأكد من تشغيل QZ Tray'));
    } finally {
      this.isRetrying.set(false);
    }
  }

  async onRefreshPrinters(): Promise<void> {
    try {
      await this.discoveryService.refreshPrinters();
      await this.configService.initializeSetupWorkflow(true);
      this.initializeSelections();
      this.toastService.showSuccess('تم تحديث قائمة الطابعات بنجاح');
    } catch {
      this.toastService.showError('فشل تحديث قائمة الطابعات');
    }
  }

  onSave(): void {
    const receipt = this.selectedReceiptPrinter();
    const barcode = this.selectedBarcodePrinter();

    if (!receipt || !barcode) {
      this.toastService.showWarning('يرجى تحديد كل من طابعة الفواتير وطابعة الباركود قبل الحفظ.');
      return;
    }

    this.isSaving.set(true);
    const success = this.configService.saveConfirmedConfiguration({
      receiptPrinterName: receipt,
      barcodePrinterName: barcode,
      receiptPaperWidthMm: 80,
      receiptCopies: this.selectedReceiptCopies(),
      barcodeRollSize: this.selectedBarcodeRollSize(),
      barcodeCopies: this.selectedBarcodeCopies()
    });

    this.isSaving.set(false);

    if (success) {
      this.toastService.showSuccess('تم حفظ وتأكيد إعدادات الطابعات بنجاح على هذا الجهاز');
      this.confirmed.emit();
      this.closed.emit();
    } else {
      this.toastService.showError('حدث خطأ أثناء حفظ إعدادات الطابعات. تأكد من تحديد طابعات مثبتة في النظام.');
    }
  }

  onClose(): void {
    this.configService.closeSetupModal();
    this.closed.emit();
  }
}
