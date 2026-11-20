import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormBuilder, FormGroup, FormArray, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PurchasesService } from '../../core/services/purchases.service';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ProductsService } from '../../core/services/products.service';
import { ToastService } from '../../core/services/toast.service';
import { LookupDto } from '../../core/models/lookup.model';
import { ProductDto } from '../../core/models/product.models';
import {
  CreatePurchaseInvoiceRequest,
  UpdatePurchaseInvoiceRequest,
  PurchaseInvoiceDto,
  PurchaseItemInputDto
} from '../../core/models/purchase.models';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { LoadingSpinnerComponent } from '../../shared/components/loading-spinner/loading-spinner.component';
import { ProductSearchComponent } from '../../shared/components/product-search/product-search.component';

interface LineItemView {
  productId: number;
  productName: string;
  barcodeNumber: string | null;
  quantity: number;
  actualPurchasePricePerUnit: number;
  lineTotal: number;
}

/**
 * Create / Edit Purchase Draft Invoice Component
 * Facilitates recording supplier purchase invoices with globally unique invoice numbers (DEC-05),
 * barcode scanner product lookup, actual purchase cost freezing (REQ-PUR-03), and immediate
 * or deferred goods receiving confirmation initializing stock (DEC-11).
 * Reference: Implementation-Plans/Frontend/15-PURCHASES/SCREENS/PURCHASE-CREATE-EDIT-DRAFT-SCREEN.md
 */
@Component({
  selector: 'app-purchase-create-edit-draft',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    ReactiveFormsModule,
    RouterLink,
    ButtonComponent,
    LoadingSpinnerComponent,
    ProductSearchComponent
  ],
  template: `
    <div class="max-w-5xl mx-auto space-y-6 select-none" dir="rtl">
      <!-- Breadcrumb Header -->
      <div class="flex items-center justify-between p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
        <div>
          <div class="flex items-center gap-2">
            <a routerLink="/purchases" class="text-xs text-[#B9AFC2] hover:text-[#F2BE45] transition-colors">
              فواتير المشتريات
            </a>
            <span class="text-xs text-[#453157]">/</span>
            <span class="text-xs text-[#F2BE45] font-semibold">
              {{ isEditMode() ? 'تعديل فاتورة مشتريات' : 'تسجيل فاتورة مشتريات جديدة' }}
            </span>
          </div>
          <h1 class="text-lg md:text-xl font-bold text-[#F4EFF8] tracking-wide mt-1">
            {{ isEditMode() ? 'تعديل بيانات وأصناف فاتورة التوريد' : 'تسجيل فاتورة مشتريات وتوريد بضاعة جديدة' }}
          </h1>
        </div>

        <app-button
          variant="secondary"
          size="sm"
          routerLink="/purchases"
        >
          العودة للقائمة
        </app-button>
      </div>

      <!-- Invariant Info Banners -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <!-- DEC-05 Uniqueness Invariant -->
        <div class="p-3.5 rounded-xl bg-[#1E1B4B]/70 border border-[#4338CA] text-xs text-[#C7D2FE] flex items-start gap-2.5 shadow-md">
          
          <div>
            <span class="font-bold text-[#A5B4FC]">رقم الفاتورة فريد عالمياً (DEC-05):</span>
            <p class="text-[11px] text-[#E0E7FF] mt-0.5">
              يجب أن يكون رقم فاتورة المشتريات فريداً عبر كافة الموردين في النظام، ولا يمكن تكراره.
            </p>
          </div>
        </div>

        <!-- DEC-11 Stock Initialization Invariant -->
        <div class="p-3.5 rounded-xl bg-[#14532D]/40 border border-[#22C55E]/60 text-xs text-[#BBF7D0] flex items-start gap-2.5 shadow-md">
          
          <div>
            <span class="font-bold text-[#86EFAC]">تهيئة المخزون الفعلي بالاستلام (DEC-11):</span>
            <p class="text-[11px] text-[#DCFCE7] mt-0.5">
              حفظ المسودة لا يغير المخزون؛ تأكيد الاستلام الفعلي ينشئ رصيد المخزون الأولي للعطور الجديدة.
            </p>
          </div>
        </div>
      </div>

      <!-- Initial Loading Spinner for Edit Mode -->
      @if (isLoadingDetails()) {
        <div class="flex flex-col items-center justify-center p-16">
          <app-loading-spinner size="lg" message="جاري استرجاع بيانات الفاتورة..." />
        </div>
      } @else {
        <!-- Global Conflict or Validation Error Alert -->
        @if (conflictError()) {
          <div class="p-4 rounded-xl bg-[#7F1D1D]/70 border border-[#EF4444] text-xs text-[#FCA5A5] flex items-start gap-3 shadow-md animate-fade-in">
            <span class="text-xl text-[#F87171]">⚠️</span>
            <div>
              <p class="font-bold text-[#FECACA]">تعذر حفظ الفاتورة (تعارض أرقام الفواتير - DEC-05):</p>
              <p class="mt-0.5">{{ conflictError() }}</p>
            </div>
          </div>
        }

        <!-- Invoice Header Metadata Form Card -->
        <div class="rounded-2xl bg-[#1C1426] border border-[#453157] p-6 shadow-xl space-y-4">
          <h2 class="text-sm font-bold text-[#F4EFF8] flex items-center gap-2 border-b border-[#453157] pb-3">
            
            <span>بيانات الفاتورة والمورد</span>
          </h2>

          <form [formGroup]="purchaseForm" class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <!-- Invoice Number -->
            <div>
              <label for="invoiceNumber" class="block text-xs font-medium text-[#B9AFC2] mb-1.5">
                رقم فاتورة المورد <span class="text-[#EF4444]">* (فريد عالمياً)</span>
              </label>
              <input
                id="invoiceNumber"
                type="text"
                formControlName="invoiceNumber"
                placeholder="مثال: PI-2026-0091"
                class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] placeholder-[#8E829B] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45] disabled:opacity-50"
              />
              @if (purchaseForm.get('invoiceNumber')?.touched && purchaseForm.get('invoiceNumber')?.invalid) {
                <p class="text-[11px] text-[#EF4444] mt-1">
                  رقم الفاتورة مطلوب (حرفين على الأقل).
                </p>
              }
            </div>

            <!-- Supplier Selector -->
            <div>
              <label for="supplierId" class="block text-xs font-medium text-[#B9AFC2] mb-1.5">
                الشركة الموردة <span class="text-[#EF4444]">*</span>
              </label>
              <select
                id="supplierId"
                formControlName="supplierId"
                class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
              >
                <option [ngValue]="null" disabled>اختر المورد...</option>
                @for (sup of suppliersLookup(); track sup.id) {
                  <option [ngValue]="sup.id">{{ sup.name }}</option>
                }
              </select>
              @if (purchaseForm.get('supplierId')?.touched && purchaseForm.get('supplierId')?.invalid) {
                <p class="text-[11px] text-[#EF4444] mt-1">
                  يرجى تحديد المورد من القائمة.
                </p>
              }
            </div>

            <!-- Invoice Date -->
            <div>
              <label for="invoiceDate" class="block text-xs font-medium text-[#B9AFC2] mb-1.5">
                تاريخ الفاتورة <span class="text-[#EF4444]">*</span>
              </label>
              <input
                id="invoiceDate"
                type="date"
                formControlName="invoiceDate"
                class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
              />
            </div>
          </form>
        </div>

        <!-- Line Items Intake & Scanner Bar -->
        <div class="rounded-2xl bg-[#1C1426] border border-[#453157] p-6 shadow-xl space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#453157] pb-3">
            <h2 class="text-sm font-bold text-[#F4EFF8] flex items-center gap-2">
              
              <span>أصناف وبنود البضاعة الموردة</span>
            </h2>
            <span class="text-xs text-[#B9AFC2]">
              تم تسجيل: <strong class="text-[#F2BE45]">{{ lineItems().length }}</strong> أصناف
            </span>
          </div>

          <!-- Fast Unified Barcode / Catalog Search Intake Input -->
          <div class="p-3.5 rounded-xl bg-[#30213D]/60 border border-[#453157]">
            <app-product-search
              placeholder="امسح باركود العطر أو اكتب اسمه لإدراجه فورياً في فاتورة التوريد..."
              [priceType]="'purchase'"
              [autoClearOnSelect]="true"
              (productSelect)="addProductToLines($event)"
            />
          </div>

          <!-- Line Items Table -->
          @if (lineItems().length === 0) {
            <div class="p-8 text-center border-2 border-dashed border-[#453157] rounded-xl text-xs text-[#B9AFC2]">
              <p class="text-base mb-1">لا توجد أصناف في الفاتورة بعد</p>
              <p>امسح باركود أول عبوة عطر أو ابحث في الدليل لإدراج البنود وحساب التكلفة</p>
            </div>
          } @else {
            <div class="overflow-x-auto rounded-xl border border-[#453157]">
              <table class="w-full text-right text-xs">
                <thead class="bg-[#30213D] text-[#B9AFC2] font-semibold">
                  <tr>
                    <th class="px-3 py-2.5">#</th>
                    <th class="px-3 py-2.5">اسم المنتج والباركود</th>
                    <th class="px-3 py-2.5 w-28">الكمية الموردة</th>
                    <th class="px-3 py-2.5 w-36">سعر الشراء الفعلي للوحدة</th>
                    <th class="px-3 py-2.5">إجمالي البند</th>
                    <th class="px-3 py-2.5 text-center w-16">إجراء</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#453157]/50 bg-[#1C1426]">
                  @for (item of lineItems(); track item.productId; let idx = $index) {
                    <tr class="hover:bg-[#30213D]/30 transition-colors">
                      <td class="px-3 py-2.5 text-[#B9AFC2] font-mono">{{ idx + 1 }}</td>
                      <td class="px-3 py-2.5">
                        <p class="font-bold text-[#F4EFF8]">{{ item.productName }}</p>
                        @if (item.barcodeNumber) {
                          <p class="text-[10px] font-mono text-[#F2BE45]">{{ item.barcodeNumber }}</p>
                        }
                      </td>
                      <td class="px-3 py-2.5">
                        <input
                          type="number"
                          min="1"
                          [value]="item.quantity"
                          (change)="updateQuantity(idx, $event)"
                          class="w-20 rounded-md bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-2 py-1 text-center font-bold focus:outline-none focus:ring-1 focus:ring-[#F2BE45]"
                        />
                      </td>
                      <td class="px-3 py-2.5">
                        <div class="relative flex items-center">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            [value]="item.actualPurchasePricePerUnit"
                            (change)="updateActualPrice(idx, $event)"
                            class="w-28 rounded-md bg-[#30213D] border border-[#453157] text-[#F4EFF8] pl-2 pr-7 py-1 text-right font-bold focus:outline-none focus:ring-1 focus:ring-[#F2BE45]"
                          />
                          <span class="absolute right-2 text-[10px] text-[#D99B32] pointer-events-none font-semibold">
                            ج.م
                          </span>
                        </div>
                      </td>
                      <td class="px-3 py-2.5 font-bold text-[#F2BE45] font-mono">
                        {{ item.lineTotal | number:'1.2-2' }} ج.م
                      </td>
                      <td class="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          (click)="removeLineItem(idx)"
                          class="p-1 rounded-md text-[#EF4444] hover:bg-[#7F1D1D]/40 transition-colors"
                          title="حذف هذا الصنف من الفاتورة"
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>

        <!-- Financial Summary Bar & Action Controls -->
        <div class="rounded-2xl bg-[#1C1426] border border-[#453157] p-4 sm:p-5 shadow-xl flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div class="flex items-center justify-between sm:justify-start gap-4 sm:gap-6">
            <div>
              <p class="text-xs text-[#B9AFC2]">إجمالي قيمة الفاتورة</p>
              <p class="text-xl md:text-2xl font-bold text-[#F2BE45] font-mono">
                {{ calculatedTotalAmount() | number:'1.2-2' }} ج.م
              </p>
            </div>
            <div class="border-r border-[#453157] pr-6">
              <p class="text-xs text-[#B9AFC2]">إجمالي الكميات</p>
              <p class="text-sm font-bold text-[#F4EFF8]">
                {{ totalQuantities() }} عبوة / وحدة
              </p>
            </div>
          </div>

          <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full md:w-auto justify-end">
            <!-- Cancel / Return Link -->
            <button
              type="button"
              routerLink="/purchases"
              [disabled]="isSubmitting()"
              class="w-full sm:w-auto h-10 px-4 py-2 rounded-xl text-xs font-bold text-[#F4EFF8] bg-[#30213D] border border-[#453157] hover:bg-[#3C2B4D] active:bg-[#251A30] disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              إلغاء وعودة
            </button>

            <!-- Save As Draft Button -->
            <button
              type="button"
              (click)="saveInvoice(false)"
              [disabled]="isSaveDisabled()"
              class="w-full sm:w-auto h-10 px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#EA580C] hover:bg-[#C2410C] active:bg-[#9A3412] disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
            >
              @if (isSubmitting() && !confirmingAfterSave()) {
                <span class="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                <span>جاري حفظ المسودة...</span>
              } @else {
                <span>حفظ كمسودة</span>
              }
            </button>

            <!-- Confirm Goods Receiving Directly Button -->
            <button
              type="button"
              (click)="saveInvoice(true)"
              [disabled]="isSaveDisabled()"
              class="w-full sm:w-auto h-10 px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#15803D] hover:bg-[#166534] active:bg-[#14532D] border border-[#22C55E]/40 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
            >
              @if (isSubmitting() && confirmingAfterSave()) {
                <span class="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                <span>جاري الاستلام وتحديث المخزون...</span>
              } @else {
                <span>تأكيد الاستلام الفعلي</span>
              }
            </button>
          </div>
        </div>
      }
    </div>
  `
})
export class PurchaseCreateEditDraftComponent implements OnInit {
  private readonly purchasesService = inject(PurchasesService);
  private readonly suppliersService = inject(SuppliersService);
  private readonly productsService = inject(ProductsService);
  private readonly toastService = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  readonly isEditMode = signal<boolean>(false);
  readonly editingInvoiceId = signal<number | null>(null);
  readonly isLoadingDetails = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly confirmingAfterSave = signal<boolean>(false);
  readonly conflictError = signal<string | null>(null);

  readonly suppliersLookup = signal<LookupDto[]>([]);
  readonly lineItems = signal<LineItemView[]>([]);
  readonly scannerInput = signal<string>('');
  readonly searchResults = signal<ProductDto[]>([]);

  readonly purchaseForm: FormGroup = this.fb.group({
    invoiceNumber: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    supplierId: [null, [Validators.required]],
    invoiceDate: [new Date().toISOString().substring(0, 10), [Validators.required]]
  });

  readonly calculatedTotalAmount = computed(() => {
    return this.lineItems().reduce((acc, curr) => acc + curr.lineTotal, 0);
  });

  readonly totalQuantities = computed(() => {
    return this.lineItems().reduce((acc, curr) => acc + curr.quantity, 0);
  });

  ngOnInit(): void {
    this.loadSuppliers();

    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      const id = parseInt(idParam, 10);
      if (!isNaN(id)) {
        this.isEditMode.set(true);
        this.editingInvoiceId.set(id);
        this.loadInvoiceForEdit(id);
      }
    }
  }

  loadSuppliers(): void {
    this.suppliersService.getLookup().subscribe({
      next: (data) => this.suppliersLookup.set(data),
      error: () => this.toastService.showError('فشل في تحميل قائمة الموردين')
    });
  }

  loadInvoiceForEdit(id: number): void {
    this.isLoadingDetails.set(true);
    this.purchasesService.getPurchaseById(id).subscribe({
      next: (invoice) => {
        this.isLoadingDetails.set(false);
        if (invoice.status === 'Cancelled') {
          this.toastService.showError('لا يمكن تعديل الفواتير الملغاة');
          this.router.navigate(['/purchases', id]);
          return;
        }

        this.purchaseForm.patchValue({
          invoiceNumber: invoice.invoiceNumber,
          supplierId: invoice.supplierId,
          invoiceDate: invoice.invoiceDate.substring(0, 10)
        });

        // If Received, disable invoiceNumber to preserve identity
        if (invoice.status === 'Received') {
          this.purchaseForm.get('invoiceNumber')?.disable();
        }

        const lines: LineItemView[] = invoice.items.map((it) => ({
          productId: it.productId,
          productName: it.productName,
          barcodeNumber: null,
          quantity: it.quantity,
          actualPurchasePricePerUnit: it.actualPurchasePricePerUnit,
          lineTotal: it.lineTotal
        }));
        this.lineItems.set(lines);
      },
      error: (err) => {
        this.isLoadingDetails.set(false);
        const msg = err.parsedError?.detail || 'فشل في استرجاع تفاصيل الفاتورة';
        this.toastService.showError(msg);
        this.router.navigate(['/purchases']);
      }
    });
  }

  onScannerInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.scannerInput.set(input.value);
  }

  handleScannerSearch(event: Event): void {
    event.preventDefault();
    const query = this.scannerInput().trim();
    if (!query) return;

    this.productsService.getProducts(query).subscribe({
      next: (products) => {
        if (products.length === 0) {
          this.toastService.showError(`لم يتم العثور على أي منتج يطابق "${query}"`);
          this.searchResults.set([]);
        } else if (products.length === 1) {
          this.addProductToLines(products[0]);
          this.scannerInput.set('');
          this.searchResults.set([]);
        } else {
          // Multiple matches: show dropdown list
          this.searchResults.set(products);
        }
      },
      error: () => {
        this.toastService.showError('فشل في البحث عن المنتج');
      }
    });
  }

  addProductToLines(product: ProductDto): void {
    const existingIndex = this.lineItems().findIndex((i) => i.productId === product.id);

    if (existingIndex >= 0) {
      // Aggregate quantity on existing line
      this.lineItems.update((items) => {
        const copy = [...items];
        const existing = copy[existingIndex];
        const updatedQty = existing.quantity + 1;
        copy[existingIndex] = {
          ...existing,
          quantity: updatedQty,
          lineTotal: updatedQty * existing.actualPurchasePricePerUnit
        };
        return copy;
      });
      this.toastService.showInfo(`تمت زيادة كمية "${product.name}" إلى ${this.lineItems()[existingIndex].quantity}`);
    } else {
      // Append new line with product's default purchase price
      const newLine: LineItemView = {
        productId: product.id,
        productName: product.name,
        barcodeNumber: product.barcodeNumber || null,
        quantity: 1,
        actualPurchasePricePerUnit: product.defaultPurchasePrice,
        lineTotal: product.defaultPurchasePrice
      };
      this.lineItems.update((items) => [...items, newLine]);
      this.toastService.showSuccess(`تمت إضافة "${product.name}" إلى الفاتورة`);
    }

    this.scannerInput.set('');
    this.searchResults.set([]);
  }

  updateQuantity(index: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const qty = parseInt(input.value, 10);
    const validQty = isNaN(qty) || qty <= 0 ? 1 : qty;

    this.lineItems.update((items) => {
      const copy = [...items];
      const item = copy[index];
      copy[index] = {
        ...item,
        quantity: validQty,
        lineTotal: validQty * item.actualPurchasePricePerUnit
      };
      return copy;
    });
  }

  updateActualPrice(index: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const price = parseFloat(input.value);
    const validPrice = isNaN(price) || price < 0 ? 0 : price;

    this.lineItems.update((items) => {
      const copy = [...items];
      const item = copy[index];
      copy[index] = {
        ...item,
        actualPurchasePricePerUnit: validPrice,
        lineTotal: item.quantity * validPrice
      };
      return copy;
    });
  }

  removeLineItem(index: number): void {
    this.lineItems.update((items) => items.filter((_, i) => i !== index));
  }

  isSaveDisabled(): boolean {
    return this.purchaseForm.invalid || this.lineItems().length === 0 || this.isSubmitting();
  }

  saveInvoice(confirmReceivingDirectly: boolean): void {
    if (this.isSaveDisabled()) return;

    this.isSubmitting.set(true);
    this.confirmingAfterSave.set(confirmReceivingDirectly);
    this.conflictError.set(null);

    const formRaw = this.purchaseForm.getRawValue();
    const itemsPayload: PurchaseItemInputDto[] = this.lineItems().map((it) => ({
      productId: it.productId,
      quantity: it.quantity,
      actualPurchasePricePerUnit: it.actualPurchasePricePerUnit
    }));

    if (this.isEditMode()) {
      const invoiceId = this.editingInvoiceId()!;
      const updateReq: UpdatePurchaseInvoiceRequest = {
        supplierId: formRaw.supplierId,
        invoiceDate: new Date(formRaw.invoiceDate).toISOString(),
        items: itemsPayload
      };

      this.purchasesService.updatePurchase(invoiceId, updateReq).subscribe({
        next: (updatedInvoice) => {
          if (confirmReceivingDirectly && updatedInvoice.status === 'Draft') {
            this.confirmReceivingAfterSave(invoiceId, updatedInvoice.invoiceNumber);
          } else {
            this.isSubmitting.set(false);
            this.toastService.showSuccess(`تم حفظ تعديلات الفاتورة ${updatedInvoice.invoiceNumber} بنجاح`);
            this.router.navigate(['/purchases', invoiceId]);
          }
        },
        error: (err) => this.handleSaveError(err)
      });
    } else {
      const createReq: CreatePurchaseInvoiceRequest = {
        invoiceNumber: formRaw.invoiceNumber.trim(),
        supplierId: formRaw.supplierId,
        invoiceDate: new Date(formRaw.invoiceDate).toISOString(),
        items: itemsPayload
      };

      this.purchasesService.createPurchase(createReq).subscribe({
        next: (createdInvoice) => {
          if (confirmReceivingDirectly) {
            this.confirmReceivingAfterSave(createdInvoice.id, createdInvoice.invoiceNumber);
          } else {
            this.isSubmitting.set(false);
            this.toastService.showSuccess(`تم حفظ مسودة الفاتورة ${createdInvoice.invoiceNumber} بنجاح`);
            this.router.navigate(['/purchases']);
          }
        },
        error: (err) => this.handleSaveError(err)
      });
    }
  }

  private confirmReceivingAfterSave(invoiceId: number, invoiceNumber: string): void {
    this.purchasesService.confirmReceiving(invoiceId).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.toastService.showSuccess(
          `تم إنشاء الفاتورة ${invoiceNumber} وتأكيد استلامها وإيداع كمياتها في المخزن الفعلي بنجاح (DEC-11)`
        );
        this.router.navigate(['/purchases', invoiceId]);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        const detail = err.parsedError?.detail || 'تم حفظ الفاتورة لكن فشل تأكيد الاستلام المباشر';
        this.toastService.showError(detail);
        this.router.navigate(['/purchases', invoiceId]);
      }
    });
  }

  private handleSaveError(err: any): void {
    this.isSubmitting.set(false);
    this.confirmingAfterSave.set(false);

    if (err.status === 409 || err.parsedError?.status === 409) {
      const msg =
        err.parsedError?.detail ||
        'رقم فاتورة المشتريات مسجل مسبقاً في النظام — أرقام فواتير المشتريات فريدة عالمياً عبر كافة الموردين (DEC-05)';
      this.conflictError.set(msg);
      this.toastService.showError(msg);
    } else {
      const msg = err.parsedError?.detail || 'حدث خطأ أثناء حفظ الفاتورة. يرجى التحقق من المدخلات.';
      this.toastService.showError(msg);
    }
  }
}
