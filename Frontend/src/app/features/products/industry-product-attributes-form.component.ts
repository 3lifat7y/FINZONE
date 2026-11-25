import {
  Component,
  ChangeDetectionStrategy,
  computed,
  effect,
  inject,
  input,
  OnInit,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IndustrySpecializationService } from '../../core/services/industry-specialization.service';
import {
  FashionColorOption,
  FashionVariantSku,
  ProductAttributesPayload,
  ProductKind,
  RestaurantSizeOption,
  parseProductAttributes,
  serializeProductAttributes
} from '../../core/models/product-attributes.models';
import { normalizeIndustryCode } from '../../core/services/industry-context.service';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
export interface IndustryAttributesChangeEvent {
  attributesJson: string | null;
  productKind: ProductKind;
  allowOpenPrice: boolean;
  externalBarcode: string | null;
}

const DEFAULT_FASHION_COLORS: FashionColorOption[] = [
  { name: 'أسود', hex: '#111827' },
  { name: 'أبيض', hex: '#F9FAFB' },
  { name: 'كحلي', hex: '#1E3A8A' },
  { name: 'بيج', hex: '#D6C7B2' },
  { name: 'أحمر', hex: '#DC2626' },
  { name: 'زيتي', hex: '#3F6212' }
];

const DEFAULT_MODIFIER_GROUPS = [
  'إضافات الجبنة',
  'الصوصات الجانبية',
  'درجة التسوية',
  'مشروب ومقرمشات'
];

const RESTAURANT_ICONS = ['🍔', '🍕', '🍗', '🥗', '🌯', '🥤', '☕', '🍰'];

/**
 * Dynamic Industry Product Attributes Sub-Form
 * Renders strictly the commercial/technical fields matching the authenticated tenant's industry code
 * and emits compact serialized AttributesJson + DEC-03/DEC-11 behavioral flags.
 */
@Component({
  selector: 'app-industry-product-attributes-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, StoreCurrencyPipe],
  template: `
    @if (normalizedIndustry()) {
      <div class="p-4 sm:p-5 rounded-xl bg-[#F8FAF8] dark:bg-[#16191D] border border-[#D0DCD2] dark:border-[#2D3339] space-y-4 select-none" dir="rtl">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#D0DCD2] dark:border-[#2D3339] pb-3">
          <div class="flex items-center gap-2">
            <span class="text-base">{{ sectionHeader().icon }}</span>
            <div>
              <h3 class="text-xs sm:text-sm font-bold text-[#111315] dark:text-[#E9FF78]">{{ sectionHeader().title }}</h3>
              <p class="text-[11px] text-[#555E57] dark:text-[#9DA4A0]">{{ sectionHeader().subtitle }}</p>
            </div>
          </div>
          <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-[#25292E] border border-amber-300 dark:border-[#E9FF78]/40 text-amber-800 dark:text-[#E9FF78]">
            تخصيص قطاع: {{ sectionHeader().badge }}
          </span>
        </div>

        <!-- 2.1 RESTAURANT_CAFE -->
        @if (normalizedIndustry() === 'RESTAURANT_CAFE') {
          <div class="space-y-4 text-xs" data-testid="industry-form-RESTAURANT_CAFE">
            <!-- ProductKind Switcher -->
            <div>
              <label class="block text-[#111315] dark:text-[#F3F5F3] font-semibold mb-1.5">طبيعة البند في المطعم / الكافيه</label>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  (click)="setProductKind('MenuDish')"
                  [ngClass]="productKind() === 'MenuDish' ? 'bg-amber-50 dark:bg-amber-900/30 border-amber-500 text-amber-950 dark:text-[#E9FF78] ring-1 ring-amber-500/40 shadow-sm' : 'bg-white dark:bg-[#25292E] border-[#D0DCD2] dark:border-[#2D3339] text-[#555E57] dark:text-[#9DA4A0] hover:bg-[#F3F5F3] dark:hover:bg-[#2D3339]'"
                  class="p-3 rounded-xl border text-right transition-all cursor-pointer"
                  data-testid="kind-menu-dish-btn"
                >
                  <div class="font-bold text-sm">🍽️ وجبة / مشروب منيو (بيع مباشر)</div>
                  <div class="text-[11px] opacity-85 mt-0.5">يُحضّر حسب الطلب ولا يشترط فاتورة توريد مسبقة (معفى من DEC-11)</div>
                </button>
                <button
                  type="button"
                  (click)="setProductKind('StockItem')"
                  [ngClass]="productKind() === 'StockItem' ? 'bg-amber-50 dark:bg-amber-900/30 border-amber-500 text-amber-950 dark:text-[#E9FF78] ring-1 ring-amber-500/40 shadow-sm' : 'bg-white dark:bg-[#25292E] border-[#D0DCD2] dark:border-[#2D3339] text-[#555E57] dark:text-[#9DA4A0] hover:bg-[#F3F5F3] dark:hover:bg-[#2D3339]'"
                  class="p-3 rounded-xl border text-right transition-all cursor-pointer"
                  data-testid="kind-stock-item-btn"
                >
                  <div class="font-bold text-sm">📦 خامة مخزنية / مشروب معبأ</div>
                  <div class="text-[11px] opacity-85 mt-0.5">يخضع للجرد والمشتريات والخصم المخزني (مثل المياه الغازية)</div>
                </button>
              </div>
            </div>

            <!-- Station & Touch Icon & Best Seller -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-[#555E57] dark:text-[#9DA4A0] font-medium mb-1.5">محطة التحضير (شاشة المطبخ KDS)</label>
                <select
                  [ngModel]="preparationStation()"
                  (ngModelChange)="onRestaurantFieldChange('station', $event)"
                  class="w-full rounded-lg bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 dark:focus:ring-[#E9FF78]"
                >
                  <option value="HotKitchen">المطبخ الساخن (HotKitchen)</option>
                  <option value="ColdBar">بار العصائر والكافيه (ColdBar)</option>
                  <option value="Bakery">المخبوزات والحلويات (Bakery)</option>
                  <option value="Grill">قسم المشويات (Grill)</option>
                </select>
              </div>

              <div>
                <label class="block text-[#555E57] dark:text-[#9DA4A0] font-medium mb-1.5">أيقونة العرض في شبكة اللمس + التثبيت</label>
                <div class="flex flex-wrap items-center gap-1.5">
                  @for (ic of restaurantIcons; track ic) {
                    <button
                      type="button"
                      (click)="onRestaurantFieldChange('icon', ic)"
                      [ngClass]="selectedIcon() === ic ? 'ring-2 ring-amber-500 dark:ring-[#E9FF78] bg-amber-50 dark:bg-[#2D3339] border-amber-400' : 'bg-white dark:bg-[#25292E] border-[#D0DCD2] dark:border-[#2D3339] hover:bg-[#F3F5F3] dark:hover:bg-[#2D3339]'"
                      class="w-8 h-8 rounded-lg border flex items-center justify-center text-base cursor-pointer transition-colors"
                    >
                      {{ ic }}
                    </button>
                  }
                  <label class="inline-flex items-center gap-1.5 mr-auto px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] cursor-pointer">
                    <input
                      type="checkbox"
                      [ngModel]="isBestSeller()"
                      (ngModelChange)="onRestaurantFieldChange('bestSeller', $event)"
                      class="accent-amber-600 dark:accent-[#E9FF78]"
                    />
                    <span class="text-[11px] font-bold text-amber-800 dark:text-[#E9FF78]">الأكثر طلباً ⭐</span>
                  </label>
                </div>
              </div>
            </div>

            <!-- Dynamic Sizes Table -->
            <div class="space-y-2 p-3 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339]">
              <div class="flex items-center justify-between">
                <span class="font-bold text-[#111315] dark:text-[#F3F5F3]">جدول الأحجام والأسعار الإضافية</span>
                <button
                  type="button"
                  (click)="addRestaurantSize()"
                  class="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white dark:bg-[#E9FF78] dark:text-[#111315] dark:hover:bg-[#d8f060] font-bold text-[11px] cursor-pointer transition-colors"
                >
                  + إضافة حجم
                </button>
              </div>
              @if (restaurantSizes().length === 0) {
                <p class="text-[11px] text-[#555E57] dark:text-[#9DA4A0]">لا توجد أحجام مخصصة بعد (يُباع الصنف بالسعر الأساسي فقط).</p>
              } @else {
                <div class="space-y-2">
                  @for (sz of restaurantSizes(); track $index; let idx = $index) {
                    <div class="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        [ngModel]="sz.name"
                        (ngModelChange)="updateRestaurantSize(idx, 'name', $event)"
                        placeholder="مثال: وسط / جامبو"
                        class="col-span-6 rounded-lg bg-[#F8FAF8] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        min="0"
                        step="1"
                        [ngModel]="sz.extraPrice"
                        (ngModelChange)="updateRestaurantSize(idx, 'extraPrice', $event)"
                        placeholder="فرق السعر (+{{ '' | storeCurrency }})"
                        class="col-span-4 rounded-lg bg-[#F8FAF8] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-amber-800 dark:text-[#E9FF78] font-mono font-bold px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        (click)="removeRestaurantSize(idx)"
                        class="col-span-2 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 hover:bg-red-600 hover:text-white text-[11px] font-bold cursor-pointer transition-colors"
                      >
                        حذف
                      </button>
                    </div>
                  }
                </div>
              }
            </div>

            <!-- Allowed Modifier Groups -->
            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <label class="block text-[#555E57] dark:text-[#9DA4A0] font-medium">مجموعات الإضافات المسموحة (Modifiers)</label>
                <button
                  type="button"
                  (click)="navigateToModifiers()"
                  class="text-[11px] font-bold text-amber-700 dark:text-[#E9FF78] hover:underline cursor-pointer"
                >
                  إدارة مجموعات الإضافات والأسعار ↗
                </button>
              </div>
              <div class="flex flex-wrap gap-2">
                @for (grp of modifierCatalog(); track grp) {
                  <button
                    type="button"
                    (click)="toggleModifierGroup(grp)"
                    [ngClass]="selectedModifierGroups().includes(grp) ? 'bg-amber-500 text-white border-amber-600 dark:bg-[#E9FF78] dark:text-[#111315] dark:border-[#E9FF78] font-bold shadow-xs' : 'bg-white dark:bg-[#25292E] text-[#111315] dark:text-[#F3F5F3] border-[#D0DCD2] dark:border-[#2D3339] hover:bg-[#F3F5F3] dark:hover:bg-[#2D3339]'"
                    class="px-3 py-1.5 rounded-full border text-[11px] transition-colors cursor-pointer"
                  >
                    {{ selectedModifierGroups().includes(grp) ? '✓ ' : '+ ' }}{{ grp }}
                  </button>
                }
              </div>
            </div>
          </div>
        }

        <!-- 2.2 RETAIL_FOOD (Supermarket & Roastery) -->
        @if (normalizedIndustry() === 'RETAIL_FOOD') {
          <div class="space-y-4 text-xs" data-testid="industry-form-RETAIL_FOOD">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1.5">وحدة القياس الأساسية</label>
                <select
                  [ngModel]="unitOfMeasure()"
                  (ngModelChange)="setFoodField('unitOfMeasure', $event)"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
                >
                  <option value="قطعة">قطعة</option>
                  <option value="علبة">علبة</option>
                  <option value="كيلو">كيلو (Kg)</option>
                  <option value="جرام">جرام (g)</option>
                  <option value="عبوة">عبوة / كيس</option>
                </select>
              </div>

              @if (mode() === 'create') {
                <div>
                  <label class="block text-[#B9AFC2] font-medium mb-1.5">
                    الباركود التجاري المطبوع <span class="text-[10px] text-[#8E829B]">(اختياري - EAN-13)</span>
                  </label>
                  <input
                    type="text"
                    [ngModel]="externalBarcode()"
                    (ngModelChange)="onExternalBarcodeChange($event)"
                    placeholder="امسح الباركود على العبوة أو اتركه فارغاً لتوليد Code 128"
                    class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] font-mono px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
                  />
                </div>
              }
            </div>

            <div class="flex flex-wrap gap-3">
              <label class="flex items-center gap-2 p-2.5 rounded-xl bg-[#30213D]/60 border border-[#453157] cursor-pointer">
                <input
                  type="checkbox"
                  [ngModel]="isScaleItem()"
                  (ngModelChange)="setFoodField('isScaleItem', $event)"
                  class="accent-[#10B981]"
                />
                <span class="font-bold text-[#6EE7B7]">⚖️ صنف ميزان (يُباع بالوزن العشري)</span>
              </label>

              <label class="flex items-center gap-2 p-2.5 rounded-xl bg-[#30213D]/60 border border-[#453157] cursor-pointer">
                <input
                  type="checkbox"
                  [ngModel]="requiresExpiryTracking()"
                  (ngModelChange)="setFoodField('requiresExpiryTracking', $event)"
                  class="accent-[#F2BE45]"
                />
                <span class="font-semibold text-[#F4EFF8]">📅 يتطلب تتبع تاريخ صلاحية عند التوريد</span>
              </label>

              <label class="flex items-center gap-2 p-2.5 rounded-xl bg-[#30213D]/60 border border-[#453157] cursor-pointer">
                <input
                  type="checkbox"
                  [ngModel]="isQuickKey()"
                  (ngModelChange)="setFoodField('isQuickKey', $event)"
                  class="accent-[#F2BE45]"
                />
                <span class="font-semibold text-[#F4EFF8]">⚡ تثبيت في شريط المتفرقات السريعة</span>
              </label>
            </div>

            @if (isScaleItem()) {
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3 rounded-xl bg-emerald-50 border border-emerald-300 dark:bg-[#065F46]/20 dark:border-[#10B981]/50">
                <div>
                  <label class="block text-emerald-800 dark:text-[#6EE7B7] font-medium mb-1">كود الميزان (PLU Code)</label>
                  <input
                    type="text"
                    maxlength="20"
                    [ngModel]="pluCode()"
                    (ngModelChange)="setFoodField('pluCode', $event)"
                    placeholder="مثال: 20105"
                    class="w-full rounded-lg bg-white border border-emerald-300 text-slate-900 dark:bg-[#1C1426] dark:border-[#10B981]/40 dark:text-[#F4EFF8] font-mono px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label class="block text-emerald-800 dark:text-[#6EE7B7] font-medium mb-1">وزن العبوة الفارغة الافتراضي (Tare بالجرام)</label>
                  <input
                    type="number"
                    min="0"
                    [ngModel]="defaultTareGrams()"
                    (ngModelChange)="setFoodField('defaultTareGrams', $event)"
                    placeholder="مثال: 15"
                    class="w-full rounded-lg bg-white border border-emerald-300 text-slate-900 dark:bg-[#1C1426] dark:border-[#10B981]/40 dark:text-[#F4EFF8] font-mono px-3 py-2 text-xs"
                  />
                </div>
              </div>
            }
          </div>
        }

        <!-- 2.3 RETAIL_FASHION (Apparel & Footwear) -->
        @if (normalizedIndustry() === 'RETAIL_FASHION') {
          <div class="space-y-4 text-xs" data-testid="industry-form-RETAIL_FASHION">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">الماركة (Brand)</label>
                <input
                  type="text"
                  [ngModel]="fashionBrand()"
                  (ngModelChange)="setFashionField('brand', $event)"
                  placeholder="مثال: ZARA / Nike"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">كود الموديل (Style Code)</label>
                <input
                  type="text"
                  [ngModel]="styleCode()"
                  (ngModelChange)="setFashionField('styleCode', $event)"
                  placeholder="مثال: POLO-2026"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] font-mono px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">الموسم</label>
                <select
                  [ngModel]="season()"
                  (ngModelChange)="setFashionField('season', $event)"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs"
                >
                  <option value="صيفي">صيفي</option>
                  <option value="شتوي">شتوي</option>
                  <option value="ربيعي / خريفي">ربيعي / خريفي</option>
                  <option value="كل المواسم">كل المواسم</option>
                </select>
              </div>
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">الخامة (Material)</label>
                <input
                  type="text"
                  [ngModel]="material()"
                  (ngModelChange)="setFashionField('material', $event)"
                  placeholder="مثال: قطن 100% / جينز"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <!-- Variant Matrix Builder -->
            <div class="p-3 rounded-xl bg-[#30213D]/60 border border-[#453157] space-y-3">
              <div class="font-bold text-[#F4EFF8]">منشئ مصفوفة المقاسات والألوان (Variant Matrix Builder)</div>

              <!-- Sizes -->
              <div>
                <span class="text-[11px] text-[#B9AFC2] block mb-1.5">المقاسات المتوفرة:</span>
                <div class="flex flex-wrap gap-1.5">
                  @for (sz of fashionSizePresets; track sz) {
                    <button
                      type="button"
                      (click)="toggleFashionSize(sz)"
                      [ngClass]="selectedSizes().includes(sz) ? 'bg-pink-600 text-white font-bold' : 'bg-[#1C1426] text-[#B9AFC2] border border-[#453157]'"
                      class="px-2.5 py-1 rounded-lg text-[11px] cursor-pointer"
                    >
                      {{ sz }}
                    </button>
                  }
                </div>
              </div>

              <!-- Colors -->
              <div>
                <span class="text-[11px] text-[#B9AFC2] block mb-1.5">الألوان المتوفرة:</span>
                <div class="flex flex-wrap gap-2">
                  @for (col of fashionColorPresets; track col.name) {
                    <button
                      type="button"
                      (click)="toggleFashionColor(col)"
                      [ngClass]="isFashionColorSelected(col.name) ? 'ring-2 ring-pink-500 bg-[#453157] text-white' : 'bg-[#1C1426] text-[#B9AFC2] border border-[#453157]'"
                      class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] cursor-pointer"
                    >
                      <span class="w-3 h-3 rounded-full border border-white/40" [style.backgroundColor]="col.hex"></span>
                      <span>{{ col.name }}</span>
                    </button>
                  }
                </div>
              </div>

              @if (generatedVariants().length > 0) {
                <div class="pt-2 border-t border-[#453157]/70">
                  <div class="text-[11px] font-bold text-[#F2BE45] mb-1.5">
                    تم توليد {{ generatedVariants().length }} متغير (SKU فرعي):
                  </div>
                  <div class="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    @for (v of generatedVariants(); track v.sku) {
                      <span class="px-2 py-0.5 rounded bg-[#1C1426] border border-[#453157] font-mono text-[10px] text-[#F4EFF8]">
                        {{ v.size }} / {{ v.color }} ({{ v.sku }})
                      </span>
                    }
                  </div>
                </div>
              }
            </div>
          </div>
        }

        <!-- 2.4 HEALTHCARE_PHARMACY -->
        @if (normalizedIndustry() === 'HEALTHCARE_PHARMACY') {
          <div class="space-y-4 text-xs" data-testid="industry-form-HEALTHCARE_PHARMACY">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">الاسم العلمي / المادة الفعالة</label>
                <input
                  type="text"
                  [ngModel]="activeIngredient()"
                  (ngModelChange)="setPharmacyField('activeIngredient', $event)"
                  placeholder="مثال: Paracetamol + Caffeine"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">التركيز (mg / ml)</label>
                <input
                  type="text"
                  [ngModel]="concentration()"
                  (ngModelChange)="setPharmacyField('concentration', $event)"
                  placeholder="مثال: 500mg / 65mg"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">الشكل الصيدلاني</label>
                <select
                  [ngModel]="dosageForm()"
                  (ngModelChange)="setPharmacyField('dosageForm', $event)"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs"
                >
                  <option value="أقراص">أقراص (Tablets)</option>
                  <option value="كبسولات">كبسولات (Capsules)</option>
                  <option value="شراب">شراب (Syrup)</option>
                  <option value="أمبول / حقن">أمبول / حقن (Ampoule)</option>
                  <option value="كريم / مرهم">كريم / مرهم (Cream)</option>
                  <option value="قطرة / بخاخ">قطرة / بخاخ (Drops / Spray)</option>
                </select>
              </div>
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">الشركة المصنعة</label>
                <input
                  type="text"
                  [ngModel]="manufacturer()"
                  (ngModelChange)="setPharmacyField('manufacturer', $event)"
                  placeholder="مثال: GSK / Novartis"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <!-- Fractional Packaging + International Barcode -->
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">عدد الأشرطة في العلبة</label>
                <input
                  type="number"
                  min="1"
                  [ngModel]="stripsPerBox()"
                  (ngModelChange)="setPharmacyField('stripsPerBox', $event)"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] font-mono px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">عدد الأقراص في الشريط</label>
                <input
                  type="number"
                  min="1"
                  [ngModel]="tabsPerStrip()"
                  (ngModelChange)="setPharmacyField('tabsPerStrip', $event)"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] font-mono px-3 py-2 text-xs"
                />
              </div>

              @if (mode() === 'create') {
                <div>
                  <label class="block text-[#6EE7B7] font-medium mb-1">الباركود الدولي للدواء (EAN-13 / GS1)</label>
                  <input
                    type="text"
                    [ngModel]="externalBarcode()"
                    (ngModelChange)="onExternalBarcodeChange($event)"
                    placeholder="امسح باركود العلبة الآن (اختياري)"
                    class="w-full rounded-lg bg-[#1C1426] border border-[#10B981]/60 text-[#6EE7B7] font-mono px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#10B981]"
                    data-testid="pharmacy-external-barcode-input"
                  />
                </div>
              }
            </div>

            <div class="flex flex-wrap gap-3">
              <label class="flex items-center gap-2 p-2.5 rounded-xl bg-[#30213D]/60 border border-[#453157] cursor-pointer">
                <input
                  type="checkbox"
                  [ngModel]="requiresExpiryTracking()"
                  (ngModelChange)="setPharmacyField('requiresExpiryTracking', $event)"
                  class="accent-[#10B981]"
                />
                <span class="font-bold text-[#6EE7B7]">📅 يخضع لتاريخ صلاحية وتشغيلة إلزامية</span>
              </label>

              <label class="flex items-center gap-2 p-2.5 rounded-xl bg-[#30213D]/60 border border-[#453157] cursor-pointer">
                <input
                  type="checkbox"
                  [ngModel]="requiresPrescription()"
                  (ngModelChange)="setPharmacyField('requiresPrescription', $event)"
                  class="accent-[#F59E0B]"
                />
                <span class="font-bold text-[#FCD34D]">📋 يُصرف بروشتة طبية فقط</span>
              </label>
            </div>
          </div>
        }

        <!-- 2.5 ELECTRONICS -->
        @if (normalizedIndustry() === 'ELECTRONICS') {
          <div class="space-y-4 text-xs" data-testid="industry-form-ELECTRONICS">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">الماركة (Brand)</label>
                <input
                  type="text"
                  [ngModel]="elecBrand()"
                  (ngModelChange)="setElectronicsField('brand', $event)"
                  placeholder="مثال: Apple / Samsung / Dell"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">رقم الموديل (Model)</label>
                <input
                  type="text"
                  [ngModel]="elecModel()"
                  (ngModelChange)="setElectronicsField('model', $event)"
                  placeholder="مثال: A3293 / S928B"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] font-mono px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">الذاكرة (RAM)</label>
                <input
                  type="text"
                  [ngModel]="elecRam()"
                  (ngModelChange)="setElectronicsField('ram', $event)"
                  placeholder="مثال: 8GB / 16GB"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">التخزين (Storage)</label>
                <input
                  type="text"
                  [ngModel]="elecStorage()"
                  (ngModelChange)="setElectronicsField('storage', $event)"
                  placeholder="مثال: 256GB / 1TB"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">اللون</label>
                <input
                  type="text"
                  [ngModel]="elecColor()"
                  (ngModelChange)="setElectronicsField('color', $event)"
                  placeholder="مثال: تيتانيوم صحراوي"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">مدة الضمان (بالشهور)</label>
                <select
                  [ngModel]="warrantyMonths()"
                  (ngModelChange)="setElectronicsField('warrantyMonths', $event)"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs"
                >
                  <option [ngValue]="0">بدون ضمان</option>
                  <option [ngValue]="6">6 شهور</option>
                  <option [ngValue]="12">12 شهراً (سنة)</option>
                  <option [ngValue]="24">24 شهراً (سنتان)</option>
                  <option [ngValue]="36">36 شهراً (3 سنوات)</option>
                </select>
              </div>
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">اسم الوكيل المعتمد</label>
                <input
                  type="text"
                  [ngModel]="warrantyAgent()"
                  (ngModelChange)="setElectronicsField('warrantyAgent', $event)"
                  placeholder="مثال: الوكيل الرسمي / ضمان المتجر"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label class="block text-[#B9AFC2] font-medium mb-1">شروط الضمان المختصرة</label>
              <input
                type="text"
                [ngModel]="warrantyTerms()"
                (ngModelChange)="setElectronicsField('warrantyTerms', $event)"
                placeholder="مثال: يشمل عيوب الصناعة ولا يشمل الكسر أو السوائل"
                class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs"
              />
            </div>

            <label class="flex items-center gap-2 p-2.5 rounded-xl bg-[#30213D]/60 border border-[#453157] cursor-pointer w-fit">
              <input
                type="checkbox"
                [ngModel]="requiresSerial()"
                (ngModelChange)="setElectronicsField('requiresSerial', $event)"
                class="accent-[#F2BE45]"
              />
              <span class="font-bold text-[#F2BE45]">🔢 يتطلب تتبع سيريال / IMEI إلزامي لكل وحدة عند البيع</span>
            </label>
          </div>
        }

        <!-- 2.6 GENERAL_RETAIL -->
        @if (normalizedIndustry() === 'GENERAL_RETAIL') {
          <div class="space-y-4 text-xs" data-testid="industry-form-GENERAL_RETAIL">
            <div>
              <label class="block text-[#B9AFC2] font-semibold mb-1.5">نوع البند (سلعة أم خدمة فورية)</label>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  (click)="setProductKind('StockItem')"
                  [ngClass]="productKind() === 'StockItem' ? 'bg-indigo-600/25 border-indigo-400 text-[#C7D2FE]' : 'bg-[#30213D]/60 border-[#453157] text-[#B9AFC2]'"
                  class="p-3 rounded-xl border text-right transition-all cursor-pointer"
                  data-testid="retail-kind-stock-btn"
                >
                  <div class="font-bold text-sm">📦 سلعة مخزنية</div>
                  <div class="text-[11px] opacity-85 mt-0.5">بضاعة ملموسة تخضع للجرد والتوريد</div>
                </button>
                <button
                  type="button"
                  (click)="setProductKind('Service')"
                  [ngClass]="productKind() === 'Service' ? 'bg-indigo-600/25 border-indigo-400 text-[#C7D2FE]' : 'bg-[#30213D]/60 border-[#453157] text-[#B9AFC2]'"
                  class="p-3 rounded-xl border text-right transition-all cursor-pointer"
                  data-testid="retail-kind-service-btn"
                >
                  <div class="font-bold text-sm">🖨️ خدمة سريعة بدون مخزون (IsService)</div>
                  <div class="text-[11px] opacity-85 mt-0.5">تصوير، طباعة، أو تغليف هدايا (معفى من DEC-11)</div>
                </button>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <label class="block text-[#B9AFC2] font-medium mb-1">وحدة البيع</label>
                <select
                  [ngModel]="unitOfMeasure()"
                  (ngModelChange)="setGeneralUnit($event)"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs"
                >
                  <option value="قطعة">قطعة</option>
                  <option value="ورقة">ورقة</option>
                  <option value="علبة">علبة</option>
                  <option value="متر">متر</option>
                  <option value="خدمة">خدمة</option>
                </select>
              </div>

              <label class="flex items-center gap-2 p-3 rounded-xl bg-[#30213D]/60 border border-[#453157] cursor-pointer mt-4 sm:mt-0">
                <input
                  type="checkbox"
                  [ngModel]="allowOpenPrice()"
                  (ngModelChange)="setAllowOpenPrice($event)"
                  class="accent-[#F2BE45]"
                  data-testid="allow-open-price-checkbox"
                />
                <div>
                  <span class="font-bold text-[#F2BE45] block">تفعيل السعر المفتوح عند البيع (AllowOpenPrice)</span>
                  <span class="text-[10px] text-[#B9AFC2]">يسمح للكاشير بتحديد أو تعديل السعر أثناء البيع</span>
                </div>
              </label>
            </div>
          </div>
        }
      </div>
    }
  `
})
export class IndustryProductAttributesFormComponent implements OnInit {
  private readonly specService = inject(IndustrySpecializationService, { optional: true });
  private readonly router = inject(Router, { optional: true });
  readonly industryCode = input<string | null | undefined>('');
  readonly initialAttributesJson = input<string | null | undefined>(null);
  readonly mode = input<'create' | 'edit'>('create');

  readonly attributesChange = output<IndustryAttributesChangeEvent>();

  readonly normalizedIndustry = computed<string>(() => normalizeIndustryCode(this.industryCode()));

  readonly sectionHeader = computed(() => {
    switch (this.normalizedIndustry()) {
      case 'RESTAURANT_CAFE':
        return {
          icon: '🍔',
          title: 'خصائص المنيو والمطبخ التخصصية',
          subtitle: 'الأحجام، مجموعات الإضافات، محطة التحضير، وحالة التوريد',
          badge: 'المطاعم والكافيهات'
        };
      case 'RETAIL_FOOD':
        return {
          icon: '🛒',
          title: 'خصائص الميزان والصلاحية والوحدات',
          subtitle: 'أكواد PLU، وزن العبوة الفارغة، المتفرقات السريعة، والباركود الغذائي',
          badge: 'السوبرماركت والمحامص'
        };
      case 'RETAIL_FASHION':
        return {
          icon: '👔',
          title: 'خصائص الموديل ومصفوفة المقاسات والألوان',
          subtitle: 'كود الموديل، الموسم، الخامة، وتوليد رموز المتغيرات الفرعية',
          badge: 'الملابس والأزياء'
        };
      case 'HEALTHCARE_PHARMACY':
        return {
          icon: '💊',
          title: 'البيانات الدوائية والتجزئة والباركود الدولي',
          subtitle: 'المادة الفعالة، الشكل الصيدلاني، الأشرطة، الصلاحية، والباركود المطبوع',
          badge: 'الصيدليات والطبية'
        };
      case 'ELECTRONICS':
        return {
          icon: '📱',
          title: 'المواصفات الفنية، السيريال، وشهادة الضمان',
          subtitle: 'الماركة، الموديل، تتبع IMEI/Serial، ومدة ضمان الوكيل',
          badge: 'الإلكترونيات والأجهزة'
        };
      case 'GENERAL_RETAIL':
        return {
          icon: '📚',
          title: 'تصنيف السلعة/الخدمة والسعر المفتوح',
          subtitle: 'تمييز الخدمات بدون مخزون ووحدات البيع والسعر الحر',
          badge: 'التجزئة العامة والمكتبات'
        };
      default:
        return { icon: '🏷️', title: '', subtitle: '', badge: '' };
    }
  });

  // Behavioral flags
  readonly productKind = signal<ProductKind>('StockItem');
  readonly allowOpenPrice = signal<boolean>(false);
  readonly externalBarcode = signal<string>('');

  // Shared units
  readonly unitOfMeasure = signal<string>('قطعة');

  // Restaurant signals
  readonly restaurantIcons = RESTAURANT_ICONS;
  readonly apiModifierGroupNames = signal<string[]>([]);
  readonly modifierCatalog = computed<string[]>(() => {
    const apiNames = this.apiModifierGroupNames();
    const base = apiNames.length > 0 ? apiNames : DEFAULT_MODIFIER_GROUPS;
    const selected = this.selectedModifierGroups();
    const merged = [...base];
    for (const s of selected) {
      if (!merged.includes(s)) merged.push(s);
    }
    return merged;
  });
  readonly preparationStation = signal<string>('HotKitchen');
  readonly selectedIcon = signal<string>('🍔');
  readonly isBestSeller = signal<boolean>(false);
  readonly restaurantSizes = signal<RestaurantSizeOption[]>([]);
  readonly selectedModifierGroups = signal<string[]>([]);

  // Supermarket signals
  readonly isScaleItem = signal<boolean>(false);
  readonly pluCode = signal<string>('');
  readonly defaultTareGrams = signal<number>(0);
  readonly requiresExpiryTracking = signal<boolean>(false);
  readonly isQuickKey = signal<boolean>(false);

  // Fashion signals
  readonly fashionSizePresets = ['S', 'M', 'L', 'XL', 'XXL', '3XL', '38', '40', '42', '44'];
  readonly fashionColorPresets = DEFAULT_FASHION_COLORS;
  readonly fashionBrand = signal<string>('');
  readonly styleCode = signal<string>('');
  readonly season = signal<string>('كل المواسم');
  readonly material = signal<string>('');
  readonly selectedSizes = signal<string[]>([]);
  readonly selectedColors = signal<FashionColorOption[]>([]);

  readonly generatedVariants = computed<FashionVariantSku[]>(() => {
    const sizes = this.selectedSizes();
    const colors = this.selectedColors();
    if (sizes.length === 0 || colors.length === 0) return [];
    const prefix = (this.styleCode() || 'MOD').trim().toUpperCase().slice(0, 10);
    const list: FashionVariantSku[] = [];
    for (const sz of sizes) {
      for (const col of colors) {
        const colCode = col.hex.replace('#', '').slice(0, 4).toUpperCase();
        list.push({
          size: sz,
          color: col.name,
          colorHex: col.hex,
          sku: `${prefix}-${sz}-${colCode}`
        });
      }
    }
    return list;
  });

  // Pharmacy signals
  readonly activeIngredient = signal<string>('');
  readonly concentration = signal<string>('');
  readonly dosageForm = signal<string>('أقراص');
  readonly manufacturer = signal<string>('');
  readonly stripsPerBox = signal<number>(2);
  readonly tabsPerStrip = signal<number>(10);
  readonly requiresPrescription = signal<boolean>(false);

  // Electronics signals
  readonly elecBrand = signal<string>('');
  readonly elecModel = signal<string>('');
  readonly elecRam = signal<string>('');
  readonly elecStorage = signal<string>('');
  readonly elecColor = signal<string>('');
  readonly requiresSerial = signal<boolean>(true);
  readonly warrantyMonths = signal<number>(12);
  readonly warrantyAgent = signal<string>('');
  readonly warrantyTerms = signal<string>('');

  private hydratedKey = '';

  constructor() {
    effect(() => {
      const industry = this.normalizedIndustry();
      const rawJson = this.initialAttributesJson() || '';
      const mode = this.mode();
      const key = `${industry}::${mode}::${rawJson}`;

      if (!industry || key === this.hydratedKey) {
        return;
      }

      this.hydratedKey = key;
      this.hydrateFromInput(industry, rawJson, mode);
    }, { allowSignalWrites: true });
  }

  ngOnInit(): void {
    if (this.specService && this.normalizedIndustry() === 'RESTAURANT_CAFE') {
      this.specService.getModifierGroups(true).subscribe({
        next: (groups) => {
          if (Array.isArray(groups) && groups.length > 0) {
            this.apiModifierGroupNames.set(groups.map((g) => g.name));
          }
        }
      });
    }
  }

  navigateToModifiers(): void {
    this.router?.navigate(['/restaurant/modifiers']);
  }

  private hydrateFromInput(industry: string, rawJson: string, mode: 'create' | 'edit'): void {
    const attrs = parseProductAttributes(rawJson);

    // Defaults per industry when creating new item without initial JSON
    if (!rawJson && mode === 'create') {
      if (industry === 'RESTAURANT_CAFE') {
        this.productKind.set('MenuDish');
        this.preparationStation.set('HotKitchen');
        this.selectedIcon.set('🍔');
      } else {
        this.productKind.set('StockItem');
      }
      if (industry === 'HEALTHCARE_PHARMACY') {
        this.requiresExpiryTracking.set(true);
        this.stripsPerBox.set(2);
        this.tabsPerStrip.set(10);
      }
      if (industry === 'ELECTRONICS') {
        this.requiresSerial.set(true);
        this.warrantyMonths.set(12);
      }
      if (industry === 'GENERAL_RETAIL') {
        this.unitOfMeasure.set('قطعة');
      }
    } else {
      const parsedKind: ProductKind =
        attrs.productKind === 'MenuDish' || attrs.productKind === 'Service'
          ? attrs.productKind
          : attrs.isService
            ? 'Service'
            : industry === 'RESTAURANT_CAFE' && !attrs.productKind
              ? 'MenuDish'
              : 'StockItem';
      this.productKind.set(parsedKind);
      this.allowOpenPrice.set(!!attrs.allowOpenPrice);
      this.unitOfMeasure.set(attrs.unitOfMeasure || (parsedKind === 'Service' ? 'خدمة' : 'قطعة'));

      // Restaurant
      this.preparationStation.set(attrs.preparationStation || 'HotKitchen');
      this.selectedIcon.set(attrs.icon || '🍔');
      this.isBestSeller.set(!!attrs.isBestSeller);
      this.restaurantSizes.set(Array.isArray(attrs.sizes) ? attrs.sizes : []);
      this.selectedModifierGroups.set(Array.isArray(attrs.modifierGroups) ? attrs.modifierGroups : []);

      // Supermarket
      this.isScaleItem.set(!!attrs.isScaleItem);
      this.pluCode.set(attrs.pluCode || '');
      this.defaultTareGrams.set(attrs.defaultTareGrams || 0);
      this.requiresExpiryTracking.set(!!attrs.requiresExpiryTracking);
      this.isQuickKey.set(!!attrs.isQuickKey);

      // Fashion
      this.fashionBrand.set(attrs.brand || '');
      this.styleCode.set(attrs.styleCode || '');
      this.season.set(attrs.season || 'كل المواسم');
      this.material.set(attrs.material || '');
      this.selectedSizes.set(Array.isArray(attrs.availableSizes) ? attrs.availableSizes : []);
      this.selectedColors.set(Array.isArray(attrs.availableColors) ? attrs.availableColors : []);

      // Pharmacy
      this.activeIngredient.set(attrs.activeIngredient || '');
      this.concentration.set(attrs.concentration || '');
      this.dosageForm.set(attrs.dosageForm || 'أقراص');
      this.manufacturer.set(attrs.manufacturer || '');
      this.stripsPerBox.set(attrs.stripsPerBox || 2);
      this.tabsPerStrip.set(attrs.tabsPerStrip || 10);
      this.requiresPrescription.set(!!attrs.requiresPrescription);

      // Electronics
      this.elecBrand.set(attrs.brand || '');
      this.elecModel.set(attrs.model || '');
      this.elecRam.set(attrs.ram || '');
      this.elecStorage.set(attrs.storage || '');
      this.elecColor.set(attrs.color || '');
      this.requiresSerial.set(attrs.requiresSerial !== undefined ? !!attrs.requiresSerial : true);
      this.warrantyMonths.set(attrs.warrantyMonths !== undefined ? Number(attrs.warrantyMonths) : 12);
      this.warrantyAgent.set(attrs.warrantyAgent || '');
      this.warrantyTerms.set(attrs.warrantyTerms || '');
    }

    this.emitChange();
  }

  setProductKind(kind: ProductKind): void {
    this.productKind.set(kind);
    if (kind === 'Service' && this.unitOfMeasure() === 'قطعة') {
      this.unitOfMeasure.set('خدمة');
    }
    this.emitChange();
  }

  onRestaurantFieldChange(field: 'station' | 'icon' | 'bestSeller', val: any): void {
    if (field === 'station') this.preparationStation.set(val);
    if (field === 'icon') this.selectedIcon.set(val);
    if (field === 'bestSeller') this.isBestSeller.set(!!val);
    this.emitChange();
  }

  addRestaurantSize(): void {
    this.restaurantSizes.update((list) => [...list, { name: 'وسط', extraPrice: 0 }]);
    this.emitChange();
  }

  updateRestaurantSize(index: number, field: 'name' | 'extraPrice', val: any): void {
    this.restaurantSizes.update((list) =>
      list.map((item, idx) =>
        idx === index
          ? {
              ...item,
              [field]: field === 'extraPrice' ? Math.max(0, Number(val) || 0) : String(val || '')
            }
          : item
      )
    );
    this.emitChange();
  }

  removeRestaurantSize(index: number): void {
    this.restaurantSizes.update((list) => list.filter((_, idx) => idx !== index));
    this.emitChange();
  }

  toggleModifierGroup(groupName: string): void {
    this.selectedModifierGroups.update((list) =>
      list.includes(groupName) ? list.filter((g) => g !== groupName) : [...list, groupName]
    );
    this.emitChange();
  }

  setFoodField(
    field: 'unitOfMeasure' | 'isScaleItem' | 'pluCode' | 'defaultTareGrams' | 'requiresExpiryTracking' | 'isQuickKey',
    val: any
  ): void {
    switch (field) {
      case 'unitOfMeasure':
        this.unitOfMeasure.set(val || 'قطعة');
        break;
      case 'isScaleItem':
        this.isScaleItem.set(!!val);
        if (val && this.unitOfMeasure() === 'قطعة') {
          this.unitOfMeasure.set('كيلو');
        }
        break;
      case 'pluCode':
        this.pluCode.set(val || '');
        break;
      case 'defaultTareGrams':
        this.defaultTareGrams.set(Math.max(0, Number(val) || 0));
        break;
      case 'requiresExpiryTracking':
        this.requiresExpiryTracking.set(!!val);
        break;
      case 'isQuickKey':
        this.isQuickKey.set(!!val);
        break;
    }
    this.emitChange();
  }

  onExternalBarcodeChange(val: string): void {
    this.externalBarcode.set((val || '').trim());
    this.emitChange();
  }

  setFashionField(field: 'brand' | 'styleCode' | 'season' | 'material', val: string): void {
    if (field === 'brand') this.fashionBrand.set(val || '');
    if (field === 'styleCode') this.styleCode.set(val || '');
    if (field === 'season') this.season.set(val || 'كل المواسم');
    if (field === 'material') this.material.set(val || '');
    this.emitChange();
  }

  toggleFashionSize(sz: string): void {
    this.selectedSizes.update((list) =>
      list.includes(sz) ? list.filter((s) => s !== sz) : [...list, sz]
    );
    this.emitChange();
  }

  isFashionColorSelected(name: string): boolean {
    return this.selectedColors().some((c) => c.name === name);
  }

  toggleFashionColor(color: FashionColorOption): void {
    this.selectedColors.update((list) =>
      list.some((c) => c.name === color.name)
        ? list.filter((c) => c.name !== color.name)
        : [...list, color]
    );
    this.emitChange();
  }

  setPharmacyField(
    field:
      | 'activeIngredient'
      | 'concentration'
      | 'dosageForm'
      | 'manufacturer'
      | 'stripsPerBox'
      | 'tabsPerStrip'
      | 'requiresExpiryTracking'
      | 'requiresPrescription',
    val: any
  ): void {
    switch (field) {
      case 'activeIngredient':
        this.activeIngredient.set(val || '');
        break;
      case 'concentration':
        this.concentration.set(val || '');
        break;
      case 'dosageForm':
        this.dosageForm.set(val || 'أقراص');
        break;
      case 'manufacturer':
        this.manufacturer.set(val || '');
        break;
      case 'stripsPerBox':
        this.stripsPerBox.set(Math.max(1, Number(val) || 1));
        break;
      case 'tabsPerStrip':
        this.tabsPerStrip.set(Math.max(1, Number(val) || 1));
        break;
      case 'requiresExpiryTracking':
        this.requiresExpiryTracking.set(!!val);
        break;
      case 'requiresPrescription':
        this.requiresPrescription.set(!!val);
        break;
    }
    this.emitChange();
  }

  setElectronicsField(
    field:
      | 'brand'
      | 'model'
      | 'ram'
      | 'storage'
      | 'color'
      | 'requiresSerial'
      | 'warrantyMonths'
      | 'warrantyAgent'
      | 'warrantyTerms',
    val: any
  ): void {
    switch (field) {
      case 'brand':
        this.elecBrand.set(val || '');
        break;
      case 'model':
        this.elecModel.set(val || '');
        break;
      case 'ram':
        this.elecRam.set(val || '');
        break;
      case 'storage':
        this.elecStorage.set(val || '');
        break;
      case 'color':
        this.elecColor.set(val || '');
        break;
      case 'requiresSerial':
        this.requiresSerial.set(!!val);
        break;
      case 'warrantyMonths':
        this.warrantyMonths.set(Math.max(0, Number(val) || 0));
        break;
      case 'warrantyAgent':
        this.warrantyAgent.set(val || '');
        break;
      case 'warrantyTerms':
        this.warrantyTerms.set(val || '');
        break;
    }
    this.emitChange();
  }

  setGeneralUnit(val: string): void {
    this.unitOfMeasure.set(val || 'قطعة');
    this.emitChange();
  }

  setAllowOpenPrice(val: boolean): void {
    this.allowOpenPrice.set(!!val);
    this.emitChange();
  }

  private buildPayload(): ProductAttributesPayload {
    const industry = this.normalizedIndustry();
    const kind = this.productKind();

    switch (industry) {
      case 'RESTAURANT_CAFE':
        return {
          productKind: kind,
          preparationStation: this.preparationStation(),
          icon: this.selectedIcon(),
          isBestSeller: this.isBestSeller() || undefined,
          sizes: this.restaurantSizes().filter((s) => s.name.trim().length > 0),
          modifierGroups: this.selectedModifierGroups()
        };

      case 'RETAIL_FOOD':
        return {
          productKind: 'StockItem',
          unitOfMeasure: this.unitOfMeasure(),
          isScaleItem: this.isScaleItem() || undefined,
          pluCode: this.isScaleItem() ? this.pluCode().trim() : undefined,
          defaultTareGrams: this.isScaleItem() ? this.defaultTareGrams() : undefined,
          requiresExpiryTracking: this.requiresExpiryTracking() || undefined,
          isQuickKey: this.isQuickKey() || undefined
        };

      case 'RETAIL_FASHION':
        return {
          productKind: 'StockItem',
          brand: this.fashionBrand().trim() || undefined,
          styleCode: this.styleCode().trim() || undefined,
          season: this.season(),
          material: this.material().trim() || undefined,
          availableSizes: this.selectedSizes(),
          availableColors: this.selectedColors(),
          variants: this.generatedVariants()
        };

      case 'HEALTHCARE_PHARMACY':
        return {
          productKind: 'StockItem',
          activeIngredient: this.activeIngredient().trim() || undefined,
          concentration: this.concentration().trim() || undefined,
          dosageForm: this.dosageForm(),
          manufacturer: this.manufacturer().trim() || undefined,
          stripsPerBox: this.stripsPerBox(),
          tabsPerStrip: this.tabsPerStrip(),
          requiresExpiryTracking: this.requiresExpiryTracking() || undefined,
          requiresPrescription: this.requiresPrescription() || undefined
        };

      case 'ELECTRONICS':
        return {
          productKind: 'StockItem',
          brand: this.elecBrand().trim() || undefined,
          model: this.elecModel().trim() || undefined,
          ram: this.elecRam().trim() || undefined,
          storage: this.elecStorage().trim() || undefined,
          color: this.elecColor().trim() || undefined,
          requiresSerial: this.requiresSerial(),
          warrantyMonths: this.warrantyMonths(),
          warrantyAgent: this.warrantyAgent().trim() || undefined,
          warrantyTerms: this.warrantyTerms().trim() || undefined
        };

      case 'GENERAL_RETAIL':
        return {
          productKind: kind,
          isService: kind === 'Service' || undefined,
          allowOpenPrice: this.allowOpenPrice() || undefined,
          unitOfMeasure: this.unitOfMeasure()
        };

      default:
        return {};
    }
  }

  private emitChange(): void {
    const industry = this.normalizedIndustry();
    if (!industry) {
      this.attributesChange.emit({
        attributesJson: null,
        productKind: 'StockItem',
        allowOpenPrice: false,
        externalBarcode: null
      });
      return;
    }

    const payload = this.buildPayload();
    const json = serializeProductAttributes(payload);
    const ext =
      this.mode() === 'create' &&
      (industry === 'HEALTHCARE_PHARMACY' || industry === 'RETAIL_FOOD') &&
      this.externalBarcode().trim()
        ? this.externalBarcode().trim()
        : null;

    this.attributesChange.emit({
      attributesJson: json,
      productKind: this.productKind(),
      allowOpenPrice: this.allowOpenPrice(),
      externalBarcode: ext
    });
  }
}
