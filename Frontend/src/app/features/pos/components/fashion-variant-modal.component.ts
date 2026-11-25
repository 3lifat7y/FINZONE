import {
  Component,
  input,
  output,
  signal,
  computed,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';

import { StoreCurrencyPipe } from '../../../shared/pipes/store-currency.pipe';
export interface FashionProductModel {
  id: number;
  name: string;
  category: 'apparel' | 'footwear';
  baseSku: string;
  basePrice: number;
  availableSizes: { size: string; stock: number }[];
  availableColors: { name: string; hex: string }[];
}

export interface AddedFashionVariant {
  productId: number;
  productName: string;
  sellingPrice: number;
  quantity: number;
  size: string;
  color: string;
  sku: string;
  attributesJson: string;
}

@Component({
  selector: 'app-fashion-variant-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, DecimalPipe, FormsModule, ModalComponent, ButtonComponent, StoreCurrencyPipe],
  template: `
    <app-modal
      [isOpen]="isOpen()"
      [title]="'اختيار المقاس واللون: ' + (product()?.name || 'موديل ملابس / أحذية')"
      size="md"
      (closed)="onClose()"
    >
      @if (product(); as p) {
        <div class="space-y-4 select-none text-xs" dir="rtl">
          <!-- Product Summary Bar -->
          <div class="flex items-center justify-between p-3 rounded-2xl bg-pink-50/60 dark:bg-pink-950/30 border border-pink-200 dark:border-pink-800/60">
            <div>
              <span class="font-bold text-sm text-gray-950 dark:text-gray-100">{{ p.name }}</span>
              <div class="text-[11px] font-mono text-gray-500 mt-0.5">كود الموديل: {{ p.baseSku }}</div>
            </div>
            <div class="text-left">
              <span class="font-mono font-black text-lg text-pink-700 dark:text-pink-400">
                {{ p.basePrice | number:'1.2-2' }} {{ '' | storeCurrency }}
              </span>
            </div>
          </div>

          <!-- Sizes Matrix -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-xs">
              <label class="font-bold text-gray-800 dark:text-gray-200">
                1. اختر المقاس (Size):
              </label>
              <span class="text-[10px] text-gray-500">المخزون الفعلي موضح بجانب كل مقاس</span>
            </div>

            <div class="grid grid-cols-4 sm:grid-cols-6 gap-2">
              @for (s of p.availableSizes; track s.size) {
                <button
                  type="button"
                  (click)="s.stock > 0 && selectedSize.set(s.size)"
                  [disabled]="s.stock <= 0"
                  [ngClass]="[
                    selectedSize() === s.size ? 'bg-pink-600 text-white font-black ring-2 ring-pink-500 shadow-sm' :
                    s.stock > 0 ? 'bg-white dark:bg-[#1E2226] text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-gray-800 hover:bg-pink-50' :
                    'bg-gray-100 dark:bg-[#25292E] text-gray-400 border border-gray-200 dark:border-gray-800 opacity-60 cursor-not-allowed line-through'
                  ]"
                  class="p-2 rounded-xl text-center transition-all flex flex-col items-center justify-center min-h-[48px] cursor-pointer"
                  [attr.data-testid]="'size-btn-' + s.size"
                >
                  <span class="text-sm font-bold">{{ s.size }}</span>
                  <span class="text-[9px] mt-0.5" [ngClass]="selectedSize() === s.size ? 'text-white' : s.stock > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'">
                    {{ s.stock > 0 ? '(' + s.stock + ')' : 'نفد' }}
                  </span>
                </button>
              }
            </div>
          </div>

          <!-- Color Swatches Matrix -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-xs">
              <label class="font-bold text-gray-800 dark:text-gray-200">
                2. اختر اللون (Color):
              </label>
              <span class="text-[11px] font-bold text-pink-700 dark:text-pink-400">
                اللون المختار: {{ selectedColor()?.name || 'يرجى الاختيار' }}
              </span>
            </div>

            <div class="flex flex-wrap items-center gap-2.5 p-2.5 rounded-xl bg-gray-50 dark:bg-[#25292E] border border-gray-200 dark:border-gray-800">
              @for (c of p.availableColors; track c.name) {
                <button
                  type="button"
                  (click)="selectedColor.set(c)"
                  [ngClass]="selectedColor()?.name === c.name ? 'ring-2 ring-offset-2 ring-pink-500 scale-105' : 'hover:scale-105'"
                  class="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-[#1E2226] border border-gray-200 dark:border-gray-700 transition-all cursor-pointer"
                >
                  <span
                    class="w-4 h-4 rounded-full border border-gray-300 dark:border-gray-600 shadow-sm flex-shrink-0"
                    [style.backgroundColor]="c.hex"
                  ></span>
                  <span class="font-bold text-xs text-gray-800 dark:text-gray-200">{{ c.name }}</span>
                </button>
              }
            </div>
          </div>

          <!-- Generated SKU Barcode & 14-Day Return Notice -->
          <div class="p-3 rounded-xl bg-gray-50 dark:bg-[#25292E] border border-gray-200 dark:border-gray-800 space-y-1.5">
            <div class="flex items-center justify-between">
              <span class="text-[11px] text-gray-600 dark:text-gray-400 font-semibold">باركود القطعة الفريد (SKU):</span>
              <span class="font-mono font-bold text-xs px-2 py-0.5 rounded bg-white dark:bg-[#1C1F23] border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-gray-100">
                {{ computedSku() }}
              </span>
            </div>
            <div class="text-[10px] text-gray-500 flex items-center gap-1.5 pt-1 border-t border-gray-200 dark:border-gray-800">
              <span>🏷️</span>
              <span>سياسة الاسترجاع: يحق للعميل الاستبدال أو الاسترجاع خلال 14 يوماً مع الحفاظ على بطاقة السعر وحالة القطعة.</span>
            </div>
          </div>

          <!-- Quantity Counter & Confirm Action -->
          <div class="flex items-center justify-between pt-2 border-t border-gray-200 dark:border-gray-800">
            <div class="flex items-center gap-2">
              <span class="font-bold text-gray-700 dark:text-gray-300">الكمية:</span>
              <div class="flex items-center rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#1E2226]">
                <button
                  type="button"
                  (click)="quantity.set(Math.max(1, quantity() - 1))"
                  class="w-7 h-7 flex items-center justify-center font-bold text-sm text-gray-600 hover:bg-gray-100 dark:hover:bg-[#25292E] rounded-r-lg"
                >
                  -
                </button>
                <span class="w-8 text-center font-mono font-bold text-xs">{{ quantity() }}</span>
                <button
                  type="button"
                  (click)="quantity.set(quantity() + 1)"
                  class="w-7 h-7 flex items-center justify-center font-bold text-sm text-gray-600 hover:bg-gray-100 dark:hover:bg-[#25292E] rounded-l-lg"
                >
                  +
                </button>
              </div>
            </div>

            <div class="flex items-center gap-2">
              <app-button variant="outline" (btnClick)="onClose()">
                إلغاء
              </app-button>
              <app-button
                variant="primary"
                [disabled]="!selectedSize() || !selectedColor()"
                (btnClick)="confirmSelection()"
              >
                <div class="flex items-center gap-2 font-bold">
                  <span>إضافة للسلة</span>
                  <span class="font-mono">({{ (product()!.basePrice * quantity()) | number:'1.2-2' }} ج)</span>
                </div>
              </app-button>
            </div>
          </div>
        </div>
      }
    </app-modal>
  `
})
export class FashionVariantModalComponent {
  readonly isOpen = input<boolean>(false);
  readonly product = input<FashionProductModel | null>(null);

  readonly variantSelected = output<AddedFashionVariant>();
  readonly closed = output<void>();

  readonly selectedSize = signal<string | null>(null);
  readonly selectedColor = signal<{ name: string; hex: string } | null>(null);
  readonly quantity = signal<number>(1);
  readonly Math = Math;

  readonly computedSku = computed(() => {
    const p = this.product();
    if (!p) return '';
    const size = this.selectedSize() || 'SIZE';
    const color = this.selectedColor()?.name || 'COL';
    return `${p.baseSku}-${size}-${color}`;
  });

  onClose(): void {
    this.closed.emit();
  }

  confirmSelection(): void {
    const p = this.product();
    const size = this.selectedSize();
    const color = this.selectedColor();
    if (!p || !size || !color) return;

    const attributes = {
      variantSku: this.computedSku(),
      size,
      color: color.name,
      colorHex: color.hex,
      returnEligibleDays: 14
    };

    this.variantSelected.emit({
      productId: p.id,
      productName: p.name,
      sellingPrice: p.basePrice,
      quantity: this.quantity(),
      size,
      color: color.name,
      sku: this.computedSku(),
      attributesJson: JSON.stringify(attributes)
    });

    this.onClose();
  }
}
