import { Component, OnInit, inject, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ProductsService } from '../../core/services/products.service';
import { InventoryService } from '../../core/services/inventory.service';
import { ProductDto } from '../../core/models/product.models';
import { InventoryItemDto } from '../../core/models/inventory.models';
import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';

interface PharmacyDrugRow {
  product: ProductDto;
  activeIngredient: string;
  concentration: string;
  dosageForm: string;
  manufacturer: string;
  stripsPerBox: number;
  isPrescriptionOnly: boolean;
  availableStock: number;
}

interface IngredientGroup {
  ingredient: string;
  drugs: PharmacyDrugRow[];
}

@Component({
  selector: 'app-pharmacy-substitutes-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, DecimalPipe, StoreCurrencyPipe],
  template: `
    <div class="space-y-6 select-none" dir="rtl">
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
        <div>
          <h1 class="text-xl font-bold text-[#F4EFF8]">🧬 دليل البدائل الدوائية والمادة الفعالة</h1>
          <p class="text-xs text-[#B9AFC2] mt-1">
            البحث عن البدائل المتوفرة بالمخزن حسب الاسم التجاري أو المادة الفعالة والتركيز
          </p>
        </div>
        <div class="flex items-center gap-2">
          <a
            routerLink="/pos"
            class="min-h-[38px] inline-flex items-center px-4 py-2 rounded-xl bg-[#30213D] border border-[#453157] text-[#F4EFF8] hover:border-[#F2BE45] text-xs font-bold transition-colors"
          >
            نقطة البيع
          </a>
          <a
            routerLink="/products"
            class="min-h-[38px] inline-flex items-center px-4 py-2 rounded-xl bg-[#E9FF78] text-[#111315] text-xs font-bold transition-colors"
          >
            دليل الأدوية
          </a>
        </div>
      </div>

      <!-- Search & Filter Bar -->
      <div class="p-4 rounded-2xl bg-[#1C1426] border border-[#453157] flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div class="relative flex-1">
          <input
            type="text"
            [ngModel]="searchTerm()"
            (ngModelChange)="searchTerm.set($event)"
            placeholder="ابحث بالاسم التجاري أو المادة الفعالة (مثال: Paracetamol أو بنادول)..."
            class="w-full rounded-xl bg-[#30213D] border border-[#453157] text-[#F4EFF8] placeholder-[#8E829B] px-4 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
          />
        </div>
        <label class="inline-flex items-center gap-2 text-xs text-[#E5DEEC] cursor-pointer px-2">
          <input
            type="checkbox"
            [ngModel]="onlyInStock()"
            (ngModelChange)="onlyInStock.set($event)"
            class="rounded border-[#453157] text-[#F2BE45]"
          />
          <span>المتوفر بالمخزن فقط</span>
        </label>
        <div class="text-xs text-[#B9AFC2] px-2">
          المجموعات الفعالة: <strong class="text-[#F2BE45]">{{ groupedSubstitutes().length }}</strong>
        </div>
      </div>

      @if (isLoading()) {
        <div class="p-10 text-center rounded-2xl bg-[#1C1426] border border-[#453157] text-xs text-[#B9AFC2]">
          جاري تحميل دليل البدائل الدوائية...
        </div>
      } @else {
        <!-- Grouped Substitutes by Active Ingredient -->
        @if (groupedSubstitutes().length === 0) {
          <div class="p-10 text-center rounded-2xl bg-[#1C1426] border border-dashed border-[#453157] space-y-2">
            <p class="text-sm font-bold text-[#F4EFF8]">لا توجد بدائل مطابقة لمعايير البحث</p>
            <p class="text-xs text-[#B9AFC2]">تأكد من تسجيل حقل المادة الفعالة للأدوية في دليل الأدوية لعرض بدائلها تلقائياً.</p>
          </div>
        } @else {
          <div class="space-y-4">
            @for (group of groupedSubstitutes(); track group.ingredient) {
              <div class="rounded-2xl bg-[#1C1426] border border-[#453157] overflow-hidden shadow-md">
                <div class="px-5 py-3 bg-[#30213D] border-b border-[#453157] flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span class="text-sm font-bold text-[#F2BE45]">{{ group.ingredient }}</span>
                    <span class="text-[11px] px-2 py-0.5 rounded-full bg-[#1C1426] text-[#E5DEEC] border border-[#453157]">
                      {{ group.drugs.length }} مستحضر
                    </span>
                  </div>
                </div>
                <div class="divide-y divide-[#453157]/50">
                  @for (row of group.drugs; track row.product.id) {
                    <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#30213D]/25 transition-colors">
                      <div class="space-y-1">
                        <div class="flex flex-wrap items-center gap-2">
                          <a
                            [routerLink]="['/products', row.product.id]"
                            class="font-bold text-sm text-[#F4EFF8] hover:text-[#F2BE45] transition-colors"
                          >
                            {{ row.product.name }}
                          </a>
                          @if (row.concentration) {
                            <span class="text-[11px] px-2 py-0.5 rounded-md bg-[#30213D] text-[#E5DEEC] font-mono">
                              {{ row.concentration }}
                            </span>
                          }
                          @if (row.dosageForm) {
                            <span class="text-[11px] text-[#B9AFC2]">{{ row.dosageForm }}</span>
                          }
                          @if (row.isPrescriptionOnly) {
                            <span class="text-[10px] px-2 py-0.5 rounded-full bg-[#7F1D1D]/40 text-[#FCA5A5] font-bold">
                              بوصفة طبية
                            </span>
                          }
                        </div>
                        <div class="flex flex-wrap items-center gap-3 text-[11px] text-[#B9AFC2]">
                          @if (row.manufacturer) {
                            <span>الشركة: {{ row.manufacturer }}</span>
                          }
                          @if (row.stripsPerBox > 1) {
                            <span>التجزئة: {{ row.stripsPerBox }} شرائط / علبة</span>
                          }
                        </div>
                      </div>

                      <div class="flex items-center gap-4">
                        <div class="text-left">
                          <div class="text-sm font-bold font-mono text-[#F2BE45]">
                            {{ row.product.sellingPrice | number:'1.2-2' }} {{ '' | storeCurrency }}
                          </div>
                          @if (row.stripsPerBox > 1) {
                            <div class="text-[10px] text-[#B9AFC2] font-mono">
                              الشريط: {{ (row.product.sellingPrice / row.stripsPerBox) | number:'1.2-2' }} {{ '' | storeCurrency }}
                            </div>
                          }
                        </div>

                        <div class="min-w-[90px] text-center">
                          @if (row.availableStock > 0) {
                            <span class="inline-block px-2.5 py-1 rounded-full bg-[#14532D]/40 text-[#86EFAC] text-[11px] font-bold font-mono">
                              متوفر: {{ row.availableStock }}
                            </span>
                          } @else {
                            <span class="inline-block px-2.5 py-1 rounded-full bg-[#7F1D1D]/40 text-[#FCA5A5] text-[11px] font-bold">
                              غير متوفر
                            </span>
                          }
                        </div>

                        <a
                          [routerLink]="['/products', row.product.id, 'edit']"
                          class="px-3 py-1.5 rounded-lg bg-[#30213D] border border-[#453157] text-[#E5DEEC] hover:border-[#F2BE45] text-[11px] font-bold transition-colors"
                        >
                          تعديل
                        </a>
                      </div>
                    </div>
                  }
                </div>
              </div>
            }
          </div>
        }

        <!-- Drugs Missing Active Ingredient Notice -->
        @if (unlinkedDrugs().length > 0 && !searchTerm().trim()) {
          <div class="p-4 rounded-2xl bg-[#1C1426] border border-[#453157] space-y-3">
            <div class="flex items-center justify-between">
              <h2 class="text-xs font-bold text-[#F2BE45]">
                أدوية غير مربوطة بمادة فعالة ({{ unlinkedDrugs().length }})
              </h2>
              <span class="text-[11px] text-[#B9AFC2]">أضف المادة الفعالة لتظهر تلقائياً في محرك البدائل</span>
            </div>
            <div class="flex flex-wrap gap-2">
              @for (drug of unlinkedDrugs(); track drug.product.id) {
                <a
                  [routerLink]="['/products', drug.product.id, 'edit']"
                  class="px-3 py-1.5 rounded-xl bg-[#30213D]/60 border border-[#453157] hover:border-[#F2BE45] text-xs text-[#E5DEEC] transition-colors"
                >
                  {{ drug.product.name }} ← ربط المادة الفعالة
                </a>
              }
            </div>
          </div>
        }
      }
    </div>
  `
})
export class PharmacySubstitutesPageComponent implements OnInit {
  private readonly productsService = inject(ProductsService);
  private readonly inventoryService = inject(InventoryService);

  readonly isLoading = signal<boolean>(true);
  readonly searchTerm = signal<string>('');
  readonly onlyInStock = signal<boolean>(false);
  private readonly rows = signal<PharmacyDrugRow[]>([]);

  readonly groupedSubstitutes = computed<IngredientGroup[]>(() => {
    const q = this.searchTerm().trim().toLowerCase();
    const stockOnly = this.onlyInStock();
    const map = new Map<string, PharmacyDrugRow[]>();

    for (const row of this.rows()) {
      if (!row.activeIngredient) continue;
      if (stockOnly && row.availableStock <= 0) continue;

      if (q) {
        const matchesName = row.product.name.toLowerCase().includes(q);
        const matchesIngredient = row.activeIngredient.toLowerCase().includes(q);
        const matchesManufacturer = row.manufacturer.toLowerCase().includes(q);
        if (!matchesName && !matchesIngredient && !matchesManufacturer) continue;
      }

      const key = row.activeIngredient.trim();
      const list = map.get(key) ?? [];
      list.push(row);
      map.set(key, list);
    }

    return Array.from(map.entries())
      .map(([ingredient, drugs]) => ({
        ingredient,
        drugs: drugs.sort((a, b) => b.availableStock - a.availableStock || a.product.sellingPrice - b.product.sellingPrice)
      }))
      .sort((a, b) => a.ingredient.localeCompare(b.ingredient));
  });

  readonly unlinkedDrugs = computed<PharmacyDrugRow[]>(() =>
    this.rows().filter((r) => !r.activeIngredient)
  );

  ngOnInit(): void {
    forkJoin({
      products: this.productsService.getProducts().pipe(catchError(() => of([] as ProductDto[]))),
      inventory: this.inventoryService.getInventory().pipe(catchError(() => of([] as InventoryItemDto[])))
    }).subscribe(({ products, inventory }) => {
      const stockMap = new Map<number, number>();
      for (const inv of inventory) {
        stockMap.set(inv.productId, (stockMap.get(inv.productId) ?? 0) + inv.availableQuantity);
      }

      const parsed: PharmacyDrugRow[] = products.map((product) => {
        let attrs: Record<string, any> = {};
        if (product.attributesJson) {
          try {
            attrs = JSON.parse(product.attributesJson);
          } catch {
            attrs = {};
          }
        }
        return {
          product,
          activeIngredient: String(attrs['activeIngredient'] ?? '').trim(),
          concentration: String(attrs['concentration'] ?? '').trim(),
          dosageForm: String(attrs['dosageForm'] ?? '').trim(),
          manufacturer: String(attrs['manufacturer'] ?? '').trim(),
          stripsPerBox: Number(attrs['stripsPerBox'] ?? 1) || 1,
          isPrescriptionOnly: Boolean(attrs['isPrescriptionOnly']),
          availableStock: stockMap.get(product.id) ?? 0
        };
      });

      this.rows.set(parsed);
      this.isLoading.set(false);
    });
  }
}
