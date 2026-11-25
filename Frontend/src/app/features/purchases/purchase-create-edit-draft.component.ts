import { Component, inject, OnInit, signal, computed, ViewChildren, ViewChild, QueryList, ElementRef, ChangeDetectorRef, HostListener, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DecimalPipe, DatePipe } from '@angular/common';
import { FormBuilder, FormGroup, FormArray, ReactiveFormsModule, FormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, of, from, map, switchMap, catchError } from 'rxjs';
import { PurchasesService } from '../../core/services/purchases.service';
import { PurchaseDraftService } from '../../core/services/purchase-draft.service';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ProductsService } from '../../core/services/products.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { IndustryContextService } from '../../core/services/industry-context.service';
import { IndustrySpecializationService, ProductVariantDto } from '../../core/services/industry-specialization.service';
import { CanComponentDeactivate } from '../../core/guards/purchase-draft-deactivate.guard';
import { LookupDto } from '../../core/models/lookup.model';
import { ProductDto } from '../../core/models/product.models';
import {
  CreatePurchaseInvoiceRequest,
  UpdatePurchaseInvoiceRequest,
  PurchaseInvoiceDto,
  PurchaseItemInputDto,
  PurchaseDraftSnapshot,
  PurchaseDraftLineItem
} from '../../core/models/purchase.models';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { LoadingSpinnerComponent } from '../../shared/components/loading-spinner/loading-spinner.component';
import { ProductSearchComponent, ProductSelectEvent } from '../../shared/components/product-search/product-search.component';
import { PurchaseDraftsDrawerComponent } from './purchase-drafts-drawer.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
export type PurchaseWorkflowState =
  | 'READY_FOR_BARCODE'
  | 'PRODUCT_ADDED'
  | 'WAITING_FOR_QUANTITY'
  | 'QUANTITY_VALIDATION_ERROR'
  | 'READY_FOR_NEXT_PRODUCT';

interface LineItemView {
  productId: number;
  productName: string;
  barcodeNumber: string | null;
  quantity: number | null;
  actualPurchasePricePerUnit: number;
  lineTotal: number;
  productVariantId?: number | null;
  variantLabel?: string | null;
  batchNumber?: string | null;
  expiryDate?: string | null;
  serialNumbersText?: string | null;
  requiresExpiry?: boolean;
  requiresSerial?: boolean;
  availableVariants?: ProductVariantDto[];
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
    DatePipe,
    ReactiveFormsModule,
    FormsModule,
    RouterLink,
    ButtonComponent,
    LoadingSpinnerComponent,
    ProductSearchComponent,
    PurchaseDraftsDrawerComponent, StoreCurrencyPipe],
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

        <div class="flex items-center gap-2.5">
          <button
            type="button"
            (click)="showDraftsDrawer.set(true)"
            class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#30213D] border border-[#453157] hover:border-[#F2BE45]/60 text-[#F2BE45] text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer shadow-sm whitespace-nowrap"
            title="عرض واسترجاع مسودات فواتير المشتريات المعلقة"
          >
            <svg class="w-4 h-4 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 19a2 2 0 01-2-2V7a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1M5 19h14a2 2 0 002-2v-5a2 2 0 00-2-2H9a2 2 0 00-2 2v5a2 2 0 01-2 2z"/></svg>
            <span>المسودات المعلقة</span>
            @if (serverDraftsCount() > 0) {
              <span class="px-1.5 py-0.2 rounded-full bg-[#F2BE45] text-[#1C1426] text-[10px] font-bold">
                {{ serverDraftsCount() }}
              </span>
            }
          </button>

          <app-button
            variant="secondary"
            size="md"
            routerLink="/purchases"
          >
            العودة للقائمة
          </app-button>
        </div>
      </div>

      <!-- Resume Active Draft Prompt Banner -->
      @if (hasActiveResumableDraft() && !isEditMode()) {
        <div class="p-4 rounded-2xl bg-[#30213D] border-2 border-[#F2BE45] text-xs text-[#F4EFF8] shadow-2xl flex flex-col md:flex-row md:items-center md:justify-between gap-4 animate-fade-in">
          <div class="flex items-start md:items-center gap-3">
            <div class="p-2.5 rounded-xl bg-[#F2BE45]/20 text-[#F2BE45] flex-shrink-0 flex items-center justify-center">
              <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/></svg>
            </div>
            <div>
              <div class="flex items-center gap-2">
                <span class="font-bold text-[#F2BE45] text-sm md:text-base">تم العثور على فاتورة مشتريات غير مكتملة</span>
                @if (activeResumableSnapshot()?.invoiceNumber) {
                  <span class="px-2 py-0.5 rounded bg-[#1C1426] font-mono text-[#F4EFF8] text-xs border border-[#453157]">
                    {{ activeResumableSnapshot()?.invoiceNumber }}
                  </span>
                }
              </div>
              <p class="text-xs text-[#B9AFC2] mt-1">
                تتضمن المسودة <strong class="text-[#F2BE45]">{{ activeResumableSnapshot()?.items?.length || 0 }}</strong> أصناف مسجلة مسبقاً يمكنك استكمالها أو البدء بفاتورة جديدة.
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-end flex-shrink-0">
            <button
              type="button"
              (click)="resumeActiveDraft()"
              class="min-h-[40px] px-4 py-2 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] active:bg-[#B88226] text-[#1C1426] font-bold text-xs sm:text-sm shadow-md transition-all cursor-pointer flex items-center gap-2"
            >
              <span>استكمال الفاتورة</span>
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
            </button>
            <button
              type="button"
              (click)="discardDraftAndStartNew()"
              class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1C1426] border border-[#453157] hover:bg-[#251A30] text-[#B9AFC2] hover:text-[#F4EFF8] text-xs font-semibold transition-colors cursor-pointer"
            >
              بدء فاتورة جديدة
            </button>
            <button
              type="button"
              (click)="showDraftsDrawer.set(true)"
              class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#30213D] border border-[#453157] hover:border-[#F2BE45]/60 text-[#F2BE45] text-xs font-semibold transition-colors cursor-pointer"
            >
              كافة المسودات
            </button>
          </div>
        </div>
      } @else if (hasServerDraftsAvailable() && !isEditMode() && lineItems().length === 0) {
        <div class="p-3.5 rounded-xl bg-[#1E1B4B]/60 border border-[#4338CA]/60 text-xs text-[#C7D2FE] flex items-center justify-between gap-3 shadow-md animate-fade-in">
          <div class="flex items-center gap-2.5">
            <svg class="w-4 h-4 text-[#F2BE45] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 19a2 2 0 01-2-2V7a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1M5 19h14a2 2 0 002-2v-5a2 2 0 00-2-2H9a2 2 0 00-2 2v5a2 2 0 01-2 2z"/></svg>
            <span>
              توجد <strong class="text-[#F2BE45] font-bold">{{ serverDraftsCount() }}</strong> مسودات فواتير مشتريات معلقة يمكنك استكمالها.
            </span>
          </div>
          <button
            type="button"
            (click)="showDraftsDrawer.set(true)"
            class="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#4338CA] hover:bg-[#3730A3] text-white text-xs font-bold transition-colors cursor-pointer shadow-sm"
          >
            استعراض المسودات
          </button>
        </div>
      }

      <!-- Invariant Info Banners -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <!-- Uniqueness Info -->
        <div class="p-3.5 rounded-xl bg-[#1E1B4B]/70 border border-[#4338CA] text-xs text-[#C7D2FE] flex items-start gap-2.5 shadow-md">
          <div>
            <span class="font-bold text-[#A5B4FC]">رقم الفاتورة فريد عبر كافة الموردين:</span>
            <p class="text-[11px] text-[#E0E7FF] mt-0.5">
              يجب أن يكون رقم فاتورة المشتريات فريداً في النظام ولا يمكن تكراره.
            </p>
          </div>
        </div>

        <!-- Stock Initialization Info -->
        <div class="p-3.5 rounded-xl bg-emerald-50 dark:bg-[#14532D]/40 border border-emerald-300 dark:border-[#22C55E]/60 text-xs text-emerald-950 dark:text-[#BBF7D0] flex items-start gap-2.5 shadow-md">
          <div>
            <span class="font-bold text-emerald-800 dark:text-[#86EFAC]">تهيئة المخزون الفعلي بالاستلام:</span>
            <p class="text-[11px] text-emerald-900 dark:text-[#DCFCE7] mt-0.5">
              حفظ المسودة لا يغير المخزون؛ تأكيد الاستلام الفعلي ينشئ رصيد المخزون الأولي للأصناف الجديدة.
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
            <svg class="w-5 h-5 text-[#F87171] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
            <div>
              <p class="font-bold text-[#FECACA]">تعذر حفظ الفاتورة (تعارض أرقام الفواتير - DEC-05):</p>
              <p class="mt-0.5">{{ conflictError() }}</p>
            </div>
          </div>
        }

        <!-- Invoice Header Metadata Form Card -->
        <div class="rounded-2xl bg-[#1C1426] border border-[#453157] p-6 shadow-xl space-y-4">
          <div class="flex items-center justify-between border-b border-[#453157] pb-3">
            <h2 class="text-sm font-bold text-[#F4EFF8] flex items-center gap-2">
              <span>بيانات الفاتورة والمورد</span>
            </h2>

            <!-- Auto-Save Status Indicator -->
            <div class="flex items-center gap-2 text-xs">
              @switch (autoSaveStatus()) {
                @case ('SAVING') {
                  <span class="flex items-center gap-1.5 text-[#F2BE45] font-medium animate-pulse">
                    <span class="inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin"></span>
                    <span>جاري الحفظ على السيرفر...</span>
                  </span>
                }
                @case ('SAVED') {
                  <span class="flex items-center gap-1 text-emerald-800 dark:text-[#86EFAC] font-medium">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                    <span>تم الحفظ على السيرفر {{ lastSavedAt() | date:'HH:mm:ss' }}</span>
                  </span>
                }
                @case ('UNSAVED') {
                  <span class="flex items-center gap-1.5 text-[#FCD34D] font-medium">
                    <span class="inline-block w-2 h-2 rounded-full bg-[#FCD34D] animate-ping"></span>
                    <span>تغييرات غير محفوظة (قيد الحفظ...)</span>
                  </span>
                }
                @case ('LOCAL_ONLY') {
                  <span class="flex items-center gap-1 text-[#A5B4FC]">
                    <svg class="w-3.5 h-3.5 text-[#A5B4FC]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4"/></svg>
                    <span>
                      {{ purchaseForm.get('supplierId')?.value ? 'محفوظة محلياً (جاهزة للحفظ على السيرفر)' : 'محفوظة محلياً (اختر المورد للحفظ على السيرفر)' }}
                    </span>
                  </span>
                }
                @case ('SAVE_FAILED') {
                  <span class="flex items-center gap-1.5 text-[#F87171] font-medium">
                    <svg class="w-3.5 h-3.5 text-[#F87171] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
                    <span class="truncate max-w-xs">{{ saveError() || 'فشل الحفظ على السيرفر' }}</span>
                    <button type="button" (click)="retryAutoSave()" class="underline text-white font-bold ml-1 cursor-pointer">إعادة المحاولة</button>
                  </span>
                }
                @case ('ERROR') {
                  <span class="flex items-center gap-1.5 text-[#F87171] font-medium">
                    <svg class="w-3.5 h-3.5 text-[#F87171] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
                    <span class="truncate max-w-xs">{{ saveError() || 'فشل الحفظ على السيرفر' }}</span>
                    <button type="button" (click)="retryAutoSave()" class="underline text-white font-bold ml-1 cursor-pointer">إعادة المحاولة</button>
                  </span>
                }
              }
            </div>
          </div>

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
        <div class="rounded-2xl bg-[#1C1426] border border-[#453157] p-3.5 sm:p-6 shadow-xl space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#453157] pb-3">
            <h2 class="text-sm font-bold text-[#F4EFF8] flex items-center gap-2">
              
              <span>أصناف وبنود البضاعة الموردة</span>
            </h2>
            <span class="text-xs text-[#B9AFC2]">
              تم تسجيل: <strong class="text-[#F2BE45]">{{ lineItems().length }}</strong> أصناف
            </span>
          </div>

          <!-- Workflow State Guidance Banner (Desktop & Mobile) -->
          @if (pendingQuantityProductId(); as pendingId) {
            <!-- Desktop Guidance Banner -->
            <div class="hidden md:flex p-3 rounded-xl bg-[#F2BE45]/15 border border-[#F2BE45]/60 text-xs text-[#F2BE45] items-center justify-between gap-3 shadow-md animate-fade-in">
              <div class="flex items-center gap-2">
                <span class="text-base font-bold animate-pulse">⌨️</span>
                <span>
                  يرجى كتابة كمية الصنف المضاف 
                  <strong class="text-white font-bold">[{{ getPendingProductName() }}]</strong>
                  ثم الضغط على <kbd class="px-1.5 py-0.5 rounded bg-[#30213D] border border-[#F2BE45]/40 text-[#F2BE45] font-mono font-bold">Enter</kbd> لتأكيد الكمية ومسح الصنف التالي.
                </span>
              </div>
              <button
                type="button"
                (click)="focusQuantityInput(pendingId)"
                class="text-[11px] px-2.5 py-1 rounded-lg bg-[#F2BE45] text-[#1C1426] font-bold hover:bg-[#D99B32] transition-colors cursor-pointer"
              >
                الانتقال لحقل الكمية
              </button>
            </div>

            <!-- Mobile Guidance Banner -->
            <div class="flex md:hidden p-3 rounded-xl bg-amber-50 dark:bg-[#F2BE45]/15 border border-amber-300 dark:border-[#F2BE45]/60 text-xs text-amber-900 dark:text-[#F2BE45] flex-col gap-2 shadow-md animate-fade-in">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <svg class="w-4 h-4 text-amber-700 dark:text-[#F2BE45] flex-shrink-0 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>
                  <span>
                    أدخل كمية الصنف 
                    <strong class="text-[#111315] dark:text-white font-bold">[{{ getPendingProductName() }}]</strong>
                  </span>
                </div>
                <button
                  type="button"
                  (click)="focusQuantityInput(pendingId)"
                  class="text-[11px] px-2.5 py-1 rounded-lg bg-[#F2BE45] text-[#1C1426] font-bold hover:bg-[#D99B32] transition-colors cursor-pointer"
                >
                  حقل الكمية
                </button>
              </div>
              <p class="text-[11px] text-amber-900 dark:text-[#F4EFF8]/90">
                ثم اضغط على زر <span class="font-bold text-amber-950 dark:text-[#F2BE45]">"تأكيد الكمية والمنتج التالي"</span> في بطاقة الصنف بالأسفل.
              </p>
            </div>
          }

          <!-- Mobile Next Product Ready Action Bar -->
          @if (workflowState() === 'READY_FOR_NEXT_PRODUCT' && !pendingQuantityProductId() && lineItems().length > 0) {
            <div class="block md:hidden p-3 rounded-xl bg-[#30213D] border border-[#F2BE45]/60 text-xs shadow-lg animate-fade-in space-y-2.5">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2 text-emerald-800 dark:text-[#86EFAC] font-bold text-xs">
                  <span class="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse"></span>
                  <span>تم تأكيد الكمية — جاهز للمنتج التالي</span>
                </div>
                <span class="text-[10px] text-[#B9AFC2]">الخطوة التالية</span>
              </div>

              <div class="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  (click)="startNextScan(false)"
                  class="mobile-next-scan-btn min-h-[40px] px-3 py-2 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] active:bg-[#B88226] text-[#1C1426] font-bold text-xs flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer"
                >
                  <svg class="w-4 h-4 text-[#1C1426]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
                  <span>مسح منتج جديد</span>
                </button>

                <button
                  type="button"
                  (click)="startNextScan(true)"
                  class="mobile-camera-scan-btn min-h-[40px] px-3 py-2 rounded-xl bg-[#1C1426] hover:bg-[#251A30] active:bg-[#150F1D] border border-[#F2BE45]/60 text-[#F2BE45] font-bold text-xs flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer"
                  title="مسح الباركود باستخدام كاميرا الهاتف"
                >
                  <svg class="w-4 h-4 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                  <span>مسح بالكاميرا</span>
                </button>
              </div>
            </div>
          }

          <!-- Fast Unified Barcode / Catalog Search Intake Input -->
          <div class="p-3.5 rounded-xl bg-[#30213D]/60 border border-[#453157]">
            <app-product-search
              placeholder="امسح باركود الصنف أو اكتب اسمه لإدراجه فورياً في فاتورة التوريد..."
              [priceType]="'purchase'"
              [autoClearOnSelect]="true"
              [refocusOnBarcodeScan]="false"
              [disabled]="isBarcodeDisabled()"
              (productSelectEvent)="onProductSelect($event)"
            />
          </div>

          <!-- Line Items Display (Empty State / Desktop Table / Mobile Cards) -->
          @if (lineItems().length === 0) {
            <div class="p-8 text-center border-2 border-dashed border-[#453157] rounded-xl text-xs text-[#B9AFC2]">
              <p class="text-base mb-1">لا توجد أصناف في الفاتورة بعد</p>
              <p>امسح باركود أول صنف أو ابحث في الدليل لإدراج البنود وحساب التكلفة</p>
            </div>
          } @else {
            <!-- Desktop Table (md and above) -->
            <div class="hidden md:block overflow-x-auto rounded-xl border border-[#453157]">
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
                        @if (industryContext.industryCode() === 'RETAIL_FASHION' && (item.availableVariants?.length || 0) > 0) {
                          <div class="mt-1.5">
                            <select
                              [ngModel]="item.productVariantId"
                              (ngModelChange)="onVariantSelected(idx, $event)"
                              [ngModelOptions]="{ standalone: true }"
                              class="rounded bg-[#30213D] border border-[#453157] text-[#E9FF78] px-2 py-1 text-[11px] font-semibold"
                            >
                              <option [ngValue]="null">اختر المقاس / اللون...</option>
                              @for (v of item.availableVariants; track v.id) {
                                <option [ngValue]="v.id">{{ v.size }} / {{ v.color }} ({{ v.variantSku }})</option>
                              }
                            </select>
                          </div>
                        }
                        @if (industryContext.industryCode() === 'HEALTHCARE_PHARMACY' || industryContext.industryCode() === 'RETAIL_FOOD' || item.requiresExpiry) {
                          <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <input
                              type="text"
                              [(ngModel)]="item.batchNumber"
                              [ngModelOptions]="{ standalone: true }"
                              (ngModelChange)="triggerAutoSave()"
                              placeholder="رقم التشغيلة Batch"
                              class="w-28 rounded bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-2 py-1 text-[11px] font-mono"
                            />
                            <input
                              type="date"
                              [(ngModel)]="item.expiryDate"
                              [ngModelOptions]="{ standalone: true }"
                              (ngModelChange)="triggerAutoSave()"
                              title="تاريخ انتهاء الصلاحية"
                              class="rounded bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-2 py-1 text-[11px] font-mono"
                            />
                          </div>
                        }
                        @if (item.requiresSerial || industryContext.industryCode() === 'ELECTRONICS') {
                          <div class="mt-1.5">
                            <textarea
                              [(ngModel)]="item.serialNumbersText"
                              [ngModelOptions]="{ standalone: true }"
                              (ngModelChange)="triggerAutoSave()"
                              rows="2"
                              placeholder="أدخل السيريالات (كل سيريال في سطر أو مفصولة بفاصلة)..."
                              class="w-full min-w-[200px] rounded bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-2 py-1 text-[10px] font-mono"
                            ></textarea>
                            @if (item.requiresSerial) {
                              <span class="text-[10px] font-mono" [class.text-emerald-400]="countParsedSerials(item.serialNumbersText) === (item.quantity || 0)" [class.text-amber-400]="countParsedSerials(item.serialNumbersText) !== (item.quantity || 0)">
                                ممسوح: {{ countParsedSerials(item.serialNumbersText) }} / {{ item.quantity || 0 }} سيريال
                              </span>
                            }
                          </div>
                        }
                      </td>
                      <td class="px-3 py-2.5">
                        <input
                          #qtyInput
                          [attr.data-product-id]="item.productId"
                          type="number"
                          min="1"
                          step="any"
                          [value]="item.quantity !== null && item.quantity !== undefined ? item.quantity : ''"
                          (input)="updateQuantity(item.productId, $event)"
                          (keydown)="onQuantityKeydown(item.productId, $event)"
                          placeholder="أدخل الكمية"
                          class="w-24 rounded-md bg-[#30213D] border text-[#F4EFF8] px-2 py-1 text-center font-bold focus:outline-none focus:ring-1"
                          [ngClass]="isQuantityInvalid(item.quantity) ? 'border-[#EF4444] focus:ring-[#EF4444]' : 'border-[#453157] focus:ring-[#F2BE45]'"
                        />
                        @if (isQuantityInvalid(item.quantity)) {
                          <p class="text-[10px] text-[#EF4444] font-semibold mt-1">الكمية مطلوبة (> 0)</p>
                        }
                      </td>
                      <td class="px-3 py-2.5">
                        <div class="relative flex items-center">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            [value]="item.actualPurchasePricePerUnit"
                            (change)="updateActualPrice(item.productId, $event)"
                            (input)="updateActualPrice(item.productId, $event)"
                            class="w-28 rounded-md bg-[#30213D] border border-[#453157] text-[#F4EFF8] pl-2 pr-7 py-1 text-right font-bold focus:outline-none focus:ring-1 focus:ring-[#F2BE45]"
                          />
                          <span class="absolute right-2 text-[10px] text-[#D99B32] pointer-events-none font-semibold">
                            {{ '' | storeCurrency }}
                          </span>
                        </div>
                      </td>
                      <td class="px-3 py-2.5 font-bold text-[#F2BE45] font-mono">
                        {{ item.lineTotal | number:'1.2-2' }} {{ '' | storeCurrency }}
                      </td>
                      <td class="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          (click)="removeLineItem(item.productId)"
                          class="min-w-[28px] min-h-[28px] inline-flex items-center justify-center p-1 rounded-md text-[#EF4444] hover:bg-[#7F1D1D]/40 transition-colors cursor-pointer"
                          title="حذف هذا الصنف من الفاتورة"
                        >
                          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <!-- Mobile Responsive Cards List (Screen width < md) -->
            <div class="block md:hidden space-y-3">
              @for (item of lineItems(); track item.productId; let idx = $index) {
                <div 
                  class="mobile-product-card rounded-xl border p-3.5 space-y-3 transition-colors shadow-sm"
                  [ngClass]="pendingQuantityProductId() === item.productId 
                    ? 'bg-[#30213D]/90 border-[#F2BE45] ring-1 ring-[#F2BE45]/60' 
                    : 'bg-[#22192E] border-[#453157]'"
                  [attr.data-card-product-id]="item.productId"
                >
                  <!-- Card Header: Product Name, Barcode & Remove button -->
                  <div class="flex items-start justify-between gap-2 border-b border-[#453157]/50 pb-2.5">
                    <div class="flex items-start gap-2 min-w-0">
                      <span class="text-xs font-mono text-[#B9AFC2] bg-[#30213D] px-2 py-0.5 rounded flex-shrink-0">
                        #{{ idx + 1 }}
                      </span>
                      <div class="min-w-0">
                        <h3 class="text-sm font-bold text-[#F4EFF8] truncate" [title]="item.productName">
                          {{ item.productName }}
                        </h3>
                        @if (item.barcodeNumber) {
                          <p class="text-[11px] font-mono text-[#F2BE45] mt-0.5">{{ item.barcodeNumber }}</p>
                        }
                      </div>
                    </div>
                    <button
                      type="button"
                      (click)="removeLineItem(item.productId)"
                      class="min-w-[32px] min-h-[32px] inline-flex items-center justify-center p-1.5 -mr-1 -mt-1 text-[#EF4444] hover:bg-[#7F1D1D]/30 active:bg-[#7F1D1D]/50 rounded-lg transition-colors cursor-pointer flex-shrink-0"
                      title="حذف هذا الصنف من الفاتورة"
                      aria-label="حذف الصنف"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                    </button>
                  </div>

                  <!-- Inputs Grid: Quantity & Purchase Price -->
                  <div class="grid grid-cols-2 gap-2.5 items-start">
                    <!-- Quantity Input -->
                    <div>
                      <label class="block text-[11px] font-medium text-[#B9AFC2] mb-1">
                        الكمية الموردة <span class="text-[#EF4444]">*</span>
                      </label>
                      <input
                        #qtyInput
                        [attr.data-product-id]="item.productId"
                        type="number"
                        min="1"
                        step="any"
                        inputmode="decimal"
                        [value]="item.quantity !== null && item.quantity !== undefined ? item.quantity : ''"
                        (input)="updateQuantity(item.productId, $event)"
                        (keydown)="onQuantityKeydown(item.productId, $event)"
                        placeholder="الكمية"
                        class="mobile-qty-input w-full h-11 rounded-lg bg-[#30213D] border text-[#F4EFF8] px-2 text-center text-sm font-bold focus:outline-none focus:ring-2"
                        [ngClass]="isQuantityInvalid(item.quantity) && (pendingQuantityProductId() === item.productId || item.quantity !== null) ? 'border-[#EF4444] focus:ring-[#EF4444]' : 'border-[#453157] focus:ring-[#F2BE45]'"
                      />
                      @if (isQuantityInvalid(item.quantity) && (pendingQuantityProductId() === item.productId || item.quantity !== null)) {
                        <p class="text-[10px] text-[#EF4444] font-semibold mt-1">الكمية مطلوبة (> 0)</p>
                      }
                    </div>

                    <!-- Price Input -->
                    <div>
                      <label class="block text-[11px] font-medium text-[#B9AFC2] mb-1">
                        سعر الشراء للوحدة
                      </label>
                      <div class="relative flex items-center">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          inputmode="decimal"
                          [value]="item.actualPurchasePricePerUnit"
                          (change)="updateActualPrice(item.productId, $event)"
                          (input)="updateActualPrice(item.productId, $event)"
                          class="w-full h-11 rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] pl-2 pr-7 text-right text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
                        />
                        <span class="absolute right-2 text-xs text-[#D99B32] pointer-events-none font-semibold">
                          {{ '' | storeCurrency }}
                        </span>
                      </div>
                    </div>
                  </div>

                  @if (industryContext.industryCode() === 'HEALTHCARE_PHARMACY' || industryContext.industryCode() === 'RETAIL_FOOD' || item.requiresExpiry) {
                    <div class="grid grid-cols-2 gap-2.5 pt-1">
                      <div>
                        <label class="block text-[11px] font-medium text-[#B9AFC2] mb-1">رقم التشغيلة</label>
                        <input
                          type="text"
                          [(ngModel)]="item.batchNumber"
                          [ngModelOptions]="{ standalone: true }"
                          (ngModelChange)="triggerAutoSave()"
                          placeholder="Batch"
                          class="w-full h-10 rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-2.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label class="block text-[11px] font-medium text-[#B9AFC2] mb-1">تاريخ الصلاحية</label>
                        <input
                          type="date"
                          [(ngModel)]="item.expiryDate"
                          [ngModelOptions]="{ standalone: true }"
                          (ngModelChange)="triggerAutoSave()"
                          class="w-full h-10 rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-2 text-xs font-mono"
                        />
                      </div>
                    </div>
                  }

                  <!-- Total Item Amount & Line Summary -->
                  <div class="flex items-center justify-between pt-2 border-t border-[#453157]/40 text-xs">
                    <span class="text-[#B9AFC2]">إجمالي البند:</span>
                    <span class="font-bold text-[#F2BE45] font-mono text-sm">
                      {{ item.lineTotal | number:'1.2-2' }} {{ '' | storeCurrency }}
                    </span>
                  </div>

                  <!-- Mobile Quantity Confirmation Button for Pending Product -->
                  @if (pendingQuantityProductId() === item.productId) {
                    <div class="pt-1">
                      <button
                        type="button"
                        (click)="confirmCurrentProductQuantity()"
                        class="mobile-confirm-qty-btn w-full min-h-[40px] px-4 py-2 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] active:bg-[#B88226] text-[#1C1426] font-bold text-xs flex items-center justify-center gap-2 shadow-lg transition-colors cursor-pointer"
                      >
                        <svg class="w-4 h-4 text-[#1C1426]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg>
                        <span>تأكيد الكمية والمنتج التالي</span>
                      </button>
                    </div>
                  }
                </div>
              }
            </div>
          }
        </div>

        <!-- Financial Summary Bar & Action Controls -->
        <div class="rounded-2xl bg-[#1C1426] border border-[#453157] p-4 sm:p-5 shadow-xl flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div class="flex items-center justify-between sm:justify-start gap-4 sm:gap-6">
            <div>
              <p class="text-xs text-[#B9AFC2]">إجمالي قيمة الفاتورة</p>
              <p class="text-xl md:text-2xl font-bold text-[#F2BE45] font-mono">
                {{ calculatedTotalAmount() | number:'1.2-2' }} {{ '' | storeCurrency }}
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
              [disabled]="isSaveDraftDisabled()"
              class="w-full sm:w-auto h-10 px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#EA580C] hover:bg-[#C2410C] active:bg-[#9A3412] disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
              title="حفظ كافة البيانات والأصناف كمسودة واستكمال التعديل لاحقاً"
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
              [disabled]="isConfirmReceivingDisabled()"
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

      <!-- Active Purchase Drafts Drawer -->
      <app-purchase-drafts-drawer
        [isOpen]="showDraftsDrawer()"
        (closed)="showDraftsDrawer.set(false)"
        (selectDraft)="onSelectDraftFromDrawer($event)"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PurchaseCreateEditDraftComponent implements OnInit, CanComponentDeactivate {
  private readonly purchasesService = inject(PurchasesService);
  private readonly purchaseDraftService = inject(PurchaseDraftService);
  private readonly suppliersService = inject(SuppliersService);
  private readonly productsService = inject(ProductsService);
  private readonly toastService = inject(ToastService);
  private readonly confirmationService = inject(ConfirmationService);
  readonly industryContext = inject(IndustryContextService);
  private readonly industrySpec = inject(IndustrySpecializationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  readonly isEditMode = signal<boolean>(false);
  readonly editingInvoiceId = signal<number | null>(null);
  readonly editingInvoiceStatus = signal<string | null>(null);
  readonly isLoadingDetails = signal<boolean>(false);
  private isPatchingOrLoading = false;
  private hasConfirmedReceiving = false;
  readonly isSubmitting = signal<boolean>(false);
  readonly confirmingAfterSave = signal<boolean>(false);
  readonly conflictError = signal<string | null>(null);

  readonly showDraftsDrawer = signal<boolean>(false);
  readonly hasActiveResumableDraft = signal<boolean>(false);
  readonly hasServerDraftsAvailable = signal<boolean>(false);
  readonly serverDraftsCount = signal<number>(0);
  readonly activeResumableSnapshot = signal<PurchaseDraftSnapshot | null>(null);

  readonly autoSaveStatus = this.purchaseDraftService.autoSaveStatus;
  readonly isAutoSaving = this.purchaseDraftService.isAutoSaving;
  readonly lastSavedAt = this.purchaseDraftService.lastSavedAt;
  readonly saveError = this.purchaseDraftService.saveError;

  readonly suppliersLookup = signal<LookupDto[]>([]);
  readonly lineItems = signal<LineItemView[]>([]);
  readonly scannerInput = signal<string>('');
  readonly searchResults = signal<ProductDto[]>([]);

  readonly isMobile = signal<boolean>(false);
  readonly workflowState = signal<PurchaseWorkflowState>('READY_FOR_BARCODE');
  readonly pendingQuantityProductId = signal<number | null>(null);

  readonly isBarcodeDisabled = computed(() => {
    return this.pendingQuantityProductId() !== null || this.isSubmitting();
  });

  @ViewChildren('qtyInput') qtyInputs!: QueryList<ElementRef<HTMLInputElement>>;
  @ViewChild(ProductSearchComponent) productSearchComponent?: ProductSearchComponent;
  private readonly cdr = inject(ChangeDetectorRef);

  readonly purchaseForm: FormGroup = this.fb.group({
    invoiceNumber: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    supplierId: [null, [Validators.required]],
    invoiceDate: [new Date().toISOString().substring(0, 10), [Validators.required]]
  });

  readonly calculatedTotalAmount = computed(() => {
    return this.lineItems().reduce((acc, curr) => acc + (curr.lineTotal || 0), 0);
  });

  readonly totalQuantities = computed(() => {
    return this.lineItems().reduce((acc, curr) => acc + (curr.quantity && curr.quantity > 0 ? curr.quantity : 0), 0);
  });

  ngOnInit(): void {
    this.checkViewport();
    this.loadSuppliers();

    // Hook auto-save router sync callback
    this.purchaseDraftService.setOnDraftCreated((created) => {
      this.isEditMode.set(true);
      this.editingInvoiceId.set(created.id);
      this.router.navigate(['/purchases', created.id, 'edit'], { replaceUrl: true });
    });

    // Listen to form value changes for auto-save
    this.purchaseForm.valueChanges.subscribe(() => {
      this.triggerAutoSave();
    });

    const isNewRequested = this.route.snapshot.queryParamMap.get('new') === 'true';
    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      const id = parseInt(idParam, 10);
      if (!isNaN(id)) {
        this.isEditMode.set(true);
        this.editingInvoiceId.set(id);
        this.purchaseDraftService.setActiveDraft(id);
        this.loadInvoiceForEdit(id);
      }
    } else if (isNewRequested) {
      // Button 1: Start a completely fresh purchase invoice draft
      // Do not overwrite or delete existing drafts, start with a blank form
      this.isEditMode.set(false);
      this.editingInvoiceId.set(null);
      this.hasActiveResumableDraft.set(false);
      this.activeResumableSnapshot.set(null);
      this.lineItems.set([]);
      this.purchaseDraftService.setActiveDraft(null, null);
      this.purchaseForm.reset({
        invoiceNumber: '',
        supplierId: null,
        invoiceDate: new Date().toISOString().substring(0, 10)
      }, { emitEvent: false });
    } else {
      // Check for active local draft snapshot
      if (this.purchaseDraftService.hasResumableDraft()) {
        const snap = this.purchaseDraftService.getWorkingSnapshot();
        this.activeResumableSnapshot.set(snap);
        this.hasActiveResumableDraft.set(true);
      } else {
        // Query backend for open drafts
        this.purchaseDraftService.getOpenDrafts().subscribe({
          next: (drafts) => {
            if (drafts.length > 0) {
              this.serverDraftsCount.set(drafts.length);
              this.hasServerDraftsAvailable.set(true);
            }
          }
        });
      }
    }
  }

  @HostListener('window:resize')
  onResize(): void {
    this.checkViewport();
  }

  checkViewport(): void {
    if (typeof window !== 'undefined') {
      this.isMobile.set(window.innerWidth < 768);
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
    this.isPatchingOrLoading = true;
    this.purchasesService.getPurchaseById(id).subscribe({
      next: (invoice) => {
        if (invoice.status === 'Cancelled') {
          this.isLoadingDetails.set(false);
          this.isPatchingOrLoading = false;
          this.toastService.showError('لا يمكن تعديل الفواتير الملغاة');
          this.router.navigate(['/purchases', id]);
          return;
        }

        this.editingInvoiceStatus.set(invoice.status);
        const localSnap = this.purchaseDraftService.getDraftSnapshotById(id);
        const serverLines: LineItemView[] = (invoice.items || []).map((it) => ({
          productId: it.productId,
          productName: it.productName,
          barcodeNumber: it.barcodeNumber || null,
          quantity: it.quantity,
          actualPurchasePricePerUnit: it.actualPurchasePricePerUnit,
          lineTotal: it.lineTotal,
          productVariantId: it.productVariantId ?? null,
          variantLabel: it.variantLabel ?? null,
          batchNumber: it.batchNumber ?? '',
          expiryDate: it.expiryDate ? it.expiryDate.substring(0, 10) : '',
          serialNumbersText: it.serialNumbers && it.serialNumbers.length > 0 ? it.serialNumbers.join('\n') : ''
        }));

        let linesToUse = serverLines;
        if (invoice.status === 'Draft' && localSnap && localSnap.draftId === id && localSnap.items && localSnap.items.length >= serverLines.length && localSnap.items.length > 0) {
          linesToUse = localSnap.items.map((it) => ({
            productId: it.productId,
            productName: it.productName,
            barcodeNumber: it.barcodeNumber || null,
            quantity: it.quantity,
            actualPurchasePricePerUnit: it.actualPurchasePricePerUnit,
            lineTotal: it.lineTotal,
            productVariantId: it.productVariantId ?? null,
            variantLabel: it.variantLabel ?? null,
            batchNumber: it.batchNumber ?? '',
            expiryDate: it.expiryDate ? it.expiryDate.substring(0, 10) : '',
            serialNumbersText: it.serialNumbersText ?? ''
          }));
        }

        // Set line items first so they are immediately available
        this.lineItems.set(linesToUse);

        // Patch form values without emitting valueChanges to avoid premature auto-save overwrite
        this.purchaseForm.patchValue({
          invoiceNumber: invoice.invoiceNumber,
          supplierId: invoice.supplierId,
          invoiceDate: invoice.invoiceDate ? invoice.invoiceDate.substring(0, 10) : new Date().toISOString().substring(0, 10)
        }, { emitEvent: false });

        // If Received, disable invoiceNumber to preserve identity
        if (invoice.status === 'Received') {
          this.purchaseForm.get('invoiceNumber')?.disable();
        } else {
          this.purchaseForm.get('invoiceNumber')?.enable();
        }

        this.pendingQuantityProductId.set(null);
        this.workflowState.set('READY_FOR_BARCODE');
        this.isPatchingOrLoading = false;
        this.isLoadingDetails.set(false);

        // Sync with draft service
        if (invoice.status === 'Draft') {
          this.purchaseDraftService.setActiveDraft(invoice.id, invoice.invoiceNumber);
          this.purchaseDraftService.saveWorkingSnapshotLocally({
            draftId: invoice.id,
            invoiceNumber: invoice.invoiceNumber,
            supplierId: invoice.supplierId,
            invoiceDate: invoice.invoiceDate ? invoice.invoiceDate.substring(0, 10) : new Date().toISOString().substring(0, 10),
            items: linesToUse.map((it) => ({ ...it })),
            savedAtUtc: new Date().toISOString(),
            version: 1
          });
        }
      },
      error: (err) => {
        this.isPatchingOrLoading = false;
        this.isLoadingDetails.set(false);
        const msg = err.parsedError?.detail || 'فشل في استرجاع تفاصيل الفاتورة';
        this.toastService.showError(msg);
        this.router.navigate(['/purchases']);
      }
    });
  }

  resumeActiveDraft(): void {
    const snap = this.purchaseDraftService.getWorkingSnapshot();
    if (!snap) return;

    if (snap.draftId) {
      this.isEditMode.set(true);
      this.editingInvoiceId.set(snap.draftId);
      this.router.navigate(['/purchases', snap.draftId, 'edit'], { replaceUrl: true });
    }

    this.isPatchingOrLoading = true;
    const lines: LineItemView[] = (snap.items || []).map((it) => ({
      productId: it.productId,
      productName: it.productName,
      barcodeNumber: it.barcodeNumber,
      quantity: it.quantity,
      actualPurchasePricePerUnit: it.actualPurchasePricePerUnit,
      lineTotal: it.lineTotal
    }));
    this.lineItems.set(lines);

    this.purchaseForm.patchValue({
      invoiceNumber: snap.invoiceNumber || '',
      supplierId: snap.supplierId ?? null,
      invoiceDate: snap.invoiceDate || new Date().toISOString().substring(0, 10)
    }, { emitEvent: false });

    this.isPatchingOrLoading = false;
    this.hasActiveResumableDraft.set(false);
    this.toastService.showSuccess('تم استكمال مسودة الفاتورة بنجاح');
  }

  discardDraftAndStartNew(): void {
    this.purchaseDraftService.clearWorkingDraft();
    this.hasActiveResumableDraft.set(false);
    this.hasServerDraftsAvailable.set(false);
    this.activeResumableSnapshot.set(null);
    this.lineItems.set([]);
    this.purchaseForm.reset({
      invoiceNumber: '',
      supplierId: null,
      invoiceDate: new Date().toISOString().substring(0, 10)
    });
    this.isEditMode.set(false);
    this.editingInvoiceId.set(null);
    this.toastService.showInfo('تم بدء فاتورة مشتريات جديدة فارغة');
  }

  onSelectDraftFromDrawer(id: number): void {
    this.showDraftsDrawer.set(false);
    this.router.navigate(['/purchases', id, 'edit']);
  }

  /**
   * CanDeactivate implementation (Requirement 3: Save Before Navigation)
   * Flushes pending saves to the backend, awaits confirmation, and prevents navigation
   * on failure unless the user explicitly acknowledges the risk.
   */
  canDeactivate(): Observable<boolean> | Promise<boolean> | boolean {
    if (this.hasConfirmedReceiving || this.editingInvoiceStatus() === 'Received') {
      return true;
    }

    if (this.isSubmitting()) {
      return false;
    }

    const hasItems = this.lineItems().length > 0;
    const formRaw = this.purchaseForm.getRawValue();
    const hasSupplier = !!formRaw.supplierId;
    const hasInvoiceNumber = !!(formRaw.invoiceNumber && formRaw.invoiceNumber.trim().length > 0);
    const hasAnyData = hasItems || hasSupplier || hasInvoiceNumber;

    // Empty draft: free to navigate
    if (!hasAnyData) {
      return true;
    }

    const isSaved = this.autoSaveStatus() === 'SAVED';
    const hasUnsaved = this.purchaseDraftService.hasUnsavedChanges();
    const isAutoSaving = this.isAutoSaving();

    if (isSaved && !hasUnsaved && !isAutoSaving) {
      return true;
    }

    // Flush pending changes to backend if requirements are met
    const hasValidItems = hasItems && this.lineItems().every((it) => it.quantity !== null && it.quantity > 0);

    if (hasSupplier && hasValidItems) {
      const invoiceNumber = formRaw.invoiceNumber ? formRaw.invoiceNumber.trim() : '';
      const lines = this.buildDraftLineItems();

      return this.purchaseDraftService.flushPendingSave(
        this.editingInvoiceId(),
        invoiceNumber,
        formRaw.supplierId,
        formRaw.invoiceDate,
        lines
      ).pipe(
        switchMap((res) => {
          if (res) {
            const invoiceNum = (res as any)?.invoiceNumber || '';
            this.toastService.showSuccess(`تم حفظ مسودة الفاتورة ${invoiceNum} بنجاح قبل الانتقال`);
            return of(true);
          }
          return from(this.confirmationService.confirm({
            title: 'تأكيد مغادرة الصفحة',
            message: 'تعذر تأكيد حفظ الفاتورة على السيرفر. التغييرات محفوظة محلياً على هذا الجهاز. هل ترغب في المغادرة؟',
            confirmText: 'مغادرة',
            cancelText: 'البقاء',
            variant: 'warning'
          }));
        }),
        catchError(() => {
          return from(this.confirmationService.confirm({
            title: 'تأكيد مغادرة الصفحة',
            message: 'حدث خطأ أثناء حفظ الفاتورة على السيرفر. التغييرات محفوظة محلياً. هل ترغب في المغادرة؟',
            confirmText: 'مغادرة',
            cancelText: 'البقاء',
            variant: 'warning'
          }));
        })
      );
    }

    // Incomplete draft data for server save
    return this.confirmationService.confirm({
      title: 'بيانات غير مكتملة',
      message: 'توجد بيانات أو أصناف غير مكتملة لم يتم حفظها على السيرفر (مثل اختيار المورد أو تحديد الكميات). التغييرات محفوظة محلياً كمسودة. هل ترغب في المغادرة؟',
      confirmText: 'مغادرة',
      cancelText: 'البقاء',
      variant: 'warning'
    });
  }

  retryAutoSave(): void {
    this.triggerAutoSave();
  }

  private buildDraftLineItems(): PurchaseDraftLineItem[] {
    return this.lineItems().map((it) => ({
      productId: it.productId,
      productName: it.productName,
      barcodeNumber: it.barcodeNumber,
      quantity: it.quantity,
      actualPurchasePricePerUnit: it.actualPurchasePricePerUnit,
      lineTotal: it.lineTotal,
      productVariantId: it.productVariantId ?? null,
      variantLabel: it.variantLabel ?? null,
      batchNumber: it.batchNumber?.trim() || null,
      expiryDate: it.expiryDate?.trim() || null,
      serialNumbersText: it.serialNumbersText ?? null
    }));
  }

  triggerAutoSave(): void {
    if (this.isLoadingDetails() || this.isPatchingOrLoading || this.hasConfirmedReceiving || this.editingInvoiceStatus() === 'Received') return;
    const formRaw = this.purchaseForm.getRawValue();
    this.purchaseDraftService.notifyChange(
      this.editingInvoiceId(),
      formRaw.invoiceNumber,
      formRaw.supplierId,
      formRaw.invoiceDate,
      this.buildDraftLineItems()
    );
  }

  onScannerInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.scannerInput.set(input.value);
  }

  onProductSelect(event: ProductSelectEvent): void {
    this.addProductToLines(event.product, event.source === 'barcode');
  }

  getPendingProductName(): string {
    const id = this.pendingQuantityProductId();
    if (!id) return '';
    const item = this.lineItems().find((it) => it.productId === id);
    return item ? item.productName : '';
  }

  onQuantityKeydown(productId: number, event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      this.confirmQuantity(productId);
    }
  }

  confirmCurrentProductQuantity(): void {
    const pendingId = this.pendingQuantityProductId();
    if (pendingId !== null) {
      this.confirmQuantity(pendingId);
    }
  }

  confirmQuantity(productId: number): void {
    const item = this.lineItems().find((it) => it.productId === productId);
    if (!item) return;

    if (this.isQuantityInvalid(item.quantity)) {
      this.workflowState.set('QUANTITY_VALIDATION_ERROR');
      this.toastService.showError(`يرجى إدخال كمية صحيحة أكبر من صفر للصنف "${item.productName}"`);
      this.focusQuantityInput(productId);
      return;
    }

    // Valid quantity entered and confirmed
    this.pendingQuantityProductId.set(null);
    this.workflowState.set('READY_FOR_NEXT_PRODUCT');
    this.toastService.showSuccess(`تم تأكيد كمية "${item.productName}" (${item.quantity}) بنجاح`);
    this.triggerAutoSave();

    // On desktop: return focus to barcode input for next scan
    // On mobile: avoid aggressive auto-focus to prevent unexpected keyboard flash; cashier uses touch action "مسح منتج جديد"
    if (!this.isMobile()) {
      this.focusBarcodeInput();
    }
  }

  startNextScan(openCamera: boolean = false): void {
    if (this.pendingQuantityProductId() !== null) {
      this.toastService.showError('يرجى إدخال وتأكيد كمية الصنف الحالي أولاً');
      return;
    }

    if (openCamera) {
      this.productSearchComponent?.openCameraScanner();
    } else {
      this.focusBarcodeInput();
      if (typeof document !== 'undefined') {
        const barcodeEl = document.querySelector('app-product-search');
        if (barcodeEl && typeof barcodeEl.scrollIntoView === 'function') {
          barcodeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }
  }

  focusBarcodeInput(): void {
    this.cdr.detectChanges();
    this.productSearchComponent?.focusInput();
    setTimeout(() => {
      this.productSearchComponent?.focusInput();
    }, 0);
  }

  handleScannerSearch(event?: Event): void {
    if (event) event.preventDefault();
    if (this.pendingQuantityProductId() !== null) {
      this.toastService.showError('يرجى إدخال وتأكيد كمية الصنف الحالي أولاً بالضغط على Enter قبل مسح صنف جديد');
      this.focusQuantityInput(this.pendingQuantityProductId()!);
      return;
    }

    const query = this.scannerInput().trim();
    if (!query) return;

    this.productsService.getProducts(query).subscribe({
      next: (products) => {
        if (products.length === 0) {
          this.toastService.showError(`لم يتم العثور على أي منتج يطابق "${query}"`);
          this.searchResults.set([]);
        } else if (products.length === 1) {
          this.addProductToLines(products[0], true);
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

  addProductToLines(product: ProductDto, isBarcodeScan: boolean = false): void {
    if (this.pendingQuantityProductId() !== null) {
      this.toastService.showError('يرجى إدخال وتأكيد كمية الصنف الحالي أولاً بالضغط على Enter قبل مسح صنف جديد');
      this.focusQuantityInput(this.pendingQuantityProductId()!);
      return;
    }

    const existingIndex = this.lineItems().findIndex((i) => i.productId === product.id);

    if (existingIndex >= 0) {
      // Aggregate quantity on existing line
      this.lineItems.update((items) => {
        const copy = [...items];
        const existing = copy[existingIndex];
        const currentQty = (existing.quantity !== null && existing.quantity !== undefined && !isNaN(existing.quantity))
          ? existing.quantity
          : 0;
        const updatedQty = currentQty + 1;
        copy[existingIndex] = {
          ...existing,
          quantity: updatedQty,
          lineTotal: updatedQty * existing.actualPurchasePricePerUnit
        };
        return copy;
      });
      this.toastService.showInfo(`تمت زيادة كمية "${product.name}" إلى ${this.lineItems()[existingIndex].quantity}`);
      this.workflowState.set('READY_FOR_NEXT_PRODUCT');

      if (isBarcodeScan && !this.isMobile()) {
        this.focusBarcodeInput();
      }
    } else {
      let requiresExpiry = false;
      let requiresSerial = false;
      try {
        const attrs = product.attributesJson ? JSON.parse(product.attributesJson) : {};
        requiresExpiry = !!(attrs.requiresExpiry || attrs.hasExpiry || attrs.trackExpiry);
        requiresSerial = !!attrs.requiresSerial;
      } catch {
        // Ignore malformed attributesJson
      }

      // Prepend new line (newest product first) with empty quantity
      const newLine: LineItemView = {
        productId: product.id,
        productName: product.name,
        barcodeNumber: product.barcodeNumber || null,
        quantity: null,
        actualPurchasePricePerUnit: product.defaultPurchasePrice,
        lineTotal: 0,
        productVariantId: null,
        batchNumber: '',
        expiryDate: '',
        serialNumbersText: '',
        requiresExpiry,
        requiresSerial,
        availableVariants: []
      };
      this.lineItems.update((items) => [newLine, ...items]);

      if (this.industryContext.industryCode() === 'RETAIL_FASHION') {
        this.industrySpec.getProductVariants(product.id).subscribe({
          next: (variants) => {
            if (variants && variants.length > 0) {
              this.lineItems.update((items) =>
                items.map((it) => (it.productId === product.id ? { ...it, availableVariants: variants } : it))
              );
            }
          }
        });
      }

      this.toastService.showSuccess(`تمت إضافة "${product.name}" إلى الفاتورة`);

      this.workflowState.set('WAITING_FOR_QUANTITY');
      this.pendingQuantityProductId.set(product.id);

      this.focusQuantityInput(product.id);
    }

    this.scannerInput.set('');
    this.searchResults.set([]);
    this.triggerAutoSave();
  }

  focusQuantityInput(productId: number): void {
    this.cdr.detectChanges();

    const doFocus = () => {
      const matchingInputs = this.qtyInputs?.filter(
        (el) => el.nativeElement.getAttribute('data-product-id') === String(productId)
      ) || [];

      if (matchingInputs.length === 0) return false;

      // Find visible input according to current viewport layout
      let targetInput = matchingInputs.find((el) => el.nativeElement.offsetParent !== null);

      if (!targetInput) {
        // Fallback for unit tests or before styles calculate
        targetInput = this.isMobile() && matchingInputs.length > 1 ? matchingInputs[1] : matchingInputs[0];
      }

      if (targetInput?.nativeElement) {
        if (this.isMobile() && typeof targetInput.nativeElement.scrollIntoView === 'function') {
          targetInput.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        targetInput.nativeElement.focus();
        targetInput.nativeElement.select();
        return true;
      }
      return false;
    };

    if (!doFocus()) {
      setTimeout(() => {
        doFocus();
      }, 0);
    }
  }

  isQuantityInvalid(qty: number | null | undefined): boolean {
    return qty === null || qty === undefined || isNaN(qty) || qty <= 0;
  }

  updateQuantity(target: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const rawValue = input.value.trim();

    let parsedQty: number | null = null;
    if (rawValue !== '') {
      const val = parseFloat(rawValue);
      if (!isNaN(val)) {
        parsedQty = val;
      }
    }

    this.lineItems.update((items) => {
      const index = items.findIndex((it, i) => it.productId === target || (i === target && !items.some((x) => x.productId === target)));
      if (index === -1) return items;

      const copy = [...items];
      const item = copy[index];
      const validForCalculation = parsedQty !== null && parsedQty > 0 ? parsedQty : 0;
      copy[index] = {
        ...item,
        quantity: parsedQty,
        lineTotal: validForCalculation * item.actualPurchasePricePerUnit
      };
      return copy;
    });
    this.triggerAutoSave();
  }

  updateActualPrice(target: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const price = parseFloat(input.value);
    const validPrice = isNaN(price) || price < 0 ? 0 : price;

    this.lineItems.update((items) => {
      const index = items.findIndex((it, i) => it.productId === target || (i === target && !items.some((x) => x.productId === target)));
      if (index === -1) return items;

      const copy = [...items];
      const item = copy[index];
      const qty = item.quantity !== null && item.quantity > 0 ? item.quantity : 0;
      copy[index] = {
        ...item,
        actualPurchasePricePerUnit: validPrice,
        lineTotal: qty * validPrice
      };
      return copy;
    });
    this.triggerAutoSave();
  }

  removeLineItem(target: number): void {
    const item = this.lineItems().find((it) => it.productId === target);
    const targetId = item ? item.productId : target;

    this.lineItems.update((items) => {
      const byId = items.filter((it) => it.productId !== target);
      if (byId.length < items.length) return byId;
      return items.filter((_, i) => i !== target);
    });

    if (this.pendingQuantityProductId() === targetId) {
      this.pendingQuantityProductId.set(null);
      this.workflowState.set('READY_FOR_BARCODE');
      if (!this.isMobile()) {
        this.focusBarcodeInput();
      }
    }
    this.triggerAutoSave();
  }

  isSaveDisabled(): boolean {
    return this.isConfirmReceivingDisabled();
  }

  isConfirmReceivingDisabled(): boolean {
    const hasInvalidQuantity = this.lineItems().some((it) => this.isQuantityInvalid(it.quantity));
    const isWaiting = this.pendingQuantityProductId() !== null;
    return this.purchaseForm.invalid || this.lineItems().length === 0 || hasInvalidQuantity || isWaiting || this.isSubmitting();
  }

  isSaveDraftDisabled(): boolean {
    const hasInvalidQuantity = this.lineItems().some((it) => this.isQuantityInvalid(it.quantity));
    return this.lineItems().length === 0 || hasInvalidQuantity || this.isSubmitting();
  }

  saveInvoice(confirmReceivingDirectly: boolean): void {
    if (this.isSubmitting()) {
      return;
    }

    if (!this.isEditMode()) {
      const autoSavedId = this.purchaseDraftService.activeDraftId();
      if (autoSavedId) {
        this.isEditMode.set(true);
        this.editingInvoiceId.set(autoSavedId);
      } else if (this.purchaseDraftService.isAutoSaving()) {
        this.toastService.showInfo('جاري الحفظ التلقائي للمسودة، يرجى الانتظار لحظة...');
        return;
      }
    }

    if (confirmReceivingDirectly) {
      if (this.isConfirmReceivingDisabled()) {
        if (this.purchaseForm.get('supplierId')?.invalid) {
          this.toastService.showError('يرجى تحديد المورد قبل تأكيد الاستلام');
          this.purchaseForm.get('supplierId')?.markAsTouched();
        } else if (this.purchaseForm.get('invoiceNumber')?.invalid) {
          this.toastService.showError('يرجى إدخال رقم فاتورة المورد قبل تأكيد الاستلام');
          this.purchaseForm.get('invoiceNumber')?.markAsTouched();
        } else if (this.lineItems().some((it) => this.isQuantityInvalid(it.quantity))) {
          this.toastService.showError('يرجى إدخال كميات صحيحة أكبر من صفر لجميع الأصناف قبل الاستلام');
        }
        return;
      }
    } else {
      if (this.isSaveDraftDisabled()) {
        if (this.lineItems().some((it) => this.isQuantityInvalid(it.quantity))) {
          this.toastService.showError('يرجى إدخال كميات صحيحة أكبر من صفر لجميع الأصناف قبل الحفظ كمسودة');
        }
        return;
      }

      if (!this.purchaseForm.get('supplierId')?.value) {
        this.toastService.showError('يرجى تحديد الشركة الموردة لحفظ المسودة على السيرفر');
        this.purchaseForm.get('supplierId')?.markAsTouched();
        return;
      }

      // If user clicked Save as Draft without an invoice number, auto-generate a draft reference
      const currentInvoiceNumber = this.purchaseForm.get('invoiceNumber')?.value?.trim();
      if (!currentInvoiceNumber) {
        const autoDraftNumber = `DFT-${Date.now().toString().slice(-6)}`;
        this.purchaseForm.patchValue({ invoiceNumber: autoDraftNumber });
      }
    }

    this.isSubmitting.set(true);
    this.confirmingAfterSave.set(confirmReceivingDirectly);
    this.conflictError.set(null);

    const formRaw = this.purchaseForm.getRawValue();
    const itemsPayload: PurchaseItemInputDto[] = this.lineItems().map((it) => {
      const serials = this.parseSerials(it.serialNumbersText);
      return {
        productId: it.productId,
        quantity: it.quantity!,
        actualPurchasePricePerUnit: it.actualPurchasePricePerUnit,
        productVariantId: it.productVariantId ?? null,
        batchNumber: it.batchNumber?.trim() || null,
        expiryDate: it.expiryDate?.trim() || null,
        serialNumbers: serials.length > 0 ? serials : null
      };
    });

    if (this.isEditMode()) {
      const invoiceId = this.editingInvoiceId()!;
      const updateReq: UpdatePurchaseInvoiceRequest = {
        supplierId: formRaw.supplierId,
        invoiceDate: new Date(formRaw.invoiceDate).toISOString(),
        items: itemsPayload,
        invoiceNumber: formRaw.invoiceNumber.trim()
      };

      this.purchasesService.updatePurchase(invoiceId, updateReq).subscribe({
        next: (updatedInvoice) => {
          if (confirmReceivingDirectly && updatedInvoice.status === 'Draft') {
            this.confirmReceivingAfterSave(invoiceId, updatedInvoice.invoiceNumber);
          } else {
            this.isSubmitting.set(false);
            this.purchaseDraftService.setActiveDraft(invoiceId, updatedInvoice.invoiceNumber);
            this.purchaseDraftService.saveWorkingSnapshotLocally({
              draftId: invoiceId,
              invoiceNumber: updatedInvoice.invoiceNumber,
              supplierId: updatedInvoice.supplierId,
              invoiceDate: updatedInvoice.invoiceDate ? updatedInvoice.invoiceDate.substring(0, 10) : new Date().toISOString().substring(0, 10),
              items: this.lineItems().map((it) => ({ ...it })),
              savedAtUtc: new Date().toISOString(),
              version: 1
            });
            this.purchaseDraftService.autoSaveStatus.set('SAVED');
            this.purchaseDraftService.lastSavedAt.set(new Date());
            this.purchaseDraftService.hasUnsavedChanges.set(false);
            this.toastService.showSuccess(`تم حفظ مسودة الفاتورة ${updatedInvoice.invoiceNumber} بنجاح`);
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
            this.isEditMode.set(true);
            this.editingInvoiceId.set(createdInvoice.id);
            this.purchaseDraftService.setActiveDraft(createdInvoice.id, createdInvoice.invoiceNumber);
            this.purchaseDraftService.saveWorkingSnapshotLocally({
              draftId: createdInvoice.id,
              invoiceNumber: createdInvoice.invoiceNumber,
              supplierId: createdInvoice.supplierId,
              invoiceDate: createdInvoice.invoiceDate ? createdInvoice.invoiceDate.substring(0, 10) : new Date().toISOString().substring(0, 10),
              items: this.lineItems().map((it) => ({ ...it })),
              savedAtUtc: new Date().toISOString(),
              version: 1
            });
            this.purchaseDraftService.autoSaveStatus.set('SAVED');
            this.purchaseDraftService.lastSavedAt.set(new Date());
            this.purchaseDraftService.hasUnsavedChanges.set(false);
            this.router.navigate(['/purchases', createdInvoice.id, 'edit'], { replaceUrl: true });
            this.toastService.showSuccess(`تم حفظ مسودة الفاتورة ${createdInvoice.invoiceNumber} بنجاح`);
          }
        },
        error: (err) => this.handleSaveError(err)
      });
    }
  }

  private confirmReceivingAfterSave(invoiceId: number, invoiceNumber: string): void {
    this.purchasesService.confirmReceiving(invoiceId).subscribe({
      next: () => {
        this.hasConfirmedReceiving = true;
        this.editingInvoiceStatus.set('Received');
        this.isSubmitting.set(false);
        this.purchaseDraftService.clearWorkingDraft(invoiceId);
        this.toastService.showSuccess(
          `تم إنشاء الفاتورة ${invoiceNumber} وتأكيد استلامها وإيداع كمياتها في المخزن الفعلي بنجاح`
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

  parseSerials(raw?: string | null): string[] {
    if (!raw || !raw.trim()) return [];
    return raw
      .split(/[\r\n,]+/)
      .map((s) => s.trim().toUpperCase())
      .filter((s) => s.length > 0);
  }

  countParsedSerials(raw?: string | null): number {
    return this.parseSerials(raw).length;
  }

  onVariantSelected(lineIndex: number, variantId: number | null): void {
    this.lineItems.update((items) => {
      const copy = [...items];
      const target = copy[lineIndex];
      if (!target) return items;
      const found = target.availableVariants?.find((v) => v.id === variantId);
      copy[lineIndex] = {
        ...target,
        productVariantId: variantId,
        variantLabel: found ? `${found.size} / ${found.color} (${found.variantSku})` : null
      };
      return copy;
    });
    this.triggerAutoSave();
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
