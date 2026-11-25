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

import { StoreCurrencyPipe } from '../../../shared/pipes/store-currency.pipe';
export interface RetailServiceItem {
  id: number;
  name: string;
  icon: string;
  ratePerUnit: number;
  unitName: string;
  defaultQty: number;
  allowOpenPrice?: boolean;
}

@Component({
  selector: 'app-general-retail-services',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, DecimalPipe, FormsModule, ModalComponent, ButtonComponent, StoreCurrencyPipe],
  template: `
    <div class="flex flex-col gap-2.5 p-3 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm select-none text-xs" dir="rtl">
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="text-base">📚</span>
          <span class="font-bold text-[#111315] dark:text-[#F3F5F3]">خدمات المكتبة والتغليف السريعة</span>
        </div>
        <button
          type="button"
          (click)="isServicesOpen.set(!isServicesOpen())"
          class="min-h-[34px] px-3 py-1 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F3F5F3] font-bold text-xs border border-[#D0DCD2] dark:border-[#2D3339] flex items-center gap-1 cursor-pointer"
        >
          <span>عرض الخدمات ({{ servicesList().length }})</span>
          <span>{{ isServicesOpen() ? '▲' : '▾' }}</span>
        </button>
      </div>

      <!-- Collapsible Quick Services Buttons Strip populated from Real DB -->
      @if (isServicesOpen()) {
        @if (servicesList().length === 0) {
          <div class="p-3 rounded-xl bg-gray-50 dark:bg-[#25292E] text-[11px] text-[#555E57] dark:text-[#9DA4A0] text-center border border-dashed border-[#D0DCD2] dark:border-[#2D3339]">
            لا توجد خدمات فورية مسجلة في الدليل بعد (أضف بنداً من نوع "خدمة بدون مخزون IsService" من دليل السلع والخدمات).
          </div>
        } @else {
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-[#EAEFEA] dark:border-[#282E34] animate-fade-in">
            @for (srv of servicesList(); track srv.id) {
              <button
                type="button"
                (click)="openServicePrompt(srv)"
                class="p-2.5 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/30 hover:bg-indigo-100/60 dark:hover:bg-indigo-900/40 border border-indigo-200 dark:border-indigo-800/60 text-right transition-all flex flex-col justify-between min-h-[64px] cursor-pointer"
                [attr.data-testid]="'service-btn-' + srv.id"
              >
                <div>
                  <div class="flex items-center justify-between mb-1">
                    <span class="text-base">{{ srv.icon }}</span>
                    <span class="font-mono text-[11px] text-indigo-700 dark:text-indigo-400 font-bold">
                      {{ srv.ratePerUnit | number:'1.2-2' }} ج / {{ srv.unitName }}
                    </span>
                  </div>
                  <span class="font-extrabold text-xs sm:text-sm text-[#111315] dark:text-white line-clamp-1">{{ srv.name }}</span>
                </div>
                <span class="text-[10px] font-semibold text-[#555E57] dark:text-[#9DA4A0] mt-1">تحديد العدد والإضافة +</span>
              </button>
            }
          </div>
        }
      }

      <!-- Service Quantity Prompt Modal -->
      <app-modal
        [isOpen]="isServiceModalOpen()"
        [title]="'إضافة خدمة: ' + (activeService()?.name || '')"
        size="sm"
        (closed)="isServiceModalOpen.set(false)"
      >
        @if (activeService(); as s) {
          <div class="space-y-4 select-none text-xs" dir="rtl">
            <div class="p-3 rounded-xl bg-gray-50 dark:bg-[#25292E] border border-gray-200 dark:border-gray-800 flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="text-2xl">{{ s.icon }}</span>
                <div>
                  <div class="font-bold text-sm text-gray-900 dark:text-gray-100">{{ s.name }}</div>
                  <div class="text-[10px] text-gray-500">سعر ال{{ s.unitName }}: {{ serviceUnitRate | number:'1.2-2' }} {{ '' | storeCurrency }}</div>
                </div>
              </div>
              <div class="text-left font-mono">
                <div class="text-[10px] text-gray-500">الإجمالي:</div>
                <div class="font-black text-base text-indigo-600 dark:text-indigo-400">
                  {{ (serviceUnitRate * serviceQuantity) | number:'1.2-2' }} ج
                </div>
              </div>
            </div>

            @if (s.allowOpenPrice) {
              <div class="space-y-1">
                <label class="font-bold text-amber-700 dark:text-amber-300 block">سعر الوحدة (سعر مفتوح):</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  [(ngModel)]="serviceUnitRate"
                  class="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#1E2226] border border-amber-400 font-mono font-bold text-sm"
                />
              </div>
            }

            <!-- Quantity Input -->
            <div class="space-y-1.5">
              <label class="font-bold text-gray-700 dark:text-gray-300 block">
                حدد عدد الـ ({{ s.unitName }}):
              </label>
              <div class="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="10000"
                  [(ngModel)]="serviceQuantity"
                  class="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#1E2226] border border-indigo-300 dark:border-indigo-700 text-lg font-mono font-black text-center text-indigo-900 dark:text-indigo-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <!-- Quick Presets -->
              <div class="flex items-center gap-1.5 pt-1">
                <button type="button" (click)="serviceQuantity = 1" class="flex-1 py-1 rounded bg-gray-100 dark:bg-[#25292E] font-bold text-[10px] hover:bg-gray-200">1</button>
                <button type="button" (click)="serviceQuantity = 5" class="flex-1 py-1 rounded bg-gray-100 dark:bg-[#25292E] font-bold text-[10px] hover:bg-gray-200">5</button>
                <button type="button" (click)="serviceQuantity = 10" class="flex-1 py-1 rounded bg-gray-100 dark:bg-[#25292E] font-bold text-[10px] hover:bg-gray-200">10</button>
                <button type="button" (click)="serviceQuantity = 20" class="flex-1 py-1 rounded bg-gray-100 dark:bg-[#25292E] font-bold text-[10px] hover:bg-gray-200">20</button>
                <button type="button" (click)="serviceQuantity = 50" class="flex-1 py-1 rounded bg-gray-100 dark:bg-[#25292E] font-bold text-[10px] hover:bg-gray-200">50</button>
              </div>
            </div>

            <!-- Notes Field -->
            <div class="space-y-1">
              <label class="font-bold text-gray-700 dark:text-gray-300 block">
                ملاحظات الخدمة أو نص بطاقة الإهداء (اختياري):
              </label>
              <input
                type="text"
                [(ngModel)]="serviceNotes"
                placeholder="مثال: تغليف بورق فضي وشريطة حمراء..."
                class="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#1E2226] border border-gray-300 dark:border-gray-700 text-xs"
              />
            </div>

            <!-- Footer -->
            <div class="flex items-center justify-between pt-2 border-t border-gray-200 dark:border-gray-800">
              <app-button variant="outline" (btnClick)="isServiceModalOpen.set(false)">
                إلغاء
              </app-button>
              <app-button variant="primary" (btnClick)="confirmServiceAddition()">
                إضافة الخدمة للفاتورة
              </app-button>
            </div>
          </div>
        }
      </app-modal>
    </div>
  `
})
export class GeneralRetailServicesComponent {
  readonly catalogItems = input<PosCatalogItemDto[]>([]);

  readonly serviceAdded = output<{
    productId: number;
    productName: string;
    sellingPrice: number;
    quantity: number;
    attributesJson: string;
    hasCustomPrice?: boolean;
  }>();

  readonly isServiceModalOpen = signal<boolean>(false);
  readonly isServicesOpen = signal<boolean>(false);
  readonly activeService = signal<RetailServiceItem | null>(null);
  serviceQuantity = 1;
  serviceUnitRate = 0;
  serviceNotes = '';

  readonly servicesList = computed<RetailServiceItem[]>(() => {
    return (this.catalogItems() || [])
      .filter((item) => {
        const attrs = parseProductAttributes(item.attributesJson);
        return item.productKind === 'Service' || !!attrs.isService;
      })
      .map((item) => {
        const attrs = parseProductAttributes(item.attributesJson);
        return {
          id: item.id,
          name: item.name,
          icon: '🖨️',
          ratePerUnit: item.sellingPrice,
          unitName: attrs.unitOfMeasure || 'خدمة',
          defaultQty: 1,
          allowOpenPrice: item.allowOpenPrice || !!attrs.allowOpenPrice
        };
      });
  });

  openServicePrompt(srv: RetailServiceItem): void {
    this.activeService.set(srv);
    this.serviceQuantity = srv.defaultQty || 1;
    this.serviceUnitRate = srv.ratePerUnit;
    this.serviceNotes = '';
    this.isServiceModalOpen.set(true);
  }

  confirmServiceAddition(): void {
    const srv = this.activeService();
    if (!srv) return;

    const qty = Math.max(1, Number(this.serviceQuantity) || 1);
    const rate = Math.max(0, Number(this.serviceUnitRate) || 0);
    const attributes = {
      isService: true,
      productKind: 'Service',
      serviceType: srv.name,
      unitRate: rate,
      unitName: srv.unitName,
      serviceNotes: this.serviceNotes.trim() || undefined
    };

    this.serviceAdded.emit({
      productId: srv.id,
      productName: `${srv.name} (${qty} ${srv.unitName})`,
      sellingPrice: rate,
      quantity: qty,
      attributesJson: JSON.stringify(attributes),
      hasCustomPrice: !!srv.allowOpenPrice
    });

    this.isServiceModalOpen.set(false);
  }
}
