import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ProductsService } from '../../core/services/products.service';
import { CategoriesService } from '../../core/services/categories.service';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ToastService } from '../../core/services/toast.service';
import { IndustryContextService } from '../../core/services/industry-context.service';
import { ProductDto, UpdateProductRequest } from '../../core/models/product.models';
import { InputComponent } from '../../shared/components/input/input.component';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { LoadingSpinnerComponent } from '../../shared/components/loading-spinner/loading-spinner.component';
import {
  IndustryAttributesChangeEvent,
  IndustryProductAttributesFormComponent
} from './industry-product-attributes-form.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Product Edit Component
 * Modifies commercial and industry-specific attributes of a catalog item while preserving historical sales snapshot pricing.
 * Reference: Implementation-Plans/Frontend/10-PRODUCTS/SCREENS/PRODUCT-EDIT-SCREEN.md
 */
@Component({
  selector: 'app-product-edit',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    InputComponent,
    ButtonComponent,
    LoadingSpinnerComponent,
    IndustryProductAttributesFormComponent, StoreCurrencyPipe],
  template: `
    <div class="max-w-3xl mx-auto space-y-6 select-none" dir="rtl">
      <!-- Breadcrumb Header -->
      <div class="flex items-center justify-between p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
        <div>
          <div class="flex items-center gap-2">
            <a routerLink="/products" class="text-xs text-[#B9AFC2] hover:text-[#F2BE45] transition-colors">
              دليل المنتجات
            </a>
            <span class="text-xs text-[#453157]">/</span>
            <span class="text-xs text-[#F2BE45] font-semibold">تعديل بيانات المنتج</span>
          </div>
          <h1 class="text-lg md:text-xl font-bold text-[#F4EFF8] tracking-wide mt-1">
            {{ product() ? product()?.name : 'جاري تحميل بيانات المنتج...' }}
          </h1>
        </div>

        <app-button
          variant="secondary"
          size="sm"
          [routerLink]="product() ? ['/products', product()?.id] : ['/products']"
        >
          العودة للتفاصيل
        </app-button>
      </div>

      @if (isLoading()) {
        <div class="flex flex-col items-center justify-center p-16">
          <app-loading-spinner size="lg" message="جاري جلب تفاصيل المنتج..." />
        </div>
      } @else if (product()) {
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
              <div>
                <label class="block text-xs font-medium text-[#B9AFC2] mb-1.5">
                  التصنيف الرئيسي <span class="text-[10px] text-[#8E829B] font-normal">(اختياري)</span>
                </label>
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

              <div>
                <label class="block text-xs font-medium text-[#B9AFC2] mb-1.5">
                  المورد / جهة التوريد <span class="text-[10px] text-[#8E829B] font-normal">(اختياري)</span>
                </label>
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

            <!-- Commercial Prices -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
              <div>
                <label class="block text-xs font-medium text-[#B9AFC2] mb-1.5">
                  {{ isStockExemptKind() ? 'التكلفة التقديرية للوجبة/الخدمة' : 'سعر الشراء الافتراضي (للمدير)' }}
                  @if (!isStockExemptKind()) { <span class="text-[#EF4444]">*</span> }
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
                    class="w-full rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8] pr-12 pl-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
                  />
                </div>
              </div>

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
                    class="w-full rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8] pr-12 pl-3 py-2 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
                  />
                </div>
              </div>
            </div>

            <!-- Dynamic Industry Attributes Sub-Form -->
            <app-industry-product-attributes-form
              [mode]="'edit'"
              [industryCode]="industryContext?.industryCode() || ''"
              [initialAttributesJson]="product()?.attributesJson || null"
              (attributesChange)="onAttributesChange($event)"
            />

            <!-- Barcode Readonly Notice Card -->
            @if (!isStockExemptKind() || product()?.barcodeNumber) {
              <div class="p-3.5 rounded-xl bg-[#1C1426] border border-[#453157] flex items-center justify-between text-xs">
                <div>
                  <span class="text-[#B9AFC2]">الباركود المرتبط الحالي: </span>
                  <span class="font-mono font-bold text-[#F2BE45]">{{ product()?.barcodeNumber || 'لم يتم توليد باركود بعد' }}</span>
                </div>
                <p class="text-[11px] text-[#D99B32]">
                  (لتغيير الباركود، استخدم زر استبدال الباركود من صفحة التفاصيل - DEC-10)
                </p>
              </div>
            } @else {
              <div class="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-[#065F46]/20 border border-emerald-200 dark:border-[#10B981]/50 flex items-center justify-between text-xs">
                <span class="font-bold text-emerald-800 dark:text-[#6EE7B7]">🍽️ صنف بيع مباشر باللمس (وجبة منيو / خدمة) — لا يُشترط له باركود</span>
              </div>
            }

            @if (generalError()) {
              <div class="p-3.5 rounded-lg bg-[#7F1D1D]/30 border border-[#EF4444] text-[#FCA5A5] text-xs">
                {{ generalError() }}
              </div>
            }

            <!-- Action Buttons -->
            <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-4 border-t border-[#453157]">
              <app-button
                type="button"
                variant="secondary"
                size="md"
                class="w-full sm:w-auto"
                [routerLink]="['/products', product()?.id]"
              >
                إلغاء التعديل
              </app-button>

              <app-button
                type="submit"
                variant="success"
                size="lg"
                class="w-full sm:w-auto"
                [loading]="isSubmitting()"
                [disabled]="form.invalid || isSubmitting()"
              >
                حفظ التعديلات التجارية
              </app-button>
            </div>
          </form>
        </div>
      }
    </div>
  `
})
export class ProductEditComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly productsService = inject(ProductsService);
  private readonly categoriesService = inject(CategoriesService);
  private readonly suppliersService = inject(SuppliersService);
  private readonly toast = inject(ToastService);
  readonly industryContext = inject(IndustryContextService, { optional: true });

  readonly categoriesLookup = this.categoriesService.lookupCategories;
  readonly suppliersLookup = this.suppliersService.lookupSuppliers;

  readonly product = signal<ProductDto | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly nameConflictError = signal<string | null>(null);
  readonly generalError = signal<string | null>(null);
  readonly attributesState = signal<IndustryAttributesChangeEvent | null>(null);

  readonly isStockExemptKind = computed<boolean>(() => {
    const kind = this.attributesState()?.productKind || this.product()?.productKind;
    if (kind === 'MenuDish' || kind === 'Service') return true;
    return !kind && this.industryContext?.industryCode() === 'RESTAURANT_CAFE';
  });

  readonly allowOpenPriceSelected = computed<boolean>(
    () => !!(this.attributesState()?.allowOpenPrice ?? this.product()?.allowOpenPrice)
  );

  readonly form: FormGroup = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(200)]],
    categoryId: [null],
    supplierId: [null],
    defaultPurchasePrice: [0, [Validators.required, Validators.min(0)]],
    sellingPrice: [0, [Validators.required, Validators.min(0.01)]]
  });

  ngOnInit(): void {
    this.categoriesService.getLookup().subscribe();
    this.suppliersService.getLookup().subscribe();

    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (id) {
      this.loadProduct(id);
    }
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

  loadProduct(id: number): void {
    this.isLoading.set(true);
    this.productsService.getProductById(id).subscribe({
      next: (data) => {
        this.product.set(data);
        this.form.patchValue({
          name: data.name,
          categoryId: data.categoryId,
          supplierId: data.supplierId,
          defaultPurchasePrice: data.defaultPurchasePrice,
          sellingPrice: data.sellingPrice
        });
        if (data.allowOpenPrice) {
          const sellingControl = this.form.get('sellingPrice');
          sellingControl?.setValidators([Validators.required, Validators.min(0)]);
          sellingControl?.updateValueAndValidity({ emitEvent: false });
        }
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.toast.showError('تعذر العثور على بيانات المنتج المطلوب');
        this.router.navigate(['/products']);
      }
    });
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
      return 'اسم المنتج مطلوب.';
    }
    return '';
  }

  onSubmit(): void {
    const prod = this.product();
    if (!prod || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    this.nameConflictError.set(null);
    this.generalError.set(null);

    const val = this.form.value;
    const request: UpdateProductRequest = {
      name: val.name.trim(),
      categoryId: val.categoryId != null && val.categoryId !== '' ? Number(val.categoryId) : null,
      supplierId: val.supplierId != null && val.supplierId !== '' ? Number(val.supplierId) : null,
      defaultPurchasePrice: Number(val.defaultPurchasePrice),
      sellingPrice: Number(val.sellingPrice)
    };

    const attrs = this.attributesState();
    if (attrs) {
      request.attributesJson = attrs.attributesJson;
      request.productKind = attrs.productKind;
      request.allowOpenPrice = attrs.allowOpenPrice;
    } else if (prod.attributesJson) {
      request.attributesJson = prod.attributesJson;
    }

    this.productsService.updateProduct(prod.id, request).subscribe({
      next: (updated) => {
        this.isSubmitting.set(false);
        this.toast.showSuccess(`تم تحديث بيانات "${updated.name}" بنجاح`);
        this.router.navigate(['/products', updated.id]);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        if (err.status === 409) {
          this.nameConflictError.set('يوجد منتج آخر مسجل بالفعل بنفس الاسم.');
        } else if (err.status === 400) {
          const detail = err.parsedError?.detail || 'يرجى مراجعة صحة أسعار وبيانات المنتج.';
          this.generalError.set(detail);
        } else {
          this.generalError.set('حدث خطأ أثناء حفظ التعديلات، يرجى المحاولة لاحقاً.');
        }
      }
    });
  }
}
