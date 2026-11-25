import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule, DecimalPipe, DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ProductsService } from '../../core/services/products.service';
import { ToastService } from '../../core/services/toast.service';
import { IndustryContextService } from '../../core/services/industry-context.service';
import { ProductDto, BarcodeLabelDto, ProductStockDto, BarcodeDto, formatBarcodeImageSrc } from '../../core/models/product.models';
import { formatProductAttributeBadges, isStockExemptProduct } from '../../core/models/product-attributes.models';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { LoadingSpinnerComponent } from '../../shared/components/loading-spinner/loading-spinner.component';
import { BarcodeLabelPrintModalComponent } from './barcode-label-print-modal.component';
import { BarcodeReplacementConfirmationModalComponent } from './barcode-replacement-confirmation-modal.component';
import { ManualBarcodeModalComponent } from './manual-barcode-modal.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Product Details Component
 * Comprehensive product profile, physical stock status, and Code 128 / manual manufacturer barcode showcase.
 * Strictly adheres to DEC-01 (Selling Price on labels), DEC-03, DEC-10, and DEC-11.
 * Reference: Implementation-Plans/Frontend/10-PRODUCTS/SCREENS/PRODUCT-DETAILS-SCREEN.md
 */
@Component({
  selector: 'app-product-details',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    DatePipe,
    RouterLink,
    ButtonComponent,
    LoadingSpinnerComponent,
    BarcodeLabelPrintModalComponent,
    BarcodeReplacementConfirmationModalComponent,
    ManualBarcodeModalComponent, StoreCurrencyPipe],
  template: `
    <div class="space-y-6 select-none" dir="rtl">
      @if (isLoading()) {
        <div class="flex flex-col items-center justify-center p-20">
          <app-loading-spinner size="lg" message="جاري جلب تفاصيل المنتج والباركود..." />
        </div>
      } @else if (product()) {
        <!-- Screen Top Header & Quick Actions -->
        <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4 p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
          <div>
            <div class="flex items-center gap-2">
              <a routerLink="/products" class="text-xs text-[#B9AFC2] hover:text-[#F2BE45] transition-colors">
                → العودة إلى دليل المنتجات
              </a>
              <span class="text-xs text-[#453157]">/</span>
              <span class="text-xs text-[#D99B32] font-semibold">{{ product()?.categoryName || 'بدون تصنيف' }}</span>
            </div>
            <h1 class="text-xl md:text-2xl font-bold text-[#F4EFF8] tracking-wide mt-1">
              {{ product()?.name }}
            </h1>
          </div>

          <!-- Header Actions -->
          <div class="flex items-center flex-wrap gap-2.5">
            @if (product()?.barcodeNumber) {
              <!-- Print Thermal Label -->
              <app-button
                variant="print"
                size="md"
                (btnClick)="openPrintModal()"
              >
                <div class="flex items-center gap-2">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                  <span>طباعة ملصق الباركود</span>
                </div>
              </app-button>

              <!-- Replace Barcode (DEC-10) -->
              <app-button
                variant="secondary"
                size="md"
                (btnClick)="openReplacementModal()"
              >
                <div class="flex items-center gap-1.5 text-xs">
                  <svg class="w-4 h-4 text-[#A69AA8]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                  <span>استبدال الباركود</span>
                </div>
              </app-button>

              <!-- Register / Replace with Manual Barcode -->
              <app-button
                variant="secondary"
                size="md"
                (btnClick)="openManualBarcodeModal()"
              >
                <div class="flex items-center gap-1.5 text-xs">
                  <svg class="w-4 h-4 text-[#A69AA8]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
                  <span>إضافة باركود يدوي</span>
                </div>
              </app-button>
            } @else if (!isStockExempt()) {
              <!-- Generate Initial Barcode -->
              <app-button
                variant="primary"
                size="md"
                [loading]="isGeneratingBarcode()"
                (btnClick)="generateInitialBarcode()"
              >
                <div class="flex items-center gap-2">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
                  <span>توليد باركود كود 128 تسلسلي</span>
                </div>
              </app-button>

              <!-- Register Manual Barcode -->
              <app-button
                variant="secondary"
                size="md"
                (btnClick)="openManualBarcodeModal()"
              >
                <div class="flex items-center gap-1.5 text-xs">
                  <svg class="w-4 h-4 text-[#A69AA8]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
                  <span>إضافة باركود يدوي</span>
                </div>
              </app-button>
            }

            <!-- Edit Product -->
            <app-button
              variant="edit"
              size="md"
              [routerLink]="['/products', product()?.id, 'edit']"
            >
              <div class="flex items-center gap-1.5 text-xs">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                <span>تعديل المنتج</span>
              </div>
            </app-button>
          </div>
        </div>

        <!-- Split Grid View -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <!-- Left 7 Cols: Commercial Profile & Stock Availability -->
          <div class="lg:col-span-7 space-y-6">
            <!-- Commercial Profile Card -->
            <div class="p-6 rounded-2xl bg-[#30213D] border border-[#453157] shadow-xl space-y-4">
              <div class="flex items-center justify-between border-b border-[#453157] pb-3">
                <h2 class="text-base font-bold text-[#F4EFF8] flex items-center gap-2">
                  
                  <span>البيانات التجارية والتعريفية</span>
                </h2>
                <span class="text-xs px-2.5 py-1 rounded-full bg-[#1C1426] border border-[#453157] text-[#D99B32] font-mono">
                  معرّف المنتج: #{{ product()?.id }}
                </span>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div class="p-3 rounded-xl bg-[#1C1426]/60 border border-[#453157]/60">
                  <span class="text-[#B9AFC2]">التصنيف الرئيسي:</span>
                  <p class="text-sm font-semibold text-[#F4EFF8] mt-0.5">{{ product()?.categoryName || 'غير محدد (بدون تصنيف)' }}</p>
                </div>

                <div class="p-3 rounded-xl bg-[#1C1426]/60 border border-[#453157]/60">
                  <span class="text-[#B9AFC2]">المورد المعتمد:</span>
                  <p class="text-sm font-semibold text-[#F4EFF8] mt-0.5">{{ product()?.supplierName || 'غير محدد (بدون مورد)' }}</p>
                </div>

                <!-- Selling Price -->
                <div class="p-3.5 rounded-xl bg-[#1C1426] border border-[#D99B32]/40">
                  <span class="text-[#B9AFC2]">سعر البيع للجمهور:</span>
                  <div class="flex items-baseline gap-1 mt-0.5">
                    <span class="text-xl font-extrabold text-[#F2BE45]">
                      {{ product()?.sellingPrice | number: '1.2-2' }}
                    </span>
                    <span class="text-xs text-[#D99B32] font-bold">{{ '' | storeCurrency }}</span>
                  </div>
                </div>

                <!-- Purchase Price (Admin view) -->
                <div class="p-3.5 rounded-xl bg-[#1C1426]/60 border border-[#453157]/60">
                  <span class="text-[#B9AFC2]">سعر الشراء الافتراضي:</span>
                  <div class="flex items-baseline gap-1 mt-0.5">
                    <span class="text-base font-bold text-[#F4EFF8]">
                      {{ product()?.defaultPurchasePrice | number: '1.2-2' }}
                    </span>
                    <span class="text-xs text-[#B9AFC2]">{{ '' | storeCurrency }}</span>
                  </div>
                </div>
              </div>

              <div class="pt-2 text-[11px] text-[#B9AFC2] border-t border-[#453157]/40 flex items-center justify-between">
                <span>تاريخ إدراج المنتج: {{ product()?.createdAtUtc | date: 'yyyy/MM/dd HH:mm' }}</span>
                <span>الحالة: نشط بالدليل</span>
              </div>
            </div>

            <!-- Industry-Specific Attributes Card -->
            @if (attributeBadges().length > 0) {
              <div class="p-6 rounded-2xl bg-[#30213D] border border-[#453157] shadow-xl space-y-4" data-testid="product-attributes-card">
                <div class="flex items-center justify-between border-b border-[#453157] pb-3">
                  <h2 class="text-base font-bold text-[#F4EFF8]">
                    المواصفات التخصصية للنشاط ({{ industryContext?.industryNameAr() || 'عام' }})
                  </h2>
                  <div class="flex items-center gap-2">
                    <span class="text-[11px] px-2.5 py-0.5 rounded-full bg-[#1C1426] border border-[#D99B32]/50 text-[#F2BE45] font-semibold">
                      {{ attributeBadges().length }} خصائص
                    </span>
                    <a
                      [routerLink]="['/products', product()?.id, 'edit']"
                      class="text-[11px] font-bold text-[#F2BE45] hover:underline"
                    >
                      تعديل الخصائص ✏️
                    </a>
                  </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  @for (badge of attributeBadges(); track badge.label) {
                    <div class="p-3 rounded-xl bg-[#1C1426]/80 border border-[#453157]/70">
                      <span class="text-[#B9AFC2] block text-[11px]">{{ badge.label }}</span>
                      <p class="text-sm font-bold text-[#F2BE45] mt-0.5">{{ badge.value }}</p>
                    </div>
                  }
                </div>
              </div>
            } @else if (industryContext?.industryCode() === 'RESTAURANT_CAFE') {
              <div class="p-5 rounded-2xl bg-[#30213D] border border-[#453157] shadow-xl flex flex-wrap items-center justify-between gap-3 text-xs" data-testid="product-attributes-empty-card">
                <div>
                  <h2 class="text-sm font-bold text-[#F4EFF8]">خصائص المنيو والمطبخ</h2>
                  <p class="text-[11px] text-[#B9AFC2] mt-0.5">لم يتم تخصيص أحجام أو مجموعات إضافات أو محطة تحضير لهذا الصنف بعد.</p>
                </div>
                <app-button
                  variant="secondary"
                  size="sm"
                  [routerLink]="['/products', product()?.id, 'edit']"
                >
                  تخصيص خصائص الصنف
                </app-button>
              </div>
            }

            <!-- Physical Stock Status Card (DEC-11 Invariant) -->
            <div class="p-6 rounded-2xl bg-[#30213D] border border-[#453157] shadow-xl space-y-4">
              <div class="flex items-center justify-between border-b border-[#453157] pb-3">
                <h2 class="text-base font-bold text-[#F4EFF8] flex items-center gap-2">
                  <span>حالة المخزون الفعلي (المستودع)</span>
                </h2>
                @if (isStockExempt()) {
                  <span class="text-xs px-2.5 py-1 rounded-full bg-[#065F46]/40 border border-[#10B981] text-[#6EE7B7] font-semibold">
                    جاهز للبيع فوراً (معفى من DEC-11)
                  </span>
                } @else if (stock()) {
                  @if ((stock()?.availableQuantity || 0) > 0) {
                    <span class="text-xs px-2.5 py-1 rounded-full bg-[#065F46]/40 border border-[#10B981] text-[#6EE7B7] font-semibold">
                      متوفر في المخزن
                    </span>
                  } @else if ((stock()?.availableQuantity || 0) === 0) {
                    <span class="text-xs px-2.5 py-1 rounded-full bg-[#7F1D1D]/50 border border-[#EF4444]/50 text-[#FCA5A5] font-semibold">
                      نافد من المخزن (0)
                    </span>
                  } @else if (isStockExempt()) {
                  <div class="py-12 flex flex-col items-center justify-center text-center space-y-3">
                    <div class="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-[#065F46]/30 border border-emerald-200 dark:border-[#10B981]/50 flex items-center justify-center text-3xl">
                      🍽️
                    </div>
                    <h3 class="text-sm font-bold text-[#F4EFF8]">بيع مباشر باللمس (بدون باركود)</h3>
                    <p class="text-xs text-[#B9AFC2] max-w-xs leading-relaxed">
                      وجبات المنيو والخدمات الفورية تُطلب مباشرة من شبكة اللمس في نقطة البيع ولا تتطلب توليد أو طباعة ملصقات باركود.
                    </p>
                  </div>
                } @else {
                    <span class="text-xs px-2.5 py-1 rounded-full bg-[#7F1D1D]/60 border border-[#EF4444] text-[#FCA5A5] font-semibold">
                      عجز بالمخزون ({{ stock()?.availableQuantity }})
                    </span>
                  }
                } @else if (isStockExempt()) {
                  <div class="py-12 flex flex-col items-center justify-center text-center space-y-3">
                    <div class="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-[#065F46]/30 border border-emerald-200 dark:border-[#10B981]/50 flex items-center justify-center text-3xl">
                      🍽️
                    </div>
                    <h3 class="text-sm font-bold text-[#F4EFF8]">بيع مباشر باللمس (بدون باركود)</h3>
                    <p class="text-xs text-[#B9AFC2] max-w-xs leading-relaxed">
                      وجبات المنيو والخدمات الفورية تُطلب مباشرة من شبكة اللمس في نقطة البيع ولا تتطلب توليد أو طباعة ملصقات باركود.
                    </p>
                  </div>
                } @else {
                  <span class="text-xs px-2.5 py-1 rounded-full bg-[#78350F]/40 border border-[#F59E0B] text-[#FCD34D] font-semibold">
                    غير مستلم بعد (DEC-11)
                  </span>
                }
              </div>

              @if (isStockExempt()) {
                <div class="p-4 rounded-xl bg-[#065F46]/20 border border-[#10B981]/50 text-xs text-[#6EE7B7] space-y-1.5">
                  <p class="font-bold">صنف بيع مباشر (وجبة منيو / خدمة فورية)</p>
                  <p class="text-[11px] text-[#A7F3D0] leading-relaxed">
                    هذا البند معفى من اشتراط التوريد المخزني المسبق (DEC-11)، ويمكن بيعه فوراً من نقطة البيع دون خصم أرصدة مستودع.
                  </p>
                </div>
              } @else if (stock()) {
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div class="p-4 rounded-xl bg-[#1C1426] border border-[#453157]">
                    <span class="text-[#B9AFC2]">الرصيد الفعلي المتوفر:</span>
                    <p class="text-2xl font-extrabold text-[#F4EFF8] mt-1 font-mono">
                      {{ stock()?.availableQuantity }} <span class="text-xs font-normal text-[#B9AFC2]">عبوة / قطعة</span>
                    </p>
                  </div>

                  <div class="p-4 rounded-xl bg-[#1C1426] border border-[#453157]">
                    <span class="text-[#B9AFC2]">آخر حركة استلام / جرد:</span>
                    <p class="text-xs font-semibold text-[#F4EFF8] mt-2">
                      {{ stock()?.lastUpdatedUtc | date: 'yyyy/MM/dd HH:mm' }}
                    </p>
                  </div>
                </div>
              } @else {
                <div class="p-4 rounded-xl bg-[#1C1426] border border-[#F59E0B]/40 text-xs text-[#FDE68A] space-y-2">
                  <div class="flex items-center gap-2 font-bold">
                    <svg class="w-4 h-4 text-[#F59E0B] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
                    <span>تنبيه قاعدة المخزون الأولي (Decision 11):</span>
                  </div>
                  <p class="text-[11px] text-[#B9AFC2] leading-relaxed">
                    هذا المنتج مسجل في الدليل التجاري، ولكنه لم يدخل المخزن حتى الآن. يتم إنشاء سجل المخزون وإدخال الكميات الفعلية تلقائياً بمجرد إنشاء وتأكيد استلام فاتورة مشتريات وتوريد رسمية لهذا المنتج.
                  </p>
                  <div class="pt-1">
                    <app-button
                      variant="secondary"
                      size="md"
                      routerLink="/purchases/create"
                    >
                      <div class="flex items-center gap-1.5">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
                        <span>إنشاء فاتورة توريد لشراء هذا المنتج</span>
                      </div>
                    </app-button>
                  </div>
                </div>
              }
            </div>
          </div>

          <!-- Right 5 Cols: Code 128 Barcode Showcase Panel -->
          <div class="lg:col-span-5 space-y-6">
            <div class="p-6 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl text-center flex flex-col items-center justify-between min-h-[420px]">
              <div class="w-full">
                <div class="flex items-center justify-between border-b border-[#453157] pb-3 mb-4 text-xs">
                  <span class="text-xs font-bold text-[#F4EFF8] flex items-center gap-1.5">
                    
                    <span>باركود المنتج كود 128</span>
                  </span>
                  <span class="text-[10px] text-[#D99B32] font-semibold">Code 128 Sequential</span>
                </div>

                @if (product()?.barcodeNumber) {
                  <!-- Barcode Visual Mockup -->
                  <div class="p-4 bg-white text-black rounded-xl shadow-2xl border border-gray-300 my-4 space-y-2 max-w-xs mx-auto">
                    <p class="text-xs font-bold text-gray-900 truncate">
                      {{ product()?.name }}
                    </p>

                    @if (barcodeLabel()?.barcodeImageBase64) {
                      <div class="py-1 flex items-center justify-center">
                        <img
                          [src]="formatBarcodeImageSrc(barcodeLabel()?.barcodeImageBase64)"
                          alt="Code 128 Barcode"
                          class="h-12 max-w-full object-contain filter contrast-125"
                        />
                      </div>
                    }

                    <p class="text-sm font-mono font-extrabold tracking-widest text-gray-900">
                      {{ product()?.barcodeNumber }}
                    </p>

                    <!-- Selling Price strictly displayed per DEC-01 -->
                    <div class="pt-1 border-t border-gray-200 text-xs font-bold text-black flex items-center justify-center gap-1">
                      <span>السعر:</span>
                      <span class="text-sm font-extrabold text-black">
                        {{ product()?.sellingPrice | number: '1.2-2' }}
                      </span>
                      <span>{{ '' | storeCurrency }}</span>
                    </div>
                  </div>

                  <div class="space-y-2 text-xs text-[#B9AFC2] text-right p-3 rounded-xl bg-[#30213D] border border-[#453157] w-full">
                    <div class="flex justify-between">
                      <span>الرقم التسلسلي:</span>
                      <strong class="font-mono text-[#F2BE45]">{{ product()?.barcodeNumber }}</strong>
                    </div>
                    <div class="flex justify-between">
                      <span>المعيار البصري:</span>
                      <strong class="text-[#F4EFF8]">{{ product()?.barcodeFormat || 'Code 128' }}</strong>
                    </div>
                    <div class="flex justify-between items-center">
                      <span>مصدر الباركود:</span>
                      @if (product()?.barcodeSource === 'Manual') {
                        <span class="px-2 py-0.5 rounded text-[10px] bg-[#065F46]/50 border border-[#10B981] text-[#6EE7B7] font-bold">باركود مصنعي يدوي</span>
                      } @else if (isStockExempt()) {
                  <div class="py-12 flex flex-col items-center justify-center text-center space-y-3">
                    <div class="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-[#065F46]/30 border border-emerald-200 dark:border-[#10B981]/50 flex items-center justify-center text-3xl">
                      🍽️
                    </div>
                    <h3 class="text-sm font-bold text-[#F4EFF8]">بيع مباشر باللمس (بدون باركود)</h3>
                    <p class="text-xs text-[#B9AFC2] max-w-xs leading-relaxed">
                      وجبات المنيو والخدمات الفورية تُطلب مباشرة من شبكة اللمس في نقطة البيع ولا تتطلب توليد أو طباعة ملصقات باركود.
                    </p>
                  </div>
                } @else {
                        <span class="px-2 py-0.5 rounded text-[10px] bg-[#1C1426] border border-[#D99B32] text-[#F2BE45] font-bold">توليد آلي كود 128</span>
                      }
                    </div>
                    <div class="flex justify-between text-[11px] text-[#D99B32] pt-1 border-t border-[#453157]/40">
                      <span>السعر المطبوع على الملصق:</span>
                      <strong class="font-bold text-[#F2BE45]">{{ product()?.sellingPrice | number: '1.2-2' }} {{ '' | storeCurrency }}</strong>
                    </div>
                  </div>
                } @else if (isStockExempt()) {
                  <div class="py-12 flex flex-col items-center justify-center text-center space-y-3">
                    <div class="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-[#065F46]/30 border border-emerald-200 dark:border-[#10B981]/50 flex items-center justify-center text-3xl">
                      🍽️
                    </div>
                    <h3 class="text-sm font-bold text-[#F4EFF8]">بيع مباشر باللمس (بدون باركود)</h3>
                    <p class="text-xs text-[#B9AFC2] max-w-xs leading-relaxed">
                      وجبات المنيو والخدمات الفورية تُطلب مباشرة من شبكة اللمس في نقطة البيع ولا تتطلب توليد أو طباعة ملصقات باركود.
                    </p>
                  </div>
                } @else {
                  <div class="py-12 flex flex-col items-center justify-center text-center space-y-3">
                    <div class="w-16 h-16 rounded-2xl bg-[#30213D] border border-[#453157] flex items-center justify-center text-3xl">
                      <svg class="w-8 h-8 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"/></svg>
                    </div>
                    <h3 class="text-sm font-bold text-[#F4EFF8]">لم يتم تعيين باركود لهذا المنتج</h3>
                    <p class="text-xs text-[#B9AFC2] max-w-xs leading-relaxed">
                      يمكنك توليد باركود كود 128 تسلسلي تلقائياً أو مسح وتسجيل الباركود المطبوع على عبوة المصنع يدوياً.
                    </p>
                    <div class="flex flex-col sm:flex-row items-center gap-2 pt-1">
                      <app-button
                        variant="primary"
                        size="md"
                        [loading]="isGeneratingBarcode()"
                        (btnClick)="generateInitialBarcode()"
                      >
                        <div class="flex items-center gap-1.5">
                          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
                          <span>توليد باركود كود 128 الآن</span>
                        </div>
                      </app-button>
                      <app-button
                        variant="secondary"
                        size="md"
                        (btnClick)="openManualBarcodeModal()"
                      >
                        إضافة باركود يدوي
                      </app-button>
                    </div>
                  </div>
                }
              </div>

              @if (product()?.barcodeNumber) {
                <div class="w-full pt-4 border-t border-[#453157]">
                  <app-button
                    variant="primary"
                    size="md"
                    (btnClick)="openPrintModal()"
                    class="w-full"
                  >
                    <div class="flex items-center justify-center gap-2">
                      
                      <span class="font-bold">طباعة ملصقات الباركود للمتجر</span>
                    </div>
                  </app-button>
                </div>
              }
            </div>
          </div>
        </div>
      }
    </div>

    <!-- Print Thermal Label Modal -->
    <app-barcode-label-print-modal
      [isOpen]="isPrintModalOpen()"
      [productId]="product()?.id || null"
      (closed)="isPrintModalOpen.set(false)"
    />

    <!-- Barcode Replacement Modal (DEC-10) -->
    <app-barcode-replacement-confirmation-modal
      [isOpen]="isReplacementModalOpen()"
      [productId]="product()?.id || null"
      [productName]="product()?.name || ''"
      [currentBarcode]="product()?.barcodeNumber || null"
      (closed)="isReplacementModalOpen.set(false)"
      (barcodeReplaced)="onBarcodeReplaced($event)"
    />

    <!-- Manual Barcode Registration Modal -->
    <app-manual-barcode-modal
      [isOpen]="isManualBarcodeModalOpen()"
      [productId]="product()?.id || null"
      [productName]="product()?.name || ''"
      [currentBarcode]="product()?.barcodeNumber || null"
      (closed)="isManualBarcodeModalOpen.set(false)"
      (barcodeRegistered)="onBarcodeRegistered($event)"
    />
  `
})
export class ProductDetailsComponent implements OnInit {
  formatBarcodeImageSrc(raw: string | null | undefined): string {
    return formatBarcodeImageSrc(raw);
  }

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly productsService = inject(ProductsService);
  private readonly toast = inject(ToastService);
  readonly industryContext = inject(IndustryContextService, { optional: true });

  readonly product = signal<ProductDto | null>(null);
  readonly barcodeLabel = signal<BarcodeLabelDto | null>(null);
  readonly stock = signal<ProductStockDto | null>(null);

  readonly attributeBadges = computed(() =>
    formatProductAttributeBadges(this.product()?.attributesJson, this.industryContext?.industryCode())
  );
  readonly isStockExempt = computed(() =>
    isStockExemptProduct(this.product()?.attributesJson, this.product()?.productKind)
  );

  readonly isLoading = signal<boolean>(false);
  readonly isGeneratingBarcode = signal<boolean>(false);

  readonly isPrintModalOpen = signal<boolean>(false);
  readonly isReplacementModalOpen = signal<boolean>(false);
  readonly isManualBarcodeModalOpen = signal<boolean>(false);

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (id) {
      this.loadProductDetails(id);
    }
  }

  loadProductDetails(id: number): void {
    this.isLoading.set(true);

    this.productsService.getProductById(id).subscribe({
      next: (prod) => {
        this.product.set(prod);
        this.isLoading.set(false);

        // Fetch label data if barcode exists
        if (prod.barcodeNumber) {
          this.loadBarcodeLabel(id);
        }

        // Fetch physical stock availability
        this.loadPhysicalStock(id);
      },
      error: () => {
        this.isLoading.set(false);
        this.toast.showError('تعذر العثور على المنتج المطلوب');
        this.router.navigate(['/products']);
      }
    });
  }

  loadBarcodeLabel(id: number): void {
    this.productsService.getBarcodeLabel(id).subscribe({
      next: (lbl) => this.barcodeLabel.set(lbl),
      error: () => this.barcodeLabel.set(null)
    });
  }

  loadPhysicalStock(id: number): void {
    this.productsService.getProductStock(id).subscribe({
      next: (stk) => this.stock.set(stk),
      error: () => this.stock.set(null) // 404 indicates unreceived per DEC-11
    });
  }

  generateInitialBarcode(): void {
    const prod = this.product();
    if (!prod) return;

    this.isGeneratingBarcode.set(true);
    this.productsService.generateBarcode(prod.id).subscribe({
      next: (barcode) => {
        this.isGeneratingBarcode.set(false);
        this.toast.showSuccess(`تم توليد الباركود التسلسلي بنجاح: ${barcode.barcodeNumber}`);
        this.loadProductDetails(prod.id);
      },
      error: (err) => {
        this.isGeneratingBarcode.set(false);
        const detail = err.parsedError?.detail || 'تعذر توليد الباركود، يرجى المحاولة لاحقاً';
        this.toast.showError(detail);
      }
    });
  }

  openPrintModal(): void {
    this.isPrintModalOpen.set(true);
  }

  openReplacementModal(): void {
    this.isReplacementModalOpen.set(true);
  }

  openManualBarcodeModal(): void {
    this.isManualBarcodeModalOpen.set(true);
  }

  onBarcodeReplaced(newBarcode: BarcodeDto): void {
    const prod = this.product();
    if (prod) {
      this.loadProductDetails(prod.id);
    }
  }

  onBarcodeRegistered(newBarcode: BarcodeDto): void {
    const prod = this.product();
    if (prod) {
      this.loadProductDetails(prod.id);
    }
  }
}
