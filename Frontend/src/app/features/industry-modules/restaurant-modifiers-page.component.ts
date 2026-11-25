import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  IndustrySpecializationService,
  ModifierOptionInput,
  RestaurantModifierGroupDto
} from '../../core/services/industry-specialization.service';
import { ToastService } from '../../core/services/toast.service';
import { ButtonComponent } from '../../shared/components/button/button.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
@Component({
  selector: 'app-restaurant-modifiers-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, DecimalPipe, FormsModule, RouterLink, ButtonComponent, StoreCurrencyPipe],
  template: `
    <div class="max-w-5xl mx-auto space-y-6 select-none" dir="rtl">
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm">
        <div>
          <h1 class="text-xl font-extrabold text-[#111315] dark:text-[#F3F5F3]">
            ⚙️ مجموعات الإضافات والخيارات (Modifiers)
          </h1>
          <p class="text-xs text-[#555E57] dark:text-[#9DA4A0] mt-1">
            إدارة مجموعات الإضافات المدفوعة والاختيارية/الإجبارية وربطها بأصناف المنيو ونقطة البيع
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          @if (groups().length === 0 && !isLoading()) {
            <app-button
              variant="secondary"
              size="sm"
              [loading]="isSeeding()"
              (btnClick)="seedDefaults()"
            >
              توليد قوالب إضافات جاهزة
            </app-button>
          }
          <app-button
            variant="primary"
            size="sm"
            (btnClick)="openCreateForm()"
          >
            + إضافة مجموعة جديدة
          </app-button>
          <a
            routerLink="/products"
            class="min-h-[36px] px-3.5 py-2 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-xs font-bold text-[#111315] dark:text-[#F3F5F3] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] inline-flex items-center"
          >
            فتح قائمة الطعام
          </a>
        </div>
      </div>

      <!-- Create / Edit Form Card -->
      @if (isFormOpen()) {
        <div class="p-5 rounded-2xl bg-white dark:bg-[#1C1F23] border-2 border-amber-400 dark:border-[#E9FF78]/60 shadow-md space-y-4 text-xs">
          <div class="flex items-center justify-between border-b border-[#EAEFEA] dark:border-[#2D3339] pb-3">
            <h2 class="text-sm font-extrabold text-[#111315] dark:text-[#E9FF78]">
              {{ editingId() ? 'تعديل مجموعة الإضافات' : 'إنشاء مجموعة إضافات جديدة' }}
            </h2>
            <button
              type="button"
              (click)="closeForm()"
              class="text-[#555E57] dark:text-[#9DA4A0] hover:text-[#111315] dark:hover:text-white font-bold cursor-pointer"
            >
              ✕ إغلاق
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div class="sm:col-span-5">
              <label class="block font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">اسم المجموعة *</label>
              <input
                type="text"
                [(ngModel)]="formName"
                placeholder="مثال: إضافات الجبنة / الصوصات / درجة التسوية"
                class="w-full px-3 py-2 rounded-lg bg-[#F8FAF8] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3]"
              />
            </div>

            <div class="sm:col-span-3">
              <label class="block font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">نمط الاختيار</label>
              <select
                [(ngModel)]="formSelectionType"
                class="w-full px-3 py-2 rounded-lg bg-[#F8FAF8] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3]"
              >
                <option value="Multiple">اختيار متعدد (Checkboxes)</option>
                <option value="Single">اختيار واحد فقط (Radio)</option>
              </select>
            </div>

            <div class="sm:col-span-2">
              <label class="block font-bold text-[#111315] dark:text-[#F3F5F3] mb-1">الترتيب</label>
              <input
                type="number"
                min="0"
                [(ngModel)]="formDisplayOrder"
                class="w-full px-3 py-2 rounded-lg bg-[#F8FAF8] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] font-mono"
              />
            </div>

            <div class="sm:col-span-2 flex flex-col justify-end gap-1.5">
              <label class="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-[#111315] dark:text-[#F3F5F3]">
                <input type="checkbox" [(ngModel)]="formIsRequired" class="accent-amber-600 dark:accent-[#E9FF78]" />
                <span>اختيار إجباري</span>
              </label>
              <label class="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-[#111315] dark:text-[#F3F5F3]">
                <input type="checkbox" [(ngModel)]="formIsActive" class="accent-emerald-600 dark:accent-[#E9FF78]" />
                <span>مفعّلة</span>
              </label>
            </div>
          </div>

          <!-- Options Builder -->
          <div class="p-3.5 rounded-xl bg-[#F8FAF8] dark:bg-[#16191D] border border-[#D0DCD2] dark:border-[#2D3339] space-y-2.5">
            <div class="flex items-center justify-between">
              <span class="font-bold text-[#111315] dark:text-[#F3F5F3]">الخيارات والأسعار الإضافية داخل المجموعة</span>
              <button
                type="button"
                (click)="addOptionRow()"
                class="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white dark:bg-[#E9FF78] dark:text-[#111315] font-bold text-[11px] cursor-pointer"
              >
                + إضافة خيار
              </button>
            </div>

            <div class="space-y-2">
              @for (opt of formOptions; track $index; let idx = $index) {
                <div class="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    [(ngModel)]="opt.name"
                    placeholder="اسم الخيار (مثال: جبنة شيدر)"
                    class="col-span-5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3]"
                  />
                  <div class="col-span-3 relative flex items-center">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      [(ngModel)]="opt.extraPrice"
                      placeholder="0.00"
                      class="w-full px-2.5 py-1.5 pl-9 rounded-lg bg-white dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-amber-800 dark:text-[#E9FF78] font-mono font-bold"
                    />
                    <span class="absolute left-2 text-[10px] text-[#555E57] dark:text-[#9DA4A0]">{{ '' | storeCurrency }}</span>
                  </div>
                  <label class="col-span-2 inline-flex items-center justify-center gap-1 cursor-pointer text-[11px] text-[#111315] dark:text-[#F3F5F3]">
                    <input type="checkbox" [(ngModel)]="opt.isAvailable" class="accent-emerald-600" />
                    <span>متاح</span>
                  </label>
                  <button
                    type="button"
                    (click)="removeOptionRow(idx)"
                    [disabled]="formOptions.length <= 1"
                    class="col-span-2 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 hover:bg-red-600 hover:text-white text-[11px] font-bold cursor-pointer disabled:opacity-40"
                  >
                    حذف
                  </button>
                </div>
              }
            </div>
          </div>

          <div class="flex items-center justify-end gap-2 pt-2 border-t border-[#EAEFEA] dark:border-[#2D3339]">
            <app-button variant="secondary" size="sm" (btnClick)="closeForm()">إلغاء</app-button>
            <app-button variant="success" size="sm" [loading]="isSaving()" (btnClick)="saveGroup()">
              حفظ المجموعة والخيارات
            </app-button>
          </div>
        </div>
      }

      <!-- Groups Grid -->
      @if (isLoading()) {
        <div class="p-10 text-center rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] text-xs text-[#555E57] dark:text-[#9DA4A0]">
          جاري تحميل مجموعات الإضافات...
        </div>
      } @else if (groups().length === 0) {
        <div class="p-10 text-center rounded-2xl bg-white dark:bg-[#1C1F23] border border-dashed border-[#D0DCD2] dark:border-[#2D3339] space-y-3">
          <p class="text-sm font-bold text-[#111315] dark:text-[#F3F5F3]">لا توجد مجموعات إضافات مسجلة بعد</p>
          <p class="text-xs text-[#555E57] dark:text-[#9DA4A0]">
            يمكنك إنشاء مجموعات مخصصة (مثل الجبنة، الصوصات، درجة التسوية) أو توليد قوالب جاهزة بضغطة واحدة.
          </p>
          <div class="flex items-center justify-center gap-2">
            <app-button variant="secondary" size="sm" [loading]="isSeeding()" (btnClick)="seedDefaults()">
              توليد قوالب جاهزة
            </app-button>
            <app-button variant="primary" size="sm" (btnClick)="openCreateForm()">
              + إنشاء أول مجموعة
            </app-button>
          </div>
        </div>
      } @else {
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          @for (g of groups(); track g.id) {
            <div class="p-4 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm space-y-3 text-xs">
              <div class="flex items-start justify-between gap-2 border-b border-[#EAEFEA] dark:border-[#2D3339] pb-2.5">
                <div>
                  <div class="flex items-center gap-2">
                    <h3 class="text-sm font-extrabold text-[#111315] dark:text-[#F3F5F3]">{{ g.name }}</h3>
                    @if (g.isRequired) {
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800">
                        إجباري
                      </span>
                    }
                    @if (!g.isActive) {
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 dark:bg-[#25292E] text-gray-600 dark:text-gray-400">
                        معطّلة
                      </span>
                    }
                  </div>
                  <p class="text-[11px] text-[#555E57] dark:text-[#9DA4A0] mt-0.5">
                    {{ g.selectionType === 'Single' ? 'اختيار واحد فقط' : 'اختيار متعدد' }} • {{ g.options.length }} خيارات
                  </p>
                </div>

                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    (click)="openEditForm(g)"
                    class="min-h-[36px] inline-flex items-center px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer"
                  >
                    تعديل
                  </button>
                  <button
                    type="button"
                    (click)="deleteGroup(g)"
                    class="min-h-[36px] inline-flex items-center px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-xs cursor-pointer"
                  >
                    حذف
                  </button>
                </div>
              </div>

              <div class="flex flex-wrap gap-1.5">
                @for (opt of g.options; track opt.id) {
                  <span
                    class="px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5"
                    [ngClass]="opt.isAvailable
                      ? 'bg-[#F8FAF8] dark:bg-[#25292E] border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3]'
                      : 'bg-gray-100 dark:bg-[#16191D] border-gray-200 dark:border-gray-800 text-gray-400 line-through'"
                  >
                    <span>{{ opt.name }}</span>
                    @if (opt.extraPrice > 0) {
                      <span class="font-mono font-bold text-amber-700 dark:text-[#E9FF78]">+{{ opt.extraPrice | number:'1.0-2' }} ج</span>
                    } @else {
                      <span class="text-[10px] text-emerald-700 dark:text-emerald-400">مجاني</span>
                    }
                  </span>
                }
              </div>
            </div>
          }
        </div>
      }
    </div>
  `
})
export class RestaurantModifiersPageComponent implements OnInit {
  private readonly specService = inject(IndustrySpecializationService);
  private readonly toast = inject(ToastService);

  readonly groups = signal<RestaurantModifierGroupDto[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);
  readonly isSeeding = signal<boolean>(false);
  readonly isFormOpen = signal<boolean>(false);
  readonly editingId = signal<number | null>(null);

  formName = '';
  formSelectionType: 'Single' | 'Multiple' = 'Multiple';
  formIsRequired = false;
  formDisplayOrder = 0;
  formIsActive = true;
  formOptions: ModifierOptionInput[] = [{ name: '', extraPrice: 0, isAvailable: true, displayOrder: 0 }];

  ngOnInit(): void {
    this.loadGroups();
  }

  loadGroups(): void {
    this.isLoading.set(true);
    this.specService.getModifierGroups(false).subscribe({
      next: (data) => {
        this.groups.set(data || []);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.toast.showError('تعذر تحميل مجموعات الإضافات');
      }
    });
  }

  openCreateForm(): void {
    this.editingId.set(null);
    this.formName = '';
    this.formSelectionType = 'Multiple';
    this.formIsRequired = false;
    this.formDisplayOrder = this.groups().length + 1;
    this.formIsActive = true;
    this.formOptions = [{ name: '', extraPrice: 0, isAvailable: true, displayOrder: 0 }];
    this.isFormOpen.set(true);
  }

  openEditForm(group: RestaurantModifierGroupDto): void {
    this.editingId.set(group.id);
    this.formName = group.name;
    this.formSelectionType = group.selectionType === 'Single' ? 'Single' : 'Multiple';
    this.formIsRequired = group.isRequired;
    this.formDisplayOrder = group.displayOrder;
    this.formIsActive = group.isActive;
    this.formOptions = group.options.length > 0
      ? group.options.map((o) => ({
          name: o.name,
          extraPrice: o.extraPrice,
          isAvailable: o.isAvailable,
          displayOrder: o.displayOrder
        }))
      : [{ name: '', extraPrice: 0, isAvailable: true, displayOrder: 0 }];
    this.isFormOpen.set(true);
  }

  closeForm(): void {
    this.isFormOpen.set(false);
  }

  addOptionRow(): void {
    this.formOptions.push({
      name: '',
      extraPrice: 0,
      isAvailable: true,
      displayOrder: this.formOptions.length
    });
  }

  removeOptionRow(index: number): void {
    if (this.formOptions.length <= 1) return;
    this.formOptions.splice(index, 1);
  }

  saveGroup(): void {
    const trimmedName = this.formName.trim();
    if (!trimmedName) {
      this.toast.showError('يرجى إدخال اسم مجموعة الإضافات');
      return;
    }

    const validOptions = this.formOptions
      .map((o, idx) => ({
        name: (o.name || '').trim(),
        extraPrice: Math.max(0, Number(o.extraPrice) || 0),
        isAvailable: o.isAvailable !== false,
        displayOrder: idx
      }))
      .filter((o) => o.name.length > 0);

    if (validOptions.length === 0) {
      this.toast.showError('يرجى إدخال خيار واحد على الأقل داخل المجموعة');
      return;
    }

    this.isSaving.set(true);
    this.specService
      .upsertModifierGroup({
        id: this.editingId(),
        name: trimmedName,
        selectionType: this.formSelectionType,
        isRequired: this.formIsRequired,
        displayOrder: Math.max(0, Number(this.formDisplayOrder) || 0),
        isActive: this.formIsActive,
        options: validOptions
      })
      .subscribe({
        next: () => {
          this.isSaving.set(false);
          this.isFormOpen.set(false);
          this.toast.showSuccess('تم حفظ مجموعة الإضافات بنجاح');
          this.loadGroups();
        },
        error: (err) => {
          this.isSaving.set(false);
          this.toast.showError(err?.parsedError?.detail || err?.error?.detail || 'تعذر حفظ مجموعة الإضافات');
        }
      });
  }

  deleteGroup(group: RestaurantModifierGroupDto): void {
    this.specService.deleteModifierGroup(group.id).subscribe({
      next: () => {
        this.toast.showInfo(`تم حذف مجموعة "${group.name}"`);
        this.loadGroups();
      },
      error: () => {
        this.toast.showError('تعذر حذف مجموعة الإضافات');
      }
    });
  }

  seedDefaults(): void {
    this.isSeeding.set(true);
    this.specService.seedDefaultModifierGroups().subscribe({
      next: (data) => {
        this.isSeeding.set(false);
        this.groups.set(data || []);
        this.toast.showSuccess('تم توليد قوالب الإضافات الجاهزة بنجاح');
      },
      error: () => {
        this.isSeeding.set(false);
        this.toast.showError('تعذر توليد القوالب الجاهزة');
      }
    });
  }
}
