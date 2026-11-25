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
import { RouterLink } from '@angular/router';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import {
  PosCatalogCategoryDto,
  PosCatalogItemDto,
  RestaurantOrderType,
  SalesInvoiceDraftSummaryDto
} from '../../../core/models/pos.models';
import {
  RestaurantModifierGroupDto,
  RestaurantTableDto
} from '../../../core/services/industry-specialization.service';
import { parseProductAttributes } from '../../../core/models/product-attributes.models';

import { StoreCurrencyPipe } from '../../../shared/pipes/store-currency.pipe';
export interface RestaurantModifierGroupDef {
  name: string;
  selectionType: 'Single' | 'Multiple' | string;
  isRequired: boolean;
  options: { name: string; price: number }[];
}

export interface RestaurantItemOption {
  id: number;
  name: string;
  category: string;
  basePrice: number;
  icon: string;
  hasModifiers: boolean;
  isBestSeller?: boolean;
  preparationStation?: string;
  availableSizes?: { name: string; extraPrice: number }[];
  availableAddOns?: { name: string; price: number }[];
  modifierGroupDefs?: RestaurantModifierGroupDef[];
}

export interface AddedRestaurantItem {
  id: number;
  name: string;
  sellingPrice: number;
  quantity: number;
  attributesJson?: string;
  notes?: string;
}

@Component({
  selector: 'app-restaurant-touch-grid',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, DecimalPipe, FormsModule, RouterLink, ModalComponent, ButtonComponent, StoreCurrencyPipe],
  template: `
    <div class="flex flex-col gap-3 select-none" dir="rtl">
      <!-- Top Category Tabs Bar derived dynamically from DB Catalog Categories -->
      <div class="flex flex-wrap items-center gap-2 pb-1">
        @for (cat of categories(); track cat.id) {
          <button
            type="button"
            (click)="selectedCategoryId.set(cat.id)"
            [ngClass]="selectedCategoryId() === cat.id ? 'bg-amber-600 text-white font-extrabold shadow-md shadow-amber-600/20 ring-2 ring-amber-500' : 'bg-white dark:bg-[#1E2226] text-[#111315] dark:text-[#F3F5F3] font-bold hover:bg-amber-50 dark:hover:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339]'"
            class="min-h-[42px] px-3.5 py-2 rounded-xl text-sm flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer flex-shrink-0"
            [attr.data-testid]="'restaurant-cat-' + cat.id"
          >
            <span>{{ cat.icon }}</span>
            <span>{{ cat.name }}</span>
            <span
              [ngClass]="selectedCategoryId() === cat.id ? 'bg-black/20 text-white' : 'bg-[#F3F5F3] dark:bg-white/10 text-[#111315] dark:text-[#E9FF78]'"
              class="text-xs px-1.5 py-0.5 rounded-full font-mono font-bold"
            >
              {{ getCategoryCount(cat.id) }}
            </span>
          </button>
        }
      </div>

      <!-- Compact Kitchen Ticket & Contextual Order Info Bar + Occupied Tables -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50/70 dark:bg-[#1E2226] border border-amber-200 dark:border-amber-800/60 text-xs">
        <div class="flex flex-wrap items-center gap-2">
          @if (currentOrderType() === 'DineIn') {
            @if (tables().length > 0) {
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-amber-900 dark:text-amber-200 font-bold">الطاولة:</span>
                <select
                  [ngModel]="selectedTableId()"
                  (ngModelChange)="onTableSelect($event)"
                  class="px-2.5 py-1 rounded-lg bg-white dark:bg-[#25292E] border border-amber-300 dark:border-amber-700 font-bold text-xs text-[#111315] dark:text-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  data-testid="pos-table-select"
                >
                  <option [ngValue]="null">-- اختر طاولة --</option>
                  @for (t of tables(); track t.id) {
                    <option [ngValue]="t.id">
                      #{{ t.tableNumber }} {{ t.name }} ({{ t.status === 'Available' ? 'متاحة' : (t.status === 'Occupied' ? 'مشغولة' : 'محجوزة') }})
                    </option>
                  }
                </select>
              </div>
            } @else {
              <div class="flex items-center gap-1.5">
                <span class="text-amber-900 dark:text-amber-200 font-bold">طاولة رقم:</span>
                <input
                  type="text"
                  [ngModel]="tableNumber()"
                  (ngModelChange)="tableNumberChange.emit($event)"
                  placeholder="مثال: 5"
                  class="w-16 px-2 py-1 rounded-lg bg-white dark:bg-[#25292E] border border-amber-300 dark:border-amber-700 text-center font-mono font-bold text-xs text-[#111315] dark:text-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>
            }
            @for (draft of dineInDrafts(); track draft.id) {
              <button
                type="button"
                (click)="resumeDraft.emit(draft.id)"
                class="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-bold text-[11px] hover:bg-amber-200 transition-colors cursor-pointer"
                [title]="'استئناف فاتورة ' + draft.invoiceNumber"
              >
                🍽️ {{ draft.invoiceNumber }} ({{ draft.totalAmount | number:'1.0-0' }}ج)
              </button>
            }
          } @else if (currentOrderType() === 'Delivery') {
            <button
              type="button"
              (click)="isDeliveryModalOpen.set(true)"
              class="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold text-xs hover:bg-amber-700 flex items-center gap-1.5 cursor-pointer"
            >
              <span>📍</span>
              <span>{{ deliveryAddress() ? 'عنوان: ' + deliveryAddress() : 'تسجيل عنوان وبيانات التوصيل' }}</span>
            </button>
          } @else {
            <span class="font-bold text-amber-900 dark:text-amber-200">🍽️ قائمة المنيو السريعة (تلمس الوجبة للإضافة)</span>
          }
        </div>

        <!-- Trigger Kitchen Order Ticket (KOT + KDS) -->
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            (click)="sendToKitchen.emit()"
            class="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
            title="إرسال الطلب لشاشة المطبخ الحية KDS"
            data-testid="send-to-kds-btn"
          >
            <span>🚀</span>
            <span>إرسال للمطبخ (KDS)</span>
          </button>
          <button
            type="button"
            (click)="openKotModal.emit()"
            class="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
            title="معاينة وطباعة تذكرة الشيف للمطبخ بدون أسعار"
          >
            <span>👨‍🍳</span>
            <span>طباعة KOT</span>
          </button>
        </div>
      </div>

      <!-- Touch Product Cards Grid from Real Database -->
      @if (filteredItems().length === 0) {
        <div class="p-6 rounded-2xl bg-white dark:bg-[#1C1F23] border border-dashed border-[#D0DCD2] dark:border-[#2D3339] text-center space-y-2 text-xs">
          <p class="font-bold text-[#111315] dark:text-[#F3F5F3]">لا توجد وجبات مضافة في هذا القسم حالياً</p>
          <p class="text-[#555E57] dark:text-[#9DA4A0]">يمكنك إضافة وجبات ومشروبات المنيو من شاشة إضافة الصنف لتظهر هنا مباشرة.</p>
          <a
            routerLink="/products/create"
            class="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition-colors"
          >
            + إضافة وجبة جديدة للمنيو
          </a>
        </div>
      } @else {
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 overflow-y-auto max-h-[460px] p-0.5">
          @for (item of filteredItems(); track item.id) {
            <div
              (click)="handleItemClick(item)"
              class="group relative flex flex-col justify-between p-3.5 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] hover:border-amber-500 dark:hover:border-amber-400 hover:shadow-lg transition-all cursor-pointer active:scale-[0.98] min-h-[124px]"
              [attr.data-testid]="'touch-item-' + item.id"
            >
              <div>
                <div class="flex items-start justify-between gap-1 mb-1.5">
                  <span class="text-2xl">{{ item.icon }}</span>
                  <div class="flex items-center gap-1">
                    @if (item.isBestSeller) {
                      <span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300">⭐</span>
                    }
                    @if (item.hasModifiers) {
                      <span class="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200">
                        خيارات ⚙️
                      </span>
                    }
                  </div>
                </div>
                <h3 class="font-extrabold text-sm sm:text-[15px] text-[#111315] dark:text-white leading-snug line-clamp-2">
                  {{ item.name }}
                </h3>
              </div>

              <div class="flex items-center justify-between mt-2.5 pt-2 border-t border-[#EAEFEA] dark:border-[#282E34]">
                <span class="font-mono font-black text-base text-amber-800 dark:text-amber-300">
                  {{ item.basePrice | number:'1.2-2' }} <span class="text-xs font-bold">ج</span>
                </span>
                <span class="w-7 h-7 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 flex items-center justify-center font-extrabold text-sm group-hover:bg-amber-600 group-hover:text-white transition-colors">
                  +
                </span>
              </div>
            </div>
          }
        </div>
      }

      <!-- Item Modifiers & Add-ons Modal -->
      <app-modal
        [isOpen]="isModifierModalOpen()"
        [title]="'تخصيص الصنف: ' + (activeModifierItem()?.name || '')"
        size="md"
        (closed)="closeModifierModal()"
      >
        @if (activeModifierItem(); as item) {
          <div class="space-y-4 select-none text-xs" dir="rtl">
            <!-- Size Selection -->
            @if (item.availableSizes && item.availableSizes.length > 0) {
              <div class="space-y-2">
                <label class="font-bold text-gray-800 dark:text-gray-200 block">1. اختر الحجم:</label>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  @for (sz of item.availableSizes; track sz.name) {
                    <button
                      type="button"
                      (click)="selectedSize.set(sz)"
                      [ngClass]="selectedSize()?.name === sz.name ? 'bg-amber-600 text-white font-bold ring-2 ring-amber-500' : 'bg-gray-50 dark:bg-[#25292E] text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-gray-800 hover:bg-gray-100'"
                      class="p-2.5 rounded-xl text-center flex flex-col items-center gap-0.5 transition-all cursor-pointer"
                    >
                      <span>{{ sz.name }}</span>
                      <span class="text-[10px] font-mono opacity-90">
                        @if (sz.extraPrice > 0) {
                          +{{ sz.extraPrice }} {{ '' | storeCurrency }}
                        } @else {
                          أساسي
                        }
                      </span>
                    </button>
                  }
                </div>
              </div>
            }

            <!-- Add-ons Selection (Grouped with Real Prices & Single/Multiple rules) -->
            @if (item.modifierGroupDefs && item.modifierGroupDefs.length > 0) {
              <div class="space-y-3">
                @for (grp of item.modifierGroupDefs; track grp.name) {
                  <div class="space-y-1.5 p-2.5 rounded-xl bg-gray-50/70 dark:bg-[#25292E]/50 border border-gray-200 dark:border-gray-800">
                    <div class="flex items-center justify-between">
                      <label class="font-bold text-gray-800 dark:text-gray-200">
                        {{ grp.name }}
                      </label>
                      <span class="text-[10px] px-2 py-0.5 rounded-full font-bold"
                        [ngClass]="grp.isRequired ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300' : 'bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-300'">
                        {{ grp.isRequired ? 'إجباري' : 'اختياري' }} • {{ grp.selectionType === 'Single' ? 'اختر واحداً' : 'متعدد' }}
                      </span>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      @for (opt of grp.options; track opt.name) {
                        <label
                          class="flex items-center justify-between p-2 rounded-xl border transition-all cursor-pointer"
                          [ngClass]="isAddonSelected(opt.name) ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-500 text-amber-950 dark:text-amber-100 font-bold' : 'bg-white dark:bg-[#1C1F23] border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300'"
                        >
                          <div class="flex items-center gap-2">
                            <input
                              [type]="grp.selectionType === 'Single' ? 'radio' : 'checkbox'"
                              [name]="'mod-grp-' + grp.name"
                              [checked]="isAddonSelected(opt.name)"
                              (change)="toggleGroupedOption(grp, opt)"
                              class="rounded text-amber-600 focus:ring-amber-500"
                            />
                            <span>{{ opt.name }}</span>
                          </div>
                          @if (opt.price > 0) {
                            <span class="font-mono text-[11px] font-bold text-amber-700 dark:text-[#E9FF78]">+{{ opt.price }} ج</span>
                          }
                        </label>
                      }
                    </div>
                  </div>
                }
              </div>
            } @else if (item.availableAddOns && item.availableAddOns.length > 0) {
              <div class="space-y-2">
                <label class="font-bold text-gray-800 dark:text-gray-200 block">2. إضافات اختيارية:</label>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  @for (addon of item.availableAddOns; track addon.name) {
                    <label
                      class="flex items-center justify-between p-2.5 rounded-xl border transition-all cursor-pointer"
                      [ngClass]="isAddonSelected(addon.name) ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-500 text-amber-950 dark:text-amber-100 font-bold' : 'bg-gray-50 dark:bg-[#25292E] border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300'"
                    >
                      <div class="flex items-center gap-2">
                        <input
                          type="checkbox"
                          [checked]="isAddonSelected(addon.name)"
                          (change)="toggleAddOn(addon)"
                          class="rounded text-amber-600 focus:ring-amber-500"
                        />
                        <span>{{ addon.name }}</span>
                      </div>
                      @if (addon.price > 0) {
                        <span class="font-mono text-[11px] font-bold">+{{ addon.price }} ج</span>
                      }
                    </label>
                  }
                </div>
              </div>
            }

            <!-- Kitchen Quick Notes -->
            <div class="space-y-2">
              <label class="font-bold text-gray-800 dark:text-gray-200 block">3. تعليمات التحضير للشيف (تطبع في تذكرة المطبخ):</label>
              <div class="flex flex-wrap gap-1.5">
                @for (preset of kitchenNotePresets; track preset) {
                  <button
                    type="button"
                    (click)="togglePresetNote(preset)"
                    [ngClass]="activeNotes().includes(preset) ? 'bg-indigo-600 text-white font-bold' : 'bg-gray-100 dark:bg-[#25292E] text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-800 hover:bg-gray-200'"
                    class="px-2.5 py-1 rounded-full text-[11px] transition-all cursor-pointer"
                  >
                    {{ preset }}
                  </button>
                }
              </div>
              <input
                type="text"
                [(ngModel)]="customNote"
                placeholder="ملاحظة إضافية خاصة للمطبخ..."
                class="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#1E2226] border border-gray-200 dark:border-gray-700 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>

            @if (modifierValidationError()) {
              <div class="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-bold text-[11px]">
                {{ modifierValidationError() }}
              </div>
            }

            <!-- Action Footer -->
            <div class="flex items-center justify-between pt-3 border-t border-gray-200 dark:border-gray-800">
              <app-button variant="outline" (btnClick)="closeModifierModal()">
                إلغاء
              </app-button>
              <app-button variant="primary" (btnClick)="confirmItemAddition()">
                <div class="flex items-center gap-2 font-bold">
                  <span>{{ editingCartIndex() !== null ? 'تحديث الصنف في السلة' : 'تأكيد وإضافة للسلة' }}</span>
                  <span class="font-mono">({{ computedItemTotal() | number:'1.2-2' }} ج)</span>
                </div>
              </app-button>
            </div>
          </div>
        }
      </app-modal>

      <!-- Delivery Address Modal -->
      <app-modal
        [isOpen]="isDeliveryModalOpen()"
        title="بيانات طلب التوصيل الخارجي (Delivery)"
        size="sm"
        (closed)="isDeliveryModalOpen.set(false)"
      >
        <div class="space-y-3 select-none text-xs" dir="rtl">
          <div>
            <label class="font-bold text-gray-700 dark:text-gray-300 block mb-1">اسم العميل:</label>
            <input type="text" [(ngModel)]="customerName" placeholder="الاسم بالكامل..." class="w-full px-3 py-2 rounded-lg border dark:bg-[#25292E] dark:border-gray-700" />
          </div>
          <div>
            <label class="font-bold text-gray-700 dark:text-gray-300 block mb-1">رقم الهاتف:</label>
            <input type="text" [(ngModel)]="customerPhone" placeholder="01xxxxxxxxx" class="w-full px-3 py-2 rounded-lg border font-mono dark:bg-[#25292E] dark:border-gray-700" />
          </div>
          <div>
            <label class="font-bold text-gray-700 dark:text-gray-300 block mb-1">عنوان التوصيل بالتفصيل:</label>
            <textarea [(ngModel)]="deliveryAddressInput" rows="2" placeholder="الشارع، رقم العمارة، الدور..." class="w-full px-3 py-2 rounded-lg border dark:bg-[#25292E] dark:border-gray-700"></textarea>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <app-button variant="outline" (btnClick)="isDeliveryModalOpen.set(false)">إلغاء</app-button>
            <app-button variant="primary" (btnClick)="saveDeliveryDetails()">حفظ العنوان</app-button>
          </div>
        </div>
      </app-modal>
    </div>
  `
})
export class RestaurantTouchGridComponent {
  readonly currentOrderType = input<RestaurantOrderType>('Takeaway');
  readonly tableNumber = input<string>('');
  readonly deliveryAddress = input<string>('');
  readonly catalogItems = input<PosCatalogItemDto[]>([]);
  readonly catalogCategories = input<PosCatalogCategoryDto[]>([]);
  readonly activeDrafts = input<SalesInvoiceDraftSummaryDto[]>([]);
  readonly modifierGroups = input<RestaurantModifierGroupDto[]>([]);
  readonly tables = input<RestaurantTableDto[]>([]);
  readonly selectedTableId = input<number | null>(null);

  readonly itemAdded = output<AddedRestaurantItem>();
  readonly itemCustomized = output<{ index: number; item: AddedRestaurantItem }>();
  readonly tableNumberChange = output<string>();
  readonly selectedTableIdChange = output<number | null>();
  readonly deliveryDetailsChange = output<{ name: string; phone: string; address: string }>();
  readonly openKotModal = output<void>();
  readonly sendToKitchen = output<void>();
  readonly resumeDraft = output<number>();

  readonly selectedCategoryId = signal<string>('all');
  readonly isModifierModalOpen = signal<boolean>(false);
  readonly activeModifierItem = signal<RestaurantItemOption | null>(null);
  readonly editingCartIndex = signal<number | null>(null);
  readonly modifierValidationError = signal<string | null>(null);
  readonly selectedSize = signal<{ name: string; extraPrice: number } | null>(null);
  readonly selectedAddOns = signal<{ name: string; price: number }[]>([]);
  readonly activeNotes = signal<string[]>([]);
  customNote = '';

  readonly isDeliveryModalOpen = signal<boolean>(false);
  customerName = '';
  customerPhone = '';
  deliveryAddressInput = '';

  readonly kitchenNotePresets = [
    'بدون بصل',
    'بدون مخلل',
    'صوص إضافي جانب',
    'سبايسي زيادة',
    'ثلج أقل',
    'بدون سكر',
    'تجهيز مستعجل'
  ];

  readonly dineInDrafts = computed(() =>
    (this.activeDrafts() || []).filter((d) => d.orderType === 'DineIn')
  );

  readonly categories = computed(() => {
    const dbCats = this.catalogCategories() || [];
    return [
      { id: 'all', name: 'الكل (الأكثر طلباً)', icon: '⭐' },
      ...dbCats.map((c) => ({ id: String(c.id), name: c.name, icon: '🍽️' }))
    ];
  });

  readonly restaurantCatalog = computed<RestaurantItemOption[]>(() => {
    const items = this.catalogItems() || [];
    const apiGroups = this.modifierGroups() || [];
    const mapped = items.map((item) => {
      const attrs = parseProductAttributes(item.attributesJson);
      const sizes = Array.isArray(attrs.sizes) ? attrs.sizes : [];
      const groupNames = Array.isArray(attrs.modifierGroups) ? attrs.modifierGroups : [];

      const modifierGroupDefs: RestaurantModifierGroupDef[] = groupNames.map((gName) => {
        const match = apiGroups.find((ag) => ag.name.trim().toLowerCase() === gName.trim().toLowerCase());
        if (match && match.options && match.options.length > 0) {
          return {
            name: match.name,
            selectionType: match.selectionType,
            isRequired: match.isRequired,
            options: match.options
              .filter((o) => o.isAvailable !== false)
              .map((o) => ({ name: o.name, price: Number(o.extraPrice) || 0 }))
          };
        }
        return {
          name: gName,
          selectionType: 'Multiple',
          isRequired: false,
          options: [{ name: gName, price: 0 }]
        };
      });

      const addOns = modifierGroupDefs.flatMap((g) => g.options);

      return {
        id: item.id,
        name: item.name,
        category: item.categoryId ? String(item.categoryId) : 'uncategorized',
        basePrice: item.sellingPrice,
        icon: attrs.icon || '🍽️',
        hasModifiers: sizes.length > 0 || modifierGroupDefs.length > 0,
        isBestSeller: !!attrs.isBestSeller,
        preparationStation: attrs.preparationStation,
        availableSizes: sizes.length > 0 ? sizes : undefined,
        availableAddOns: addOns.length > 0 ? addOns : undefined,
        modifierGroupDefs: modifierGroupDefs.length > 0 ? modifierGroupDefs : undefined
      };
    });
    return mapped.sort((a, b) => Number(!!b.isBestSeller) - Number(!!a.isBestSeller));
  });

  readonly filteredItems = computed(() => {
    const cat = this.selectedCategoryId();
    const list = this.restaurantCatalog();
    if (cat === 'all') return list;
    return list.filter((i) => i.category === cat);
  });

  getCategoryCount(catId: string): number {
    const list = this.restaurantCatalog();
    if (catId === 'all') return list.length;
    return list.filter((i) => i.category === catId).length;
  }

  handleItemClick(item: RestaurantItemOption): void {
    if (item.hasModifiers) {
      this.openModifierModal(item);
    } else {
      this.itemAdded.emit({
        id: item.id,
        name: item.name,
        sellingPrice: item.basePrice,
        quantity: 1
      });
    }
  }

  onTableSelect(tableId: number | null): void {
    if (!tableId) {
      this.selectedTableIdChange.emit(null);
      this.tableNumberChange.emit('');
      return;
    }
    const table = this.tables().find((t) => t.id === Number(tableId));
    if (!table) return;

    this.selectedTableIdChange.emit(table.id);
    this.tableNumberChange.emit(table.tableNumber);

    if (table.status === 'Occupied' && table.activeDraftId) {
      this.resumeDraft.emit(table.activeDraftId);
    }
  }

  openModifierModalForCatalogItem(catalogItem: PosCatalogItemDto): boolean {
    const found = this.restaurantCatalog().find((i) => i.id === catalogItem.id);
    if (found && found.hasModifiers) {
      this.openModifierModal(found);
      return true;
    }
    return false;
  }

  openCustomizeForCartLine(
    cartIndex: number,
    line: { productId: number; productName: string; sellingPrice: number; quantity: number; attributesJson?: string | null }
  ): void {
    const found = this.restaurantCatalog().find((i) => i.id === line.productId);
    const option: RestaurantItemOption = found || {
      id: line.productId,
      name: line.productName,
      category: 'uncategorized',
      basePrice: line.sellingPrice,
      icon: '🍽️',
      hasModifiers: false
    };

    this.editingCartIndex.set(cartIndex);
    this.modifierValidationError.set(null);
    this.activeModifierItem.set(option);

    const parsed = parseProductAttributes(line.attributesJson) as Record<string, any>;
    const sizeName = typeof parsed['size'] === 'string' ? parsed['size'] : null;
    this.selectedSize.set(
      (sizeName && option.availableSizes?.find((s) => s.name === sizeName)) || option.availableSizes?.[0] || null
    );

    const existingAddons: { name: string; price: number }[] = [];
    if (Array.isArray(parsed['addOns'])) {
      const allDefs = option.modifierGroupDefs?.flatMap((g) => g.options) || option.availableAddOns || [];
      for (const raw of parsed['addOns']) {
        const cleanName = String(raw).replace(/\s*\(\+\d+(\.\d+)?ج\)$/, '').trim();
        const def = allDefs.find((o) => o.name === cleanName);
        if (def) {
          existingAddons.push(def);
        }
      }
    }
    this.selectedAddOns.set(existingAddons);

    const rawNotes = typeof parsed['kitchenNotes'] === 'string'
      ? parsed['kitchenNotes'].split('|').map((n: string) => n.trim()).filter(Boolean)
      : [];
    const presets = rawNotes.filter((n: string) => this.kitchenNotePresets.includes(n));
    const custom = rawNotes.filter((n: string) => !this.kitchenNotePresets.includes(n)).join(' | ');
    this.activeNotes.set(presets);
    this.customNote = custom;
    this.isModifierModalOpen.set(true);
  }

  openModifierModal(item: RestaurantItemOption): void {
    this.editingCartIndex.set(null);
    this.modifierValidationError.set(null);
    this.activeModifierItem.set(item);
    this.selectedSize.set(item.availableSizes?.[0] || null);
    this.selectedAddOns.set([]);
    this.activeNotes.set([]);
    this.customNote = '';
    this.isModifierModalOpen.set(true);
  }

  closeModifierModal(): void {
    this.isModifierModalOpen.set(false);
    this.activeModifierItem.set(null);
    this.editingCartIndex.set(null);
    this.modifierValidationError.set(null);
  }

  toggleGroupedOption(grp: RestaurantModifierGroupDef, opt: { name: string; price: number }): void {
    this.modifierValidationError.set(null);
    if (grp.selectionType === 'Single') {
      const groupOptNames = new Set(grp.options.map((o) => o.name));
      this.selectedAddOns.update((list) => [
        ...list.filter((a) => !groupOptNames.has(a.name)),
        opt
      ]);
      return;
    }
    this.toggleAddOn(opt);
  }

  toggleAddOn(addon: { name: string; price: number }): void {
    this.modifierValidationError.set(null);
    const current = this.selectedAddOns();
    const index = current.findIndex((a) => a.name === addon.name);
    if (index > -1) {
      this.selectedAddOns.set(current.filter((_, i) => i !== index));
    } else {
      this.selectedAddOns.set([...current, addon]);
    }
  }

  isAddonSelected(name: string): boolean {
    return this.selectedAddOns().some((a) => a.name === name);
  }

  togglePresetNote(note: string): void {
    const current = this.activeNotes();
    if (current.includes(note)) {
      this.activeNotes.set(current.filter((n) => n !== note));
    } else {
      this.activeNotes.set([...current, note]);
    }
  }

  readonly computedItemTotal = computed(() => {
    const item = this.activeModifierItem();
    if (!item) return 0;
    let total = item.basePrice;
    const size = this.selectedSize();
    if (size) total += size.extraPrice;
    const addons = this.selectedAddOns();
    for (const a of addons) {
      total += a.price;
    }
    return Math.max(0, total);
  });

  confirmItemAddition(): void {
    const item = this.activeModifierItem();
    if (!item) return;

    if (item.modifierGroupDefs && item.modifierGroupDefs.length > 0) {
      const selectedNames = new Set(this.selectedAddOns().map((a) => a.name));
      for (const grp of item.modifierGroupDefs) {
        if (grp.isRequired && !grp.options.some((o) => selectedNames.has(o.name))) {
          this.modifierValidationError.set(`يرجى اختيار خيار واحد على الأقل من مجموعة "${grp.name}".`);
          return;
        }
      }
    }

    const size = this.selectedSize();
    const addOns = this.selectedAddOns().map((a) => (a.price > 0 ? `${a.name} (+${a.price}ج)` : a.name));
    const allNotes = [...this.activeNotes()];
    if (this.customNote.trim()) {
      allNotes.push(this.customNote.trim());
    }

    const attributes: Record<string, any> = {};
    if (size) attributes['size'] = size.name;
    if (addOns.length) attributes['addOns'] = addOns;
    if (allNotes.length) attributes['kitchenNotes'] = allNotes.join(' | ');

    const payload: AddedRestaurantItem = {
      id: item.id,
      name: item.name,
      sellingPrice: this.computedItemTotal(),
      quantity: 1,
      attributesJson: Object.keys(attributes).length ? JSON.stringify(attributes) : undefined,
      notes: allNotes.join(' | ')
    };

    const editIdx = this.editingCartIndex();
    if (editIdx !== null) {
      this.itemCustomized.emit({ index: editIdx, item: payload });
    } else {
      this.itemAdded.emit(payload);
    }

    this.closeModifierModal();
  }

  saveDeliveryDetails(): void {
    this.deliveryDetailsChange.emit({
      name: this.customerName,
      phone: this.customerPhone,
      address: this.deliveryAddressInput
    });
    this.isDeliveryModalOpen.set(false);
  }
}
