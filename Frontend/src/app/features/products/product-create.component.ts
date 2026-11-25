import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ProductsService } from '../../core/services/products.service';
import { CategoriesService } from '../../core/services/categories.service';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ToastService } from '../../core/services/toast.service';
import { IndustryContextService } from '../../core/services/industry-context.service';
import { CreateProductRequest } from '../../core/models/product.models';
import { InputComponent } from '../../shared/components/input/input.component';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { CategoryCreateEditModalComponent } from '../categories/category-create-edit-modal.component';
import { SupplierCreateEditModalComponent } from '../suppliers/supplier-create-edit-modal.component';
import {
  IndustryAttributesChangeEvent,
  IndustryProductAttributesFormComponent
} from './industry-product-attributes-form.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Product Creation Component
 * Dynamic industry-aware product intake form supporting DEC-03 & DEC-11 exceptions
 * (menu dishes / services exempt from prior receiving, and optional external barcode in pharmacy/grocery).
 * Reference: Implementation-Plans/Frontend/10-PRODUCTS/SCREENS/PRODUCT-CREATE-SCREEN.md
 */
@Component({
  selector: 'app-product-create',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    InputComponent,
    ButtonComponent,
    CategoryCreateEditModalComponent,
    SupplierCreateEditModalComponent,
    IndustryProductAttributesFormComponent, StoreCurrencyPipe],
  template: `
    <div class="max-w-3xl mx-auto space-y-6 select-none" dir="rtl">
      <!-- Breadcrumb / Header -->
      <div class="flex items-center justify-between p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
        <div>
          <div class="flex items-center gap-2">
            <a routerLink="/products" class="text-xs text-[#B9AFC2] hover:text-[#F2BE45] transition-colors">
              دليل المنتجات
            </a>
            <span class="text-xs text-[#453157]">/</span>
            <span class="text-xs text-[#F2BE45] font-semibold">إضافة منتج جديد</span>
          </div>
          <h1 class="text-lg md:text-xl font-bold text-[#F4EFF8] tracking-wide mt-1">
            إدراج {{ industryContext?.itemSingularLabel() || 'منتج / صنف' }} جديد في الدليل
          </h1>
        </div>

        <app-button
          variant="secondary"
          size="sm"
          routerLink="/products"
        >
          العودة للقائمة
        </app-button>
      </div>

      <!-- Dynamic Industry Rules Info Banner (DEC-11 & DEC-03) -->
      <div class="p-4 rounded-xl bg-[#1E1B4B]/70 border border-[#4338CA] text-xs text-[#C7D2FE] flex items-start gap-3 shadow-md">
        <span class="text-lg text-[#F2BE45]">ℹ️</span>
        <div class="space-y-1">
          <p class="font-bold text-[#F4EFF8]">قواعد المخزون والباركود حسب النشاط ({{ industryContext?.industryNameAr() || 'المتجر' }}):</p>
          <ul class="list-disc list-inside space-y-0.5 text-[11px] text-[#A5B4FC]">
            @if (isStockExemptKind()) {
              <li><strong>البيع الفوري (استثناء DEC-11):</strong> هذا البند من نوع <strong>وجبة منيو / خدمة</strong>، وهو جاهز للبيع فوراً في شاشة الكاشير دون اشتراط فاتورة توريد مخزنية مسبقة.</li>
              <li><strong>الباركود:</strong> لا يُشترط توليد باركود حراري لوجبات المنيو أو الخدمات الفورية.</li>
            } @else {
              <li><strong>المخزون الأولي (DEC-11):</strong> لا يتم إدخال كمية المخزون هنا؛ المخزون الفعلي ينشأ تلقائياً عند أول استلام رسمي من فاتورة المشتريات والتوريد.</li>
              @if (supportsExternalBarcode()) {
                <li><strong>الباركود (DEC-03 المحدّث):</strong> يمكنك إدخال الباركود الدولي المطبوع على العبوة مباشرة أدناه، أو تركه فارغاً لتوليد باركود كود 128 تسلسلي لاحقاً.</li>
              } @else {
                <li><strong>الباركود (DEC-03):</strong> سيتم توليد باركود تسلسلي بنظام كود 128 (Code 128) فور حفظ الصنف في الدليل.</li>
              }
            }
          </ul>
        </div>
      </div>

      <!-- Creation Form Card -->
      <div class="p-4 sm:p-6 md:p-8 rounded-2xl bg-[#30213D] border border-[#453157] shadow-2xl">
        <form [formGroup]="form" (ngSubmit)="onSubmit()" class="space-y-5">
          <!-- Product Name -->
          <app-input
            [label]="'اسم ' + (industryContext?.itemSingularLabel() || 'المنتج / الصنف') + ' التجاري'"
            [placeholder]="industryContext?.itemExamplePlaceholder() || 'أدخل اسم الصنف أو المنتج التجاري...'"
            [required]="true"
            formControlName="name"
            [hasError]="isFieldInvalid('name') || !!nameConflictError()"
            [errorMessage]="getNameErrorMessage()"
          />

          <!-- Category & Supplier Dropdowns -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <!-- Category Selector -->
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label class="text-xs font-medium text-[#B9AFC2]">
                  التصنيف الرئيسي <span class="text-[10px] text-[#8E829B] font-normal">(اختياري)</span>
                </label>
                <button
                  type="button"
                  (click)="openQuickAddCategory()"
                  class="text-[11px] text-[#F2BE45] hover:underline"
                >
                  + تصنيف سريع
                </button>
              </div>
              <select
                formControlName="categoryId"
                class="w-full rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
              >
                <option [ngValue]="null">بدون تصنيف (اختياري)</option>
                @for (cat of categoriesLookup(); track cat.id) {
                  <option [ngValue]="cat.id">{{ cat.name }}</option>
                }
              </select>
            </div>

            <!-- Supplier Selector -->
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label class="text-xs font-medium text-[#B9AFC2]">
                  المورد / جهة التوريد <span class="text-[10px] text-[#8E829B] font-normal">(اختياري)</span>
                </label>
                <button
                  type="button"
                  (click)="openQuickAddSupplier()"
                  class="text-[11px] text-[#F2BE45] hover:underline"
                >
                  + مورد سريع
                </button>
              </div>
              <select
                formControlName="supplierId"
                class="w-full rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
              >
                <option [ngValue]="null">بدون مورد (اختياري)</option>
                @for (sup of suppliersLookup(); track sup.id) {
                  <option [ngValue]="sup.id">{{ sup.name }}</option>
                }
              </select>
            </div>
          </div>

          <!-- Commercial Pricing Fields -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
            <!-- Default Purchase Price -->
            <div>
              <label class="block text-xs font-medium text-[#B9AFC2] mb-1.5">
                {{ isStockExemptKind() ? 'التكلفة التقديرية للوجبة/الخدمة' : 'سعر الشراء الافتراضي (للمدير فقط)' }}
              </label>
              <div class="relative flex items-center">
                <span class="absolute inset-y-0 right-3 flex items-center text-xs font-semibold text-[#D99B32] pointer-events-none">
                  {{ '' | storeCurrency }}
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  formControlName="defaultPurchasePrice"
                  placeholder="0.00"
                  class="w-full rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8] placeholder-[#8E829B] pr-12 pl-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
                  [ngClass]="{ 'border-[#EF4444]': isFieldInvalid('defaultPurchasePrice') }"
                />
              </div>
              @if (isFieldInvalid('defaultPurchasePrice')) {
                <p class="mt-1 text-xs text-[#EF4444]">يرجى إدخال سعر شراء/تكلفة صحيح (>= 0).</p>
              }
            </div>

            <!-- Selling Price -->
            <div>
              <label class="block text-xs font-medium text-[#B9AFC2] mb-1.5">
                {{ allowOpenPriceSelected() ? 'السعر الابتدائي (مفتوح عند البيع)' : 'سعر البيع للجمهور (EGP)' }}
                <span class="text-[#EF4444]">*</span>
              </label>
              <div class="relative flex items-center">
                <span class="absolute inset-y-0 right-3 flex items-center text-xs font-semibold text-[#D99B32] pointer-events-none">
                  {{ '' | storeCurrency }}
                </span>
                <input
                  type="number"
                  step="0.01"
                  [min]="allowOpenPriceSelected() ? 0 : 0.01"
                  formControlName="sellingPrice"
                  placeholder="0.00"
                  class="w-full rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8] placeholder-[#8E829B] pr-12 pl-3 py-2 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
                  [ngClass]="{ 'border-[#EF4444]': isFieldInvalid('sellingPrice') }"
                />
              </div>
              @if (isFieldInvalid('sellingPrice')) {
                <p class="mt-1 text-xs text-[#EF4444]">
                  @if (allowOpenPriceSelected()) {
                    السعر لا يمكن أن يكون سالباً.
                  } @else {
                    سعر البيع يجب أن يكون أكبر من 0.00 {{ '' | storeCurrency }}.
                  }
                </p>
              }
            </div>
          </div>

          <!-- Dynamic Industry-Specific Attributes Sub-Form -->
          <app-industry-product-attributes-form
            [mode]="'create'"
            [industryCode]="industryContext?.industryCode() || ''"
            [initialAttributesJson]="null"
            (attributesChange)="onAttributesChange($event)"
          />

          @if (generalError()) {
            <div class="p-3.5 rounded-lg bg-[#7F1D1D]/30 border border-[#EF4444] text-[#FCA5A5] text-xs">
              {{ generalError() }}
            </div>
          }

          <!-- Form Action Buttons -->
          <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-4 border-t border-[#453157]">
            <app-button
              type="button"
              variant="secondary"
              size="md"
              routerLink="/products"
              class="w-full sm:w-auto"
              [disabled]="isSubmitting()"
            >
              إلغاء
            </app-button>

            <app-button
              type="submit"
              variant="success"
              size="lg"
              class="w-full sm:w-auto"
              [loading]="isSubmitting()"
              [disabled]="form.invalid || isSubmitting()"
            >
              حفظ في {{ industryContext?.catalogTitle() || 'الدليل' }}
            </app-button>
          </div>
        </form>
      </div>
    </div>

    <!-- Quick Add Category Modal -->
    <app-category-create-edit-modal
      [isOpen]="isQuickAddCategoryOpen()"
      (closed)="isQuickAddCategoryOpen.set(false)"
      (saved)="onCategoryCreated($event)"
    />

    <!-- Quick Add Supplier Modal -->
    <app-supplier-create-edit-modal
      [isOpen]="isQuickAddSupplierOpen()"
      (closed)="isQuickAddSupplierOpen.set(false)"
      (saved)="onSupplierCreated($event)"
    />
  `
})
export class ProductCreateComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly productsService = inject(ProductsService);
  private readonly categoriesService = inject(CategoriesService);
  private readonly suppliersService = inject(SuppliersService);
  private readonly toast = inject(ToastService);
  readonly industryContext = inject(IndustryContextService, { optional: true });

  readonly categoriesLookup = this.categoriesService.lookupCategories;
  readonly suppliersLookup = this.suppliersService.lookupSuppliers;

  readonly form: FormGroup = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(200)]],
    categoryId: [null],
    supplierId: [null],
    defaultPurchasePrice: [null, [Validators.min(0)]],
    sellingPrice: [null, [Validators.required, Validators.min(0.01)]]
  });

  readonly isSubmitting = signal<boolean>(false);
  readonly nameConflictError = signal<string | null>(null);
  readonly generalError = signal<string | null>(null);

  readonly isQuickAddCategoryOpen = signal<boolean>(false);
  readonly isQuickAddSupplierOpen = signal<boolean>(false);

  readonly attributesState = signal<IndustryAttributesChangeEvent | null>(null);

  readonly isStockExemptKind = computed<boolean>(() => {
    const kind = this.attributesState()?.productKind;
    if (kind === 'MenuDish' || kind === 'Service') return true;
    return !kind && this.industryContext?.industryCode() === 'RESTAURANT_CAFE';
  });

  readonly allowOpenPriceSelected = computed<boolean>(() => !!this.attributesState()?.allowOpenPrice);

  readonly supportsExternalBarcode = computed<boolean>(() => {
    const code = this.industryContext?.industryCode();
    return code === 'HEALTHCARE_PHARMACY' || code === 'RETAIL_FOOD';
  });

  ngOnInit(): void {
    this.categoriesService.getLookup().subscribe();
    this.suppliersService.getLookup().subscribe();
  }

  onAttributesChange(state: IndustryAttributesChangeEvent): void {
    this.attributesState.set(state);
    const sellingControl = this.form.get('sellingPrice');
    if (sellingControl) {
      sellingControl.setValidators(
        state.allowOpenPrice
          ? [Validators.required, Validators.min(0)]
          : [Validators.required, Validators.min(0.01)]
      );
      sellingControl.updateValueAndValidity({ emitEvent: false });
    }
  }

  isFieldInvalid(fieldName: string): boolean {
    const control = this.form.get(fieldName);
    return !!(control && control.invalid && (control.dirty || control.touched));
  }

  getNameErrorMessage(): string {
    if (this.nameConflictError()) {
      return this.nameConflictError()!;
    }
    const control = this.form.get('name');
    if (control?.hasError('required')) {
      return `اسم ${this.industryContext?.itemSingularLabel() || 'المنتج'} مطلوب.`;
    }
    if (control?.hasError('minlength')) {
      return 'يجب ألا يقل اسم المنتج عن حرفين.';
    }
    if (control?.hasError('maxlength')) {
      return 'لا يمكن أن يتجاوز اسم المنتج 200 حرف.';
    }
    return '';
  }

  openQuickAddCategory(): void {
    this.isQuickAddCategoryOpen.set(true);
  }

  openQuickAddSupplier(): void {
    this.isQuickAddSupplierOpen.set(true);
  }

  onCategoryCreated(cat: any): void {
    this.form.get('categoryId')?.setValue(cat.id);
  }

  onSupplierCreated(sup: any): void {
    this.form.get('supplierId')?.setValue(sup.id);
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    this.nameConflictError.set(null);
    this.generalError.set(null);

    const val = this.form.value;
    const request: CreateProductRequest = {
      name: val.name.trim(),
      categoryId: val.categoryId != null && val.categoryId !== '' ? Number(val.categoryId) : null,
      supplierId: val.supplierId != null && val.supplierId !== '' ? Number(val.supplierId) : null,
      defaultPurchasePrice: val.defaultPurchasePrice != null ? Number(val.defaultPurchasePrice) : 0,
      sellingPrice: Number(val.sellingPrice)
    };

    const attrs = this.attributesState();
    if (attrs && (attrs.attributesJson || attrs.externalBarcode || attrs.productKind !== 'StockItem' || attrs.allowOpenPrice)) {
      if (attrs.attributesJson) request.attributesJson = attrs.attributesJson;
      if (attrs.productKind !== 'StockItem') request.productKind = attrs.productKind;
      if (attrs.allowOpenPrice) request.allowOpenPrice = true;
      if (attrs.externalBarcode) request.externalBarcode = attrs.externalBarcode;
    }

    this.productsService.createProduct(request).subscribe({
      next: (created) => {
        this.isSubmitting.set(false);
        this.toast.showSuccess(`تمت إضافة "${created.name}" إلى دليل المنتجات بنجاح`);
        this.router.navigate(['/products', created.id]);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        if (err.status === 409) {
          const code = err.parsedError?.code || '';
          if (String(code).includes('BARCODE')) {
            this.generalError.set(err.parsedError?.detail || 'الباركود المدخل مسجل لمنتج آخر بالفعل.');
          } else {
            this.nameConflictError.set('يوجد منتج آخر مسجل بالفعل بنفس الاسم.');
          }
        } else if (err.status === 400) {
          const detail = err.parsedError?.detail || 'يرجى مراجعة صحة أسعار وبيانات المنتج.';
          this.generalError.set(detail);
        } else {
          this.generalError.set('حدث خطأ أثناء حفظ المنتج، يرجى المحاولة لاحقاً.');
        }
      }
    });
  }
}
