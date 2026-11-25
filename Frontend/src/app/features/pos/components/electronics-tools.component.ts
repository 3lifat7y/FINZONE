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
export interface ElectronicsItemInput {
  productId: number;
  productName: string;
  sellingPrice: number;
  category: string;
  defaultWarrantyMonths: number;
  warrantyAgent?: string;
  warrantyTerms?: string;
}

export interface AddedElectronicsDevice {
  productId: number;
  productName: string;
  sellingPrice: number;
  quantity: number;
  serialNumber: string;
  imei?: string;
  warrantyMonths: number;
  warrantyExpiry: string;
  attributesJson: string;
}

@Component({
  selector: 'app-electronics-tools',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, DecimalPipe, FormsModule, ModalComponent, ButtonComponent, StoreCurrencyPipe],
  template: `
    <div class="flex flex-col gap-2.5 p-3 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm select-none text-xs" dir="rtl">
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="text-base">📱</span>
          <span class="font-bold text-[#111315] dark:text-[#F3F5F3]">تتبع السيريال والضمان (إلزامي)</span>
        </div>
        <button
          type="button"
          (click)="isQuickDevicesOpen.set(!isQuickDevicesOpen())"
          class="min-h-[34px] px-3 py-1 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F3F5F3] font-bold text-xs border border-[#D0DCD2] dark:border-[#2D3339] flex items-center gap-1 cursor-pointer"
        >
          <span>أجهزة السيريال السريعة ({{ commonDevices().length }})</span>
          <span>{{ isQuickDevicesOpen() ? '▲' : '▾' }}</span>
        </button>
      </div>

      <!-- Collapsible Real DB Devices Strip -->
      @if (isQuickDevicesOpen()) {
        @if (commonDevices().length === 0) {
          <div class="p-3 rounded-xl bg-gray-50 dark:bg-[#25292E] text-[11px] text-[#555E57] dark:text-[#9DA4A0] text-center border border-dashed border-[#D0DCD2] dark:border-[#2D3339]">
            لا توجد أجهزة مفعّل لها تتبع سيريال في الكتالوج حالياً.
          </div>
        } @else {
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#EAEFEA] dark:border-[#282E34] animate-fade-in">
            @for (dev of commonDevices(); track dev.productId) {
              <button
                type="button"
                (click)="promptDeviceSerial(dev)"
                class="p-2.5 rounded-xl bg-amber-50/50 dark:bg-amber-950/30 hover:bg-amber-100/60 dark:hover:bg-amber-900/40 border border-amber-200 dark:border-amber-800/60 text-right transition-all flex flex-col justify-between min-h-[64px] cursor-pointer"
                [attr.data-testid]="'device-btn-' + dev.productId"
              >
                <div>
                  <span class="font-extrabold text-xs sm:text-sm text-[#111315] dark:text-white truncate block">{{ dev.productName }}</span>
                  <span class="text-[11px] font-semibold text-amber-800 dark:text-amber-300">ضمان {{ dev.defaultWarrantyMonths }} شهراً 🛡️</span>
                </div>
                <span class="font-mono font-black text-emerald-700 dark:text-emerald-400 text-sm mt-1">
                  {{ dev.sellingPrice | number:'1.2-2' }} ج
                </span>
              </button>
            }
          </div>
        }
      }

      <!-- Mandatory Serial & Warranty Prompt Modal -->
      <app-modal
        [isOpen]="isSerialModalOpen()"
        title="تسجيل السيريال نمبر / IMEI وشهادة الضمان"
        size="md"
        (closed)="isSerialModalOpen.set(false)"
      >
        @if (activeDevice(); as d) {
          <div class="space-y-4 select-none text-xs" dir="rtl">
            <!-- Device Info Banner -->
            <div class="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-[#25292E] border border-gray-200 dark:border-gray-800">
              <div>
                <span class="font-bold text-sm text-gray-900 dark:text-gray-100">{{ d.productName }}</span>
                <div class="text-[10px] text-gray-500">سعر البيع المعتمد: {{ d.sellingPrice | number:'1.2-2' }} {{ '' | storeCurrency }}</div>
              </div>
              <span class="font-mono text-xs px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-bold">
                سيريال إلزامي
              </span>
            </div>

            <!-- Serial Input Field -->
            <div class="space-y-1">
              <label class="font-bold text-gray-800 dark:text-gray-200 flex items-center justify-between">
                <span>1. رقم السيريال نمبر الفردي (Serial Number):</span>
                <span class="text-[10px] text-gray-500 font-normal">امسح باركود الكرتونة أو اكتبه</span>
              </label>
              <div class="flex items-center gap-1.5">
                <input
                  type="text"
                  [(ngModel)]="serialNumberInput"
                  placeholder="مثال: SN-APPL-16PRO-928124"
                  class="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#1E2226] border border-gray-300 dark:border-gray-700 font-mono text-xs font-bold text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  data-testid="serial-input"
                />
                <button
                  type="button"
                  (click)="generateMockSerial()"
                  class="px-2.5 py-2 rounded-xl bg-gray-100 dark:bg-[#25292E] border border-gray-300 dark:border-gray-700 hover:bg-gray-200 text-[10px] font-bold whitespace-nowrap"
                  title="توليد سيريال سريع"
                >
                  توليد سيريال 🎲
                </button>
              </div>
            </div>

            <!-- Optional IMEI -->
            <div class="space-y-1">
              <label class="font-bold text-gray-800 dark:text-gray-200 block">
                2. رقم الـ IMEI (للهواتف والأجهزة الذكية - اختياري):
              </label>
              <input
                type="text"
                [(ngModel)]="imeiInput"
                placeholder="مثال: 359812093821934"
                class="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#1E2226] border border-gray-300 dark:border-gray-700 font-mono text-xs text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>

            <!-- Warranty Period Options -->
            <div class="space-y-1">
              <label class="font-bold text-gray-800 dark:text-gray-200 block">
                3. فترة الضمان المعتمدة:
              </label>
              <div class="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  (click)="warrantyMonths.set(12)"
                  [ngClass]="warrantyMonths() === 12 ? 'bg-amber-600 text-white font-bold ring-2 ring-amber-500' : 'bg-gray-50 dark:bg-[#25292E] text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-gray-800'"
                  class="p-2 rounded-xl text-center text-xs transition-all cursor-pointer"
                >
                  ضمان سنة (12 شهر)
                </button>
                <button
                  type="button"
                  (click)="warrantyMonths.set(24)"
                  [ngClass]="warrantyMonths() === 24 ? 'bg-amber-600 text-white font-bold ring-2 ring-amber-500' : 'bg-gray-50 dark:bg-[#25292E] text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-gray-800'"
                  class="p-2 rounded-xl text-center text-xs transition-all cursor-pointer"
                >
                  ضمان سنتين (24 شهر)
                </button>
                <button
                  type="button"
                  (click)="warrantyMonths.set(36)"
                  [ngClass]="warrantyMonths() === 36 ? 'bg-amber-600 text-white font-bold ring-2 ring-amber-500' : 'bg-gray-50 dark:bg-[#25292E] text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-gray-800'"
                  class="p-2 rounded-xl text-center text-xs transition-all cursor-pointer"
                >
                  ضمان 3 سنوات (36 شهر)
                </button>
              </div>
            </div>

            <!-- Warranty Certificate Terms Summary -->
            <div class="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[10px] space-y-1">
              <div class="font-bold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                <span>🛡️</span>
                <span>ملحق شهادة الضمان المعتمد: {{ d.warrantyAgent || 'الوكيل المعتمد' }}</span>
              </div>
              <div class="text-amber-800 dark:text-amber-300">
                تاريخ انتهاء الضمان المحسوب: <strong>{{ computedWarrantyExpiry() }}</strong> |
                {{ d.warrantyTerms || 'يشمل عيوب الصناعة حسب شروط الفاتورة.' }}
              </div>
            </div>

            <!-- Actions -->
            <div class="flex items-center justify-between pt-2 border-t border-gray-200 dark:border-gray-800">
              <app-button variant="outline" (btnClick)="isSerialModalOpen.set(false)">
                إلغاء
              </app-button>
              <app-button
                variant="primary"
                [disabled]="!serialNumberInput.trim()"
                (btnClick)="confirmDeviceAddition()"
              >
                تأكيد السيريال وإضافة للإيصال
              </app-button>
            </div>
          </div>
        }
      </app-modal>
    </div>
  `
})
export class ElectronicsToolsComponent {
  readonly catalogItems = input<PosCatalogItemDto[]>([]);

  readonly deviceAdded = output<AddedElectronicsDevice>();

  readonly isSerialModalOpen = signal<boolean>(false);
  readonly isQuickDevicesOpen = signal<boolean>(false);
  readonly activeDevice = signal<ElectronicsItemInput | null>(null);

  serialNumberInput = '';
  imeiInput = '';
  readonly warrantyMonths = signal<number>(12);

  readonly commonDevices = computed<ElectronicsItemInput[]>(() => {
    return (this.catalogItems() || [])
      .filter((item) => {
        const attrs = parseProductAttributes(item.attributesJson);
        return !!attrs.requiresSerial;
      })
      .map((item) => {
        const attrs = parseProductAttributes(item.attributesJson);
        return {
          productId: item.id,
          productName: item.name,
          sellingPrice: item.sellingPrice,
          category: item.categoryName || 'electronics',
          defaultWarrantyMonths: Number(attrs.warrantyMonths) || 12,
          warrantyAgent: attrs.warrantyAgent,
          warrantyTerms: attrs.warrantyTerms
        };
      });
  });

  readonly computedWarrantyExpiry = computed(() => {
    const months = this.warrantyMonths();
    const d = new Date();
    d.setMonth(d.getMonth() + months);
    return d.toISOString().split('T')[0];
  });

  promptDeviceSerial(dev: ElectronicsItemInput): void {
    this.activeDevice.set(dev);
    this.serialNumberInput = '';
    this.imeiInput = '';
    this.warrantyMonths.set(dev.defaultWarrantyMonths || 12);
    this.isSerialModalOpen.set(true);
  }

  generateMockSerial(): void {
    const random = Math.floor(100000 + Math.random() * 900000);
    this.serialNumberInput = `SN-${random}`;
  }

  confirmDeviceAddition(): void {
    const dev = this.activeDevice();
    const serial = this.serialNumberInput.trim();
    if (!dev || !serial) return;

    const attributes = {
      serialNumber: serial,
      imei: this.imeiInput.trim() || undefined,
      warrantyMonths: this.warrantyMonths(),
      warrantyExpiry: this.computedWarrantyExpiry(),
      warrantyTerms:
        dev.warrantyTerms ||
        `ضمان ${dev.warrantyAgent || 'الوكيل المعتمد'} لمدة ${this.warrantyMonths()} شهراً من تاريخ الفاتورة`
    };

    this.deviceAdded.emit({
      productId: dev.productId,
      productName: dev.productName,
      sellingPrice: dev.sellingPrice,
      quantity: 1,
      serialNumber: serial,
      imei: this.imeiInput.trim() || undefined,
      warrantyMonths: this.warrantyMonths(),
      warrantyExpiry: this.computedWarrantyExpiry(),
      attributesJson: JSON.stringify(attributes)
    });

    this.isSerialModalOpen.set(false);
  }
}
