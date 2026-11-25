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
import { PosCatalogItemDto } from '../../../core/models/pos.models';
import { parseProductAttributes } from '../../../core/models/product-attributes.models';

export interface PharmacyQuickMedicine {
  id: number;
  name: string;
  activeIngredient: string;
  boxPrice: number;
  stripsCount: number;
  expiryDate?: string;
}

export interface MedicineSubstituteItem {
  id: number;
  tradeName: string;
  activeIngredient: string;
  dosage: string;
  price: number;
  stock: number;
  manufacturer: string;
  expiryDate?: string;
}

@Component({
  selector: 'app-pharmacy-tools',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, DecimalPipe, FormsModule, ModalComponent, ButtonComponent],
  template: `
    <div class="flex flex-col gap-2.5 p-3 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm select-none text-xs" dir="rtl">
      <!-- Section Header -->
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="text-base">💊</span>
          <span class="font-bold text-[#111315] dark:text-[#F3F5F3]">أدوات الصيدلية (البدائل وتجزئة الأشرطة)</span>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            (click)="isSubstitutesModalOpen.set(true)"
            class="min-h-[34px] px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
            data-testid="find-substitutes-btn"
          >
            <span>🔍</span>
            <span>بحث البدائل ({{ substitutesCatalog().length }})</span>
          </button>
          <button
            type="button"
            (click)="isQuickMedicinesOpen.set(!isQuickMedicinesOpen())"
            class="min-h-[34px] px-3 py-1 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F3F5F3] font-bold text-xs border border-[#D0DCD2] dark:border-[#2D3339] flex items-center gap-1 cursor-pointer"
          >
            <span>أصناف سريعة ({{ commonMedicines().length }})</span>
            <span>{{ isQuickMedicinesOpen() ? '▲' : '▾' }}</span>
          </button>
        </div>
      </div>

      <!-- Collapsible Quick Fast Dispenser Bar from Real DB -->
      @if (isQuickMedicinesOpen()) {
        @if (commonMedicines().length === 0) {
          <div class="p-3 rounded-xl bg-gray-50 dark:bg-[#25292E] text-[11px] text-[#555E57] dark:text-[#9DA4A0] text-center border border-dashed border-[#D0DCD2] dark:border-[#2D3339]">
            لا توجد أدوية مسجلة في الكتالوج حتى الآن. أضف الأدوية من الدليل مع المادة الفعالة وعدد الأشرطة.
          </div>
        } @else {
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#EAEFEA] dark:border-[#282E34] animate-fade-in">
            @for (med of commonMedicines(); track med.id) {
              <div class="p-2.5 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex flex-col justify-between">
                <div>
                  <div class="flex items-center justify-between">
                    <span class="font-extrabold text-[#111315] dark:text-white text-xs sm:text-sm truncate">{{ med.name }}</span>
                    @if (med.stripsCount > 1) {
                      <span class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 font-bold flex-shrink-0">
                        {{ med.stripsCount }} أشرطة
                      </span>
                    }
                  </div>
                  @if (med.activeIngredient) {
                    <div class="text-[11px] font-medium text-[#555E57] dark:text-[#9DA4A0] mt-0.5 truncate">{{ med.activeIngredient }}</div>
                  }
                </div>

                <!-- Blister Fractions Selector Buttons -->
                <div class="flex items-center gap-1 mt-2 pt-1.5 border-t border-emerald-200/60 dark:border-emerald-800/40">
                  <button
                    type="button"
                    (click)="dispenseMedicine(med, 'box')"
                    class="flex-1 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[10px] hover:bg-emerald-700 cursor-pointer"
                    title="صرف علبة كاملة"
                  >
                    علبة ({{ med.boxPrice }}ج)
                  </button>
                  @if (med.stripsCount > 1) {
                    <button
                      type="button"
                      (click)="dispenseMedicine(med, 'strip')"
                      class="flex-1 py-1 rounded-lg bg-white dark:bg-[#1E2226] border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 font-bold text-[10px] hover:bg-emerald-50 cursor-pointer"
                      title="صرف شريط واحد"
                    >
                      شريط ({{ (med.boxPrice / med.stripsCount) | number:'1.0-2' }}ج)
                    </button>
                  }
                </div>
              </div>
            }
          </div>
        }
      }

      <!-- Generic Substitutes Modal -->
      <app-modal
        [isOpen]="isSubstitutesModalOpen()"
        title="دليل ومحرك بدائل الأدوية (Generic Substitutes Finder)"
        size="lg"
        (closed)="isSubstitutesModalOpen.set(false)"
      >
        <div class="space-y-4 select-none text-xs" dir="rtl">
          <!-- Search Header -->
          <div class="flex items-center gap-2 p-2.5 rounded-xl bg-gray-50 dark:bg-[#25292E] border border-gray-200 dark:border-gray-800">
            <span class="text-gray-400">🔍</span>
            <input
              type="text"
              [ngModel]="substituteSearchQuery()"
              (ngModelChange)="substituteSearchQuery.set($event)"
              placeholder="ابحث بالاسم التجاري أو المادة الفعالة (مثال: Paracetamol, Ibuprofen)..."
              class="w-full bg-transparent border-none text-xs focus:outline-none"
            />
          </div>

          @if (filteredSubstitutes().length === 0) {
            <div class="p-6 text-center text-gray-500">
              لا توجد بدائل مطابقة مسجلة بمادة فعالة في كتالوج الصيدلية.
            </div>
          } @else {
            <div class="overflow-x-auto max-h-[360px] overflow-y-auto">
              <table class="w-full text-right border-collapse">
                <thead class="bg-gray-50 dark:bg-[#25292E] text-gray-600 dark:text-gray-300 border-b dark:border-gray-800 font-bold text-[11px]">
                  <tr>
                    <th class="p-2.5">الاسم التجاري</th>
                    <th class="p-2.5">المادة الفعالة</th>
                    <th class="p-2.5 text-center">الرصيد</th>
                    <th class="p-2.5 text-center">السعر</th>
                    <th class="p-2.5 text-center">إجراء</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-100 dark:divide-gray-800 text-xs">
                  @for (sub of filteredSubstitutes(); track sub.id) {
                    <tr class="hover:bg-gray-50 dark:hover:bg-[#25292E]/50">
                      <td class="p-2.5">
                        <div class="font-bold text-gray-900 dark:text-gray-100">{{ sub.tradeName }}</div>
                        @if (sub.manufacturer) {
                          <div class="text-[10px] text-gray-500">{{ sub.manufacturer }}</div>
                        }
                      </td>
                      <td class="p-2.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                        {{ sub.activeIngredient }} @if (sub.dosage) { ({{ sub.dosage }}) }
                      </td>
                      <td class="p-2.5 text-center font-mono font-bold">{{ sub.stock }}</td>
                      <td class="p-2.5 text-center font-mono font-bold text-amber-600 dark:text-amber-400">
                        {{ sub.price | number:'1.2-2' }} ج
                      </td>
                      <td class="p-2.5 text-center">
                        <button
                          type="button"
                          (click)="addSubstituteToCart(sub)"
                          class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] cursor-pointer"
                        >
                          صرف البديل +
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>
      </app-modal>

      <!-- Expiry Date Hard Blocker Alert Modal -->
      <app-modal
        [isOpen]="isExpiryModalOpen()"
        title="🚨 حظر أمان دوائي: صنف منتهي الصلاحية"
        size="sm"
        (closed)="isExpiryModalOpen.set(false)"
      >
        <div class="space-y-3 p-1 select-none text-xs" dir="rtl">
          <div class="p-3 rounded-2xl bg-red-50 dark:bg-red-950/50 border-2 border-red-500 text-center space-y-2">
            <span class="text-4xl block">🛑</span>
            <h3 class="font-black text-sm text-red-900 dark:text-red-200">محظور بيع أو صرف هذا الدواء!</h3>
            <p class="text-xs text-red-700 dark:text-red-300 font-medium">
              الصنف: <strong class="underline">{{ blockedMedicineName() }}</strong>
            </p>
            <div class="p-2 rounded-xl bg-white dark:bg-[#1E2226] border border-red-300 dark:border-red-800 font-mono text-red-800 dark:text-red-300 font-bold">
              تاريخ انتهاء الصلاحية: {{ blockedMedicineExpiry() }}
            </div>
            <p class="text-[10px] text-red-600 dark:text-red-400">
              طبقاً لتعليمات الهيئة العامة للدواء والأمان الصحي، تم منع إضافة هذا الصنف للفاتورة نهائياً.
            </p>
          </div>

          <div class="flex justify-end pt-2">
            <app-button variant="primary" (btnClick)="isExpiryModalOpen.set(false)">
              فهمت، إلغاء الإضافة
            </app-button>
          </div>
        </div>
      </app-modal>
    </div>
  `
})
export class PharmacyToolsComponent {
  readonly catalogItems = input<PosCatalogItemDto[]>([]);

  readonly medicineDispensed = output<{
    productId: number;
    productName: string;
    sellingPrice: number;
    quantity: number;
    attributesJson: string;
  }>();

  readonly isSubstitutesModalOpen = signal<boolean>(false);
  readonly isQuickMedicinesOpen = signal<boolean>(false);
  readonly isExpiryModalOpen = signal<boolean>(false);
  readonly blockedMedicineName = signal<string>('');
  readonly blockedMedicineExpiry = signal<string>('');
  readonly substituteSearchQuery = signal<string>('');

  readonly commonMedicines = computed<PharmacyQuickMedicine[]>(() => {
    return (this.catalogItems() || [])
      .slice(0, 8)
      .map((item) => {
        const attrs = parseProductAttributes(item.attributesJson);
        return {
          id: item.id,
          name: item.name,
          activeIngredient: attrs.activeIngredient || '',
          boxPrice: item.sellingPrice,
          stripsCount: Math.max(1, Number(attrs.stripsPerBox) || 1)
        };
      });
  });

  readonly substitutesCatalog = computed<MedicineSubstituteItem[]>(() => {
    return (this.catalogItems() || [])
      .filter((item) => {
        const attrs = parseProductAttributes(item.attributesJson);
        return !!attrs.activeIngredient;
      })
      .map((item) => {
        const attrs = parseProductAttributes(item.attributesJson);
        return {
          id: item.id,
          tradeName: item.name,
          activeIngredient: attrs.activeIngredient!,
          dosage: attrs.concentration || '',
          price: item.sellingPrice,
          stock: item.availableStock,
          manufacturer: attrs.manufacturer || ''
        };
      });
  });

  readonly filteredSubstitutes = computed(() => {
    const q = this.substituteSearchQuery().trim().toLowerCase();
    const all = this.substitutesCatalog();
    if (!q) return all;
    return all.filter(
      (s) => s.tradeName.toLowerCase().includes(q) || s.activeIngredient.toLowerCase().includes(q)
    );
  });

  dispenseMedicine(med: PharmacyQuickMedicine, fraction: 'box' | 'strip'): void {
    const strips = Math.max(1, med.stripsCount || 1);
    const isStrip = fraction === 'strip' && strips > 1;
    const quantity = isStrip ? Math.round((1 / strips) * 10000) / 10000 : 1;

    const attributes = {
      dispenseUnit: isStrip ? 'شريط' : 'علبة كاملة',
      activeIngredient: med.activeIngredient || undefined,
      stripsPerBox: strips
    };

    this.medicineDispensed.emit({
      productId: med.id,
      productName: isStrip ? `${med.name} (شريط 1/${strips})` : med.name,
      sellingPrice: med.boxPrice,
      quantity,
      attributesJson: JSON.stringify(attributes)
    });
  }

  addSubstituteToCart(sub: MedicineSubstituteItem): void {
    const attributes = {
      dispenseUnit: 'علبة كاملة',
      activeIngredient: sub.activeIngredient,
      concentration: sub.dosage || undefined,
      manufacturer: sub.manufacturer || undefined
    };

    this.medicineDispensed.emit({
      productId: sub.id,
      productName: sub.tradeName,
      sellingPrice: sub.price,
      quantity: 1,
      attributesJson: JSON.stringify(attributes)
    });

    this.isSubstitutesModalOpen.set(false);
  }

  triggerExpiryBlock(medicineName: string, expiryDate: string): void {
    this.blockedMedicineName.set(medicineName);
    this.blockedMedicineExpiry.set(expiryDate);
    this.isExpiryModalOpen.set(true);
  }
}
