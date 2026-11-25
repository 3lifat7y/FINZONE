import { Component, inject, OnInit, OnDestroy, signal, ChangeDetectionStrategy } from '@angular/core';
import { Subscription } from 'rxjs';
import { BarcodeScannerService } from '../../core/services/barcode-scanner.service';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ProductsService } from '../../core/services/products.service';
import { CategoriesService } from '../../core/services/categories.service';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ToastService } from '../../core/services/toast.service';
import { IndustryContextService } from '../../core/services/industry-context.service';
import { ProductDto } from '../../core/models/product.models';
import { formatProductAttributeBadges, isStockExemptProduct, ProductAttributeBadge } from '../../core/models/product-attributes.models';
import { DataTableComponent } from '../../shared/components/data-table/data-table.component';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { LoadingSpinnerComponent } from '../../shared/components/loading-spinner/loading-spinner.component';
import { BarcodeLabelPrintModalComponent } from './barcode-label-print-modal.component';
import { CameraBarcodeScannerModalComponent } from '../../shared/components/camera-barcode-scanner/camera-barcode-scanner-modal.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Products List Component
 * Management and catalog view for perfumes and cosmetics master records.
 * Reference: Implementation-Plans/Frontend/10-PRODUCTS/SCREENS/PRODUCTS-LIST-SCREEN.md
 */
@Component({
  selector: 'app-products-list',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    FormsModule,
    RouterLink,
    DataTableComponent,
    ButtonComponent,
    ModalComponent,
    EmptyStateComponent,
    LoadingSpinnerComponent,
    BarcodeLabelPrintModalComponent,
    CameraBarcodeScannerModalComponent, StoreCurrencyPipe],
  template: `
    <div class="space-y-6 select-none" dir="rtl">
      <!-- Screen Header -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
        <div>
          <div class="flex items-center gap-2.5">
            
            <h1 class="text-lg md:text-xl font-bold text-[#F4EFF8] tracking-wide">
              {{ industryContext?.catalogTitle() || 'دليل المنتجات والأصناف' }}
            </h1>
          </div>
          <p class="text-xs text-[#B9AFC2] mt-1">
            إدارة بيانات {{ industryContext?.itemPluralLabel() || 'المنتجات والأصناف' }}، التسعير التجاري، وتوليد وطباعة ملصقات الباركود
          </p>
        </div>

        <app-button
          variant="primary"
          size="md"
          routerLink="/products/create"
        >
          <div class="flex items-center gap-2">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
            </svg>
            <span class="font-bold">إضافة منتج جديد</span>
          </div>
        </app-button>
      </div>

      <!-- Search & Multi-Criteria Filter Bar -->
      <div class="p-4 rounded-xl bg-[#1C1426] border border-[#453157] grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
        <!-- Search Input with Mobile Camera Scanner Button -->
        <div class="sm:col-span-6 relative flex items-center gap-2">
          <div class="relative flex-1">
            <input
              type="text"
              [ngModel]="searchTerm()"
              (ngModelChange)="onSearchChange($event)"
              [placeholder]="'بحث سريع باسم ال' + (industryContext?.itemSingularLabel() || 'منتج') + ' أو الباركود...'"
              class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] placeholder-[#8E829B] px-4 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45] transition-colors"
            />
            @if (searchTerm()) {
              <button
                type="button"
                (click)="clearSearchTerm()"
                class="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#B9AFC2] hover:text-[#EF4444] transition-colors p-1 cursor-pointer"
                title="مسح البحث"
                aria-label="مسح البحث"
              >
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            }
          </div>

          <!-- Camera Scanner Button (Mobile Only) -->
          <button
            type="button"
            (click)="openCameraScanner()"
            class="camera-scanner-btn inline-flex md:hidden items-center justify-center p-2.5 rounded-lg bg-[#30213D] border border-[#F2BE45]/60 hover:border-[#F2BE45] text-[#F2BE45] hover:text-[#F6D075] hover:bg-[#453157]/50 active:scale-95 transition-all flex-shrink-0 cursor-pointer shadow-sm"
            title="مسح الباركود بكاميرا الهاتف"
            aria-label="مسح الباركود بكاميرا الهاتف"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>
        </div>

        <!-- Category Dropdown Filter -->
        <div class="sm:col-span-3">
          <select
            [ngModel]="selectedCategoryId()"
            (ngModelChange)="onCategoryChange($event)"
            class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
          >
            <option [ngValue]="null">كل التصنيفات</option>
            @for (cat of categoriesLookup(); track cat.id) {
              <option [ngValue]="cat.id">{{ cat.name }}</option>
            }
          </select>
        </div>

        <!-- Supplier Dropdown Filter -->
        <div class="sm:col-span-3">
          <select
            [ngModel]="selectedSupplierId()"
            (ngModelChange)="onSupplierChange($event)"
            class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
          >
            <option [ngValue]="null">كل الموردين</option>
            @for (sup of suppliersLookup(); track sup.id) {
              <option [ngValue]="sup.id">{{ sup.name }}</option>
            }
          </select>
        </div>
      </div>

      <!-- Products Data View -->
      @if (isLoading() && products().length === 0) {
        <div class="flex flex-col items-center justify-center p-16">
          <app-loading-spinner size="lg" message="جاري تحميل دليل المنتجات..." />
        </div>
      } @else if (products().length === 0) {
        <app-empty-state
          title="لم يتم العثور على أي منتجات مطابقة"
          [description]="'يمكنك مسح التصفية أو البدء بإدراج أول ' + (industryContext?.itemSingularLabel() || 'منتج') + ' في الدليل التجاري.'"
        >
          <div class="flex items-center gap-3">
            @if (searchTerm() || selectedCategoryId() !== null || selectedSupplierId() !== null) {
              <app-button
                variant="secondary"
                size="sm"
                (btnClick)="clearFilters()"
              >
                مسح التصفية والبحث
              </app-button>
            }
            <app-button
              variant="primary"
              size="sm"
              routerLink="/products/create"
            >
              + إضافة أول منتج
            </app-button>
          </div>
        </app-empty-state>
      } @else {
        <app-data-table [hasMobileCards]="true">
          <tr table-header>
            <th class="px-4 py-3.5 text-right w-12">#</th>
            <th class="px-4 py-3.5 text-right">اسم {{ industryContext?.itemSingularLabel() || 'المنتج / الصنف' }}</th>
            <th class="px-4 py-3.5 text-right">التصنيف</th>
            <th class="px-4 py-3.5 text-right">المورد</th>
            <th class="px-4 py-3.5 text-right">سعر الشراء</th>
            <th class="px-4 py-3.5 text-right">سعر البيع</th>
            <th class="px-4 py-3.5 text-center">الباركود</th>
            <th class="px-4 py-3.5 text-center w-36">إجراءات</th>
          </tr>

          <ng-container table-body>
            @for (prod of products(); track prod.id; let idx = $index) {
              <tr class="hover:bg-[#30213D]/40 transition-colors duration-150">
                <td class="px-4 py-3.5 text-xs text-[#B9AFC2] font-mono">
                  {{ idx + 1 }}
                </td>

                <!-- Product Name & Industry Highlights -->
                <td class="px-4 py-3.5 font-semibold text-[#F4EFF8]">
                  <a [routerLink]="['/products', prod.id]" class="hover:text-[#F2BE45] transition-colors block">
                    {{ prod.name }}
                  </a>
                  @if (getSummaryBadges(prod).length > 0) {
                    <div class="flex flex-wrap items-center gap-1 mt-1">
                      @for (b of getSummaryBadges(prod); track b.label) {
                        <span class="px-1.5 py-0.5 rounded bg-[#1C1426] border border-[#453157] text-[10px] font-medium text-[#D99B32]">
                          {{ b.label }}: {{ b.value }}
                        </span>
                      }
                    </div>
                  }
                </td>

                <!-- Category -->
                <td class="px-4 py-3.5 text-xs text-[#B9AFC2]">
                  {{ prod.categoryName || '—' }}
                </td>

                <!-- Supplier -->
                <td class="px-4 py-3.5 text-xs text-[#B9AFC2]">
                  {{ prod.supplierName || '—' }}
                </td>

                <!-- Default Purchase Price -->
                <td class="px-4 py-3.5 text-xs text-[#B9AFC2]">
                  {{ prod.defaultPurchasePrice | number: '1.2-2' }} {{ '' | storeCurrency }}
                </td>

                <!-- Selling Price -->
                <td class="px-4 py-3.5 font-bold text-[#F2BE45] text-xs">
                  {{ prod.sellingPrice | number: '1.2-2' }} {{ '' | storeCurrency }}
                </td>

                <!-- Barcode Indicator -->
                <td class="px-4 py-3.5 text-center">
                  @if (prod.barcodeNumber) {
                    <span class="inline-block px-2.5 py-0.5 rounded-full font-mono font-bold text-[11px] bg-[#1C1426] border border-[#D99B32] text-[#F2BE45]">
                      {{ prod.barcodeNumber }}
                    </span>
                  } @else if (isStockExempt(prod)) {
                    <span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-[#065F46]/30 border border-emerald-200 dark:border-[#10B981]/50 text-emerald-800 dark:text-[#6EE7B7]">
                      بيع باللمس (بدون باركود)
                    </span>
                  } @else {
                    <button
                      type="button"
                      (click)="generateBarcode(prod)"
                      class="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#78350F]/40 border border-[#F59E0B] text-[#FCD34D] hover:bg-[#F59E0B] hover:text-[#1C1426] transition-colors"
                    >
                      + توليد باركود
                    </button>
                  }
                </td>

                <!-- Actions -->
                <td class="px-4 py-3.5 text-center">
                  <div class="flex items-center justify-center gap-1.5">
                    <!-- View Details -->
                    <a
                      [routerLink]="['/products', prod.id]"
                      class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] inline-flex items-center justify-center p-1.5 rounded-lg text-[#F4EFF8] hover:bg-[#30213D] hover:text-[#F2BE45] transition-colors border border-transparent hover:border-[#453157]"
                      title="عرض تفاصيل المنتج"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    </a>

                    <!-- Print Thermal Label -->
                    @if (prod.barcodeNumber) {
                      <button
                        type="button"
                        (click)="openPrintModal(prod.id)"
                        class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white transition-colors cursor-pointer"
                        title="طباعة ملصق الباركود"
                      >
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                        </svg>
                      </button>
                    }

                    <!-- Edit Product -->
                    <a
                      [routerLink]="['/products', prod.id, 'edit']"
                      class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer"
                      title="تعديل المنتج"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </a>

                    <!-- Soft Delete Product -->
                    <button
                      type="button"
                      (click)="confirmDelete(prod)"
                      class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white transition-colors cursor-pointer"
                      title="حذف المنتج"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </td>
              </tr>
            }
          </ng-container>
          <!-- Mobile Cards View (< 768px) -->
          <div table-mobile-cards class="space-y-3">
            @for (prod of products(); track prod.id; let idx = $index) {
              <div class="rounded-xl border border-[#453157] bg-[#1C1426] p-4 shadow-sm space-y-3 transition-colors">
                <!-- Top row: Product Name & Barcode -->
                <div class="flex items-start justify-between gap-2 border-b border-[#453157]/50 pb-2.5">
                  <div class="flex-1 min-w-0">
                    <a [routerLink]="['/products', prod.id]" class="font-bold text-sm text-[#F4EFF8] hover:text-[#F2BE45] transition-colors truncate block">
                      {{ prod.name }}
                    </a>
                    <span class="text-[11px] text-[#B9AFC2] block truncate">
                      {{ prod.categoryName || 'بدون تصنيف' }}@if (prod.supplierName) { • {{ prod.supplierName }} }
                    </span>
                  </div>
                  <div>
                    @if (prod.barcodeNumber) {
                      <span class="inline-block px-2 py-0.5 rounded-md font-mono font-bold text-[10px] bg-[#30213D] border border-[#D99B32] text-[#F2BE45]">
                        {{ prod.barcodeNumber }}
                      </span>
                    } @else if (isStockExempt(prod)) {
                      <span class="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 dark:bg-[#065F46]/30 border border-emerald-200 dark:border-[#10B981]/50 text-emerald-800 dark:text-[#6EE7B7]">
                        بدون باركود
                      </span>
                    } @else {
                      <button
                        type="button"
                        (click)="generateBarcode(prod)"
                        class="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#78350F]/40 border border-[#F59E0B] text-[#FCD34D] hover:bg-[#F59E0B] hover:text-[#1C1426] transition-colors"
                      >
                        + توليد باركود
                      </button>
                    }
                  </div>
                </div>

                <!-- Financials Grid: Purchase & Selling Price -->
                <div class="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-[#30213D]/50 border border-[#453157]/40 text-xs">
                  <div>
                    <span class="text-[#B9AFC2] block text-[10px] mb-0.5">سعر الشراء</span>
                    <span class="font-mono text-[#F4EFF8]">{{ prod.defaultPurchasePrice | number: '1.2-2' }} {{ '' | storeCurrency }}</span>
                  </div>
                  <div class="text-left">
                    <span class="text-[#B9AFC2] block text-[10px] mb-0.5">سعر البيع</span>
                    <span class="font-mono font-bold text-[#F2BE45] text-sm">{{ prod.sellingPrice | number: '1.2-2' }} {{ '' | storeCurrency }}</span>
                  </div>
                </div>

                <!-- Action Buttons: Touch-friendly -->
                <div class="flex items-center gap-1.5 pt-1">
                  <a
                    [routerLink]="['/products', prod.id]"
                    class="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] hover:text-[#F2BE45] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 border border-[#453157]"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                    <span>تفاصيل</span>
                  </a>
                  <a
                    [routerLink]="['/products', prod.id, 'edit']"
                    class="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                    <span>تعديل</span>
                  </a>
                  @if (prod.barcodeNumber) {
                    <button
                      type="button"
                      (click)="openPrintModal(prod.id)"
                      class="min-h-[40px] px-3 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                      title="طباعة ملصق الباركود"
                    >
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                      <span>طباعة</span>
                    </button>
                  }
                  <button
                    type="button"
                    (click)="confirmDelete(prod)"
                    class="min-w-[40px] min-h-[40px] inline-flex items-center justify-center p-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white transition-colors cursor-pointer"
                    title="حذف المنتج"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                  </button>
                </div>
              </div>
            }
          </div>
        </app-data-table>
      }
    </div>

    <!-- Thermal Label Print Modal -->
    <app-barcode-label-print-modal
      [isOpen]="isPrintModalOpen()"
      [productId]="selectedPrintProductId()"
      (closed)="isPrintModalOpen.set(false)"
    />

    <!-- Delete Confirmation Modal -->
    <app-modal
      [isOpen]="isDeleteModalOpen()"
      title="تأكيد حذف المنتج من الدليل"
      size="sm"
      [hasFooter]="true"
      (closed)="closeDeleteModal()"
    >
      <div class="space-y-3" dir="rtl">
        <p class="text-sm text-[#F4EFF8]">
          هل أنت متأكد من رغبتك في حذف المنتج
          <strong class="text-[#F2BE45] font-bold">"{{ productToDelete()?.name }}"</strong>؟
        </p>
        <div class="p-3 rounded-lg bg-[#30213D] border border-[#453157] text-xs text-[#B9AFC2] flex items-start gap-2">
          <svg class="w-4 h-4 text-[#F2BE45] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
          <div>
            <strong class="text-[#F4EFF8]">حماية السجلات (Soft Delete):</strong> لن تتمكن من بيع هذا المنتج لاحقاً عبر الكاشير، ولكن ستبقى جميع فواتير المبيعات وحركات التوريد التاريخية المرتبطة به مسجلة بأمان.
          </div>
        </div>
      </div>

      <div modal-footer class="flex items-center justify-end gap-3 w-full">
        <app-button
          variant="secondary"
          size="md"
          [disabled]="isDeleting()"
          (btnClick)="closeDeleteModal()"
        >
          إلغاء
        </app-button>

        <app-button
          variant="danger"
          size="md"
          [loading]="isDeleting()"
          (btnClick)="executeDelete()"
        >
          نعم، احذف المنتج
        </app-button>
      </div>
    </app-modal>

    <!-- Dedicated Mobile Camera Barcode Scanner Modal -->
    @if (isCameraScannerOpen()) {
      <app-camera-barcode-scanner-modal
        (barcodeDetected)="onCameraBarcodeDetected($event)"
        (closed)="closeCameraScanner()"
      />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductsListComponent implements OnInit, OnDestroy {
  private readonly productsService = inject(ProductsService);
  private readonly categoriesService = inject(CategoriesService);
  private readonly suppliersService = inject(SuppliersService);
  private readonly toast = inject(ToastService);
  readonly industryContext = inject(IndustryContextService, { optional: true });
  private readonly barcodeScanner = inject(BarcodeScannerService, { optional: true });
  private scannerSub?: Subscription;

  readonly products = this.productsService.products;
  readonly isLoading = this.productsService.isLoading;

  readonly categoriesLookup = this.categoriesService.lookupCategories;
  readonly suppliersLookup = this.suppliersService.lookupSuppliers;

  readonly searchTerm = signal<string>('');
  readonly selectedCategoryId = signal<number | null>(null);
  readonly selectedSupplierId = signal<number | null>(null);

  readonly isPrintModalOpen = signal<boolean>(false);
  readonly selectedPrintProductId = signal<number | null>(null);

  readonly isDeleteModalOpen = signal<boolean>(false);
  readonly productToDelete = signal<ProductDto | null>(null);
  readonly isDeleting = signal<boolean>(false);

  readonly isCameraScannerOpen = signal<boolean>(false);

  private searchDebounceTimer: number | null = null;

  ngOnInit(): void {
    this.categoriesService.getLookup().subscribe();
    this.suppliersService.getLookup().subscribe();
    this.loadProducts();

    if (this.barcodeScanner) {
      this.scannerSub = this.barcodeScanner.scannedBarcode$.subscribe((barcode) => {
        this.searchTerm.set(barcode);
        this.loadProducts();
      });
    }
  }

  ngOnDestroy(): void {
    this.scannerSub?.unsubscribe();
  }

  getSummaryBadges(product: ProductDto): ProductAttributeBadge[] {
    return formatProductAttributeBadges(product.attributesJson, this.industryContext?.industryCode()).slice(0, 2);
  }

  isStockExempt(product: ProductDto): boolean {
    return isStockExemptProduct(product.attributesJson, product.productKind);
  }

  loadProducts(): void {
    this.productsService.getProducts(
      this.searchTerm(),
      this.selectedCategoryId(),
      this.selectedSupplierId()
    ).subscribe();
  }

  onSearchChange(val: string): void {
    this.searchTerm.set(val);
    if (this.searchDebounceTimer !== null) {
      window.clearTimeout(this.searchDebounceTimer);
    }
    this.searchDebounceTimer = window.setTimeout(() => {
      this.loadProducts();
    }, 300);
  }

  onCategoryChange(catId: number | null): void {
    this.selectedCategoryId.set(catId);
    this.loadProducts();
  }

  onSupplierChange(supId: number | null): void {
    this.selectedSupplierId.set(supId);
    this.loadProducts();
  }

  openCameraScanner(): void {
    this.isCameraScannerOpen.set(true);
  }

  closeCameraScanner(): void {
    this.isCameraScannerOpen.set(false);
  }

  onCameraBarcodeDetected(barcode: string): void {
    this.closeCameraScanner();
    const rawBarcode = barcode ? barcode.trim() : '';
    if (!rawBarcode) return;

    this.searchTerm.set(rawBarcode);
    this.loadProducts();
    this.toast.showSuccess(`تم مسح الباركود بنجاح: ${rawBarcode}`);
  }

  clearSearchTerm(): void {
    this.searchTerm.set('');
    this.loadProducts();
  }

  clearFilters(): void {
    this.searchTerm.set('');
    this.selectedCategoryId.set(null);
    this.selectedSupplierId.set(null);
    this.loadProducts();
  }

  generateBarcode(product: ProductDto): void {
    this.productsService.generateBarcode(product.id).subscribe({
      next: (barcode) => {
        this.toast.showSuccess(`تم توليد الباركود بنجاح: ${barcode.barcodeNumber}`);
        this.loadProducts();
      },
      error: (err) => {
        const detail = err.parsedError?.detail || 'تعذر توليد الباركود، يرجى المحاولة لاحقاً';
        this.toast.showError(detail);
      }
    });
  }

  openPrintModal(productId: number): void {
    this.selectedPrintProductId.set(productId);
    this.isPrintModalOpen.set(true);
  }

  confirmDelete(product: ProductDto): void {
    this.productToDelete.set(product);
    this.isDeleteModalOpen.set(true);
  }

  closeDeleteModal(): void {
    this.isDeleteModalOpen.set(false);
    this.productToDelete.set(null);
  }

  executeDelete(): void {
    const toDelete = this.productToDelete();
    if (!toDelete) return;

    this.isDeleting.set(true);
    this.productsService.deleteProduct(toDelete.id).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.toast.showSuccess(`تم حذف المنتج "${toDelete.name}" بنجاح`);
        this.closeDeleteModal();
      },
      error: (err) => {
        this.isDeleting.set(false);
        const detail = err.parsedError?.detail || 'تعذر حذف المنتج، يرجى المحاولة لاحقاً';
        this.toast.showError(detail);
      }
    });
  }
}
