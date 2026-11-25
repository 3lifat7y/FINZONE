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
import { CartLineItem, PosCatalogItemDto } from '../../../core/models/pos.models';
import { parseProductAttributes } from '../../../core/models/product-attributes.models';

import { StoreCurrencyPipe } from '../../../shared/pipes/store-currency.pipe';
export interface QuickKeyItem {
  id: number;
  name: string;
  price: number;
  icon: string;
  barcode?: string;
  category: string;
}

export interface ScaleProductOption {
  id: number;
  name: string;
  pricePerKg: number;
  icon: string;
  defaultTareGrams: number;
  pluCode?: string;
}

@Component({
  selector: 'app-retail-food-toolbar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, DecimalPipe, FormsModule, ModalComponent, ButtonComponent, StoreCurrencyPipe],
  template: `
    <div class="flex flex-col gap-2.5 p-3 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm select-none" dir="rtl">
      <!-- Section Title & Status -->
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex items-center gap-2">
          <span class="text-base">🛒</span>
          <span class="font-bold text-[#111315] dark:text-[#F3F5F3]">أدوات السوبرماركت والميزان</span>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            (click)="openScaleModal()"
            class="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
            data-testid="open-scale-modal-btn"
          >
            <span>⚖️</span>
            <span>قراءة ميزان الكاونتر ({{ scaleProducts().length }})</span>
          </button>
          <button
            type="button"
            (click)="isQuickKeysOpen.set(!isQuickKeysOpen())"
            class="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F3F5F3] font-bold text-xs border border-[#D0DCD2] dark:border-[#2D3339] flex items-center gap-1 cursor-pointer"
          >
            <span>المتفرقات السريعة ({{ quickKeys().length }})</span>
            <span>{{ isQuickKeysOpen() ? '▲' : '▾' }}</span>
          </button>
        </div>
      </div>

      <!-- Collapsible Quick Keys Button Strip populated from real DB items -->
      @if (isQuickKeysOpen()) {
        @if (quickKeys().length === 0) {
          <div class="p-3 rounded-xl bg-gray-50 dark:bg-[#25292E] text-[11px] text-[#555E57] dark:text-[#9DA4A0] text-center border border-dashed border-[#D0DCD2] dark:border-[#2D3339]">
            لم يتم تثبيت أي أصناف في المتفرقات السريعة بعد (فعّل خيار "تثبيت في شريط المتفرقات السريعة" أثناء إضافة الصنف).
          </div>
        } @else {
          <div class="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2 pt-2 border-t border-[#EAEFEA] dark:border-[#282E34] animate-fade-in">
            @for (qk of quickKeys(); track qk.id) {
              <button
                type="button"
                (click)="addQuickItem(qk)"
                class="p-2 rounded-xl bg-gray-50 dark:bg-[#25292E] hover:bg-emerald-50 dark:hover:bg-[#2D3339] border border-gray-200 dark:border-gray-800 hover:border-emerald-500 text-right transition-all flex flex-col justify-between min-h-[58px] active:scale-95 cursor-pointer"
                [attr.data-testid]="'quick-key-' + qk.id"
                [title]="qk.name + ' - ' + qk.price"
              >
                <div class="flex items-center justify-between w-full">
                  <span class="text-base">{{ qk.icon }}</span>
                  <span class="font-mono text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                    {{ qk.price | number:'1.0-2' }}ج
                  </span>
                </div>
                <span class="text-xs sm:text-[13px] font-extrabold text-[#111315] dark:text-white truncate w-full mt-1">
                  {{ qk.name }}
                </span>
              </button>
            }
          </div>
        }
      }

      <!-- Interactive Scale Weighing Modal -->
      <app-modal
        [isOpen]="isScaleModalOpen()"
        title="ميزان الكاونتر المباشر - وزن الأصناف بالجرام والكيلو"
        size="md"
        (closed)="isScaleModalOpen.set(false)"
      >
        <div class="space-y-4 select-none text-xs" dir="rtl">
          @if (scaleProducts().length === 0) {
            <div class="p-6 text-center space-y-2 text-gray-500 dark:text-gray-400">
              <p class="font-bold text-sm text-gray-800 dark:text-gray-200">لا توجد أصناف ميزان مسجلة</p>
              <p>أضف صنفاً غذائياً وفعّل خيار "صنف ميزان (يُباع بالوزن)" مع كود PLU ليظهر هنا.</p>
            </div>
          } @else {
            <!-- Step 1: Select Scale Product -->
            <div>
              <label class="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">اختر صنف الميزان:</label>
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                @for (prod of scaleProducts(); track prod.id) {
                  <button
                    type="button"
                    (click)="selectScaleProduct(prod)"
                    [ngClass]="selectedScaleProduct()?.id === prod.id ? 'bg-emerald-600 text-white font-bold ring-2 ring-emerald-500' : 'bg-gray-50 dark:bg-[#25292E] text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-gray-800 hover:bg-gray-100'"
                    class="p-2 rounded-xl text-right flex flex-col justify-between transition-all cursor-pointer"
                  >
                    <div class="flex items-center gap-1">
                      <span class="text-base">{{ prod.icon }}</span>
                      <span class="truncate font-bold text-[11px]">{{ prod.name }}</span>
                    </div>
                    <span class="font-mono text-[10px] opacity-90 mt-1">
                      {{ prod.pricePerKg }} ج/كجم
                      @if (prod.pluCode) { • PLU: {{ prod.pluCode }} }
                    </span>
                  </button>
                }
              </div>
            </div>

            <!-- Step 2: Live Weight Display & Tare Adjustment -->
            @if (selectedScaleProduct()) {
              <div class="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-3">
                <div class="flex items-center justify-between">
                  <div>
                    <span class="text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold">سعر الكيلو المعتمد:</span>
                    <div class="font-mono font-black text-base text-emerald-900 dark:text-emerald-200">
                      {{ selectedScaleProduct()?.pricePerKg | number:'1.2-2' }} {{ '' | storeCurrency }} / كجم
                    </div>
                  </div>
                  <div class="text-left">
                    <span class="text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold">إجمالي الصنف الموزون:</span>
                    <div class="font-mono font-black text-xl text-emerald-700 dark:text-emerald-400">
                      {{ computedScaleTotal() | number:'1.2-2' }} ج
                    </div>
                  </div>
                </div>

                <!-- Live Weight Display & Quick Presets -->
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between text-[11px]">
                    <span class="font-bold text-gray-700 dark:text-gray-300">الوزن الصافي (كجم):</span>
                    <span class="text-[10px] text-gray-500">خصم العبوة الفارغة (Tare): {{ currentTareGrams }} جم</span>
                  </div>

                  <div class="flex items-center gap-2">
                    <input
                      type="number"
                      step="0.005"
                      min="0.010"
                      max="100.000"
                      [(ngModel)]="currentWeightKg"
                      class="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#1E2226] border border-emerald-400 dark:border-emerald-700 text-lg font-mono font-black text-center text-emerald-800 dark:text-emerald-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <span class="font-bold text-sm text-gray-500">كجم</span>
                  </div>

                  <!-- Weight Quick Presets -->
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
                    <button type="button" (click)="setWeight(0.125)" class="min-h-[38px] py-1.5 px-2 rounded-lg bg-white dark:bg-[#1E2226] border border-gray-200 dark:border-gray-800 font-bold text-[11px] hover:bg-gray-50 cursor-pointer">
                      ثمن كيلو (125جم)
                    </button>
                    <button type="button" (click)="setWeight(0.250)" class="min-h-[38px] py-1.5 px-2 rounded-lg bg-white dark:bg-[#1E2226] border border-gray-200 dark:border-gray-800 font-bold text-[11px] hover:bg-gray-50 cursor-pointer">
                      ربع كيلو (250جم)
                    </button>
                    <button type="button" (click)="setWeight(0.500)" class="min-h-[38px] py-1.5 px-2 rounded-lg bg-white dark:bg-[#1E2226] border border-gray-200 dark:border-gray-800 font-bold text-[11px] hover:bg-gray-50 cursor-pointer">
                      نصف كيلو (500جم)
                    </button>
                    <button type="button" (click)="setWeight(1.000)" class="min-h-[38px] py-1.5 px-2 rounded-lg bg-white dark:bg-[#1E2226] border border-gray-200 dark:border-gray-800 font-bold text-[11px] hover:bg-gray-50 cursor-pointer">
                      1 كيلو (1000جم)
                    </button>
                  </div>
                </div>
              </div>

              <!-- Footer Confirm Button -->
              <div class="flex items-center justify-between pt-2 border-t border-gray-200 dark:border-gray-800">
                <app-button variant="outline" (btnClick)="isScaleModalOpen.set(false)">
                  إلغاء
                </app-button>
                <app-button variant="primary" (btnClick)="confirmScaleAddition()">
                  <div class="flex items-center gap-2 font-bold">
                    <span>إضافة الوزن للسلة</span>
                    <span class="font-mono">({{ computedScaleTotal() | number:'1.2-2' }} ج)</span>
                  </div>
                </app-button>
              </div>
            }
          }
        </div>
      </app-modal>
    </div>
  `
})
export class RetailFoodToolbarComponent {
  readonly cartItems = input<CartLineItem[]>([]);
  readonly catalogItems = input<PosCatalogItemDto[]>([]);

  readonly quickItemAdded = output<QuickKeyItem>();
  readonly scaleItemAdded = output<{
    productId: number;
    productName: string;
    sellingPrice: number;
    weightKg: number;
    attributesJson: string;
  }>();

  readonly isQuickKeysOpen = signal<boolean>(false);
  readonly isScaleModalOpen = signal<boolean>(false);
  readonly selectedScaleProduct = signal<ScaleProductOption | null>(null);
  currentWeightKg = 0.500;
  currentTareGrams = 0;

  readonly quickKeys = computed<QuickKeyItem[]>(() => {
    return (this.catalogItems() || [])
      .filter((item) => {
        const attrs = parseProductAttributes(item.attributesJson);
        return !!attrs.isQuickKey;
      })
      .map((item) => ({
        id: item.id,
        name: item.name,
        price: item.sellingPrice,
        icon: '⚡',
        barcode: item.barcodeNumber || undefined,
        category: item.categoryName || 'عام'
      }));
  });

  readonly scaleProducts = computed<ScaleProductOption[]>(() => {
    return (this.catalogItems() || [])
      .filter((item) => {
        const attrs = parseProductAttributes(item.attributesJson);
        return !!attrs.isScaleItem;
      })
      .map((item) => {
        const attrs = parseProductAttributes(item.attributesJson);
        return {
          id: item.id,
          name: item.name,
          pricePerKg: item.sellingPrice,
          icon: '⚖️',
          defaultTareGrams: Number(attrs.defaultTareGrams) || 0,
          pluCode: attrs.pluCode || undefined
        };
      });
  });

  readonly computedScaleTotal = computed(() => {
    const prod = this.selectedScaleProduct();
    if (!prod) return 0;
    const weight = Math.max(0.001, Number(this.currentWeightKg) || 0);
    return Math.round(weight * prod.pricePerKg * 100) / 100;
  });

  addQuickItem(item: QuickKeyItem): void {
    this.quickItemAdded.emit(item);
  }

  openScaleModal(): void {
    const list = this.scaleProducts();
    const first = list[0] || null;
    this.selectedScaleProduct.set(first);
    this.currentWeightKg = 0.500;
    this.currentTareGrams = first?.defaultTareGrams || 0;
    this.isScaleModalOpen.set(true);
  }

  selectScaleProduct(prod: ScaleProductOption): void {
    this.selectedScaleProduct.set(prod);
    this.currentTareGrams = prod.defaultTareGrams;
  }

  setWeight(kg: number): void {
    this.currentWeightKg = kg;
  }

  confirmScaleAddition(): void {
    const prod = this.selectedScaleProduct();
    if (!prod) return;

    const weight = Math.max(0.001, Number(this.currentWeightKg) || 0);
    const attributes = {
      isScaleItem: true,
      weightKg: weight,
      tareGrams: this.currentTareGrams,
      pricePerKg: prod.pricePerKg
    };

    this.scaleItemAdded.emit({
      productId: prod.id,
      productName: prod.name,
      sellingPrice: prod.pricePerKg,
      weightKg: weight,
      attributesJson: JSON.stringify(attributes)
    });

    this.isScaleModalOpen.set(false);
  }
}
