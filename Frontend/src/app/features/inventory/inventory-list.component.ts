import { Component, inject, OnInit, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DecimalPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { InventoryService } from '../../core/services/inventory.service';
import { CategoriesService } from '../../core/services/categories.service';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ToastService } from '../../core/services/toast.service';
import { IndustryContextService } from '../../core/services/industry-context.service';
import { InventoryItemDto } from '../../core/models/inventory.models';
import { LookupDto } from '../../core/models/lookup.model';
import { DataTableComponent } from '../../shared/components/data-table/data-table.component';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { BadgeComponent } from '../../shared/components/badge/badge.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { LoadingSpinnerComponent } from '../../shared/components/loading-spinner/loading-spinner.component';
import { ProductSearchComponent } from '../../shared/components/product-search/product-search.component';
import { ProductDto } from '../../core/models/product.models';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
export type InventoryStockFilter = 'ALL' | 'LOW_STOCK' | 'OUT_OF_STOCK';

/**
 * Inventory Multi-Criteria List Component
 * Real-time monitoring of available physical perfume stock for FINZONE POS.
 * Excludes unreceived products per Decision 11.
 * Reference: Implementation-Plans/Frontend/11-INVENTORY/SCREENS/INVENTORY-LIST-SCREEN.md
 */
@Component({
  selector: 'app-inventory-list',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    DatePipe,
    FormsModule,
    RouterLink,
    DataTableComponent,
    ButtonComponent,
    BadgeComponent,
    EmptyStateComponent,
    LoadingSpinnerComponent,
    ProductSearchComponent, StoreCurrencyPipe],
  template: `
    <div class="space-y-6 select-none" dir="rtl">
      <!-- Screen Header -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
        <div>
          <div class="flex items-center gap-2.5">
            
            <h1 class="text-lg md:text-xl font-bold text-[#F4EFF8] tracking-wide">
              إدارة المخزون الفعلي ومراقبة الكميات
            </h1>
          </div>
          <p class="text-xs text-[#B9AFC2] mt-1">
            متابعة دقيقة للأرصدة المتوفرة في المتجر، التنبيهات الفورية للرصيد المنخفض، وحركات الجرد
          </p>
        </div>

        <div class="flex items-center flex-wrap gap-2">
          <!-- Refresh Button -->
          <app-button
            variant="secondary"
            size="md"
            (btnClick)="loadInventory()"
            [disabled]="isLoading()"
          >
            <div class="flex items-center gap-2">
              <svg class="w-4 h-4 text-[#A69AA8]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
              <span>تحديث الأرصدة</span>
            </div>
          </app-button>

          <!-- Quick Action to Purchases Intake -->
          <app-button
            variant="primary"
            size="md"
            routerLink="/purchases/create"
          >
            <div class="flex items-center gap-2">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>
              <span>توريد بضاعة للمخزن</span>
            </div>
          </app-button>
        </div>
      </div>

      <!-- Invariant Info Banner (DEC-11) -->
      <div class="p-3.5 rounded-xl bg-[#1E1B4B]/60 border border-[#4338CA]/60 text-xs text-[#C7D2FE] flex items-start gap-2.5 shadow-md">
        <svg class="w-4 h-4 text-[#F2BE45] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
        <div>
          <span class="font-bold text-[#A5B4FC]">معيار الرقابة المخزنية المعتمد (DEC-11):</span>
          <p class="text-[11px] text-[#E0E7FF] mt-0.5">
            يعرض هذا الجدول حصراً {{ industryContext?.itemPluralLabel() || 'المنتجات والأصناف' }} التي تم تأكيد استلامها فعلياً عبر فواتير مشتريات معتمدة.
            الأصناف المدرجة في الدليل التجاري دون أي توريد سابق لا تظهر في المخزن حتى تسجيل أول استلام.
          </p>
        </div>
      </div>

      <!-- Stock Summary Statistics Bar (Interactive Filters) -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <!-- Distinct Products Count (Card 1: View All / Clear Stock Filter) -->
        <button
          type="button"
          (click)="setStockFilter('ALL')"
          class="p-4 rounded-xl border text-right transition-all duration-200 select-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#17191C] dark:focus:ring-[#E9FF78]"
          [ngClass]="activeStockFilter() === 'ALL'
            ? 'bg-[#E9EFEB] dark:bg-[#2D353D] border-[#17191C] dark:border-[#E9FF78] ring-1 ring-[#17191C]/30 dark:ring-[#E9FF78]/50 shadow-md'
            : 'bg-[#FFFFFF] dark:bg-[#1C1F23] border-[#D0DCD2] dark:border-[#2D3339] hover:bg-[#F3F5F3] dark:hover:bg-[#252A30]'"
          title="عرض كافة الأصناف بالمخزن وإلغاء أي تصفية إحصائية"
        >
          <div class="flex items-center justify-between">
            <p class="text-[11px] text-[#5A6860] dark:text-[#AAB8AF] font-medium">الأصناف بالمخزن</p>
            @if (activeStockFilter() === 'ALL') {
              <span class="px-1.5 py-0.5 rounded bg-[#17191C]/10 dark:bg-[#E9FF78]/20 text-[#17191C] dark:text-[#E9FF78] text-[10px] font-bold">الكل</span>
            }
          </div>
          <p class="text-lg md:text-xl font-bold text-[#111315] dark:text-[#F3F5F3] font-mono mt-0.5">
            {{ totalDistinctProducts() }} <span class="text-xs text-[#5A6860] dark:text-[#AAB8AF] font-normal">صنفاً</span>
          </p>
        </button>

        <!-- Total Available Units (Card 2: Informative non-filter per Requirement 4) -->
        <div class="p-4 rounded-xl bg-[#FFFFFF] dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm select-none">
          <p class="text-[11px] text-[#5A6860] dark:text-[#AAB8AF] font-medium">إجمالي العبوات المتوفرة</p>
          <p class="text-lg md:text-xl font-bold text-[#111315] dark:text-[#E9FF78] font-mono mt-0.5">
            {{ totalAvailableUnits() | number }} <span class="text-xs text-[#5A6860] dark:text-[#AAB8AF] font-normal">عبوة</span>
          </p>
        </div>

        <!-- Low Stock Count (Card 3: Interactive Filter) -->
        <button
          type="button"
          (click)="setStockFilter('LOW_STOCK')"
          class="p-4 rounded-xl border text-right transition-all duration-200 select-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
          [ngClass]="activeStockFilter() === 'LOW_STOCK'
            ? 'bg-[#FFFBEB] dark:bg-[#2C2416] border-[#F59E0B] ring-2 ring-[#F59E0B]/60 shadow-lg'
            : 'bg-[#FFFFFF] dark:bg-[#1C1F23] border-[#D0DCD2] dark:border-[#2D3339] hover:bg-[#FFFBEB] dark:hover:bg-[#2C2416]/40'"
          title="تصفية الجدول لعرض أصناف الرصيد المنخفض فقط (انقر مرة أخرى للإلغاء)"
        >
          <div class="flex items-center justify-between">
            <p class="text-[11px] text-[#D97706] dark:text-[#FCD34D] font-medium">أصناف قرب ينفذ مخزونها (≤ 5)</p>
            @if (activeStockFilter() === 'LOW_STOCK') {
              <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F59E0B] text-[#17191C] text-[10px] font-bold">
                <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg>
                <span>نشط</span>
              </span>
            }
          </div>
          <p class="text-lg md:text-xl font-bold text-[#D97706] dark:text-[#F59E0B] font-mono mt-0.5">
            {{ lowStockCount() }} <span class="text-xs text-[#5A6860] dark:text-[#AAB8AF] font-normal">أصناف</span>
          </p>
        </button>

        <!-- Out of Stock Count (Card 4: Interactive Filter) -->
        <button
          type="button"
          (click)="setStockFilter('OUT_OF_STOCK')"
          class="p-4 rounded-xl border text-right transition-all duration-200 select-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#EF4444]"
          [ngClass]="activeStockFilter() === 'OUT_OF_STOCK'
            ? 'bg-[#FEF2F2] dark:bg-[#2C1818] border-[#EF4444] ring-2 ring-[#EF4444]/60 shadow-lg'
            : 'bg-[#FFFFFF] dark:bg-[#1C1F23] border-[#D0DCD2] dark:border-[#2D3339] hover:bg-[#FEF2F2] dark:hover:bg-[#2C1818]/40'"
          title="تصفية الجدول لعرض الأصناف النافدة أو بالعجز فقط (انقر مرة أخرى للإلغاء)"
        >
          <div class="flex items-center justify-between">
            <p class="text-[11px] text-[#DC2626] dark:text-[#FCA5A5] font-medium">أصناف نافدة أو بالعجز (≤ 0)</p>
            @if (activeStockFilter() === 'OUT_OF_STOCK') {
              <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#EF4444] text-white text-[10px] font-bold">
                <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg>
                <span>نشط</span>
              </span>
            }
          </div>
          <p class="text-lg md:text-xl font-bold text-[#DC2626] dark:text-[#EF4444] font-mono mt-0.5">
            {{ outOfStockCount() }} <span class="text-xs text-[#5A6860] dark:text-[#AAB8AF] font-normal">أصناف</span>
          </p>
        </button>
      </div>

      <!-- Multi-Criteria Filter Bar -->
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-3 p-4 rounded-xl bg-[#1C1426] border border-[#453157] shadow-md">
        <!-- Unified Barcode Scanner & Product Search Filter -->
        <div class="sm:col-span-6">
          <app-product-search
            [placeholder]="'امسح الباركود أو اكتب اسم ال' + (industryContext?.itemSingularLabel() || 'منتج') + ' لتصفية المخزون...'"
            [autoClearOnSelect]="false"
            [priceType]="'selling'"
            (productSelect)="onProductSelectedFilter($event)"
            (searchQueryChange)="onUnifiedSearchChange($event)"
            (searchCleared)="onSearchCleared()"
          />
        </div>

        <!-- Category Dropdown Filter -->
        <div class="sm:col-span-3">
          <select
            [ngModel]="selectedCategoryId()"
            (ngModelChange)="onCategoryChange($event)"
            class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
          >
            <option [ngValue]="null">كل التصنيفات</option>
            @for (cat of categoriesLookup(); track cat.id) {
              <option [ngValue]="cat.id">{{ cat.name }}</option>
            }
          </select>
        </div>

        <!-- Supplier Dropdown Filter & Clear Filters -->
        <div class="sm:col-span-3 flex items-center gap-2">
          <select
            [ngModel]="selectedSupplierId()"
            (ngModelChange)="onSupplierChange($event)"
            class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
          >
            <option [ngValue]="null">كل الموردين</option>
            @for (sup of suppliersLookup(); track sup.id) {
              <option [ngValue]="sup.id">{{ sup.name }}</option>
            }
          </select>

          @if (hasActiveFilters()) {
            <button
              type="button"
              (click)="clearFilters()"
              class="min-w-[32px] min-h-[32px] inline-flex items-center justify-center p-2 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#B9AFC2] hover:text-[#F4EFF8] transition-colors focus:outline-none cursor-pointer"
              title="مسح محددات البحث"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
          }
        </div>
      </div>

      <!-- Active Statistics Filter Pill (if active) -->
      @if (activeStockFilter() !== 'ALL') {
        <div class="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#30213D] border border-[#453157] text-xs text-[#F4EFF8] w-fit shadow-sm">
          <span class="text-[#B9AFC2]">تصفية الإحصائيات النشطة:</span>
          @if (activeStockFilter() === 'LOW_STOCK') {
            <span class="px-2 py-0.5 rounded bg-[#78350F] text-[#FCD34D] font-bold">أصناف قرب ينفذ مخزونها (≤ 5)</span>
          } @else if (activeStockFilter() === 'OUT_OF_STOCK') {
            <span class="px-2 py-0.5 rounded bg-[#7F1D1D] text-[#FCA5A5] font-bold">أصناف نافدة أو بالعجز (≤ 0)</span>
          }
          <button
            type="button"
            (click)="setStockFilter('ALL')"
            class="min-w-[24px] min-h-[24px] inline-flex items-center justify-center p-1 text-[#B9AFC2] hover:text-white transition-colors cursor-pointer rounded"
            title="إلغاء تصفية الإحصائيات وعرض الكل"
          >
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
      }

      <!-- Inventory Data View -->
      @if (isLoading() && inventory().length === 0) {
        <div class="flex flex-col items-center justify-center p-16">
          <app-loading-spinner size="lg" message="جاري استعلام أرصدة المخزون الفعلي..." />
        </div>
      } @else if (filteredInventory().length === 0) {
        <app-empty-state
          [title]="getEmptyStateTitle()"
          [description]="getEmptyStateDescription()"
        >
          <div class="flex items-center gap-3">
            @if (activeStockFilter() !== 'ALL') {
              <app-button
                variant="secondary"
                size="sm"
                (btnClick)="setStockFilter('ALL')"
              >
                عرض كل أصناف المخزن
              </app-button>
            }
            @if (hasActiveFilters() && activeStockFilter() === 'ALL') {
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
              routerLink="/purchases/create"
            >
              + تسجيل فاتورة توريد جديدة
            </app-button>
          </div>
        </app-empty-state>
      } @else {
        <app-data-table [hasMobileCards]="true">
          <tr table-header>
            <th class="px-4 py-3">الباركود</th>
            <th class="px-4 py-3">اسم {{ industryContext?.itemSingularLabel() || 'المنتج / الصنف' }}</th>
            <th class="px-4 py-3">التصنيف</th>
            <th class="px-4 py-3">المورد</th>
            <th class="px-4 py-3">سعر البيع</th>
            <th class="px-4 py-3 text-center">الرصيد المتوفر</th>
            <th class="px-4 py-3">حالة الرصيد</th>
            <th class="px-4 py-3">آخر حركة تحديث</th>
            <th class="px-4 py-3 text-center">إجراءات</th>
          </tr>

          <ng-container table-body>
            @for (item of filteredInventory(); track item.id) {
              <tr class="hover:bg-[#30213D]/40 transition-colors">
                <!-- Barcode -->
                <td class="px-4 py-3 font-mono text-xs">
                  @if (item.barcodeNumber) {
                    <span class="px-2 py-0.5 rounded-md bg-[#1C1426] border border-[#D99B32] text-[#F2BE45] font-bold">
                      {{ item.barcodeNumber }}
                    </span>
                  } @else {
                    <span class="text-[#8E829B]">—</span>
                  }
                </td>

                <!-- Product Name + Industry Specialization Badges -->
                <td class="px-4 py-3">
                  <a
                    [routerLink]="['/inventory', item.productId]"
                    class="font-bold text-[#F4EFF8] hover:text-[#F2BE45] hover:underline transition-colors"
                  >
                    {{ item.productName }}
                  </a>
                  <div class="flex flex-wrap items-center gap-1.5 mt-1">
                    @if (item.variantSize || item.variantColor) {
                      <span class="px-2 py-0.5 rounded bg-[#30213D] border border-[#453157] text-[10px] text-[#E9FF78] font-bold">
                        {{ item.variantSize }} / {{ item.variantColor }}
                        @if (item.variantSku) { • {{ item.variantSku }} }
                      </span>
                    }
                    @if (item.nearestExpiryDate) {
                      <span class="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-600/50 text-[10px] text-amber-300 font-mono">
                        أقرب صلاحية: {{ item.nearestExpiryDate | date:'yyyy-MM-dd' }}
                        @if ((item.activeBatchesCount || 0) > 1) { ({{ item.activeBatchesCount }} تشغيلات) }
                      </span>
                    }
                    @if ((item.inStockSerialsCount || 0) > 0) {
                      <span class="px-2 py-0.5 rounded bg-indigo-950/70 border border-indigo-500/50 text-[10px] text-indigo-300 font-mono">
                        {{ item.inStockSerialsCount }} سيريال متاح
                      </span>
                    }
                  </div>
                </td>

                <!-- Category -->
                <td class="px-4 py-3 text-xs text-[#B9AFC2]">
                  {{ item.categoryName }}
                </td>

                <!-- Supplier -->
                <td class="px-4 py-3 text-xs text-[#B9AFC2]">
                  {{ item.supplierName }}
                </td>

                <!-- Selling Price -->
                <td class="px-4 py-3 text-xs font-bold text-[#F4EFF8] font-mono">
                  {{ item.sellingPrice | number:'1.2-2' }} {{ '' | storeCurrency }}
                </td>

                <!-- Available Quantity -->
                <td class="px-4 py-3 text-center">
                  <span
                    [ngClass]="getQuantityColorClass(item.availableQuantity)"
                    class="font-mono font-bold text-sm px-2.5 py-0.5 rounded-md"
                  >
                    {{ item.availableQuantity }} عبوة
                  </span>
                </td>

                <!-- Stock Level Badge -->
                <td class="px-4 py-3">
                  @if (item.availableQuantity > 5) {
                    <app-badge variant="success">متوفر (كافي)</app-badge>
                  } @else if (item.availableQuantity > 0) {
                    <app-badge variant="warning">منخفض (≤ 5)</app-badge>
                  } @else if (item.availableQuantity === 0) {
                    <app-badge variant="danger">نافد بالمخزن (0)</app-badge>
                  } @else {
                    <app-badge variant="danger">عجز بالمخزون ({{ item.availableQuantity }})</app-badge>
                  }
                </td>

                <!-- Last Updated -->
                <td class="px-4 py-3 text-[11px] text-[#B9AFC2]">
                  {{ item.lastUpdatedUtc | date:'yyyy/MM/dd HH:mm' }}
                </td>

                <!-- Actions -->
                <td class="px-4 py-3 text-center">
                  <div class="flex items-center justify-center gap-1.5">
                    <!-- View Stock Details -->
                    <a
                      [routerLink]="['/inventory', item.productId]"
                      class="min-w-[32px] min-h-[32px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#B9AFC2] hover:text-[#F4EFF8] transition-colors border border-[#453157]"
                      title="متابعة وتفاصيل رصيد الصنف"
                    >
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>
                    </a>

                    <!-- View Product in Catalog -->
                    <a
                      [routerLink]="['/products', item.productId]"
                      class="min-w-[32px] min-h-[32px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#B9AFC2] hover:text-[#F4EFF8] transition-colors border border-[#453157]"
                      title="عرض بطاقة المنتج في الدليل التجاري"
                    >
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                    </a>
                  </div>
                </td>
              </tr>
            }
          </ng-container>
          <!-- Mobile Cards View (< 768px) -->
          <div table-mobile-cards class="space-y-3">
            @for (item of filteredInventory(); track item.id) {
              <div class="rounded-xl border border-[#453157] bg-[#1C1426] p-4 shadow-sm space-y-3 transition-colors">
                <!-- Top Row: Product Name & Barcode -->
                <div class="flex items-start justify-between gap-2 border-b border-[#453157]/50 pb-2.5">
                  <div class="flex-1 min-w-0">
                    <a
                      [routerLink]="['/inventory', item.productId]"
                      class="font-bold text-sm text-[#F4EFF8] hover:text-[#F2BE45] transition-colors truncate block"
                    >
                      {{ item.productName }}
                    </a>
                    <span class="text-[11px] text-[#B9AFC2] block truncate">
                      {{ item.categoryName || 'بدون تصنيف' }} • {{ item.supplierName || 'بدون مورد' }}
                    </span>
                  </div>
                  <div>
                    @if (item.barcodeNumber) {
                      <span class="inline-block px-2 py-0.5 rounded-md font-mono font-bold text-[10px] bg-[#30213D] border border-[#D99B32] text-[#F2BE45]">
                        {{ item.barcodeNumber }}
                      </span>
                    }
                  </div>
                </div>

                <!-- Stock Level and Status -->
                <div class="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#30213D]/50 border border-[#453157]/40">
                  <div>
                    <span class="text-[#B9AFC2] block text-[10px] mb-0.5">الرصيد الفعلي</span>
                    <span
                      [ngClass]="getQuantityColorClass(item.availableQuantity)"
                      class="font-mono font-bold text-sm px-2 py-0.5 rounded-md inline-block"
                    >
                      {{ item.availableQuantity }} عبوة
                    </span>
                  </div>
                  <div class="text-left">
                    <span class="text-[#B9AFC2] block text-[10px] mb-0.5">حالة الرصيد</span>
                    @if (item.availableQuantity > 5) {
                      <app-badge variant="success">متوفر (كافي)</app-badge>
                    } @else if (item.availableQuantity > 0) {
                      <app-badge variant="warning">منخفض (≤ 5)</app-badge>
                    } @else if (item.availableQuantity === 0) {
                      <app-badge variant="danger">نافد (0)</app-badge>
                    } @else {
                      <app-badge variant="danger">عجز ({{ item.availableQuantity }})</app-badge>
                    }
                  </div>
                </div>

                <!-- Price & Last Updated Info -->
                <div class="flex items-center justify-between text-xs px-1">
                  <div>
                    <span class="text-[#B9AFC2] text-[11px]">سعر البيع: </span>
                    <span class="font-mono font-bold text-[#F2BE45]">{{ item.sellingPrice | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
                  </div>
                  <div class="text-[#B9AFC2] text-[11px] font-mono">
                    {{ item.lastUpdatedUtc | date:'yyyy/MM/dd HH:mm' }}
                  </div>
                </div>

                <!-- Actions: Touch-friendly -->
                <div class="flex items-center gap-2 pt-1">
                  <a
                    [routerLink]="['/inventory', item.productId]"
                    class="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] hover:text-[#F2BE45] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 border border-[#453157]"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>
                    <span>متابعة الرصيد</span>
                  </a>
                  <a
                    [routerLink]="['/products', item.productId]"
                    class="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] hover:text-[#F2BE45] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 border border-[#453157]"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                    <span>بطاقة المنتج</span>
                  </a>
                </div>
              </div>
            }
          </div>
        </app-data-table>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InventoryListComponent implements OnInit {
  private readonly inventoryService = inject(InventoryService);
  private readonly categoriesService = inject(CategoriesService);
  private readonly suppliersService = inject(SuppliersService);
  private readonly toastService = inject(ToastService);
  readonly industryContext = inject(IndustryContextService, { optional: true });

  readonly inventory = this.inventoryService.inventory;
  readonly isLoading = this.inventoryService.isLoading;
  readonly error = this.inventoryService.error;

  readonly categoriesLookup = signal<LookupDto[]>([]);
  readonly suppliersLookup = signal<LookupDto[]>([]);

  // Filter Signals
  readonly barcodeQuery = signal<string>('');
  readonly productNameQuery = signal<string>('');
  readonly selectedCategoryId = signal<number | null>(null);
  readonly selectedSupplierId = signal<number | null>(null);
  readonly activeStockFilter = signal<InventoryStockFilter>('ALL');

  // Filtered Inventory (Reactively derived based on active stock filter)
  readonly filteredInventory = computed(() => {
    const filter = this.activeStockFilter();
    const items = this.inventory();

    switch (filter) {
      case 'LOW_STOCK':
        return items.filter((i) => i.availableQuantity > 0 && i.availableQuantity <= 5);
      case 'OUT_OF_STOCK':
        return items.filter((i) => i.availableQuantity <= 0);
      case 'ALL':
      default:
        return items;
    }
  });

  // Computed Summary Metrics
  readonly totalDistinctProducts = computed(() => this.inventory().length);

  readonly totalAvailableUnits = computed(() =>
    this.inventory().reduce((acc, curr) => acc + curr.availableQuantity, 0)
  );

  readonly lowStockCount = computed(() =>
    this.inventory().filter((i) => i.availableQuantity > 0 && i.availableQuantity <= 5).length
  );

  readonly outOfStockCount = computed(() =>
    this.inventory().filter((i) => i.availableQuantity <= 0).length
  );

  ngOnInit(): void {
    this.loadLookups();
    this.loadInventory();
  }

  loadLookups(): void {
    this.categoriesService.getLookup().subscribe({
      next: (data) => this.categoriesLookup.set(data),
      error: () => this.toastService.showError('فشل في تحميل قائمة التصنيفات')
    });

    this.suppliersService.getLookup().subscribe({
      next: (data) => this.suppliersLookup.set(data),
      error: () => this.toastService.showError('فشل في تحميل قائمة الموردين')
    });
  }

  loadInventory(): void {
    this.inventoryService.getInventory({
      barcode: this.barcodeQuery() || undefined,
      productName: this.productNameQuery() || undefined,
      categoryId: this.selectedCategoryId(),
      supplierId: this.selectedSupplierId()
    }).subscribe({
      error: (err) => {
        const msg = err.parsedError?.detail || 'تعذر تحميل بيانات المخزون الفعلي';
        this.toastService.showError(msg);
      }
    });
  }

  onProductSelectedFilter(product: ProductDto): void {
    this.productNameQuery.set(product.name);
    this.barcodeQuery.set(product.barcodeNumber || '');
    this.loadInventory();
  }

  onUnifiedSearchChange(query: string): void {
    const trimmed = query.trim();
    if (/^[0-9]+$/.test(trimmed)) {
      this.barcodeQuery.set(trimmed);
      this.productNameQuery.set('');
    } else {
      this.productNameQuery.set(trimmed);
      this.barcodeQuery.set('');
    }
    this.loadInventory();
  }

  onSearchCleared(): void {
    this.barcodeQuery.set('');
    this.productNameQuery.set('');
    this.loadInventory();
  }

  onBarcodeChange(barcode: string): void {
    this.barcodeQuery.set(barcode);
    this.loadInventory();
  }

  onProductNameChange(name: string): void {
    this.productNameQuery.set(name);
    this.loadInventory();
  }

  onCategoryChange(categoryId: number | null): void {
    this.selectedCategoryId.set(categoryId);
    this.loadInventory();
  }

  onSupplierChange(supplierId: number | null): void {
    this.selectedSupplierId.set(supplierId);
    this.loadInventory();
  }

  setStockFilter(filter: InventoryStockFilter): void {
    if (filter === 'ALL') {
      this.activeStockFilter.set('ALL');
      return;
    }
    if (this.activeStockFilter() === filter) {
      this.activeStockFilter.set('ALL');
    } else {
      this.activeStockFilter.set(filter);
    }
  }

  getEmptyStateTitle(): string {
    if (this.activeStockFilter() === 'LOW_STOCK') {
      return 'لا توجد أصناف منخفضة المخزون';
    }
    if (this.activeStockFilter() === 'OUT_OF_STOCK') {
      return 'لا توجد أصناف نافدة أو بالعجز';
    }
    if (this.hasActiveFilters()) {
      return 'لا توجد نتائج تطابق معايير البحث';
    }
    return 'لا توجد أصناف في المخزن الفعلي حالياً';
  }

  getEmptyStateDescription(): string {
    if (this.activeStockFilter() === 'LOW_STOCK') {
      return 'جميع الأصناف المتوفرة رصيدها أعلى من حد التنبيه (أكثر من 5 عبوات).';
    }
    if (this.activeStockFilter() === 'OUT_OF_STOCK') {
      return 'ممتاز! لا توجد حالياً أي منتجات ذات رصيد منعدم أو عجز في المخزن.';
    }
    if (this.hasActiveFilters()) {
      return 'جرّب تعديل كلمات البحث، أو تغيير التصنيف/المورد، أو مسح التصفية لعرض كافة الأصناف.';
    }
    return 'لم يتم توريد أي بضاعة بعد أو لا توجد كميات مستلمة عبر فواتير المشتريات المعتمدة.';
  }

  hasActiveFilters(): boolean {
    return (
      this.barcodeQuery().trim().length > 0 ||
      this.productNameQuery().trim().length > 0 ||
      this.selectedCategoryId() !== null ||
      this.selectedSupplierId() !== null ||
      this.activeStockFilter() !== 'ALL'
    );
  }

  clearFilters(): void {
    this.barcodeQuery.set('');
    this.productNameQuery.set('');
    this.selectedCategoryId.set(null);
    this.selectedSupplierId.set(null);
    this.activeStockFilter.set('ALL');
    this.loadInventory();
  }

  getQuantityColorClass(qty: number): string {
    if (qty > 5) {
      return 'bg-[#14532D]/40 text-[#4ADE80] border border-[#22C55E]/40';
    } else if (qty > 0) {
      return 'bg-[#78350F]/40 text-[#FCD34D] border border-[#F59E0B]/40 animate-pulse';
    } else {
      return 'bg-[#7F1D1D]/50 text-[#FCA5A5] border border-[#EF4444]/50';
    }
  }
}
