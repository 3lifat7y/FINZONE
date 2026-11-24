import {
  Component,
  inject,
  OnInit,
  OnDestroy,
  signal,
  computed,
  effect,
  HostListener,
  ElementRef,
  viewChild,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, combineLatest } from 'rxjs';
import { PosService } from '../../core/services/pos.service';
import { ProductsService } from '../../core/services/products.service';
import { InventoryService } from '../../core/services/inventory.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { SessionRestorationService } from '../../core/services/session-restoration.service';
import { PwaService } from '../../core/services/pwa.service';
import { AuthService } from '../../core/services/auth.service';
import { PrintManagerService } from '../../core/services/print-manager.service';
import {
  CartLineItem,
  PaymentInput,
  SimpleSalesReceiptDto,
  CustomerLookupDto
} from '../../core/models/pos.models';
import { ProductDto } from '../../core/models/product.models';
import { StoreIndustryProfileDto } from '../../core/models/industry-profile.models';
import { ActiveDraftsDrawerComponent } from './active-drafts-drawer.component';
import { SimpleReceiptModalComponent } from './simple-receipt-modal.component';
import { ProductSearchComponent } from '../../shared/components/product-search/product-search.component';
import { CopyInvoiceButtonComponent } from '../../shared/components/copy-invoice-button/copy-invoice-button.component';

/**
 * Cashier POS Register Screen Component
 * High-speed, single-screen sales register for FINZONE POS.
 * Implements instant Code 128 barcode scanning, line aggregation (DEC-05), zero sales tax (REQ-POS-04),
 * multi-tender split payments (Cash & Wallet), server draft persistence (DEC-04), and 9-field thermal receipt (DEC-07).
 * Reference: Implementation-Plans/Frontend/08-SALES/SCREENS/POS-CASHIER-REGISTER-SCREEN.md
 */
export type PaymentMode = 'Cash' | 'ElectronicWallet' | 'Split';
export type PosMode = 'PriceLookup' | 'Invoice';

export interface LookupProductDisplay {
  productId: number;
  productName: string;
  barcodeNumber?: string | null;
  sellingPrice: number;
  categoryName?: string | null;
  supplierName?: string | null;
}

@Component({
  selector: 'app-pos-cashier-register',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    FormsModule,
    RouterLink,
    ActiveDraftsDrawerComponent,
    SimpleReceiptModalComponent,
    ProductSearchComponent,
    CopyInvoiceButtonComponent
  ],
  template: `
    <div class="min-h-full flex flex-col gap-3 select-none max-w-full overflow-x-hidden" dir="rtl">
      <!-- POS Top Status & Control Bar -->
      <div class="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 p-2.5 sm:p-3.5 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm flex-shrink-0">
        <div class="flex flex-wrap items-center gap-2 sm:gap-3">
          <div class="flex items-center gap-2">
            <span class="font-bold text-sm text-[#111315] dark:text-[#F3F5F3] tracking-wide">نقطة البيع</span>
          </div>

          <!-- Industry & Activity Profile Badge (Multi-Industry Resolution) -->
          @if (storeProfile()?.hasValidProfile) {
            <span class="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/60 text-xs font-bold text-indigo-800 dark:text-indigo-300 flex items-center gap-1.5 shadow-sm" data-testid="pos-industry-badge">
              <span>{{ storeProfile()?.industryNameAr }}</span>
              <span class="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">({{ storeProfile()?.subtypeNameAr }})</span>
            </span>
          }

          <!-- Mode Status Badge & Start New Invoice Button -->
          @if (posMode() === 'PriceLookup') {
            <span class="min-h-[38px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/60 text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5 shadow-sm">
              <span class="hidden sm:inline">وضع فحص الأسعار (الافتراضي)</span>
              <span class="sm:hidden">فحص الأسعار</span>
            </span>

            <button
              type="button"
              (click)="startNewInvoice()"
              class="min-h-[40px] px-4 py-2 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] active:bg-[#C68923] text-[#1C1426] text-xs sm:text-sm font-bold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title="بدء فاتورة بيع جديدة (F2)"
            >
              <span>بدء فاتورة جديدة</span>
            </button>

            @if (cart().length > 0) {
              <button
                type="button"
                (click)="posMode.set('Invoice')"
                class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-xs sm:text-sm font-semibold text-amber-700 dark:text-amber-400 hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                title="متابعة الفاتورة الحالية"
              >
                <span>متابعة الفاتورة ({{ cart().length }})</span>
              </button>
            }
          } @else {
            <span class="min-h-[40px] px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700/60 text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5 shadow-sm whitespace-nowrap">
              <span class="hidden sm:inline">وضع الفاتورة النشطة</span>
              <span class="sm:hidden">فاتورة نشطة</span>
            </span>

            <!-- Active Draft Indicator (DEC-04) -->
            @if (currentDraftId()) {
              <span class="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-amber-100 dark:bg-[#78350F] text-amber-900 dark:text-[#FCD34D] text-xs font-mono font-bold border border-amber-300 dark:border-[#F59E0B]/50 animate-fade-in flex items-center gap-1">
                <span class="truncate max-w-[120px] sm:max-w-none">مسودة: {{ currentDraftInvoiceNumber() || currentDraftId() }}</span>
                @if (currentDraftInvoiceNumber()) {
                  <app-copy-invoice-button [invoiceNumber]="currentDraftInvoiceNumber()!" />
                }
              </span>
            }

            <button
              type="button"
              (click)="switchToPriceLookup()"
              class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#555E57] dark:text-[#B9AFC2] hover:text-[#111315] dark:hover:text-[#F4EFF8] text-xs sm:text-sm font-semibold border border-[#D0DCD2] dark:border-[#2D3339] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="التبديل إلى فحص الأسعار (F2)"
            >
              <span class="hidden sm:inline">وضع فحص الأسعار</span>
              <span class="sm:hidden">فحص الأسعار</span>
            </button>
          }

          <!-- Quick Reprint of Last Completed Invoice -->
          @if (lastCompletedInvoiceNumber()) {
            <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 text-xs">
              <span class="hidden sm:inline">آخر فاتورة مكتملة:</span>
              <strong class="font-mono font-bold">{{ lastCompletedInvoiceNumber() }}</strong>
              <button
                type="button"
                (click)="retryReceiptPrint()"
                [disabled]="isRetryingPrint()"
                class="text-[11px] underline font-bold hover:text-emerald-950 dark:hover:text-emerald-100 cursor-pointer mr-1"
                title="إعادة طباعة إيصال الفاتورة السابقة"
              >
                @if (isRetryingPrint()) { جاري الطباعة... } @else { إعادة طباعة }
              </button>
            </div>
          }
        </div>

        <div class="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full sm:w-auto justify-between sm:justify-end">
          <!-- Customer Selection Pill -->
          <div class="relative flex-1 sm:flex-none min-w-[140px] max-w-full">
            @if (selectedCustomer()) {
              <div class="min-h-[40px] flex items-center justify-between gap-1.5 px-3 py-1.5 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] border border-amber-400 dark:border-amber-600/60 text-xs text-[#111315] dark:text-[#F4EFF8]">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="font-bold text-amber-700 dark:text-[#F2BE45] truncate max-w-[100px] sm:max-w-[120px]">{{ selectedCustomer()?.name }}</span>
                  <span class="text-[10px] text-[#555E57] dark:text-[#B9AFC2] truncate">({{ selectedCustomer()?.phoneNumber }})</span>
                </div>
                <button
                  type="button"
                  (click)="clearCustomer()"
                  class="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#EF4444] hover:text-red-700 dark:hover:text-white mr-1 text-xs font-bold cursor-pointer rounded-lg hover:bg-red-100 dark:hover:bg-[#7F1D1D]/30"
                  title="إلغاء ربط العميل"
                  aria-label="إلغاء ربط العميل"
                >
                  <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            } @else {
              <div class="flex items-center gap-1.5 w-full">
                <input
                  type="text"
                  [ngModel]="customerSearchQuery()"
                  (ngModelChange)="onCustomerSearchChange($event)"
                  placeholder="ربط عميل..."
                  class="min-h-[40px] rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F4EFF8] placeholder-[#737C75] dark:placeholder-[#8E829B] px-3.5 py-2 text-xs sm:text-sm w-full sm:w-48 focus:outline-none focus:ring-1 focus:ring-[#F2BE45]"
                />
                @if (customerSearchResults().length > 0) {
                  <div class="absolute top-11 right-0 w-64 max-w-[calc(100vw-2rem)] bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] rounded-xl shadow-2xl p-1 z-50 space-y-1">
                    @for (c of customerSearchResults(); track c.id) {
                      <button
                        type="button"
                        (click)="selectCustomer(c)"
                        class="w-full text-right p-2 rounded-lg hover:bg-[#F3F5F3] dark:hover:bg-[#25292E] text-xs text-[#111315] dark:text-[#F4EFF8] flex items-center justify-between"
                      >
                        <div class="min-w-0">
                          <p class="font-bold truncate">{{ c.name }}</p>
                          <p class="text-[10px] text-[#555E57] dark:text-[#B9AFC2] truncate">{{ c.phoneNumber }}</p>
                        </div>
                        <span class="text-[10px] text-amber-700 dark:text-[#D99B32] font-mono flex-shrink-0 mr-2">رصيد: {{ c.outstandingBalance | number:'1.2-2' }}</span>
                      </button>
                    }
                  </div>
                }
              </div>
            }
          </div>

          <!-- Active Drafts Drawer Button -->
          <button
            type="button"
            (click)="openDraftsDrawer()"
            class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F4EFF8] text-xs sm:text-sm font-semibold border border-[#D0DCD2] dark:border-[#2D3339] flex items-center gap-2 transition-colors cursor-pointer shadow-sm flex-shrink-0 whitespace-nowrap"
            title="فتح قائمة المسودات المفتوحة (F7)"
          >
            <span>المسودات المعلقة</span>
            @if (activeDraftsCount() > 0) {
              <span class="px-1.5 py-0.5 rounded-full bg-[#F2BE45] text-[#1C1426] text-[10px] font-black">
                {{ activeDraftsCount() }}
              </span>
            }
          </button>
        </div>
      </div>

      <!-- Printing Failure Alert Banner with Safe Retry Path -->
      @if (receiptPrintError()) {
        <div class="p-3 sm:p-4 rounded-xl bg-amber-50 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs flex flex-wrap items-center justify-between gap-3 animate-fade-in shadow-sm">
          <div class="flex items-center gap-2.5">
            <svg class="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <div>
              <p class="font-bold">{{ receiptPrintError() }}</p>
              <p class="text-[11px] text-amber-700 dark:text-amber-300">تم تسجيل عملية البيع بنجاح في قاعدة البيانات ولن تتكرر. يمكنك إعادة المحاولة الآن أو البدء في معاملة جديدة.</p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              (click)="retryReceiptPrint()"
              [disabled]="isRetryingPrint()"
              class="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition-colors cursor-pointer shadow-sm"
            >
              @if (isRetryingPrint()) { جاري إعادة المحاولة... } @else { إعادة محاولة الطباعة }
            </button>
            <button
              type="button"
              (click)="dismissPrintErrorAndStartNew()"
              class="px-3.5 py-2 rounded-lg bg-[#F3F5F3] dark:bg-[#25292E] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F3F5F3] border border-[#D0DCD2] dark:border-[#2D3339] font-semibold text-xs transition-colors cursor-pointer"
            >
              تخطي وبدء معاملة جديدة
            </button>
          </div>
        </div>
      }

      <!-- Unconfigured Store Alert State (Section 8) -->
      @if (profileLoaded() && !storeProfile()?.hasValidProfile) {
        <div class="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm animate-fade-in" data-testid="pos-unconfigured-alert">
          <div class="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-medium">
            <svg class="w-5 h-5 text-amber-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
            <span>هذا المتجر غير مكتمل التهيئة المهنية. يرجى اختيار قطاع النشاط التجاري لتخصيص واجهة نقطة البيع المناسبة لنشاطك.</span>
          </div>
          <a
            routerLink="/register"
            class="px-3.5 py-1.5 rounded-lg bg-[#F2BE45] hover:bg-[#D99B32] text-[#1C1426] font-bold text-xs shrink-0 cursor-pointer shadow-sm transition-all"
          >
            تهيئة المتجر الآن
          </a>
        </div>
      }

      <!-- Industry Capabilities Strip -->
      @if (storeProfile()?.hasValidProfile && storeProfile()?.capabilities?.length) {
        <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F3F5F3] dark:bg-[#1E2226] border border-[#D0DCD2] dark:border-[#2D3339] text-xs overflow-x-auto text-[#555E57] dark:text-[#9BAAA0] flex-shrink-0" data-testid="pos-capabilities-strip">
          <span class="font-bold text-[#111315] dark:text-[#F3F5F3] shrink-0">إمكانيات القطاع المفعلة:</span>
          @for (cap of storeProfile()?.capabilities; track cap) {
            <span class="px-2 py-0.5 rounded-md bg-white dark:bg-[#2A2F35] border border-[#D0DCD2] dark:border-[#3E454E] text-[11px] font-medium shrink-0">
              {{ formatCapabilityName(cap) }}
            </span>
          }
        </div>
      }

      <!-- Main POS Workspace: Conditional on posMode() -->
      @if (posMode() === 'PriceLookup') {
        <!-- ============================================== -->
        <!-- 1. PRICE LOOKUP MODE VIEW (Default Mode)       -->
        <!-- ============================================== -->
        <div class="flex-1 flex flex-col gap-3 min-h-0 overflow-y-auto">
          <!-- Unified Barcode Scanner & Product Search (Price Lookup Mode) -->
          <div class="p-3.5 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm flex items-center gap-3 flex-shrink-0">
            <app-product-search
              #lookupSearch
              [placeholder]="priceLookupPlaceholder()"
              [autoClearOnSelect]="true"
              [priceType]="'selling'"
              [enableGlobalScanner]="posMode() === 'PriceLookup'"
              (productSelect)="selectLookupProduct($event)"
              (unknownBarcode)="onUnknownBarcode($event)"
            />
          </div>

          <!-- Center Stage Display -->
          <div class="flex-1 flex flex-col items-center justify-center p-4">
            @if (!scannedLookupItem()) {
              <!-- Idle State: Waiting for Scan -->
              <div class="w-full max-w-xl p-8 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] text-center space-y-5 shadow-sm animate-fade-in">
                <div class="w-16 h-16 sm:w-20 sm:h-20 mx-auto rounded-2xl bg-[#F3F5F3] dark:bg-[#25292E] border border-amber-300 dark:border-[#F2BE45]/40 flex items-center justify-center text-amber-700 dark:text-[#F2BE45] shadow-sm">
                  <svg class="w-8 h-8 sm:w-10 sm:h-10 text-amber-700 dark:text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                  </svg>
                </div>
                <div class="space-y-2">
                  <h2 class="text-xl font-black text-[#111315] dark:text-[#F4EFF8]">ماسح الأسعار جاهز للاستعلام</h2>
                  <p class="text-xs text-[#555E57] dark:text-[#B9AFC2] max-w-md mx-auto leading-relaxed">
                    وجه قارئ الباركود نحو أي منتج لمعاينة سعر البيع الرسمي واسم الصنف فوراً دون تسجيل فاتورة أو تغيير المخزون.
                  </p>
                </div>
                <div class="pt-3 border-t border-[#D0DCD2] dark:border-[#2D3339] flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    type="button"
                    (click)="startNewInvoice()"
                    class="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] active:bg-[#C68923] text-[#1C1426] text-xs font-black shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>بدء فاتورة جديدة</span>
                  </button>
                </div>
              </div>
            } @else {
              <!-- Scanned Product Luxury Price Card -->
              <div class="w-full max-w-xl p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#1C1F23] border-2 border-amber-400 dark:border-[#F2BE45]/60 shadow-xl space-y-5 animate-fade-in">
                <div class="flex items-center justify-between pb-3 border-b border-[#D0DCD2] dark:border-[#2D3339]">
                  <span class="px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5">
                    <svg class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                    <span>تم استعلام السعر بنجاح</span>
                  </span>
                  <span class="text-xs text-[#555E57] dark:text-[#B9AFC2] font-mono">وضع الاستعلام (لا يُخصم المخزون)</span>
                </div>

                <!-- Product Name -->
                <div class="space-y-1">
                  <p class="text-xs text-amber-700 dark:text-[#D99B32] font-bold">اسم الصنف:</p>
                  <h3 class="text-2xl font-black text-[#111315] dark:text-[#F4EFF8] leading-tight">
                    {{ scannedLookupItem()?.productName }}
                  </h3>
                </div>

                <!-- Price Showcase Box -->
                <div class="p-5 rounded-xl bg-[#F8FAF8] dark:bg-[#16191D] border border-amber-300 dark:border-[#F2BE45]/40 text-center space-y-1 shadow-inner">
                  <p class="text-xs text-[#555E57] dark:text-[#B9AFC2] font-medium">سعر البيع المعتمد للمستهلك (Zero Tax)</p>
                  <div class="flex items-baseline justify-center gap-2">
                    <span class="text-4xl sm:text-5xl font-black text-amber-700 dark:text-[#F2BE45] font-mono tracking-tight drop-shadow-sm">
                      {{ scannedLookupItem()?.sellingPrice | number:'1.2-2' }}
                    </span>
                    <span class="text-lg font-bold text-amber-800 dark:text-[#D99B32]">ج.م</span>
                  </div>
                </div>

                <!-- Metadata Grid -->
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div class="p-3 rounded-lg bg-[#F3F5F3] dark:bg-[#25292E]/60 border border-[#D0DCD2] dark:border-[#2D3339]">
                    <p class="text-[10px] text-[#555E57] dark:text-[#B9AFC2] mb-0.5">رقم الباركود</p>
                    <p class="font-mono font-bold text-[#111315] dark:text-[#F4EFF8] truncate">
                      {{ scannedLookupItem()?.barcodeNumber || 'بدون باركود' }}
                    </p>
                  </div>
                  <div class="p-3 rounded-lg bg-[#F3F5F3] dark:bg-[#25292E]/60 border border-[#D0DCD2] dark:border-[#2D3339]">
                    <p class="text-[10px] text-[#555E57] dark:text-[#B9AFC2] mb-0.5">التصنيف</p>
                    <p class="font-bold text-[#111315] dark:text-[#F4EFF8] truncate">
                      {{ scannedLookupItem()?.categoryName || 'عام' }}
                    </p>
                  </div>
                  <div class="p-3 rounded-lg bg-[#F3F5F3] dark:bg-[#25292E]/60 border border-[#D0DCD2] dark:border-[#2D3339]">
                    <p class="text-[10px] text-[#555E57] dark:text-[#B9AFC2] mb-0.5">المورّد</p>
                    <p class="font-bold text-[#111315] dark:text-[#F4EFF8] truncate">
                      {{ scannedLookupItem()?.supplierName || '-' }}
                    </p>
                  </div>
                </div>

                <!-- Actions -->
                <div class="pt-4 border-t border-[#D0DCD2] dark:border-[#2D3339] flex flex-col sm:flex-row items-center gap-3">
                  <button
                    type="button"
                    (click)="startNewInvoice(scannedLookupItem()!)"
                    class="w-full sm:flex-1 py-3 px-4 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] text-[#1C1426] text-xs font-black transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>بدء فاتورة بهذا الصنف</span>
                  </button>
                  <button
                    type="button"
                    (click)="scannedLookupItem.set(null); focusScannerInput()"
                    class="w-full sm:w-auto py-3 px-4 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#555E57] dark:text-[#B9AFC2] hover:text-[#111315] dark:hover:text-[#F4EFF8] text-xs font-bold border border-[#D0DCD2] dark:border-[#2D3339] transition-colors cursor-pointer"
                  >
                    <span>فحص صنف آخر</span>
                  </button>
                </div>
              </div>
            }
          </div>
        </div>
      } @else {
        <!-- ============================================== -->
        <!-- 2. INVOICE MODE VIEW (Split 65% / 35%)         -->
        <!-- ============================================== -->
        <div class="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-0">
          <!-- LEFT PANEL (Col 1-8): Barcode Input & Cart Line Items Table/Cards -->
          <div class="lg:col-span-8 flex flex-col gap-3 min-h-0">
            <!-- Unified Barcode Scanner & Product Search (Invoice Mode: Automatic Product Addition) -->
            <div class="p-2.5 sm:p-3 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm flex items-center gap-2 flex-shrink-0">
              <app-product-search
                #invoiceSearch
                placeholder="امسح باركود العطر أو ابحث باسمه (إضافة فورية للسلة)..."
                [autoClearOnSelect]="true"
                [priceType]="'selling'"
                [enableGlobalScanner]="posMode() === 'Invoice'"
                (productSelect)="addProductToCart($event)"
                (unknownBarcode)="onUnknownBarcode($event)"
              />
            </div>

            <!-- Cart Line Items Container Card -->
            <div class="flex-1 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm flex flex-col min-h-0 overflow-hidden">
              <div class="px-3 sm:px-4 py-2.5 border-b border-[#D0DCD2] dark:border-[#2D3339] bg-[#F8FAF8] dark:bg-[#25292E]/40 flex flex-wrap items-center justify-between gap-1.5 flex-shrink-0">
                <span class="text-xs font-bold text-[#111315] dark:text-[#F4EFF8] flex items-center gap-1.5">
                  <span class="hidden sm:inline">أصناف الفاتورة النشطة (تجميع آلي للأصناف المكررة - DEC-05)</span>
                  <span class="sm:hidden">أصناف الفاتورة النشطة</span>
                </span>
                <span class="text-xs text-[#555E57] dark:text-[#B9AFC2]">
                  البنود: <strong class="text-amber-700 dark:text-[#F2BE45] font-mono">{{ cart().length }}</strong> |
                  العبوات: <strong class="text-amber-700 dark:text-[#F2BE45] font-mono">{{ totalUnitsCount() }}</strong>
                </span>
              </div>

              <!-- Table Body / Mobile Cards Viewport -->
              <div class="flex-1 overflow-y-auto p-2 sm:p-2.5 max-h-[340px] sm:max-h-[420px] lg:max-h-none touch-scroll">
                @if (cart().length === 0) {
                  <div class="h-full min-h-[160px] flex flex-col items-center justify-center text-center p-6 sm:p-8 space-y-2 text-[#555E57] dark:text-[#B9AFC2]">
                    <p class="text-sm font-bold text-[#111315] dark:text-[#F4EFF8]">سلة الفاتورة فارغة حالياً</p>
                    <p class="text-xs max-w-sm">
                      مرر باركود العطور بالماسح الضوئي لتضاف تلقائياً إلى الفاتورة بدون أي نقرات إضافية.
                    </p>
                  </div>
                } @else {
                  <!-- Desktop Table View (>= md) with Controlled Horizontal Scroll -->
                  <div class="hidden md:block overflow-x-auto touch-scroll hide-scrollbar">
                    <table id="pos-cart-table" class="w-full text-right text-xs min-w-[620px]">
                      <thead class="bg-[#F3F5F3] dark:bg-[#25292E] text-[#555E57] dark:text-[#9DA4A0] font-bold sticky top-0 z-10 border-b border-[#D0DCD2] dark:border-[#2D3339]">
                        <tr>
                          <th class="px-3 py-2.5 w-12 text-center">#</th>
                          <th class="px-3 py-2.5 min-w-[200px]">الصنف والباركود</th>
                          <th class="px-3 py-2.5 w-28 text-center whitespace-nowrap">السعر</th>
                          <th class="px-3 py-2.5 w-36 text-center whitespace-nowrap">الكمية</th>
                          <th class="px-3 py-2.5 w-28 text-center whitespace-nowrap">الإجمالي</th>
                          <th class="px-3 py-2.5 w-14 text-center whitespace-nowrap">حذف</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-[#D0DCD2] dark:divide-[#2D3339] bg-white dark:bg-[#1C1F23]">
                        @for (item of cart(); track item.productId; let idx = $index) {
                          <tr class="hover:bg-[#F8FAF8] dark:hover:bg-[#25292E]/40 transition-colors">
                            <td class="px-3 py-2.5 text-center text-[#555E57] dark:text-[#B9AFC2] font-mono">{{ idx + 1 }}</td>
                            <td class="px-3 py-2.5">
                              <p class="font-bold text-[#111315] dark:text-[#F4EFF8]">{{ item.productName }}</p>
                              @if (item.barcodeNumber) {
                                <p class="text-[10px] text-amber-700 dark:text-[#D99B32] font-mono">{{ item.barcodeNumber }}</p>
                              }

                              <!-- Real-Time Stock Status & Expected Remaining Calculation -->
                              <div class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] select-none">
                                <span class="text-[#555E57] dark:text-[#B9AFC2]">
                                  المخزون الحالي: <strong class="font-mono text-[#111315] dark:text-[#F4EFF8]">{{ item.availableStock ?? 0 }}</strong>
                                </span>
                                <span class="text-[#D0DCD2] dark:text-[#453157] font-bold">|</span>
                                <span class="text-[#555E57] dark:text-[#B9AFC2]">
                                  كمية البيع: <strong class="font-mono text-amber-700 dark:text-[#F2BE45]">{{ item.quantity }}</strong>
                                </span>
                                <span class="text-[#D0DCD2] dark:text-[#453157] font-bold">|</span>
                                <span>
                                  المتبقي بعد البيع:
                                  <strong
                                    class="font-mono px-1.5 py-0.5 rounded text-xs"
                                    [ngClass]="getExpectedStock(item) < 0 ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-300 dark:border-red-700' : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'"
                                  >
                                    {{ getExpectedStock(item) }}
                                  </strong>
                                </span>
                              </div>

                              <!-- Negative Stock Warning (Allowed Business Rule) -->
                              @if (getExpectedStock(item) < 0) {
                                <div class="mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-700/60 text-red-700 dark:text-red-300 text-[10px] font-semibold">
                                  <svg class="w-3.5 h-3.5 text-red-600 dark:text-red-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                  </svg>
                                  <span>تحذير: الكمية المطلوبة أكبر من المخزون المتاح بـ {{ getShortageQuantity(item) }} قطع.</span>
                                </div>
                              }
                            </td>
                            <td class="px-3 py-2.5 text-center font-mono font-bold text-[#111315] dark:text-[#F4EFF8] whitespace-nowrap">
                              {{ item.sellingPrice | number:'1.2-2' }}
                            </td>
                            <!-- Quantity Increment / Decrement Controls -->
                            <td class="px-3 py-2.5 text-center whitespace-nowrap">
                              <div class="inline-flex items-center gap-1 bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] rounded-lg p-0.5">
                                <button
                                  type="button"
                                  (click)="decrementItemQuantity(idx)"
                                  class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] rounded bg-white dark:bg-[#1C1F23] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F4EFF8] font-bold flex items-center justify-center cursor-pointer transition-colors shadow-sm select-none"
                                  title="تقليل الكمية"
                                >
                                  -
                                </button>
                                <input
                                  type="number"
                                  min="1"
                                  [value]="item.quantity"
                                  (input)="onQuantityInputChange(idx, $event)"
                                  (change)="onQuantityInputChange(idx, $event)"
                                  class="w-12 text-center bg-transparent text-amber-700 dark:text-[#F2BE45] font-bold font-mono text-xs focus:outline-none"
                                />
                                <button
                                  type="button"
                                  (click)="incrementItemQuantity(idx)"
                                  class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] rounded bg-white dark:bg-[#1C1F23] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F4EFF8] font-bold flex items-center justify-center cursor-pointer transition-colors shadow-sm select-none"
                                  title="زيادة الكمية"
                                >
                                  +
                                </button>
                              </div>
                            </td>
                            <td class="px-3 py-2.5 text-center font-mono font-bold text-amber-700 dark:text-[#F2BE45] whitespace-nowrap">
                              {{ item.lineTotal | number:'1.2-2' }}
                            </td>
                            <td class="px-3 py-2.5 text-center whitespace-nowrap">
                              <button
                                type="button"
                                (click)="removeCartItem(idx)"
                                class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] p-1.5 rounded-lg text-red-600 dark:text-[#EF4444] hover:bg-red-50 dark:hover:bg-[#7F1D1D]/40 transition-colors cursor-pointer inline-flex items-center justify-center"
                                title="حذف الصنف من السلة"
                                aria-label="حذف الصنف من السلة"
                              >
                                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              </button>
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>

                  <!-- Mobile Dedicated Product Cards (< md) -->
                  <div class="block md:hidden space-y-2.5" id="pos-cart-mobile-cards">
                    @for (item of cart(); track item.productId; let idx = $index) {
                      <div class="rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-white dark:bg-[#1C1F23] p-3 space-y-2.5 shadow-sm pos-mobile-card">
                        <!-- Card Header: Product Name + Barcode + Remove Button -->
                        <div class="flex items-start justify-between gap-2">
                          <div class="flex-1 min-w-0">
                            <div class="flex items-center gap-1.5">
                              <span class="text-[10px] font-mono font-bold text-[#555E57] dark:text-[#B9AFC2] px-1.5 py-0.5 rounded bg-[#F3F5F3] dark:bg-[#25292E] flex-shrink-0">
                                #{{ idx + 1 }}
                              </span>
                              <h4 class="font-bold text-sm text-[#111315] dark:text-[#F4EFF8] leading-tight truncate">
                                {{ item.productName }}
                              </h4>
                            </div>
                            @if (item.barcodeNumber) {
                              <p class="text-[10px] text-amber-700 dark:text-[#D99B32] font-mono mt-0.5">{{ item.barcodeNumber }}</p>
                            }
                          </div>
                          <button
                            type="button"
                            (click)="removeCartItem(idx)"
                            class="min-w-[40px] min-h-[40px] rounded-lg text-red-600 dark:text-[#EF4444] hover:bg-red-50 dark:hover:bg-[#7F1D1D]/30 active:bg-red-100 flex items-center justify-center flex-shrink-0 transition-colors cursor-pointer mobile-remove-btn"
                            title="حذف الصنف من السلة"
                            aria-label="حذف الصنف"
                          >
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </div>

                        <!-- Real-Time Stock & Expected Stock Badges -->
                        <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] p-2 rounded-lg bg-[#F8FAF8] dark:bg-[#16191D]/60 border border-[#D0DCD2] dark:border-[#2D3339]">
                          <span class="text-[#555E57] dark:text-[#B9AFC2]">
                            المخزون الحالي: <strong class="font-mono text-[#111315] dark:text-[#F4EFF8]">{{ item.availableStock ?? 0 }}</strong>
                          </span>
                          <span class="text-[#D0DCD2] dark:text-[#453157] font-bold">|</span>
                          <span class="text-[#555E57] dark:text-[#B9AFC2]">
                            كمية البيع: <strong class="font-mono text-amber-700 dark:text-[#F2BE45]">{{ item.quantity }}</strong>
                          </span>
                          <span class="text-[#D0DCD2] dark:text-[#453157] font-bold">|</span>
                          <span>
                            المتبقي بعد البيع:
                            <strong
                              class="font-mono px-1.5 py-0.5 rounded text-xs"
                              [ngClass]="getExpectedStock(item) < 0 ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-300 dark:border-red-700' : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'"
                            >
                              {{ getExpectedStock(item) }}
                            </strong>
                          </span>
                        </div>

                        <!-- Negative Stock Warning on Mobile -->
                        @if (getExpectedStock(item) < 0) {
                          <div class="flex items-center gap-1.5 p-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-700/60 text-red-700 dark:text-red-300 text-[11px] font-semibold">
                            <svg class="w-3.5 h-3.5 text-red-600 dark:text-red-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                            <span>تحذير: الكمية المطلوبة أكبر من المخزون المتاح بـ {{ getShortageQuantity(item) }} قطع.</span>
                          </div>
                        }

                        <!-- Prices & Touch-Friendly Quantity Row -->
                        <div class="pt-2 border-t border-[#D0DCD2] dark:border-[#2D3339] flex items-center justify-between gap-2">
                          <div class="space-y-0.5">
                            <div class="text-[10px] text-[#555E57] dark:text-[#B9AFC2]">
                              سعر الوحدة: <span class="font-mono font-bold text-[#111315] dark:text-[#F4EFF8]">{{ item.sellingPrice | number:'1.2-2' }}</span> ج.م
                            </div>
                            <div class="text-xs">
                              الإجمالي: <strong class="font-mono font-black text-sm text-amber-700 dark:text-[#F2BE45]">{{ item.lineTotal | number:'1.2-2' }}</strong>
                              <span class="text-[10px] text-amber-800 dark:text-[#D99B32] mr-0.5">ج.م</span>
                            </div>
                          </div>

                          <!-- Touch-Friendly Quantity Controls -->
                          <div class="inline-flex items-center bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] rounded-xl p-0.5 shadow-sm">
                            <button
                              type="button"
                              (click)="decrementItemQuantity(idx)"
                              class="min-w-[40px] min-h-[40px] rounded-lg bg-white dark:bg-[#1C1F23] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F4EFF8] text-lg font-bold flex items-center justify-center cursor-pointer transition-colors shadow-sm select-none mobile-qty-dec"
                              title="تقليل الكمية"
                              aria-label="تقليل الكمية"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min="1"
                              [value]="item.quantity"
                              (input)="onQuantityInputChange(idx, $event)"
                              (change)="onQuantityInputChange(idx, $event)"
                              class="w-12 text-center bg-transparent text-amber-700 dark:text-[#F2BE45] font-black font-mono text-sm focus:outline-none mobile-qty-input"
                              aria-label="كمية البيع"
                            />
                            <button
                              type="button"
                              (click)="incrementItemQuantity(idx)"
                              class="min-w-[40px] min-h-[40px] rounded-lg bg-white dark:bg-[#1C1F23] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F4EFF8] text-lg font-bold flex items-center justify-center cursor-pointer transition-colors shadow-sm select-none mobile-qty-inc"
                              title="زيادة الكمية"
                              aria-label="زيادة الكمية"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    }
                  </div>
                }
              </div>

              <!-- Bottom Cart Actions Bar -->
              <div class="p-2.5 border-t border-[#D0DCD2] dark:border-[#2D3339] bg-[#F8FAF8] dark:bg-[#25292E]/40 flex flex-wrap items-center justify-between gap-2 flex-shrink-0">
                <button
                  type="button"
                  (click)="confirmClearCart()"
                  [disabled]="cart().length === 0"
                  class="flex-1 sm:flex-none min-h-[40px] px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 active:bg-red-800 text-white text-xs font-bold transition-colors disabled:opacity-40 cursor-pointer shadow-sm text-center"
                >
                  إفراغ السلة
                </button>

                <div class="flex flex-wrap items-center gap-2 flex-1 sm:flex-none justify-end">
                  <!-- Print Receipt Button (DEC-07) -->
                  <button
                    type="button"
                    id="print-pos-receipt-btn"
                    (click)="printCurrentReceipt()"
                    [disabled]="cart().length === 0"
                    class="flex-1 sm:flex-none min-h-[40px] px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition-all shadow-sm disabled:opacity-40 cursor-pointer flex items-center justify-center gap-1.5"
                    title="طباعة إيصال الفاتورة الحالية (دون إتمام أو إلغاء البيع)"
                  >
                    <svg class="w-4 h-4 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/>
                    </svg>
                    <span>طباعة الإيصال</span>
                  </button>

                  <button
                    type="button"
                    (click)="saveDraft()"
                    [disabled]="cart().length === 0 || isSavingDraft() || isSaleCompleted()"
                    class="flex-1 sm:flex-none min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors shadow-sm disabled:opacity-40 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                    title="حفظ المسودة في السيرفر دون خصم المخزون (F6)"
                  >
                    @if (isSavingDraft()) {
                      <span class="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    } @else {
                      <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
                      </svg>
                    }
                    <span>حفظ كمسودة</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- RIGHT PANEL (Col 9-12): Totals, Payment Tender Splitting & Complete Sale -->
          <div class="lg:col-span-4 flex flex-col gap-3 min-h-0">
            <div class="flex-1 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm p-3.5 sm:p-5 flex flex-col justify-between lg:overflow-y-auto">
              <!-- Financial Summary Header -->
              <div class="space-y-4">
                <div class="border-b border-[#D0DCD2] dark:border-[#2D3339] pb-3">
                  <p class="text-xs text-[#555E57] dark:text-[#B9AFC2] font-medium">المبلغ الإجمالي النهائي (Zero Tax - REQ-POS-04)</p>
                  <div class="flex items-baseline justify-between mt-1">
                    <span class="text-3xl sm:text-4xl font-black text-amber-700 dark:text-[#F2BE45] font-mono tracking-tight">
                      {{ grandTotal() | number:'1.2-2' }}
                    </span>
                    <span class="text-sm font-bold text-amber-800 dark:text-[#D99B32]">ج.م</span>
                  </div>
                  <p class="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold mt-0.5">ضريبة المبيعات: 0.00 ج.م (0% معتمد)</p>
                </div>

                <!-- Payment Method Selector & Tender Splitting Form -->
                <div class="space-y-3 my-3">
                  <!-- Segmented Payment Method Selector -->
                  <div>
                    <label class="text-xs font-bold text-[#111315] dark:text-[#F4EFF8] mb-1.5 flex items-center justify-between">
                      <span>طريقة السداد:</span>
                      <span class="text-[10px] font-semibold text-amber-700 dark:text-[#D99B32]">
                        {{ paymentMode() === 'Cash' ? 'سداد فوري نقداً' : paymentMode() === 'ElectronicWallet' ? 'سداد فوري محفظة' : 'دفع مجزأ' }}
                      </span>
                    </label>

                    <div class="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F3F5F3] dark:bg-[#16191D] border border-[#D0DCD2] dark:border-[#2D3339]">
                      <!-- Cash (نقداً) -->
                      <button
                        type="button"
                        (click)="selectPaymentMode('Cash')"
                        [ngClass]="paymentMode() === 'Cash' ? 'bg-[#F2BE45] text-[#1C1426] font-bold shadow-sm' : 'text-[#555E57] dark:text-[#B9AFC2] hover:text-[#111315] dark:hover:text-[#F4EFF8] hover:bg-white dark:hover:bg-[#25292E]'"
                        class="min-h-[44px] py-2 px-1 rounded-lg text-xs transition-all flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer select-none text-center"
                      >
                        <span class="truncate">نقداً</span>
                      </button>

                      <!-- Electronic Wallet (فودافون كاش) -->
                      <button
                        type="button"
                        (click)="selectPaymentMode('ElectronicWallet')"
                        [ngClass]="paymentMode() === 'ElectronicWallet' ? 'bg-blue-600 text-white font-bold shadow-sm' : 'text-[#555E57] dark:text-[#B9AFC2] hover:text-[#111315] dark:hover:text-[#F4EFF8] hover:bg-white dark:hover:bg-[#25292E]'"
                        class="min-h-[44px] py-2 px-1 rounded-lg text-xs transition-all flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer select-none text-center"
                      >
                        <span class="truncate text-[11px] sm:text-xs">فودافون كاش</span>
                      </button>

                      <!-- Split Payment (دفع مختلط) -->
                      <button
                        type="button"
                        (click)="selectPaymentMode('Split')"
                        [ngClass]="paymentMode() === 'Split' ? 'bg-purple-600 text-white font-bold shadow-sm' : 'text-[#555E57] dark:text-[#B9AFC2] hover:text-[#111315] dark:hover:text-[#F4EFF8] hover:bg-white dark:hover:bg-[#25292E]'"
                        class="min-h-[44px] py-2 px-1 rounded-lg text-xs transition-all flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer select-none text-center"
                      >
                        <span class="truncate text-[11px] sm:text-xs">دفع مختلط</span>
                      </button>
                    </div>
                  </div>

                  <!-- Single Payment Mode: Cash (Automatic - No Manual Entry) -->
                  @if (paymentMode() === 'Cash') {
                    <div class="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700/50 flex items-center justify-between text-xs animate-fade-in">
                      <div>
                        <p class="font-bold text-emerald-900 dark:text-[#F4EFF8]">سداد نقدي كامل (تلقائي)</p>
                        <p class="text-[10px] text-emerald-700 dark:text-[#B9AFC2]">يُسجل كامل المبلغ نقداً عند الحفظ دون إدخال يدوي</p>
                      </div>
                      <div class="text-left font-mono font-bold text-emerald-700 dark:text-[#4ADE80] text-sm">
                        {{ grandTotal() | number:'1.2-2' }} ج.م
                      </div>
                    </div>
                  }

                  <!-- Single Payment Mode: Electronic Wallet (Automatic - No Manual Entry) -->
                  @if (paymentMode() === 'ElectronicWallet') {
                    <div class="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-300 dark:border-blue-700/50 flex items-center justify-between text-xs animate-fade-in">
                      <div>
                        <p class="font-bold text-blue-900 dark:text-[#F4EFF8]">سداد فودافون كاش / محفظة (تلقائي)</p>
                        <p class="text-[10px] text-blue-700 dark:text-[#B9AFC2]">يُسجل كامل المبلغ بالمحفظة دون إدخال يدوي</p>
                      </div>
                      <div class="text-left font-mono font-bold text-blue-700 dark:text-[#60A5FA] text-sm">
                        {{ grandTotal() | number:'1.2-2' }} ج.م
                      </div>
                    </div>
                  }

                  <!-- Split Payment Mode: Manual Amount Entry -->
                  @if (paymentMode() === 'Split') {
                    <div class="space-y-2.5 p-3 rounded-xl bg-[#F8FAF8] dark:bg-[#16191D]/70 border border-[#D0DCD2] dark:border-[#2D3339] animate-fade-in">
                      <!-- Cash Split Input -->
                      <div>
                        <label for="splitCashInput" class="block text-xs text-[#555E57] dark:text-[#B9AFC2] mb-1 font-medium">
                          المبلغ المدفوع نقداً (Cash):
                        </label>
                        <div class="relative flex items-center">
                          <input
                            id="splitCashInput"
                            type="number"
                            min="0"
                            step="0.01"
                            [ngModel]="splitCashInput()"
                            (ngModelChange)="onSplitCashChange($event)"
                            (input)="onSplitCashChange($any($event.target).value)"
                            placeholder="0.00"
                            class="w-full min-h-[42px] rounded-lg bg-white dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F4EFF8] pl-3 pr-9 py-2 text-sm font-bold font-mono focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
                          />
                          <span class="absolute right-2.5 text-xs text-amber-700 dark:text-[#D99B32] font-semibold pointer-events-none">ج.م</span>
                        </div>
                      </div>

                      <!-- Electronic Wallet Split Input -->
                      <div>
                        <label for="splitWalletInput" class="block text-xs text-[#555E57] dark:text-[#B9AFC2] mb-1 font-medium">
                          المبلغ المدفوع فودافون كاش (Wallet):
                        </label>
                        <div class="relative flex items-center">
                          <input
                            id="splitWalletInput"
                            type="number"
                            min="0"
                            step="0.01"
                            [ngModel]="splitWalletInput()"
                            (ngModelChange)="onSplitWalletChange($event)"
                            (input)="onSplitWalletChange($any($event.target).value)"
                            placeholder="0.00"
                            class="w-full min-h-[42px] rounded-lg bg-white dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F4EFF8] pl-3 pr-9 py-2 text-sm font-bold font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          <span class="absolute right-2.5 text-xs text-blue-600 dark:text-[#60A5FA] font-semibold pointer-events-none">ج.م</span>
                        </div>
                      </div>
                    </div>
                  }

                  <!-- Real-time Dynamic Payment Summary -->
                  <div class="p-3 rounded-xl bg-[#F8FAF8] dark:bg-[#25292E]/60 border border-[#D0DCD2] dark:border-[#2D3339] space-y-2 text-xs">
                    <div class="flex items-center justify-between">
                      <span class="text-[#555E57] dark:text-[#B9AFC2]">إجمالي الفاتورة:</span>
                      <span class="font-bold font-mono text-[#111315] dark:text-[#F4EFF8]">{{ grandTotal() | number:'1.2-2' }} ج.م</span>
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-[#555E57] dark:text-[#B9AFC2]">إجمالي المدفوع:</span>
                      <span class="font-bold font-mono text-[#111315] dark:text-[#F4EFF8]">{{ paidAmount() | number:'1.2-2' }} ج.م</span>
                    </div>
                    <div class="flex items-center justify-between pt-1.5 border-t border-[#D0DCD2] dark:border-[#2D3339]">
                      <span class="text-[#555E57] dark:text-[#B9AFC2]">المتبقي (آجل):</span>
                      <span
                        [ngClass]="remainingAmount() > 0 ? 'text-amber-700 dark:text-[#F59E0B] font-bold' : 'text-emerald-700 dark:text-[#4ADE80] font-bold'"
                        class="font-mono text-sm"
                      >
                        {{ remainingAmount() | number:'1.2-2' }} ج.م
                      </span>
                    </div>
                  </div>

                  <!-- Overpayment Error Alert -->
                  @if (isOverpaid()) {
                    <div class="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-[#EF4444] text-xs text-red-700 dark:text-[#FCA5A5] flex items-center gap-2 animate-fade-in">
                      <svg class="w-4 h-4 text-red-600 dark:text-[#EF4444] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      <span>المبلغ المدفوع يتجاوز إجمالي الفاتورة! يرجى تصحيح المبالغ.</span>
                    </div>
                  }

                  <!-- Split Validation Hint -->
                  @if (paymentMode() === 'Split' && paidAmount() === 0 && grandTotal() > 0) {
                    <div class="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-[#D99B32] text-xs text-amber-800 dark:text-[#FCD34D] flex items-center gap-2">
                      <svg class="w-4 h-4 text-amber-600 dark:text-[#D99B32] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      <span>يرجى إدخال مبلغ مدفوع موجب لوسيلة واحدة على الأقل.</span>
                    </div>
                  }
                </div>
              </div>

              <!-- Complete Sale Checkout Button [F10] -->
              <div class="pt-4 border-t border-[#D0DCD2] dark:border-[#2D3339] space-y-2.5">
                <button
                  type="button"
                  id="complete-sale-btn"
                  (click)="completeCheckout()"
                  [disabled]="isCheckoutDisabled()"
                  class="w-full min-h-[50px] py-3.5 px-4 rounded-xl text-sm sm:text-base font-black text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer text-center"
                >
                  @if (!pwaService.isOnline()) {
                    <span class="inline-flex items-center gap-1.5">
                      <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      <span>غير متصل بالإنترنت - إتمام البيع معطل</span>
                    </span>
                  } @else if (isCompletingSale()) {
                    <span class="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>جاري إتمام البيع وخصم المخزون...</span>
                  } @else if (isSaleCompleted()) {
                    <span class="inline-flex items-center gap-1.5">
                      <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                      </svg>
                      <span>تم إتمام البيع - إعادة طباعة الإيصال</span>
                    </span>
                  } @else {
                    <span>إتمام البيع وطباعة الإيصال (F10)</span>
                  }
                </button>

                @if (isSaleCompleted() && lastCompletedInvoiceNumber()) {
                  <div class="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-xs text-emerald-800 dark:text-[#BBF7D0] flex items-center justify-between">
                    <span class="font-bold">رقم الفاتورة المكتملة:</span>
                    <div class="inline-flex items-center gap-1 font-mono text-amber-700 dark:text-[#F2BE45]">
                      <span>{{ lastCompletedInvoiceNumber() }}</span>
                      <app-copy-invoice-button [invoiceNumber]="lastCompletedInvoiceNumber()!" />
                    </div>
                  </div>
                }

                <div class="flex items-center justify-between text-[11px] text-[#555E57] dark:text-[#B9AFC2] px-1">
                  <span>يخصم المخزون ذرياً</span>
                  <span class="text-emerald-700 dark:text-emerald-400 font-semibold">إيصال حراري 80مم معتمد</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      }

      <!-- Active Drafts Drawer Component -->
      <app-active-drafts-drawer
        [isOpen]="draftsDrawerOpen()"
        (closed)="closeDraftsDrawer()"
        (selectDraft)="resumeDraft($event)"
      />

      <!-- Simple Receipt Modal Component (DEC-07) -->
      <app-simple-receipt-modal
        #receiptModalRef
        [isOpen]="receiptModalOpen()"
        [receipt]="completedReceipt()"
        [isCompletedSale]="isSaleCompleted()"
        (closed)="closeReceiptModal()"
        (newSale)="startNewSaleTransaction()"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PosCashierRegisterComponent implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly posService = inject(PosService);
  private readonly productsService = inject(ProductsService);
  private readonly inventoryService = inject(InventoryService);
  private readonly toastService = inject(ToastService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly sessionRestoration = inject(SessionRestorationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly printManager = inject(PrintManagerService);
  readonly pwaService = inject(PwaService);

  private readonly productStockCache = new Map<number, number>();

  private routeSubscription?: Subscription;
  readonly isLoadingDraft = signal<boolean>(false);

  readonly barcodeInputRef = viewChild<ElementRef<HTMLInputElement>>('barcodeInput');
  readonly lookupSearchRef = viewChild<ProductSearchComponent>('lookupSearch');
  readonly invoiceSearchRef = viewChild<ProductSearchComponent>('invoiceSearch');
  readonly receiptModalRef = viewChild<SimpleReceiptModalComponent>('receiptModalRef');

  // Sale Completion State (Preserves Completed Sale Without Duplicate Submissions)
  readonly isSaleCompleted = signal<boolean>(false);
  readonly lastCompletedInvoiceId = signal<number | null>(null);
  readonly lastCompletedInvoiceNumber = signal<string | null>(null);
  readonly receiptPrintError = signal<string | null>(null);
  readonly isRetryingPrint = signal<boolean>(false);
  readonly isSubmittingCheckout = signal<boolean>(false);

  onUnknownBarcode(code: string): void {
    // Invariant: Never create a product on unknown barcode
  }

  // Terminal State Signals
  readonly posMode = signal<PosMode>('Invoice');
  readonly scannedLookupItem = signal<LookupProductDisplay | null>(null);
  readonly isProcessingScan = signal<boolean>(false);
  readonly cart = signal<CartLineItem[]>([]);
  readonly currentDraftId = signal<number | null>(null);
  readonly currentDraftInvoiceNumber = signal<string | null>(null);
  readonly selectedCustomer = signal<CustomerLookupDto | null>(null);

  // Store Industry Profile State (Multi-Industry Resolution)
  readonly storeProfile = signal<StoreIndustryProfileDto | null>(null);
  readonly profileLoaded = signal<boolean>(false);
  readonly priceLookupPlaceholder = computed(() => {
    const profile = this.storeProfile();
    if (profile && profile.hasValidProfile) {
      return `امسح باركود المنتج بالماسح الضوئي أو اكتب اسمه (${profile.subtypeNameAr})...`;
    }
    return 'امسح باركود الصنف بالماسح الضوئي أو اكتب اسمه لمعاينة السعر والمواصفات...';
  });

  // Search & Scanner Signals
  readonly scannerQuery = signal<string>('');
  readonly productSearchResults = signal<ProductDto[]>([]);
  readonly customerSearchQuery = signal<string>('');
  readonly customerSearchResults = signal<CustomerLookupDto[]>([]);

  // Payment Mode and Tender State (Section 3 Redesign)
  readonly paymentMode = signal<PaymentMode>('Cash');
  readonly splitCashInput = signal<string>('');
  readonly splitWalletInput = signal<string>('');

  readonly splitCashAmount = computed(() => {
    const raw = this.splitCashInput().trim();
    if (!raw) return 0;
    const num = parseFloat(raw);
    return isNaN(num) || num < 0 ? 0 : Math.round(num * 100) / 100;
  });

  readonly splitWalletAmount = computed(() => {
    const raw = this.splitWalletInput().trim();
    if (!raw) return 0;
    const num = parseFloat(raw);
    return isNaN(num) || num < 0 ? 0 : Math.round(num * 100) / 100;
  });

  // Backward-compatible computed signals for cashAmount and walletAmount
  readonly cashAmount = computed(() => {
    if (this.paymentMode() === 'Cash') return this.grandTotal();
    if (this.paymentMode() === 'Split') return this.splitCashAmount();
    return 0;
  });

  readonly walletAmount = computed(() => {
    if (this.paymentMode() === 'ElectronicWallet') return this.grandTotal();
    if (this.paymentMode() === 'Split') return this.splitWalletAmount();
    return 0;
  });

  // Processing & Modal Signals
  readonly isSavingDraft = signal<boolean>(false);
  readonly isCompletingSale = this.posService.isCompletingSale;
  readonly activeDraftsCount = this.posService.activeDraftsCount;
  readonly draftsDrawerOpen = signal<boolean>(false);
  readonly receiptModalOpen = signal<boolean>(false);
  readonly completedReceipt = signal<SimpleSalesReceiptDto | null>(null);

  // Computed Financial Metrics
  readonly grandTotal = computed(() => {
    return Math.round(this.cart().reduce((acc, curr) => acc + curr.lineTotal, 0) * 100) / 100;
  });

  readonly totalUnitsCount = computed(() => {
    return this.cart().reduce((acc, curr) => acc + curr.quantity, 0);
  });

  readonly paidAmount = computed(() => {
    if (this.paymentMode() === 'Cash' || this.paymentMode() === 'ElectronicWallet') {
      return this.grandTotal();
    }
    return Math.round((this.splitCashAmount() + this.splitWalletAmount()) * 100) / 100;
  });

  readonly remainingAmount = computed(() => {
    const rem = this.grandTotal() - this.paidAmount();
    return rem > 0 ? Math.round(rem * 100) / 100 : 0;
  });

  readonly isOverpaid = computed(() => {
    if (this.paymentMode() === 'Split') {
      return this.paidAmount() > this.grandTotal();
    }
    return false;
  });

  /**
   * Calculate expected remaining stock after completing the current invoice.
   * Expected Remaining Stock = Current Available Stock - Current Invoice Quantity
   */
  getExpectedStock(item: CartLineItem): number {
    const currentStock = typeof item.availableStock === 'number' ? item.availableStock : 0;
    const qty = typeof item.quantity === 'number' && !isNaN(item.quantity) && item.quantity > 0 ? item.quantity : 0;
    return currentStock - qty;
  }

  /**
   * Calculate shortage quantity when expected remaining stock drops below zero.
   */
  getShortageQuantity(item: CartLineItem): number {
    const expected = this.getExpectedStock(item);
    return expected < 0 ? Math.abs(expected) : 0;
  }

  /**
   * Fetches and updates physical stock for a specific product ID.
   * Reuses existing inventory API endpoint (/api/v1/inventory/by-product/{id}).
   * Unreceived catalog products (DEC-11 404) are treated as 0 physical stock.
   */
  fetchStockForProduct(productId: number): void {
    if (this.productStockCache.has(productId)) {
      const cachedStock = this.productStockCache.get(productId)!;
      this.updateCartItemStock(productId, cachedStock);
      return;
    }

    this.inventoryService.getStockByProductId(productId).subscribe({
      next: (stock) => {
        const qty = stock.availableQuantity;
        this.productStockCache.set(productId, qty);
        this.updateCartItemStock(productId, qty);
      },
      error: () => {
        this.productStockCache.set(productId, 0);
        this.updateCartItemStock(productId, 0);
      }
    });
  }

  private updateCartItemStock(productId: number, stock: number): void {
    this.cart.update((items) =>
      items.map((item) =>
        item.productId === productId ? { ...item, availableStock: stock } : item
      )
    );
  }

  constructor() {
    effect(() => {
      const currentCart = this.cart();
      const currentCustomer = this.selectedCustomer();
      const draftId = this.currentDraftId();
      if (currentCart.length > 0) {
        this.sessionRestoration.saveTemporaryCart({
          draftId: draftId,
          cart: currentCart,
          customer: currentCustomer
        });
      } else {
        if (!this.isCompletingSale()) {
          this.sessionRestoration.clearTemporaryCart();
        }
      }
    });
  }

  ngOnInit(): void {
    this.loadStoreIndustryProfile();
    this.posService.getActiveDrafts().subscribe();
    this.setupRouteDraftListener();
    const rawDraftId = this.route.snapshot.paramMap.get('draftId') || this.route.snapshot.queryParamMap.get('draftId');
    const newSale = this.route.snapshot.queryParamMap.get('newSale') === 'true';
    const mode = this.route.snapshot.queryParamMap.get('mode');

    if (mode === 'lookup') {
      this.posMode.set('PriceLookup');
    } else {
      this.posMode.set('Invoice');
    }

    if (!rawDraftId && !newSale) {
      const restored = this.restoreTemporaryCartIfAny();
      if (!restored) {
        this.restoreSessionDraftIfAny();
      }
    } else if (newSale && !rawDraftId) {
      this.cart.set([]);
      this.currentDraftId.set(null);
      this.currentDraftInvoiceNumber.set(null);
      this.isSaleCompleted.set(false);
      this.lastCompletedInvoiceId.set(null);
      this.lastCompletedInvoiceNumber.set(null);
      this.completedReceipt.set(null);
      this.receiptModalOpen.set(false);
    }
    this.focusScannerInput();
  }

  @HostListener('window:beforeunload')
  @HostListener('window:pagehide')
  persistCartOnUnload(): void {
    if (this.cart().length > 0 && !this.isSaleCompleted()) {
      this.sessionRestoration.saveTemporaryCart({
        draftId: this.currentDraftId(),
        cart: this.cart(),
        customer: this.selectedCustomer()
      });
    }
  }

  ngOnDestroy(): void {
    if (this.routeSubscription) {
      this.routeSubscription.unsubscribe();
    }
    // Save temporary recovery cart if non-empty and unsaved
    if (this.cart().length > 0) {
      this.sessionRestoration.saveTemporaryCart({
        draftId: this.currentDraftId(),
        cart: this.cart(),
        customer: this.selectedCustomer()
      });
    }
  }

  loadStoreIndustryProfile(): void {
    this.posService.getStoreIndustryProfile().subscribe({
      next: (profile) => {
        this.storeProfile.set(profile);
        this.profileLoaded.set(true);
      },
      error: () => {
        this.profileLoaded.set(true);
      }
    });
  }

  formatCapabilityName(code: string): string {
    const map: Record<string, string> = {
      ExpiryTracking: 'تتبع تواريخ الصلاحية',
      WeightScale: 'الموازين الإلكترونية',
      BarcodeScanning: 'مسح الباركود السريع',
      BatchTracking: 'تتبع التشغيلات (Batches)',
      QuickCheckout: 'البيع السريع',
      ProductVariants: 'إدارة المقاسات والألوان',
      SizeColorMatrix: 'مصفوفة المقاس واللون',
      PrescriptionReference: 'الروشتات الطبية',
      WarrantyTracking: 'إدارة الضمان',
      SerialNumberTracking: 'تتبع السيريال والـ IMEI',
      DeliveryNotes: 'أذونات التوصيل',
      KitchenOrders: 'أوامر المطبخ (KDS)',
      TableManagement: 'إدارة الطاولات والصالة',
      DeliveryOrders: 'الطلبات الخارجية والتوصيل'
    };
    return map[code] || code;
  }

  // Global Keyboard Shortcuts (F2: New Invoice/Toggle Mode, F6: Save Draft, F7: Toggle Drafts, F10: Checkout)
  @HostListener('window:keydown', ['$event'])
  handleGlobalShortcuts(event: KeyboardEvent): void {
    if (event.key === 'F2') {
      event.preventDefault();
      if (this.posMode() === 'PriceLookup') {
        if (this.scannedLookupItem()) {
          this.startNewInvoice(this.scannedLookupItem()!);
        } else {
          this.startNewInvoice();
        }
      } else {
        this.switchToPriceLookup();
      }
    } else if (event.key === 'F6') {
      event.preventDefault();
      this.saveDraft();
    } else if (event.key === 'F7') {
      event.preventDefault();
      this.openDraftsDrawer();
    } else if (event.key === 'F10') {
      event.preventDefault();
      this.completeCheckout();
    }
  }

  focusScannerInput(): void {
    setTimeout(() => {
      if (this.posMode() === 'PriceLookup') {
        this.lookupSearchRef()?.focusInput();
      } else {
        this.invoiceSearchRef()?.focusInput();
      }
      const el = this.barcodeInputRef()?.nativeElement;
      if (el) el.focus();
    }, 0);
  }

  onScannerQueryChange(value: string): void {
    this.scannerQuery.set(value);
  }

  handleScannerSubmit(event?: Event): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (this.isProcessingScan()) return;

    const query = this.scannerQuery().trim();
    if (!query) return;

    this.isProcessingScan.set(true);

    if (this.posMode() === 'PriceLookup') {
      this.executePriceLookup(query);
    } else {
      this.executeInvoiceScan(query);
    }
  }

  private executePriceLookup(query: string): void {
    this.posService.lookupBarcode(query).subscribe({
      next: (barcodeMatch) => {
        this.scannedLookupItem.set({
          productId: barcodeMatch.productId,
          productName: barcodeMatch.productName,
          barcodeNumber: barcodeMatch.barcodeNumber,
          sellingPrice: barcodeMatch.sellingPrice,
          categoryName: barcodeMatch.categoryName,
          supplierName: barcodeMatch.supplierName
        });
        this.playChirpSound();
        this.scannerQuery.set('');
        this.productSearchResults.set([]);
        this.isProcessingScan.set(false);
        this.focusScannerInput();
      },
      error: () => {
        // Fallback to name search in catalog
        this.productsService.getProducts(query).subscribe({
          next: (products) => {
            if (products.length === 0) {
              this.toastService.showError(`لم يتم العثور على أي عطر يطابق "${query}"`);
              this.scannedLookupItem.set(null);
              this.scannerQuery.set('');
              this.productSearchResults.set([]);
            } else if (products.length === 1) {
              const p = products[0];
              this.scannedLookupItem.set({
                productId: p.id,
                productName: p.name,
                barcodeNumber: p.barcodeNumber,
                sellingPrice: p.sellingPrice,
                categoryName: p.categoryName,
                supplierName: p.supplierName
              });
              this.playChirpSound();
              this.scannerQuery.set('');
              this.productSearchResults.set([]);
            } else {
              this.productSearchResults.set(products);
            }
            this.isProcessingScan.set(false);
            this.focusScannerInput();
          },
          error: () => {
            this.toastService.showError('فشل في استعلام سعر المنتج');
            this.isProcessingScan.set(false);
            this.focusScannerInput();
          }
        });
      }
    });
  }

  private executeInvoiceScan(query: string): void {
    this.posService.lookupBarcode(query).subscribe({
      next: (barcodeMatch) => {
        this.addProductByBarcode(barcodeMatch);
        this.scannerQuery.set('');
        this.productSearchResults.set([]);
        this.isProcessingScan.set(false);
        this.focusScannerInput();
      },
      error: () => {
        // Fallback to product name search in catalog
        this.productsService.getProducts(query).subscribe({
          next: (products) => {
            if (products.length === 0) {
              this.toastService.showError(`لم يتم العثور على أي عطر يطابق "${query}"`);
              this.scannerQuery.set('');
              this.productSearchResults.set([]);
            } else if (products.length === 1) {
              this.addProductToCart(products[0]);
              this.scannerQuery.set('');
              this.productSearchResults.set([]);
            } else {
              this.productSearchResults.set(products);
            }
            this.isProcessingScan.set(false);
            this.focusScannerInput();
          },
          error: () => {
            this.toastService.showError('فشل في استعلام المنتج');
            this.isProcessingScan.set(false);
            this.focusScannerInput();
          }
        });
      }
    });
  }

  selectLookupProduct(p: ProductDto): void {
    this.scannedLookupItem.set({
      productId: p.id,
      productName: p.name,
      barcodeNumber: p.barcodeNumber,
      sellingPrice: p.sellingPrice,
      categoryName: p.categoryName,
      supplierName: p.supplierName
    });
    this.playChirpSound();
    this.scannerQuery.set('');
    this.productSearchResults.set([]);
    this.focusScannerInput();
  }

  startNewInvoice(initialProduct?: LookupProductDisplay): void {
    this.posMode.set('Invoice');
    this.currentDraftId.set(null);
    this.currentDraftInvoiceNumber.set(null);
    this.isSaleCompleted.set(false);
    this.lastCompletedInvoiceId.set(null);
    this.lastCompletedInvoiceNumber.set(null);
    this.completedReceipt.set(null);
    this.selectedCustomer.set(null);
    this.cart.set([]);
    this.setFullCash();
    this.sessionRestoration.clearActiveDraft();
    this.sessionRestoration.clearTemporaryCart();
    this.router.navigate(['/pos'], { replaceUrl: true });
    this.scannedLookupItem.set(null);
    this.scannerQuery.set('');
    this.productSearchResults.set([]);

    if (initialProduct) {
      this.addProductDetails(
        initialProduct.productId,
        initialProduct.productName,
        initialProduct.barcodeNumber || null,
        initialProduct.sellingPrice
      );
    }

    this.toastService.showSuccess('تم بدء فاتورة جديدة بنجاح. الماسح الضوئي جاهز للإضافة التلقائية');
    this.focusScannerInput();
  }

  switchToPriceLookup(): void {
    this.posMode.set('PriceLookup');
    this.scannedLookupItem.set(null);
    this.scannerQuery.set('');
    this.productSearchResults.set([]);
    this.focusScannerInput();
  }

  addProductByBarcode(b: { productId: number; productName: string; barcodeNumber: string; sellingPrice: number }): void {
    this.addProductDetails(b.productId, b.productName, b.barcodeNumber, b.sellingPrice);
  }

  addProductToCart(product: ProductDto): void {
    this.addProductDetails(product.id, product.name, product.barcodeNumber, product.sellingPrice);
    this.scannerQuery.set('');
    this.productSearchResults.set([]);
  }

  private clearCompletedSaleStateIfAny(): void {
    if (this.isSaleCompleted()) {
      this.isSaleCompleted.set(false);
      this.lastCompletedInvoiceId.set(null);
      this.lastCompletedInvoiceNumber.set(null);
      this.completedReceipt.set(null);
      this.currentDraftId.set(null);
      this.currentDraftInvoiceNumber.set(null);
      this.sessionRestoration.clearActiveDraft();
      this.sessionRestoration.clearTemporaryCart();
    }
  }

  private addProductDetails(id: number, name: string, barcode: string | null, price: number): void {
    if (this.isSaleCompleted()) {
      // Prior sale was completed; starting a new sale transaction automatically
      this.isSaleCompleted.set(false);
      this.lastCompletedInvoiceId.set(null);
      this.lastCompletedInvoiceNumber.set(null);
      this.completedReceipt.set(null);
      this.currentDraftId.set(null);
      this.currentDraftInvoiceNumber.set(null);
      this.cart.set([]);
      this.selectedCustomer.set(null);
      this.setFullCash();
      this.sessionRestoration.clearActiveDraft();
      this.sessionRestoration.clearTemporaryCart();
      this.router.navigate(['/pos'], { replaceUrl: true });
    }

    const existingIndex = this.cart().findIndex((i) => i.productId === id);

    if (existingIndex >= 0) {
      // Duplicate Line Item Aggregation (DEC-05 / REQ-POS-03)
      this.cart.update((items) => {
        const copy = [...items];
        const existing = copy[existingIndex];
        const updatedQty = existing.quantity + 1;
        copy[existingIndex] = {
          ...existing,
          quantity: updatedQty,
          lineTotal: updatedQty * existing.sellingPrice
        };
        return copy;
      });
      this.toastService.showInfo(`تمت زيادة كمية "${name}" في السلة (${this.cart()[existingIndex].quantity})`);
    } else {
      // Append new line with unit selling price and initial stock
      const initialStock = this.productStockCache.get(id);
      const newLine: CartLineItem = {
        productId: id,
        productName: name,
        barcodeNumber: barcode,
        sellingPrice: price,
        quantity: 1,
        lineTotal: price,
        availableStock: initialStock
      };
      this.cart.update((items) => [newLine, ...items]);
      this.toastService.showSuccess(`تمت إضافة "${name}" إلى السلة`);

      if (initialStock === undefined) {
        this.fetchStockForProduct(id);
      }
    }

    this.playChirpSound();
    this.focusScannerInput();
  }

  incrementItemQuantity(index: number): void {
    this.clearCompletedSaleStateIfAny();
    this.cart.update((items) => {
      const copy = [...items];
      const item = copy[index];
      const newQty = item.quantity + 1;
      copy[index] = { ...item, quantity: newQty, lineTotal: newQty * item.sellingPrice };
      return copy;
    });
  }

  decrementItemQuantity(index: number): void {
    this.clearCompletedSaleStateIfAny();
    const item = this.cart()[index];
    if (item.quantity <= 1) {
      this.removeCartItem(index);
    } else {
      this.cart.update((items) => {
        const copy = [...items];
        const newQty = item.quantity - 1;
        copy[index] = { ...item, quantity: newQty, lineTotal: newQty * item.sellingPrice };
        return copy;
      });
    }
  }

  onQuantityInputChange(index: number, event: Event): void {
    this.clearCompletedSaleStateIfAny();
    const input = event.target as HTMLInputElement;
    const qty = parseInt(input.value, 10);
    if (!isNaN(qty) && qty > 0) {
      this.cart.update((items) => {
        const copy = [...items];
        const item = copy[index];
        copy[index] = { ...item, quantity: qty, lineTotal: qty * item.sellingPrice };
        return copy;
      });
    } else if (event.type === 'change') {
      this.removeCartItem(index);
    }
  }

  removeCartItem(index: number): void {
    this.clearCompletedSaleStateIfAny();
    this.cart.update((items) => items.filter((_, i) => i !== index));
  }

  async confirmClearCart(): Promise<void> {
    if (this.cart().length > 0) {
      const confirmed = await this.confirmationService.confirm({
        title: 'تأكيد إفراغ السلة',
        message: 'هل أنت متأكد من رغبتك في تفريغ سلة المبيعات الحالية بالكامل؟',
        confirmText: 'نعم، أفرغ السلة',
        cancelText: 'تراجع',
        variant: 'warning'
      });
      if (!confirmed) return;
    }
    this.clearCart();
  }

  clearCart(): void {
    this.cart.set([]);
    this.currentDraftId.set(null);
    this.currentDraftInvoiceNumber.set(null);
    this.isSaleCompleted.set(false);
    this.lastCompletedInvoiceId.set(null);
    this.lastCompletedInvoiceNumber.set(null);
    this.completedReceipt.set(null);
    this.router.navigate(['/pos'], { replaceUrl: true });
    this.paymentMode.set('Cash');
    this.splitCashInput.set('');
    this.splitWalletInput.set('');
    this.selectedCustomer.set(null);
    this.sessionRestoration.clearActiveDraft();
    this.sessionRestoration.clearTemporaryCart();
    this.toastService.showInfo('تم تفريغ سلة المبيعات');
    this.focusScannerInput();
  }

  // Payment Mode & Tender Splitting Controls
  selectPaymentMode(mode: PaymentMode): void {
    this.paymentMode.set(mode);
  }

  setFullCash(): void {
    this.selectPaymentMode('Cash');
  }

  setFullWallet(): void {
    this.selectPaymentMode('ElectronicWallet');
  }

  onSplitCashChange(val: string): void {
    this.splitCashInput.set(val || '');
  }

  onSplitWalletChange(val: string): void {
    this.splitWalletInput.set(val || '');
  }

  onCashAmountChange(val: number): void {
    this.paymentMode.set('Split');
    this.splitCashInput.set(val != null && val > 0 ? val.toString() : '');
  }

  onWalletAmountChange(val: number): void {
    this.paymentMode.set('Split');
    this.splitWalletInput.set(val != null && val > 0 ? val.toString() : '');
  }

  // Customer Association (DEC-08)
  onCustomerSearchChange(query: string): void {
    this.customerSearchQuery.set(query);
    if (!query || query.trim().length < 2) {
      this.customerSearchResults.set([]);
      return;
    }

    this.posService.lookupCustomers(query).subscribe({
      next: (results) => this.customerSearchResults.set(results),
      error: () => this.customerSearchResults.set([])
    });
  }

  selectCustomer(customer: CustomerLookupDto): void {
    this.selectedCustomer.set(customer);
    this.customerSearchQuery.set('');
    this.customerSearchResults.set([]);
    this.toastService.showSuccess(`تم ربط العميل "${customer.name}" بالفاتورة`);
  }

  clearCustomer(): void {
    this.selectedCustomer.set(null);
  }

  // Draft Operations (DEC-04)
  saveDraft(): void {
    if (this.cart().length === 0 || this.isSavingDraft()) return;

    this.isSavingDraft.set(true);
    const draftItems = this.cart().map((i) => ({ productId: i.productId, quantitySold: i.quantity }));
    const draftId = this.currentDraftId();

    if (draftId) {
      this.posService.updateDraft(draftId, { customerId: this.selectedCustomer()?.id, items: draftItems }).subscribe({
        next: (updated) => {
          this.isSavingDraft.set(false);
          this.currentDraftInvoiceNumber.set(updated.invoiceNumber);
          this.toastService.showSuccess(`تم تحديث المسودة (${updated.invoiceNumber}) في السيرفر`);
        },
        error: (err) => {
          this.isSavingDraft.set(false);
          this.toastService.showError(err.parsedError?.detail || 'فشل في تحديث المسودة');
        }
      });
    } else {
      this.posService.createDraft({ customerId: this.selectedCustomer()?.id, items: draftItems }).subscribe({
        next: (created) => {
          this.isSavingDraft.set(false);
          this.currentDraftId.set(created.id);
          this.currentDraftInvoiceNumber.set(created.invoiceNumber);
          this.sessionRestoration.saveSnapshot('/pos', undefined, created.id);
          this.toastService.showSuccess(`تم حفظ المسودة (${created.invoiceNumber}) في السيرفر`);
        },
        error: (err) => {
          this.isSavingDraft.set(false);
          this.toastService.showError(err.parsedError?.detail || 'فشل في حفظ المسودة');
        }
      });
    }
  }

  openDraftsDrawer(): void {
    this.draftsDrawerOpen.set(true);
  }

  closeDraftsDrawer(): void {
    this.draftsDrawerOpen.set(false);
  }

  resumeDraft(draftId: number): void {
    this.isLoadingDraft.set(true);
    this.posService.getDraftById(draftId).subscribe({
      next: (draft) => {
        this.isLoadingDraft.set(false);
        this.currentDraftId.set(draft.id);
        this.currentDraftInvoiceNumber.set(draft.invoiceNumber);

        if (draft.customerId && draft.customerName) {
          this.selectedCustomer.set({
            id: draft.customerId,
            name: draft.customerName,
            phoneNumber: draft.customerPhoneNumber || '',
            outstandingBalance: 0
          });
        } else {
          this.selectedCustomer.set(null);
        }

        const lines: CartLineItem[] = draft.items.map((i) => ({
          productId: i.productId,
          productName: i.productName,
          barcodeNumber: i.barcodeNumber || null,
          sellingPrice: i.sellingPricePerUnit,
          quantity: i.quantitySold,
          lineTotal: i.lineTotal,
          availableStock: this.productStockCache.get(i.productId)
        }));

        this.cart.set(lines);
        for (const item of lines) {
          if (item.availableStock === undefined) {
            this.fetchStockForProduct(item.productId);
          }
        }
        this.setFullCash();
        this.posMode.set('Invoice');
        this.closeDraftsDrawer();
        this.sessionRestoration.saveSnapshot('/pos', undefined, draft.id);

        const currentUrl = this.router.url;
        if (!currentUrl.includes('/pos/' + draft.id) && !currentUrl.includes('draftId=' + draft.id)) {
          this.router.navigate(['/pos', draft.id], { replaceUrl: true });
        }

        this.toastService.showSuccess('تم استئناف المسودة ' + draft.invoiceNumber);
        this.focusScannerInput();
      },
      error: (err) => {
        this.isLoadingDraft.set(false);
        const detail = err?.parsedError?.detail || 'فشل في تحميل المسودة المحددة';
        this.toastService.showError(detail);
        this.router.navigate(['/pos'], { replaceUrl: true });
      }
    });
  }

  // Complete Sale Checkout
  isCheckoutDisabled(): boolean {
    if (!this.pwaService.isOnline()) {
      return true;
    }
    if (this.cart().length === 0 || this.isCompletingSale() || this.isSubmittingCheckout()) {
      return true;
    }
    if (this.paymentMode() === 'Split') {
      return this.isOverpaid() || this.paidAmount() <= 0;
    }
    return this.grandTotal() <= 0;
  }

  printCurrentReceipt(): void {
    if (this.cart().length === 0) return;

    const receipt: SimpleSalesReceiptDto = {
      storeName: this.auth.activeStore()?.storeName || 'MONO',
      invoiceNumber: this.currentDraftInvoiceNumber() || (this.currentDraftId() ? `DFT-${this.currentDraftId()}` : 'إيصال مبدئي (غير معتمد)'),
      dateTimeLocal: this.getCairoNowFormatted(),
      items: this.cart().map((item) => ({
        productName: item.productName,
        quantity: item.quantity,
        unitSellingPrice: item.sellingPrice
      })),
      totalAmount: this.grandTotal(),
      paidAmount: this.paymentMode() === 'Cash' ? this.grandTotal() : this.paidAmount(),
      remainingAmount: this.remainingAmount()
    };

    this.completedReceipt.set(receipt);
    this.receiptModalOpen.set(true);

    setTimeout(() => {
      this.receiptModalRef()?.printReceipt(() => {
        // Safe callback when Windows print dialog closes (printed or cancelled)
        if (!this.isSaleCompleted()) {
          this.receiptModalOpen.set(false);
          this.focusScannerInput();
        }
      });
    }, 100);
  }

  completeCheckout(): void {
    if (!this.pwaService.isOnline()) {
      this.toastService.showError('تعذر إتمام عملية البيع: لا يوجد اتصال بالإنترنت. لحماية سلامة المخزون والعمليات المالية، يتطلب إتمام الدفع اتصالاً نشطاً.');
      return;
    }
    if (this.isSubmittingCheckout()) {
      return;
    }
    if (this.isCheckoutDisabled()) return;

    // Prevent duplicate sale submissions if already completed
    if (this.isSaleCompleted()) {
      this.receiptModalOpen.set(true);
      return;
    }

    this.isSubmittingCheckout.set(true);

    // Build multi-tender payments list strictly according to contract
    const payments: PaymentInput[] = [];

    if (this.paymentMode() === 'Cash') {
      const fullAmount = this.grandTotal();
      if (fullAmount > 0) {
        payments.push({ amount: fullAmount, paymentMethod: 'Cash' });
      }
    } else if (this.paymentMode() === 'ElectronicWallet') {
      const fullAmount = this.grandTotal();
      if (fullAmount > 0) {
        payments.push({ amount: fullAmount, paymentMethod: 'ElectronicWallet' });
      }
    } else {
      // Split payment mode: ONLY positive amounts are added!
      if (this.splitCashAmount() > 0) {
        payments.push({ amount: this.splitCashAmount(), paymentMethod: 'Cash' });
      }
      if (this.splitWalletAmount() > 0) {
        payments.push({ amount: this.splitWalletAmount(), paymentMethod: 'ElectronicWallet' });
      }
    }

    const draftItems = this.cart().map((i) => ({ productId: i.productId, quantitySold: i.quantity }));
    const draftId = this.currentDraftId();

    if (draftId) {
      // Update draft items first then complete
      this.posService.updateDraft(draftId, { customerId: this.selectedCustomer()?.id, items: draftItems }).subscribe({
        next: () => this.executeSaleCompletion(draftId, payments),
        error: (err) => {
          this.isSubmittingCheckout.set(false);
          this.toastService.showError(err.parsedError?.detail || 'فشل في تحديث بيانات البيع');
        }
      });
    } else {
      // Create draft first then complete
      this.posService.createDraft({ customerId: this.selectedCustomer()?.id, items: draftItems }).subscribe({
        next: (created) => {
          this.currentDraftId.set(created.id);
          this.executeSaleCompletion(created.id, payments);
        },
        error: (err) => {
          this.isSubmittingCheckout.set(false);
          this.toastService.showError(err.parsedError?.detail || 'فشل في تسجيل عملية البيع');
        }
      });
    }
  }

  private executeSaleCompletion(draftId: number, payments: PaymentInput[]): void {
    this.posService.completeSale(draftId, { payments }).subscribe({
      next: (completed) => {
        // 1. Transaction confirmed by backend
        this.lastCompletedInvoiceId.set(completed.id);
        this.lastCompletedInvoiceNumber.set(completed.invoiceNumber);
        this.isSaleCompleted.set(true);
        this.receiptPrintError.set(null);

        // Draft is completed into an official sales invoice; clear active draft references
        this.currentDraftId.set(null);
        this.currentDraftInvoiceNumber.set(null);
        this.sessionRestoration.clearActiveDraft();
        this.sessionRestoration.clearTemporaryCart();

        // 2. Fetch 9-field simple receipt (DEC-07) and trigger thermal print
        this.posService.getSimpleReceipt(completed.id).subscribe({
          next: (receipt) => {
            this.isSubmittingCheckout.set(false);
            this.completedReceipt.set(receipt);
            this.receiptModalOpen.set(true);

            // Attempt thermal print automatically
            try {
              setTimeout(() => {
                const jobTitle = `فاتورة-${completed.invoiceNumber}`;
                this.printManager.printThermalReceipt('thermal-receipt-isolated-container', undefined, jobTitle);
              }, 50);
            } catch (err) {
              console.error('Thermal print error:', err);
              this.receiptPrintError.set(`نجحت عملية البيع برقم (${completed.invoiceNumber})، ولكن تعذرت طباعة الإيصال.`);
              this.toastService.showWarning('نجحت عملية البيع ولكن تعذرت طباعة الإيصال');
              return;
            }

            this.toastService.showSuccess(`تم إتمام الفاتورة (${completed.invoiceNumber}) بنجاح.`);
          },
          error: (err) => {
            this.isSubmittingCheckout.set(false);
            console.error('Failed to fetch receipt after sale:', err);
            // Sale succeeded on backend, but receipt fetch failed:
            // DO NOT repeat sale! Keep cashier on POS, provide retry button
            this.receiptPrintError.set(`نجحت عملية البيع برقم (${completed.invoiceNumber})، ولكن تعذر استرجاع الإيصال للطباعة.`);
            this.toastService.showWarning(`تم تسجيل الفاتورة (${completed.invoiceNumber})، تعذر جلب الإيصال`);
          }
        });
      },
      error: (err) => {
        this.isSubmittingCheckout.set(false);
        const detail = err.parsedError?.detail || 'فشل في إتمام عملية البيع وخصم المخزون';
        this.toastService.showError(detail);
        // Backend sale failed: DO NOT clear cart or draft!
      }
    });
  }

  retryReceiptPrint(): void {
    const invId = this.lastCompletedInvoiceId();
    if (!invId) return;

    this.isRetryingPrint.set(true);
    this.posService.getSimpleReceipt(invId).subscribe({
      next: (receipt) => {
        this.isRetryingPrint.set(false);
        this.completedReceipt.set(receipt);
        this.receiptPrintError.set(null);
        this.receiptModalOpen.set(true);
        setTimeout(() => {
          const jobTitle = `فاتورة-${receipt.invoiceNumber}`;
          this.printManager.printThermalReceipt('thermal-receipt-isolated-container', undefined, jobTitle);
        }, 50);
        this.toastService.showSuccess('تمت إعادة إرسال الإيصال للطباعة');
      },
      error: () => {
        this.isRetryingPrint.set(false);
        this.toastService.showError('تعذرت إعادة طباعة الإيصال');
      }
    });
  }

  dismissPrintErrorAndStartNew(): void {
    this.receiptPrintError.set(null);
    this.cart.set([]);
    this.selectedCustomer.set(null);
    this.paymentMode.set('Cash');
    this.splitCashInput.set('');
    this.splitWalletInput.set('');
    this.posMode.set('Invoice');
    this.isSaleCompleted.set(false);
    this.focusScannerInput();
  }

  private resetPosAfterSale(): void {
    this.cart.set([]);
    this.currentDraftId.set(null);
    this.currentDraftInvoiceNumber.set(null);
    this.paymentMode.set('Cash');
    this.splitCashInput.set('');
    this.splitWalletInput.set('');
    this.selectedCustomer.set(null);
    this.sessionRestoration.clearActiveDraft();
    this.sessionRestoration.clearTemporaryCart();
    this.scannedLookupItem.set(null);
    this.scannerQuery.set('');
    this.productSearchResults.set([]);
    this.posMode.set('Invoice');
  }

  startNewSaleTransaction(): void {
    this.resetPosAfterSale();
    this.posMode.set('Invoice');
    this.isSaleCompleted.set(false);
    this.lastCompletedInvoiceId.set(null);
    this.lastCompletedInvoiceNumber.set(null);
    this.receiptModalOpen.set(false);
    this.completedReceipt.set(null);
    this.router.navigate(['/pos'], { replaceUrl: true });
    this.focusScannerInput();
  }

  closeReceiptModal(): void {
    this.receiptModalOpen.set(false);
    // DO NOT navigate away! Never redirect or reload route.
    // DO NOT clear cart or payments!
    this.focusScannerInput();
  }

  getCairoNowFormatted(): string {
    try {
      return new Date().toLocaleString('ar-EG', {
        timeZone: 'Africa/Cairo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
    } catch {
      return new Date().toISOString();
    }
  }

  private setupRouteDraftListener(): void {
    this.routeSubscription = combineLatest([this.route.paramMap, this.route.queryParamMap]).subscribe(
      ([params, queryParams]) => {
        const rawDraftId = params.get('draftId') || queryParams.get('draftId');
        if (rawDraftId) {
          const draftId = Number(rawDraftId);
          if (!isNaN(draftId) && draftId > 0) {
            if (this.currentDraftId() !== draftId) {
              this.resumeDraft(draftId);
            }
          }
        }
        const mode = queryParams.get('mode');
        const newSale = queryParams.get('newSale');
        if (mode === 'lookup') {
          this.posMode.set('PriceLookup');
        } else if (mode === 'invoice' || newSale === 'true') {
          this.posMode.set('Invoice');
          if (newSale === 'true' && !rawDraftId) {
            this.isSaleCompleted.set(false);
            this.lastCompletedInvoiceId.set(null);
            this.lastCompletedInvoiceNumber.set(null);
            this.completedReceipt.set(null);
            this.receiptModalOpen.set(false);
          }
          this.focusScannerInput();
        }
      }
    );
  }

  private restoreTemporaryCartIfAny(): boolean {
    const temp = this.sessionRestoration.getTemporaryCart();
    if (temp && Array.isArray(temp.cart) && temp.cart.length > 0) {
      this.posMode.set('Invoice');
      this.cart.set(temp.cart);
      for (const item of temp.cart) {
        if (typeof item.availableStock !== 'number') {
          this.fetchStockForProduct(item.productId);
        }
      }
      if (temp.customer) {
        this.selectedCustomer.set(temp.customer);
      }
      if (temp.draftId) {
        this.currentDraftId.set(temp.draftId);
      }
      this.toastService.showInfo('تم استعادة سلة المبيعات تلقائياً بعد التحديث');
      return true;
    }
    return false;
  }

  private restoreSessionDraftIfAny(): void {
    const activeDraftId = this.sessionRestoration.activeDraftId();
    if (activeDraftId) {
      this.resumeDraft(activeDraftId);
    }
  }

  private playChirpSound(): void {
    try {
      const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime); // A5 note
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.1);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.1);
    } catch {
      // Audio not supported or allowed without interaction
    }
  }
}
