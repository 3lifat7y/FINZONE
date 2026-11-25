import { Component, inject, input, output, effect, signal, computed, ViewEncapsulation, OnDestroy } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ProductsService } from '../../core/services/products.service';
import { ToastService } from '../../core/services/toast.service';
import { PrintManagerService } from '../../core/services/print-manager.service';
import { BarcodeLabelDto, formatBarcodeImageSrc } from '../../core/models/product.models';
import { extractFashionTagInfo } from '../../core/models/product-attributes.models';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { LoadingSpinnerComponent } from '../../shared/components/loading-spinner/loading-spinner.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Barcode Thermal Label Print Modal Component
 * Previews and prints adhesive thermal barcode labels formatted for MZ-Z5808 thermal printers (38x25mm).
 * Designed for MAXIMUM BARCODE READABILITY:
 * - Product Name, Brand Name, Store Name, and decorative borders are 100% removed.
 * - Displays ONLY: 1) Barcode Image (prominent), 2) Barcode Number, 3) Selling Price.
 * - Supports both:
 *     a) Two-Section Layout: Two identical 38x12.5mm sections stacked vertically.
 *     b) Single-Label Layout: One full 38x25mm label for maximum barcode size.
 * Reference: Implementation-Plans/Frontend/10-PRODUCTS/SCREENS/BARCODE-LABEL-PRINT-MODAL.md
 */
@Component({
  selector: 'app-barcode-label-print-modal',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  imports: [CommonModule, DecimalPipe, FormsModule, ModalComponent, ButtonComponent, LoadingSpinnerComponent, StoreCurrencyPipe],
  template: `
    <app-modal
      [isOpen]="isOpen()"
      title="طباعة ملصقات الباركود الحرارية"
      size="md"
      [hasFooter]="true"
      (closed)="onClose()"
    >
      @if (isLoading()) {
        <div class="flex flex-col items-center justify-center p-8">
          <app-loading-spinner size="md" message="جاري تجهيز بيانات ملصق الباركود..." />
        </div>
      } @else if (error()) {
        <div class="p-4 rounded-xl bg-[#7F1D1D]/30 border border-[#EF4444] text-[#FCA5A5] text-xs text-center" dir="rtl">
          <p class="font-semibold">{{ error() }}</p>
          <p class="mt-1 text-[11px] text-[#B9AFC2]">يرجى التأكد من توليد باركود للمنتج أولاً قبل محاولة الطباعة.</p>
        </div>
      } @else if (labelData()) {
        <div class="space-y-5 select-none" dir="rtl">
          <!-- Physical Sticker Mockup Container -->
          <div class="flex flex-col items-center justify-center p-4 rounded-xl bg-[#1C1426] border border-[#453157]">
            <p class="text-[11px] text-[#B9AFC2] mb-2 font-medium">معاينة الملصق الحراري الفعلي (Thermal Sticker):</p>

            <!-- White Adhesive Label Mockup: 38mm x 25mm Double Stacked Sections (MZ-Z5808 Approved Design) -->
            @if (isDoubleLayout()) {
              <div
                id="thermal-label-preview"
                class="w-64 bg-white text-black rounded-lg shadow-xl border border-gray-300 overflow-hidden text-center flex flex-col justify-between transition-all"
                style="width: 256px; height: 168px; min-height: 168px; padding: 0;"
              >
                <!-- Top Half (38mm x 12.5mm) -->
                <div class="label-preview-half flex-1 flex flex-col items-center justify-center p-1 text-center overflow-hidden">
                  <!-- 1. Barcode Image (Dominant Element) -->
                  <div class="my-0.5 w-full flex items-center justify-center overflow-hidden">
                    @if (labelData()?.barcodeImageBase64) {
                      <img
                        [src]="formatBarcodeSrc(labelData()?.barcodeImageBase64)"
                        alt="Barcode"
                        class="h-10 max-w-[95%] object-contain filter contrast-125"
                      />
                    }
                  </div>

                  <!-- 2. Sequential Barcode Number -->
                  <div class="text-[9px] font-mono font-bold tracking-wider text-black leading-none mt-0.5">
                    {{ labelData()?.barcodeNumber }}
                  </div>

                  <!-- 3. Selling Price strictly per DEC-01 -->
                  <div class="mt-0.5 w-full flex items-center justify-center gap-1 font-bold text-[9px] text-black leading-none">
                    <span>السعر:</span>
                    <span class="text-[10px] font-extrabold">{{ labelData()?.sellingPrice | number: '1.2-2' }}</span>
                    <span>{{ '' | storeCurrency }}</span>
                  </div>
                </div>

                <!-- Subtle Dividing Guide Line -->
                <div class="w-[90%] border-b border-dashed border-gray-400 mx-auto"></div>

                <!-- Bottom Half (38mm x 12.5mm) - Identical Duplicate -->
                <div class="label-preview-half flex-1 flex flex-col items-center justify-center p-1 text-center overflow-hidden">
                  <!-- 1. Barcode Image (Dominant Element) -->
                  <div class="my-0.5 w-full flex items-center justify-center overflow-hidden">
                    @if (labelData()?.barcodeImageBase64) {
                      <img
                        [src]="formatBarcodeSrc(labelData()?.barcodeImageBase64)"
                        alt="Barcode"
                        class="h-10 max-w-[95%] object-contain filter contrast-125"
                      />
                    }
                  </div>

                  <!-- 2. Sequential Barcode Number -->
                  <div class="text-[9px] font-mono font-bold tracking-wider text-black leading-none mt-0.5">
                    {{ labelData()?.barcodeNumber }}
                  </div>

                  <!-- 3. Selling Price strictly per DEC-01 -->
                  <div class="mt-0.5 w-full flex items-center justify-center gap-1 font-bold text-[9px] text-black leading-none">
                    <span>السعر:</span>
                    <span class="text-[10px] font-extrabold">{{ labelData()?.sellingPrice | number: '1.2-2' }}</span>
                    <span>{{ '' | storeCurrency }}</span>
                  </div>
                </div>
              </div>
            } @else if (isSingleLayout()) {
              <!-- Single 38x25mm Label Mockup (Maximum Barcode Readability) -->
              <div
                id="thermal-label-preview"
                class="w-64 bg-white text-black rounded-lg shadow-xl border border-gray-300 overflow-hidden text-center flex flex-col items-center justify-center p-2 transition-all"
                style="width: 256px; height: 168px; min-height: 168px;"
              >
                <!-- 1. Large Barcode Image -->
                <div class="w-full flex items-center justify-center overflow-hidden my-1">
                  @if (labelData()?.barcodeImageBase64) {
                    <img
                      [src]="formatBarcodeSrc(labelData()?.barcodeImageBase64)"
                      alt="Barcode"
                      class="h-24 max-w-[95%] object-contain filter contrast-125"
                    />
                  }
                </div>

                <!-- 2. Sequential Barcode Number -->
                <div class="text-xs font-mono font-bold tracking-wider text-black leading-none mt-1">
                  {{ garmentVariantSku() || labelData()?.barcodeNumber }}
                </div>

                @if (garmentVariantLabel()) {
                  <div class="text-[10px] font-bold text-black leading-none mt-1">
                    {{ garmentVariantLabel() }}
                  </div>
                }

                <!-- 3. Selling Price strictly per DEC-01 -->
                <div class="mt-1 w-full flex items-center justify-center gap-1 font-bold text-xs text-black leading-none">
                  <span>السعر:</span>
                  <span class="text-sm font-extrabold">{{ labelData()?.sellingPrice | number: '1.2-2' }}</span>
                  <span>{{ '' | storeCurrency }}</span>
                </div>
              </div>
            } @else {
              <!-- Wide 50x30 Roll Mockup -->
              <div
                id="thermal-label-preview"
                class="w-64 p-3 bg-white text-black rounded-lg shadow-xl border border-gray-300 text-center flex flex-col items-center justify-center transition-all"
                style="width: 280px; min-height: 140px;"
              >
                <!-- 1. Code 128 Barcode Image -->
                <div class="my-1.5 w-full flex items-center justify-center">
                  @if (labelData()?.barcodeImageBase64) {
                    <img
                      [src]="formatBarcodeSrc(labelData()?.barcodeImageBase64)"
                      alt="Code 128 Barcode"
                      class="h-16 max-w-full object-contain filter contrast-125"
                    />
                  }
                </div>

                <!-- 2. Sequential Barcode Number -->
                <div class="text-xs font-mono font-bold tracking-wider text-black mt-1">
                  {{ garmentVariantSku() || labelData()?.barcodeNumber }}
                </div>

                @if (garmentVariantLabel()) {
                  <div class="text-[10px] font-bold text-black mt-1">
                    {{ garmentVariantLabel() }}
                  </div>
                }

                <!-- 3. Selling Price strictly per DEC-01 -->
                <div class="mt-1.5 w-full flex items-center justify-center gap-1 font-bold text-xs text-black">
                  <span>السعر:</span>
                  <span class="text-sm font-extrabold">{{ labelData()?.sellingPrice | number: '1.2-2' }}</span>
                  <span>{{ '' | storeCurrency }}</span>
                </div>
              </div>
            }

            <!-- Design Note Box -->
            <div class="mt-3 p-2.5 rounded-lg bg-[#30213D] border border-[#453157] text-[11px] text-[#D99B32] text-center w-full">
              ℹ️ <strong>تصميم مخصص لأعلى دقة قراءة ضوئية:</strong> باركود عريض وكبير لأقصى سرعة مسح، مع رقم الباركود وسعر البيع فقط دون نصوص إضافية.
            </div>
          </div>

          <!-- Fashion Garment Variant Tag Selector (Phase 2.3) -->
          @if (hasFashionAttributes()) {
            <div class="p-3 rounded-xl bg-[#30213D]/60 border border-[#453157] space-y-2.5 text-xs" data-testid="fashion-tag-selector">
              <div class="flex items-center justify-between">
                <label class="flex items-center gap-2 font-bold text-[#F2BE45] cursor-pointer">
                  <input
                    type="checkbox"
                    [ngModel]="includeGarmentTag()"
                    (ngModelChange)="includeGarmentTag.set(!!$event)"
                    class="accent-[#F2BE45]"
                  />
                  <span>👔 طباعة تيكيت ملابس (المقاس واللون والـ SKU الفرعي)</span>
                </label>
              </div>
              @if (includeGarmentTag()) {
                <div class="grid grid-cols-2 gap-2.5">
                  <div>
                    <label class="block text-[11px] text-[#B9AFC2] mb-1">المقاس (Size):</label>
                    <select
                      [ngModel]="selectedTagSize()"
                      (ngModelChange)="selectedTagSize.set($event)"
                      class="w-full rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8] px-2.5 py-1.5 text-xs"
                    >
                      <option value="">-- الكل --</option>
                      @for (sz of fashionInfo().sizes; track sz) {
                        <option [value]="sz">{{ sz }}</option>
                      }
                    </select>
                  </div>
                  <div>
                    <label class="block text-[11px] text-[#B9AFC2] mb-1">اللون (Color):</label>
                    <select
                      [ngModel]="selectedTagColor()"
                      (ngModelChange)="selectedTagColor.set($event)"
                      class="w-full rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8] px-2.5 py-1.5 text-xs"
                    >
                      <option value="">-- الكل --</option>
                      @for (col of fashionInfo().colors; track col.name) {
                        <option [value]="col.name">{{ col.name }}</option>
                      }
                    </select>
                  </div>
                </div>
              }
            </div>
          }

          <!-- Print Configuration -->
          <div class="space-y-4">
            <!-- Copy Count Selector -->
            <div>
              <label class="block text-xs font-medium text-[#B9AFC2] mb-1.5">
                عدد النسخ المطلوبة للطباعة (ملصق فعلي):
              </label>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  (click)="decrementCopies()"
                  [disabled]="copies() <= 1"
                  class="w-10 h-10 rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8] hover:bg-[#453157] disabled:opacity-40 font-bold text-lg flex items-center justify-center"
                >
                  -
                </button>
                <input
                  type="number"
                  min="1"
                  max="100"
                  [ngModel]="copies()"
                  (ngModelChange)="onCopiesChange($event)"
                  class="w-20 text-center rounded-lg bg-[#1C1426] border border-[#453157] text-[#F2BE45] font-bold text-base py-2 focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
                />
                <button
                  type="button"
                  (click)="incrementCopies()"
                  [disabled]="copies() >= 100"
                  class="w-10 h-10 rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8] hover:bg-[#453157] disabled:opacity-40 font-bold text-lg flex items-center justify-center"
                >
                  +
                </button>

                <!-- Quick Presets -->
                <div class="flex items-center gap-1.5 mr-auto">
                  @for (preset of [5, 10, 25, 50]; track preset) {
                    <button
                      type="button"
                      (click)="setPresetCopies(preset)"
                      class="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-[#1C1426] border border-[#453157] text-[#B9AFC2] hover:text-[#F2BE45] hover:border-[#F2BE45] transition-colors"
                    >
                      {{ preset }}
                    </button>
                  }
                </div>
              </div>
            </div>

            <!-- Thermal Roll Size / Layout Selector -->
            <div>
              <label class="block text-xs font-medium text-[#B9AFC2] mb-1.5">
                نمط ومقاس ملصق الباركود:
              </label>
              <select
                [(ngModel)]="selectedRollSize"
                class="w-full rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8] px-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
              >
                <option value="38x25-double">38×25 مم (ملصقان مدمجان - 12.5 مم لكل قسم) [المعتمد للطابعة]</option>
                <option value="38x25-single">38×25 مم (ملصق فردي كامل - باركود كبير جداً)</option>
                <option value="50x30">50×30 مم (ملصق عريض للعلب الكرتونية)</option>
              </select>
            </div>
          </div>
        </div>
      }

      <div modal-footer class="flex items-center justify-end gap-3 w-full">
        <app-button
          variant="secondary"
          size="md"
          (btnClick)="onClose()"
        >
          إلغاء
        </app-button>

        <app-button
          variant="print"
          size="md"
          [disabled]="isLoading() || !!error() || !labelData() || isPrinting()"
          (btnClick)="printLabels()"
        >
          <div class="flex items-center gap-2">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
            <span>
              {{ 'طباعة الملصقات (' + copies() + ' ملصق)' }}
            </span>
          </div>
        </app-button>
      </div>
    </app-modal>

    <!-- Dedicated Isolated Thermal Barcode Labels Print Container -->
    <!-- Invisible on screen; rendered strictly during printing -->
    @if (labelData()) {
      <div
        id="barcode-isolated-print-container"
        [class]="'print-roll-' + selectedRollSize"
        aria-hidden="true"
        dir="rtl"
      >
        @for (i of copiesArray(); track i; let last = $last) {
          @if (isDoubleLayout()) {
            <!-- Physical 38mm x 25mm label with TWO stacked 38mm x 12.5mm sections -->
            <div class="thermal-label-page" [class.page-break]="!last">
              <!-- Top Half (38mm x 12.5mm) -->
              <div class="label-half top-half">
                <!-- 1. Barcode Image -->
                <div class="label-print-barcode-box">
                  @if (labelData()?.barcodeImageBase64) {
                    <img
                      [src]="formatBarcodeSrc(labelData()?.barcodeImageBase64)"
                      alt="Barcode"
                      class="label-print-barcode-img"
                    />
                  }
                </div>

                <!-- 2. Sequential Barcode Number -->
                <div class="label-print-barcode-num">
                  {{ labelData()?.barcodeNumber }}
                </div>

                <!-- 3. Selling Price strictly per Decision 01 -->
                <div class="label-print-price-row">
                  <span>السعر:</span>
                  <span class="label-print-price-val">{{ labelData()?.sellingPrice | number: '1.2-2' }}</span>
                  <span>{{ '' | storeCurrency }}</span>
                </div>
              </div>

              <!-- Thin Dividing Line between the two halves -->
              <div class="label-divider"></div>

              <!-- Bottom Half (38mm x 12.5mm) - Identical Duplicate -->
              <div class="label-half bottom-half">
                <!-- 1. Barcode Image -->
                <div class="label-print-barcode-box">
                  @if (labelData()?.barcodeImageBase64) {
                    <img
                      [src]="formatBarcodeSrc(labelData()?.barcodeImageBase64)"
                      alt="Barcode"
                      class="label-print-barcode-img"
                    />
                  }
                </div>

                <!-- 2. Sequential Barcode Number -->
                <div class="label-print-barcode-num">
                  {{ labelData()?.barcodeNumber }}
                </div>

                <!-- 3. Selling Price strictly per Decision 01 -->
                <div class="label-print-price-row">
                  <span>السعر:</span>
                  <span class="label-print-price-val">{{ labelData()?.sellingPrice | number: '1.2-2' }}</span>
                  <span>{{ '' | storeCurrency }}</span>
                </div>
              </div>
            </div>
          } @else if (isSingleLayout()) {
            <!-- Physical 38mm x 25mm label with ONE full-size section -->
            <div class="thermal-label-page label-single" [class.page-break]="!last">
              <!-- 1. Large Barcode Image -->
              <div class="label-print-barcode-box">
                @if (labelData()?.barcodeImageBase64) {
                  <img
                    [src]="formatBarcodeSrc(labelData()?.barcodeImageBase64)"
                    alt="Barcode"
                    class="label-print-barcode-img"
                  />
                }
              </div>

              <!-- 2. Sequential Barcode Number -->
              <div class="label-print-barcode-num">
                {{ garmentVariantSku() || labelData()?.barcodeNumber }}
              </div>

              @if (garmentVariantLabel()) {
                <div style="font-size: 6.5pt; font-weight: 700; color: #000000; margin-top: 0.4mm; line-height: 1;">
                  {{ garmentVariantLabel() }}
                </div>
              }

              <!-- 3. Selling Price strictly per Decision 01 -->
              <div class="label-print-price-row">
                <span>السعر:</span>
                <span class="label-print-price-val">{{ labelData()?.sellingPrice | number: '1.2-2' }}</span>
                <span>{{ '' | storeCurrency }}</span>
              </div>
            </div>
          } @else {
            <!-- 50x30 Wide Roll Layout -->
            <div class="thermal-label-page label-wide" [class.page-break]="!last">
              <!-- 1. Barcode Image -->
              <div class="label-print-barcode-box">
                @if (labelData()?.barcodeImageBase64) {
                  <img
                    [src]="formatBarcodeSrc(labelData()?.barcodeImageBase64)"
                    alt="Barcode"
                    class="label-print-barcode-img"
                  />
                }
              </div>

              <!-- 2. Sequential Barcode Number -->
              <div class="label-print-barcode-num">
                {{ garmentVariantSku() || labelData()?.barcodeNumber }}
              </div>

              @if (garmentVariantLabel()) {
                <div style="font-size: 7pt; font-weight: 700; color: #000000; margin-top: 0.5mm; line-height: 1;">
                  {{ garmentVariantLabel() }}
                </div>
              }

              <!-- 3. Selling Price strictly per Decision 01 -->
              <div class="label-print-price-row">
                <span>السعر:</span>
                <span class="label-print-price-val">{{ labelData()?.sellingPrice | number: '1.2-2' }}</span>
                <span>{{ '' | storeCurrency }}</span>
              </div>
            </div>
          }
        }
      </div>
    }
  `,
  styles: [`
    /* Screen display: Print container is strictly hidden */
    #barcode-isolated-print-container {
      display: none !important;
    }

    /* Isolated Print Media Styling */
    @media print {
      @page {
        margin: 0 !important;
      }

      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #000000 !important;
        width: 100% !important;
        height: auto !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }

      body.printing-barcode-labels #barcode-isolated-print-container {
        display: block !important;
        position: static !important;
        width: 100% !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        font-size: 0 !important;
        line-height: 0 !important;
      }

      /* 38mm x 25mm Double Stacked Layout (MZ-Z5808 Approved Double Stacked Label) */
      .print-roll-38x25 .thermal-label-page,
      .print-roll-38x25-double .thermal-label-page {
        width: 38mm !important;
        height: 25mm !important;
        max-width: 38mm !important;
        max-height: 25mm !important;
        padding: 0 !important;
        box-sizing: border-box !important;
        margin: 0 auto !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: space-between !important;
        align-items: center !important;
        text-align: center !important;
        background: #ffffff !important;
        color: #000000 !important;
        overflow: hidden !important;
        break-inside: avoid !important;
        page-break-inside: avoid !important;
      }

      .print-roll-38x25 .label-half,
      .print-roll-38x25-double .label-half {
        width: 38mm !important;
        height: 12.2mm !important;
        max-height: 12.2mm !important;
        box-sizing: border-box !important;
        padding: 0.4mm 1.5mm !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: center !important;
        align-items: center !important;
        text-align: center !important;
        overflow: hidden !important;
      }

      .print-roll-38x25 .label-divider,
      .print-roll-38x25-double .label-divider {
        width: 90% !important;
        height: 0 !important;
        border-bottom: 0.3pt dashed #777777 !important;
        margin: 0 auto !important;
        box-sizing: border-box !important;
      }

      .print-roll-38x25 .label-print-barcode-box,
      .print-roll-38x25-double .label-print-barcode-box {
        width: 100% !important;
        height: 7.5mm !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        margin: 0 !important;
        overflow: hidden !important;
      }

      .print-roll-38x25 .label-print-barcode-img,
      .print-roll-38x25-double .label-print-barcode-img {
        max-width: 34mm !important;
        max-height: 7.5mm !important;
        height: 7.5mm !important;
        width: auto !important;
        object-fit: contain !important;
        image-rendering: -webkit-optimize-contrast !important;
        image-rendering: crisp-edges !important;
        image-rendering: pixelated !important;
        filter: contrast(160%) !important;
      }

      .print-roll-38x25 .label-print-barcode-num,
      .print-roll-38x25-double .label-print-barcode-num {
        font-family: monospace, 'Courier New', Courier !important;
        font-size: 6pt !important;
        font-weight: 800 !important;
        letter-spacing: 0.8px !important;
        margin: 0.2mm 0 0 0 !important;
        color: #000000 !important;
        line-height: 1 !important;
      }

      .print-roll-38x25 .label-print-price-row,
      .print-roll-38x25-double .label-print-price-row {
        width: 100% !important;
        border: none !important;
        margin: 0.2mm 0 0 0 !important;
        padding: 0 !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 2px !important;
        font-family: 'IBM Plex Sans Arabic', -apple-system, sans-serif !important;
        font-size: 5.2pt !important;
        font-weight: 700 !important;
        color: #000000 !important;
        line-height: 1 !important;
      }

      .print-roll-38x25 .label-print-price-val,
      .print-roll-38x25-double .label-print-price-val {
        font-size: 6pt !important;
        font-weight: 900 !important;
      }

      /* 38mm x 25mm Single Label Layout (Maximum Barcode Readability) */
      .print-roll-38x25-single .thermal-label-page {
        width: 38mm !important;
        height: 25mm !important;
        max-width: 38mm !important;
        max-height: 25mm !important;
        padding: 0.8mm 1.5mm !important;
        box-sizing: border-box !important;
        margin: 0 auto !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: center !important;
        align-items: center !important;
        text-align: center !important;
        background: #ffffff !important;
        color: #000000 !important;
        overflow: hidden !important;
        break-inside: avoid !important;
        page-break-inside: avoid !important;
      }

      .print-roll-38x25-single .label-print-barcode-box {
        width: 100% !important;
        height: 16.5mm !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        margin: 0 !important;
        overflow: hidden !important;
      }

      .print-roll-38x25-single .label-print-barcode-img {
        max-width: 34mm !important;
        max-height: 16.5mm !important;
        height: 16.5mm !important;
        width: auto !important;
        object-fit: contain !important;
        image-rendering: -webkit-optimize-contrast !important;
        image-rendering: crisp-edges !important;
        image-rendering: pixelated !important;
        filter: contrast(160%) !important;
      }

      .print-roll-38x25-single .label-print-barcode-num {
        font-family: monospace, 'Courier New', Courier !important;
        font-size: 8.5pt !important;
        font-weight: 800 !important;
        letter-spacing: 1.2px !important;
        margin: 0.8mm 0 0 0 !important;
        color: #000000 !important;
        line-height: 1 !important;
      }

      .print-roll-38x25-single .label-print-price-row {
        width: 100% !important;
        border: none !important;
        margin: 0.6mm 0 0 0 !important;
        padding: 0 !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 3px !important;
        font-family: 'IBM Plex Sans Arabic', -apple-system, sans-serif !important;
        font-size: 7.5pt !important;
        font-weight: 700 !important;
        color: #000000 !important;
        line-height: 1 !important;
      }

      .print-roll-38x25-single .label-print-price-val {
        font-size: 8.5pt !important;
        font-weight: 900 !important;
      }

      /* 50mm x 30mm Wide Roll Layout */
      .print-roll-50x30 .thermal-label-page {
        width: 50mm !important;
        height: 29.5mm !important;
        max-width: 50mm !important;
        max-height: 29.5mm !important;
        padding: 1.5mm 2mm !important;
        box-sizing: border-box !important;
        margin: 0 auto !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: center !important;
        align-items: center !important;
        text-align: center !important;
        background: #ffffff !important;
        color: #000000 !important;
        overflow: hidden !important;
        break-inside: avoid !important;
        page-break-inside: avoid !important;
      }

      .print-roll-50x30 .label-print-barcode-box {
        width: 100% !important;
        height: 18mm !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        margin: 0 !important;
        overflow: hidden !important;
      }

      .print-roll-50x30 .label-print-barcode-img {
        max-width: 46mm !important;
        max-height: 18mm !important;
        height: 18mm !important;
        width: auto !important;
        object-fit: contain !important;
        image-rendering: -webkit-optimize-contrast !important;
        image-rendering: crisp-edges !important;
        filter: contrast(150%) !important;
      }

      .print-roll-50x30 .label-print-barcode-num {
        font-family: monospace, 'Courier New', Courier !important;
        font-size: 8.5pt !important;
        font-weight: 800 !important;
        letter-spacing: 1.5px !important;
        margin: 1mm 0 0 0 !important;
        color: #000000 !important;
        line-height: 1 !important;
      }

      .print-roll-50x30 .label-print-price-row {
        width: 100% !important;
        border: none !important;
        margin: 0.8mm 0 0 0 !important;
        padding: 0 !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 3px !important;
        font-size: 8pt !important;
        font-weight: 700 !important;
        color: #000000 !important;
        line-height: 1 !important;
      }

      .print-roll-50x30 .label-print-price-val {
        font-size: 10pt !important;
        font-weight: 900 !important;
      }

      /* Clean page breaks between consecutive sticker pages */
      .page-break {
        page-break-after: always !important;
        break-after: page !important;
      }

      .thermal-label-page:last-child {
        page-break-after: avoid !important;
        break-after: avoid !important;
      }
    }
  `]
})
export class BarcodeLabelPrintModalComponent {
  private readonly productsService = inject(ProductsService);
  private readonly toast = inject(ToastService);
  private readonly printManager = inject(PrintManagerService);

  readonly isOpen = input<boolean>(false);
  readonly productId = input<number | null>(null);

  readonly closed = output<void>();

  readonly labelData = signal<BarcodeLabelDto | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  readonly copies = signal<number>(10);
  readonly isPrinting = signal<boolean>(false);
  selectedRollSize: string = '38x25-double';

  readonly includeGarmentTag = signal<boolean>(false);
  readonly selectedTagSize = signal<string>('');
  readonly selectedTagColor = signal<string>('');

  readonly fashionInfo = computed(() => extractFashionTagInfo(this.labelData()?.attributesJson));
  readonly hasFashionAttributes = computed<boolean>(() => {
    const info = this.fashionInfo();
    return info.sizes.length > 0 || info.colors.length > 0 || info.variants.length > 0;
  });

  readonly garmentVariantSku = computed<string | null>(() => {
    if (!this.includeGarmentTag()) return null;
    const info = this.fashionInfo();
    const sz = this.selectedTagSize();
    const col = this.selectedTagColor();
    const match = info.variants.find(
      (v) => (!sz || v.size === sz) && (!col || v.color === col)
    );
    return match?.sku || null;
  });

  readonly garmentVariantLabel = computed<string | null>(() => {
    if (!this.includeGarmentTag()) return null;
    const parts: string[] = [];
    if (this.selectedTagSize()) parts.push(`المقاس: ${this.selectedTagSize()}`);
    if (this.selectedTagColor()) parts.push(`اللون: ${this.selectedTagColor()}`);
    return parts.length > 0 ? parts.join(' | ') : null;
  });

  constructor() {
    effect(() => {
      const open = this.isOpen();
      const id = this.productId();

      if (open && id) {
        this.fetchLabelData(id);
      } else {
        this.labelData.set(null);
        this.error.set(null);
        this.copies.set(10);
        this.includeGarmentTag.set(false);
        this.selectedTagSize.set('');
        this.selectedTagColor.set('');
      }
    });
  }

  isDoubleLayout(): boolean {
    return this.selectedRollSize === '38x25' || this.selectedRollSize === '38x25-double';
  }

  isSingleLayout(): boolean {
    return this.selectedRollSize === '38x25-single';
  }

  formatBarcodeSrc(raw: string | null | undefined): string {
    return formatBarcodeImageSrc(raw);
  }

  readonly copiesArray = computed(() => {
    const count = Math.max(1, Math.min(100, this.copies() || 1));
    return Array.from({ length: count }, (_, i) => i);
  });

  getCopiesArray(): number[] {
    return this.copiesArray();
  }

  fetchLabelData(id: number): void {
    this.isLoading.set(true);
    this.error.set(null);

    this.productsService.getBarcodeLabel(id).subscribe({
      next: (data) => {
        this.labelData.set(data);
        const fashion = extractFashionTagInfo(data?.attributesJson);
        if (fashion.sizes.length > 0 || fashion.colors.length > 0 || fashion.variants.length > 0) {
          this.includeGarmentTag.set(true);
          this.selectedTagSize.set(fashion.sizes[0] || '');
          this.selectedTagColor.set(fashion.colors[0]?.name || '');
          if (this.selectedRollSize === '38x25-double') {
            this.selectedRollSize = '38x25-single';
          }
        }
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        const detail = err.parsedError?.detail || 'تعذر جلب بيانات الباركود. يرجى توليد باركود للمنتج أولاً.';
        this.error.set(detail);
      }
    });
  }

  incrementCopies(): void {
    if (this.copies() < 100) {
      this.copies.update(c => c + 1);
    }
  }

  decrementCopies(): void {
    if (this.copies() > 1) {
      this.copies.update(c => c - 1);
    }
  }

  onCopiesChange(val: number): void {
    const num = Math.max(1, Math.min(100, Number(val) || 1));
    this.copies.set(num);
  }

  setPresetCopies(amount: number): void {
    this.copies.set(amount);
  }

  cancelPrinting(): void {
    this.isPrinting.set(false);
  }

  onClose(): void {
    this.isPrinting.set(false);
    this.closed.emit();
  }

  printLabels(): void {
    const data = this.labelData();
    if (!data) return;

    const count = this.copies();
    this.toast.showSuccess(`تم تجهيز أمر طباعة ${count} ملصق حراري`);

    const executePrint = () => {
      this.printManager.printBarcodeLabels(this.selectedRollSize, () => {
        // Returned cleanly from print dialog
      });
    };

    const imgSrc = this.formatBarcodeSrc(data.barcodeImageBase64);
    if (!imgSrc) {
      executePrint();
      return;
    }

    // Preload image to guarantee complete decoding before print dialog opens
    const img = new Image();
    img.src = imgSrc;
    if (img.complete) {
      executePrint();
    } else {
      img.onload = () => executePrint();
      img.onerror = () => executePrint();
    }
  }

  manualBrowserPrint(): void {
    this.printLabels();
  }
}
