import { Component, ChangeDetectionStrategy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ProductsService } from '../../core/services/products.service';
import { ToastService } from '../../core/services/toast.service';
import { ProductDto, UpdateProductRequest } from '../../core/models/product.models';
import { parseProductAttributes, serializeProductAttributes } from '../../core/models/product-attributes.models';
import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';

interface ScalePluRow {
  product: ProductDto;
  isScaleItem: boolean;
  pluCode: string;
  defaultTareGrams: number;
  sellingPrice: number;
  isQuickKey: boolean;
  unitOfMeasure: string;
  dirty: boolean;
  saving: boolean;
}

interface ScaleBarcodeTestResult {
  valid: boolean;
  message: string;
  prefix?: string;
  pluCode?: string;
  weightKg?: number;
  matchedProduct?: ProductDto;
}

type PluFilterMode = 'scale_only' | 'missing_plu' | 'has_plu' | 'all_products';

const VALID_SCALE_PREFIXES = new Set(['20', '21', '22', '23', '24', '25', '26', '27', '28', '29', '99']);

@Component({
  selector: 'app-scale-plu-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, StoreCurrencyPipe],
  template: `
    <div class="space-y-6 select-none" dir="rtl">
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
        <div>
          <h1 class="text-xl font-bold text-[#F4EFF8]">⚖️ أكواد الميزان والباركود الموزون (PLU)</h1>
          <p class="text-xs text-[#B9AFC2] mt-1">
            ربط أصناف الجبن واللحوم والمحامص بأكواد الميزان، ضبط أوزان التصفير (Tare)، وتعديل سعر الكيلو وتصدير جدول الميزان
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            (click)="exportScaleCsv()"
            [disabled]="scaleRowsCount() === 0"
            class="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] disabled:opacity-40 text-white font-bold transition-colors cursor-pointer"
          >
            <span>📥 تصدير جدول الميزان (CSV)</span>
          </button>
          <a
            routerLink="/products"
            class="min-h-[38px] inline-flex items-center px-4 py-2 rounded-xl bg-[#E9FF78] hover:bg-[#d8f060] text-[#111315] font-bold transition-colors"
          >
            دليل الأصناف الغذائية
          </a>
          <a
            routerLink="/pos"
            class="min-h-[38px] inline-flex items-center px-4 py-2 rounded-xl bg-[#30213D] hover:bg-[#3d2a4e] text-[#F4EFF8] border border-[#453157] font-bold transition-colors"
          >
            نقطة البيع
          </a>
        </div>
      </div>

      <!-- KPI Summary -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div class="p-4 rounded-2xl bg-[#1C1426] border border-[#453157]">
          <div class="text-[11px] text-[#B9AFC2]">إجمالي الأصناف الموزونة</div>
          <div class="text-2xl font-extrabold text-[#F4EFF8] font-mono mt-1">{{ scaleRowsCount() }}</div>
        </div>
        <div class="p-4 rounded-2xl bg-[#1C1426] border border-[#453157]">
          <div class="text-[11px] text-[#B9AFC2]">أصناف مربوطة بكود PLU</div>
          <div class="text-2xl font-extrabold text-[#6EE7B7] font-mono mt-1">{{ withPluCount() }}</div>
        </div>
        <div class="p-4 rounded-2xl bg-[#1C1426] border border-[#453157]">
          <div class="text-[11px] text-[#B9AFC2]">أصناف موزون بدون PLU</div>
          <div class="text-2xl font-extrabold text-[#F2BE45] font-mono mt-1">{{ withoutPluCount() }}</div>
        </div>
        <div class="p-4 rounded-2xl bg-[#1C1426] border border-[#453157]">
          <div class="text-[11px] text-[#B9AFC2]">أكواد PLU مكررة</div>
          <div
            class="text-2xl font-extrabold font-mono mt-1"
            [class.text-[#FCA5A5]]="duplicatePluCodes().size > 0"
            [class.text-[#86EFAC]]="duplicatePluCodes().size === 0"
          >
            {{ duplicatePluCodes().size }}
          </div>
        </div>
      </div>

      <!-- Filters & Barcode Parser Tester -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div class="lg:col-span-2 p-4 rounded-2xl bg-[#1C1426] border border-[#453157] flex flex-wrap items-center gap-3">
          <input
            type="text"
            [ngModel]="searchTerm()"
            (ngModelChange)="searchTerm.set($event)"
            placeholder="بحث باسم الصنف أو كود PLU أو الباركود..."
            class="flex-1 min-w-[200px] rounded-xl bg-[#30213D] border border-[#453157] text-[#F4EFF8] placeholder-[#B9AFC2]/60 px-3.5 py-2 text-xs focus:outline-none focus:border-[#F2BE45]"
          />
          <select
            [ngModel]="filterMode()"
            (ngModelChange)="filterMode.set($event)"
            class="rounded-xl bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs focus:outline-none focus:border-[#F2BE45]"
          >
            <option value="scale_only">الأصناف الموزونة فقط</option>
            <option value="missing_plu">موزونة بدون كود PLU</option>
            <option value="has_plu">موزونة بكود PLU</option>
            <option value="all_products">كل الأصناف (لإضافة أصناف للميزان)</option>
          </select>
          <button
            type="button"
            (click)="loadProducts()"
            class="px-3.5 py-2 rounded-xl bg-[#30213D] hover:bg-[#3d2a4e] border border-[#453157] text-[#F4EFF8] text-xs font-bold cursor-pointer"
          >
            🔄 تحديث
          </button>
        </div>

        <!-- Quick EAN-13 Scale Barcode Tester -->
        <div class="p-4 rounded-2xl bg-[#1C1426] border border-[#453157] space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold text-[#F2BE45]">🧪 اختبار باركود الميزان (EAN-13)</span>
            <span class="text-[10px] text-[#B9AFC2]">بادئة 20–29 أو 99</span>
          </div>
          <div class="flex items-center gap-2">
            <input
              type="text"
              maxlength="13"
              [ngModel]="testBarcode()"
              (ngModelChange)="testBarcode.set($event)"
              placeholder="مثال: 2020101012505"
              class="flex-1 rounded-xl bg-[#30213D] border border-[#453157] text-[#F4EFF8] font-mono px-3 py-1.5 text-xs focus:outline-none focus:border-[#F2BE45]"
            />
          </div>
          @if (barcodeTestResult(); as res) {
            <div
              class="text-[11px] px-2.5 py-1.5 rounded-lg"
              [ngClass]="res.valid ? 'bg-[#065F46]/30 text-[#6EE7B7]' : 'bg-[#7F1D1D]/40 text-[#FCA5A5]'"
            >
              @if (res.valid) {
                <span>
                  PLU: <strong class="font-mono">{{ res.pluCode }}</strong> • الوزن:
                  <strong class="font-mono">{{ res.weightKg }} كجم</strong>
                  @if (res.matchedProduct) {
                    • الصنف: <strong>{{ res.matchedProduct.name }}</strong>
                  } @else {
                    • (لا يوجد صنف مطابق لهذا الـ PLU)
                  }
                </span>
              } @else {
                <span>{{ res.message }}</span>
              }
            </div>
          }
        </div>
      </div>

      <!-- Loading / Empty / Table -->
      @if (isLoading()) {
        <div class="p-10 text-center rounded-2xl bg-[#1C1426] border border-[#453157] text-xs text-[#B9AFC2]">
          جاري تحميل أصناف الميزان...
        </div>
      } @else if (filteredRows().length === 0) {
        <div class="p-10 text-center rounded-2xl bg-[#1C1426] border border-dashed border-[#453157] space-y-3">
          <div class="text-xs text-[#B9AFC2]">
            لا توجد أصناف مطابقة للفلتر الحالي. يمكنك اختيار "كل الأصناف" لتفعيل الميزان لأي صنف موجود، أو إنشاء صنف جديد من دليل الأصناف.
          </div>
          @if (filterMode() !== 'all_products') {
            <button
              type="button"
              (click)="filterMode.set('all_products')"
              class="px-4 py-2 rounded-xl bg-[#30213D] hover:bg-[#3d2a4e] border border-[#453157] text-[#F2BE45] text-xs font-bold cursor-pointer"
            >
              عرض كل الأصناف لتفعيل الميزان
            </button>
          }
        </div>
      } @else {
        <!-- Desktop Table View (>= 1024px) -->
        <div class="hidden lg:block overflow-x-auto rounded-2xl border border-[#453157] bg-[#1C1426]">
          <table class="w-full text-xs text-right">
            <thead class="bg-[#30213D] text-[#D99B32] font-bold">
              <tr>
                <th class="p-3">الصنف</th>
                <th class="p-3 text-center">صنف موزون</th>
                <th class="p-3">كود الميزان (PLU)</th>
                <th class="p-3">وزن التصفير (جم)</th>
                <th class="p-3">سعر الكيلو</th>
                <th class="p-3 text-center">متفرقات سريعة</th>
                <th class="p-3 text-center">إجراء</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#453157] text-[#E5DEEC]">
              @for (row of filteredRows(); track row.product.id) {
                <tr class="hover:bg-[#30213D]/30 transition-colors">
                  <td class="p-3">
                    <a [routerLink]="['/products', row.product.id]" class="font-bold text-[#F4EFF8] hover:text-[#F2BE45] hover:underline">
                      {{ row.product.name }}
                    </a>
                    <div class="text-[11px] text-[#B9AFC2] mt-0.5">
                      {{ row.product.categoryName || 'بدون تصنيف' }}
                      @if (row.product.barcodeNumber) {
                        <span class="font-mono"> • {{ row.product.barcodeNumber }}</span>
                      }
                    </div>
                  </td>
                  <td class="p-3 text-center">
                    <input
                      type="checkbox"
                      [ngModel]="row.isScaleItem"
                      (ngModelChange)="onFieldChange(row, 'isScaleItem', $event)"
                      class="w-4 h-4 accent-[#10B981] cursor-pointer"
                    />
                  </td>
                  <td class="p-3">
                    <input
                      type="text"
                      maxlength="20"
                      [disabled]="!row.isScaleItem"
                      [ngModel]="row.pluCode"
                      (ngModelChange)="onFieldChange(row, 'pluCode', $event)"
                      placeholder="مثال: 20105"
                      class="w-32 rounded-lg bg-[#30213D] border text-[#F4EFF8] font-mono px-2.5 py-1.5 text-xs disabled:opacity-40 focus:outline-none focus:border-[#F2BE45]"
                      [ngClass]="isDuplicatePlu(row) ? 'border-[#FCA5A5]' : 'border-[#453157]'"
                    />
                    @if (isDuplicatePlu(row)) {
                      <div class="text-[10px] text-[#FCA5A5] mt-0.5">كود PLU مكرر</div>
                    }
                  </td>
                  <td class="p-3">
                    <input
                      type="number"
                      min="0"
                      [disabled]="!row.isScaleItem"
                      [ngModel]="row.defaultTareGrams"
                      (ngModelChange)="onFieldChange(row, 'defaultTareGrams', $event)"
                      class="w-24 rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] font-mono px-2.5 py-1.5 text-xs disabled:opacity-40 focus:outline-none focus:border-[#F2BE45]"
                    />
                  </td>
                  <td class="p-3">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      [ngModel]="row.sellingPrice"
                      (ngModelChange)="onFieldChange(row, 'sellingPrice', $event)"
                      class="w-28 rounded-lg bg-[#30213D] border border-[#453157] text-[#F2BE45] font-mono font-bold px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#F2BE45]"
                    />
                  </td>
                  <td class="p-3 text-center">
                    <input
                      type="checkbox"
                      [ngModel]="row.isQuickKey"
                      (ngModelChange)="onFieldChange(row, 'isQuickKey', $event)"
                      class="w-4 h-4 accent-[#F2BE45] cursor-pointer"
                    />
                  </td>
                  <td class="p-3 text-center whitespace-nowrap">
                    <button
                      type="button"
                      (click)="saveRow(row)"
                      [disabled]="!row.dirty || row.saving"
                      class="px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-40"
                      [ngClass]="row.dirty ? 'bg-[#10B981] hover:bg-[#059669] text-white' : 'bg-[#30213D] text-[#B9AFC2]'"
                    >
                      {{ row.saving ? 'جاري الحفظ...' : row.dirty ? 'حفظ' : 'محفوظ' }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <!-- Mobile & Tablet Cards View (< 1024px) -->
        <div class="block lg:hidden space-y-3">
          @for (row of filteredRows(); track row.product.id) {
            <div class="p-4 rounded-2xl border border-[#453157] bg-[#1C1426] space-y-3 text-xs">
              <div class="flex items-start justify-between gap-2 border-b border-[#453157]/60 pb-2.5">
                <div>
                  <a [routerLink]="['/products', row.product.id]" class="font-bold text-sm text-[#F4EFF8] hover:text-[#F2BE45]">
                    {{ row.product.name }}
                  </a>
                  <div class="text-[11px] text-[#B9AFC2]">
                    {{ row.product.categoryName || 'بدون تصنيف' }} • {{ row.product.sellingPrice | storeCurrency }}
                  </div>
                </div>
                <label class="inline-flex items-center gap-1.5 text-[11px] text-[#6EE7B7] font-semibold">
                  <input
                    type="checkbox"
                    [ngModel]="row.isScaleItem"
                    (ngModelChange)="onFieldChange(row, 'isScaleItem', $event)"
                    class="accent-[#10B981]"
                  />
                  موزون
                </label>
              </div>

              <div class="grid grid-cols-3 gap-2">
                <div>
                  <label class="block text-[10px] text-[#B9AFC2] mb-1">كود PLU</label>
                  <input
                    type="text"
                    maxlength="20"
                    [disabled]="!row.isScaleItem"
                    [ngModel]="row.pluCode"
                    (ngModelChange)="onFieldChange(row, 'pluCode', $event)"
                    class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] font-mono px-2 py-1.5 text-xs disabled:opacity-40"
                  />
                </div>
                <div>
                  <label class="block text-[10px] text-[#B9AFC2] mb-1">التصفير (جم)</label>
                  <input
                    type="number"
                    min="0"
                    [disabled]="!row.isScaleItem"
                    [ngModel]="row.defaultTareGrams"
                    (ngModelChange)="onFieldChange(row, 'defaultTareGrams', $event)"
                    class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] font-mono px-2 py-1.5 text-xs disabled:opacity-40"
                  />
                </div>
                <div>
                  <label class="block text-[10px] text-[#B9AFC2] mb-1">سعر الكيلو</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    [ngModel]="row.sellingPrice"
                    (ngModelChange)="onFieldChange(row, 'sellingPrice', $event)"
                    class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F2BE45] font-mono font-bold px-2 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div class="flex items-center justify-between pt-1">
                <label class="inline-flex items-center gap-1.5 text-[11px] text-[#F4EFF8]">
                  <input
                    type="checkbox"
                    [ngModel]="row.isQuickKey"
                    (ngModelChange)="onFieldChange(row, 'isQuickKey', $event)"
                    class="accent-[#F2BE45]"
                  />
                  ⚡ تثبيت في المتفرقات السريعة
                </label>
                <button
                  type="button"
                  (click)="saveRow(row)"
                  [disabled]="!row.dirty || row.saving"
                  class="px-4 py-1.5 rounded-lg text-xs font-bold disabled:opacity-40"
                  [ngClass]="row.dirty ? 'bg-[#10B981] text-white' : 'bg-[#30213D] text-[#B9AFC2]'"
                >
                  {{ row.saving ? 'جاري الحفظ...' : row.dirty ? 'حفظ' : 'محفوظ' }}
                </button>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `
})
export class ScalePluPageComponent implements OnInit {
  private readonly productsService = inject(ProductsService);
  private readonly toast = inject(ToastService);

  readonly rows = signal<ScalePluRow[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly searchTerm = signal<string>('');
  readonly filterMode = signal<PluFilterMode>('scale_only');
  readonly testBarcode = signal<string>('');

  readonly scaleRowsCount = computed(() => this.rows().filter((r) => r.isScaleItem).length);
  readonly withPluCount = computed(() => this.rows().filter((r) => r.isScaleItem && r.pluCode.trim().length > 0).length);
  readonly withoutPluCount = computed(() => this.rows().filter((r) => r.isScaleItem && r.pluCode.trim().length === 0).length);

  readonly duplicatePluCodes = computed(() => {
    const counts = new Map<string, number>();
    for (const row of this.rows()) {
      if (!row.isScaleItem) continue;
      const normalized = this.normalizePlu(row.pluCode);
      if (!normalized) continue;
      counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
    }
    const dups = new Set<string>();
    for (const [code, count] of counts.entries()) {
      if (count > 1) dups.add(code);
    }
    return dups;
  });

  readonly filteredRows = computed(() => {
    const mode = this.filterMode();
    const q = this.searchTerm().trim().toLowerCase();

    return this.rows().filter((row) => {
      if (mode === 'scale_only' && !row.isScaleItem) return false;
      if (mode === 'missing_plu' && (!row.isScaleItem || row.pluCode.trim().length > 0)) return false;
      if (mode === 'has_plu' && (!row.isScaleItem || row.pluCode.trim().length === 0)) return false;

      if (!q) return true;
      const inName = row.product.name.toLowerCase().includes(q);
      const inPlu = row.pluCode.toLowerCase().includes(q);
      const inBarcode = (row.product.barcodeNumber || '').toLowerCase().includes(q);
      return inName || inPlu || inBarcode;
    });
  });

  readonly barcodeTestResult = computed<ScaleBarcodeTestResult | null>(() => {
    const raw = this.testBarcode().trim();
    if (!raw) return null;

    if (raw.length !== 13 || !/^\d{13}$/.test(raw)) {
      return { valid: false, message: 'يجب أن يتكون باركود الميزان من 13 رقماً (EAN-13).' };
    }

    const prefix = raw.slice(0, 2);
    if (!VALID_SCALE_PREFIXES.has(prefix)) {
      return { valid: false, message: `البادئة "${prefix}" غير مدعومة (المسموح: 20–29 أو 99).` };
    }

    if (!this.isValidEan13CheckDigit(raw)) {
      return { valid: false, message: 'رقم الفحص (Check Digit) غير صحيح لباركود EAN-13.' };
    }

    const pluCode = raw.slice(2, 7);
    const grams = parseInt(raw.slice(7, 12), 10);
    if (!Number.isFinite(grams) || grams <= 0) {
      return { valid: false, message: 'الوزن المضمّن في الباركود يجب أن يكون أكبر من 0 جرام.' };
    }

    const weightKg = Math.round(grams) / 1000;
    const normalizedPlu = this.normalizePlu(pluCode);
    const numericId = parseInt(pluCode, 10);
    const matched = this.rows().find(
      (r) =>
        (normalizedPlu && this.normalizePlu(r.pluCode) === normalizedPlu) ||
        (Number.isFinite(numericId) && numericId > 0 && r.product.id === numericId)
    );

    return {
      valid: true,
      message: 'باركود ميزان صالح',
      prefix,
      pluCode,
      weightKg,
      matchedProduct: matched?.product
    };
  });

  ngOnInit(): void {
    this.loadProducts();
  }

  loadProducts(): void {
    this.isLoading.set(true);
    this.productsService.getProducts().subscribe({
      next: (products) => {
        const mapped = (products || []).map((p) => this.toRow(p));
        this.rows.set(mapped);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.toast.showError('تعذر تحميل قائمة الأصناف');
      }
    });
  }

  onFieldChange(
    row: ScalePluRow,
    field: 'isScaleItem' | 'pluCode' | 'defaultTareGrams' | 'sellingPrice' | 'isQuickKey',
    value: unknown
  ): void {
    if (field === 'isScaleItem') {
      row.isScaleItem = Boolean(value);
      if (row.isScaleItem && !row.unitOfMeasure) {
        row.unitOfMeasure = 'كجم';
      }
    } else if (field === 'pluCode') {
      row.pluCode = String(value ?? '');
    } else if (field === 'defaultTareGrams') {
      const parsed = Number(value);
      row.defaultTareGrams = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    } else if (field === 'sellingPrice') {
      const parsed = Number(value);
      row.sellingPrice = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    } else if (field === 'isQuickKey') {
      row.isQuickKey = Boolean(value);
    }
    row.dirty = true;
    this.rows.update((list) => [...list]);
  }

  isDuplicatePlu(row: ScalePluRow): boolean {
    if (!row.isScaleItem) return false;
    const norm = this.normalizePlu(row.pluCode);
    return norm.length > 0 && this.duplicatePluCodes().has(norm);
  }

  saveRow(row: ScalePluRow): void {
    if (!row.dirty || row.saving) return;

    const trimmedPlu = row.pluCode.trim();
    if (trimmedPlu.length > 20) {
      this.toast.showError('كود الميزان (PLU) لا يمكن أن يتجاوز 20 حرفاً');
      return;
    }
    if (row.defaultTareGrams < 0) {
      this.toast.showError('وزن العبوة الفارغة لا يمكن أن يكون سالباً');
      return;
    }

    const existingAttrs = parseProductAttributes(row.product.attributesJson);
    const updatedJson = serializeProductAttributes({
      ...existingAttrs,
      isScaleItem: row.isScaleItem ? true : undefined,
      pluCode: row.isScaleItem && trimmedPlu ? trimmedPlu : undefined,
      defaultTareGrams: row.isScaleItem && row.defaultTareGrams > 0 ? row.defaultTareGrams : undefined,
      unitOfMeasure: row.isScaleItem ? row.unitOfMeasure || 'كجم' : existingAttrs.unitOfMeasure,
      isQuickKey: row.isQuickKey ? true : undefined
    });

    const request: UpdateProductRequest = {
      name: row.product.name,
      categoryId: row.product.categoryId,
      supplierId: row.product.supplierId,
      defaultPurchasePrice: row.product.defaultPurchasePrice,
      sellingPrice: row.sellingPrice,
      attributesJson: updatedJson,
      productKind: row.product.productKind ?? existingAttrs.productKind ?? 'StockItem',
      allowOpenPrice: row.product.allowOpenPrice ?? existingAttrs.allowOpenPrice ?? false
    };

    row.saving = true;
    this.rows.update((list) => [...list]);

    this.productsService.updateProduct(row.product.id, request).subscribe({
      next: (updated) => {
        row.product = updated;
        row.dirty = false;
        row.saving = false;
        this.rows.update((list) => [...list]);
        this.toast.showSuccess(`تم حفظ إعدادات الميزان للصنف "${updated.name}"`);
      },
      error: (err) => {
        row.saving = false;
        this.rows.update((list) => [...list]);
        const detail = err?.parsedError?.detail || 'فشل حفظ بيانات الميزان';
        this.toast.showError(detail);
      }
    });
  }

  exportScaleCsv(): void {
    const scaleItems = this.rows().filter((r) => r.isScaleItem);
    if (scaleItems.length === 0) return;

    const header = ['رقم الصنف', 'اسم الصنف', 'التصنيف', 'كود PLU', 'سعر الكيلو', 'وحدة القياس', 'وزن التصفير (جم)', 'الباركود'];
    const lines = [
      header.join(','),
      ...scaleItems.map((r) =>
        [
          r.product.id,
          this.escapeCsv(r.product.name),
          this.escapeCsv(r.product.categoryName || ''),
          this.escapeCsv(r.pluCode.trim()),
          r.sellingPrice.toFixed(2),
          this.escapeCsv(r.unitOfMeasure || 'كجم'),
          r.defaultTareGrams,
          this.escapeCsv(r.product.barcodeNumber || '')
        ].join(',')
      )
    ];

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `scale-plu-table-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    this.toast.showSuccess(`تم تصدير جدول الميزان (${scaleItems.length} صنف)`);
  }

  private toRow(product: ProductDto): ScalePluRow {
    const attrs = parseProductAttributes(product.attributesJson);
    return {
      product,
      isScaleItem: Boolean(attrs.isScaleItem),
      pluCode: attrs.pluCode || '',
      defaultTareGrams: Number(attrs.defaultTareGrams || 0),
      sellingPrice: product.sellingPrice,
      isQuickKey: Boolean(attrs.isQuickKey),
      unitOfMeasure: attrs.unitOfMeasure || (attrs.isScaleItem ? 'كجم' : ''),
      dirty: false,
      saving: false
    };
  }

  private normalizePlu(code: string): string {
    const trimmed = code.trim();
    if (!trimmed) return '';
    const withoutLeadingZeros = trimmed.replace(/^0+/, '');
    return (withoutLeadingZeros || '0').toLowerCase();
  }

  private isValidEan13CheckDigit(barcode: string): boolean {
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      const digit = barcode.charCodeAt(i) - 48;
      sum += i % 2 === 0 ? digit : digit * 3;
    }
    const calc = (10 - (sum % 10)) % 10;
    const actual = barcode.charCodeAt(12) - 48;
    return calc === actual;
  }

  private escapeCsv(value: string): string {
    if (/[",\r\n]/.test(value)) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  }
}
