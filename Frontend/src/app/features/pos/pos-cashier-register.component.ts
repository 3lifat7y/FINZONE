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
import { TenantStateService } from '../../core/services/tenant-state.service';
import { PrintManagerService } from '../../core/services/print-manager.service';
import {
  CartLineItem,
  DraftItemInput,
  PaymentInput,
  SimpleSalesReceiptDto,
  CustomerLookupDto,
  BarcodeLookupDto,
  RestaurantOrderType,
  SaveSalesDraftRequest,
  PosCatalogCategoryDto,
  PosCatalogItemDto
} from '../../core/models/pos.models';
import { ProductDto } from '../../core/models/product.models';
import { parseProductAttributes } from '../../core/models/product-attributes.models';
import { StoreIndustryProfileDto } from '../../core/models/industry-profile.models';
import { ActiveDraftsDrawerComponent } from './active-drafts-drawer.component';
import { SimpleReceiptModalComponent } from './simple-receipt-modal.component';
import { ProductSearchComponent, ProductSelectEvent } from '../../shared/components/product-search/product-search.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { CopyInvoiceButtonComponent } from '../../shared/components/copy-invoice-button/copy-invoice-button.component';
import { RestaurantTouchGridComponent, AddedRestaurantItem } from './components/restaurant-touch-grid.component';
import {
  IndustrySpecializationService,
  PromotionRuleDto,
  RestaurantModifierGroupDto,
  RestaurantTableDto
} from '../../core/services/industry-specialization.service';
import { KitchenOrderTicketModalComponent, KotTicketData } from './components/kitchen-order-ticket-modal.component';
import { RetailFoodToolbarComponent, QuickKeyItem } from './components/retail-food-toolbar.component';
import { FashionVariantModalComponent, FashionProductModel, AddedFashionVariant } from './components/fashion-variant-modal.component';
import { PharmacyToolsComponent } from './components/pharmacy-tools.component';
import { ElectronicsToolsComponent, AddedElectronicsDevice } from './components/electronics-tools.component';
import { GeneralRetailServicesComponent } from './components/general-retail-services.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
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
    CopyInvoiceButtonComponent,
    RestaurantTouchGridComponent,
    KitchenOrderTicketModalComponent,
    RetailFoodToolbarComponent,
    FashionVariantModalComponent,
    PharmacyToolsComponent,
    ElectronicsToolsComponent,
    GeneralRetailServicesComponent,
    ModalComponent,
    ButtonComponent, StoreCurrencyPipe],
  template: `
    <div class="min-h-full flex flex-col gap-3 select-none max-w-full overflow-x-hidden" dir="rtl">
      <!-- POS Top Status & Control Bar (Streamlined) -->
      <div class="flex flex-col gap-2 p-2.5 sm:p-3 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm flex-shrink-0">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-extrabold text-sm sm:text-base text-[#111315] dark:text-[#F3F5F3] tracking-wide">نقطة البيع</span>

            <!-- Account Registered Industry Badge (Read-only from Tenant Account) -->
            @if (storeProfile()?.hasValidProfile) {
              <span class="min-h-[34px] px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/60 text-xs font-bold text-indigo-800 dark:text-indigo-300 flex items-center gap-1.5" data-testid="pos-industry-badge">
                <span>{{ storeProfile()?.industryNameAr }}</span>
                <span class="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium hidden sm:inline">({{ storeProfile()?.subtypeNameAr }})</span>
              </span>
            }

            <!-- Mode Status Badge & Start New Invoice -->
            @if (posMode() === 'PriceLookup') {
              <span class="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/60 text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center">
                وضع فحص الأسعار
              </span>

              <button
                type="button"
                (click)="startNewInvoice()"
                class="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#E9FF78] hover:bg-[#d8f060] active:bg-[#c5dc4c] text-[#111315] text-xs font-extrabold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                title="بدء فاتورة بيع جديدة (F2)"
              >
                <span>بدء فاتورة جديدة</span>
              </button>

              @if (cart().length > 0) {
                <button
                  type="button"
                  (click)="posMode.set('Invoice')"
                  class="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-xs font-bold text-amber-700 dark:text-amber-400 hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>متابعة الفاتورة ({{ cart().length }})</span>
                </button>
              }
            } @else {
              <span class="min-h-[34px] px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700/60 text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center whitespace-nowrap">
                فاتورة نشطة
              </span>

              <!-- Active Draft Indicator (DEC-04) -->
              @if (currentDraftId()) {
                <span class="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-[#78350F] text-amber-900 dark:text-[#FCD34D] text-xs font-mono font-bold border border-amber-300 dark:border-[#F59E0B]/50 flex items-center gap-1">
                  <span class="truncate max-w-[120px] sm:max-w-none">مسودة: {{ currentDraftInvoiceNumber() || currentDraftId() }}</span>
                  @if (currentDraftInvoiceNumber()) {
                    <app-copy-invoice-button [invoiceNumber]="currentDraftInvoiceNumber()!" />
                  }
                </span>
              }
            }

            <!-- Selected Customer Pill Summary (Visible even when menu collapsed) -->
            @if (selectedCustomer()) {
              <span class="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-[#25292E] border border-amber-400 dark:border-amber-600/60 text-xs font-bold text-amber-800 dark:text-[#E9FF78] flex items-center gap-1.5">
                <span>👤 {{ selectedCustomer()?.name }}</span>
                <button
                  type="button"
                  (click)="clearCustomer()"
                  class="text-[#EF4444] hover:text-red-700 font-bold cursor-pointer px-1"
                  title="إلغاء ربط العميل"
                  aria-label="إلغاء ربط العميل"
                >✕</button>
              </span>
            }
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <!-- Active Drafts Drawer Button -->
            <button
              type="button"
              (click)="openDraftsDrawer()"
              class="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F3F5F3] text-xs font-bold border border-[#D0DCD2] dark:border-[#2D3339] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="فتح قائمة المسودات المفتوحة (F7)"
            >
              <span>المسودات المعلقة</span>
              @if (activeDraftsCount() > 0) {
                <span class="px-1.5 py-0.5 rounded-full bg-[#E9FF78] text-[#111315] text-[10px] font-black">
                  {{ activeDraftsCount() }}
                </span>
              }
            </button>

            <!-- Collapsible Secondary Invoice Tools Toggle -->
            <button
              type="button"
              (click)="isSecondaryToolsOpen.set(!isSecondaryToolsOpen())"
              [ngClass]="isSecondaryToolsOpen() ? 'bg-[#17191C] text-white dark:bg-[#E9FF78] dark:text-[#111315]' : 'bg-[#F3F5F3] dark:bg-[#25292E] text-[#111315] dark:text-[#F3F5F3] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339]'"
              class="min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold border border-[#D0DCD2] dark:border-[#2D3339] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              data-testid="toggle-secondary-tools-btn"
              title="إظهار أو إخفاء أدوات الفاتورة (ربط عميل، فحص الأسعار، إعادة الطباعة)"
            >
              <span>أدوات الفاتورة</span>
              <span class="text-[10px]">{{ isSecondaryToolsOpen() ? '▲' : '▾' }}</span>
            </button>

            <!-- Collapsible Shortcuts Bar Toggle -->
            <button
              type="button"
              (click)="isShortcutsBarOpen.set(!isShortcutsBarOpen())"
              [ngClass]="isShortcutsBarOpen() ? 'bg-[#17191C] text-white dark:bg-[#E9FF78] dark:text-[#111315]' : 'bg-[#F3F5F3] dark:bg-[#25292E] text-[#555E57] dark:text-[#9DA4A0] hover:text-[#111315] dark:hover:text-[#F3F5F3]'"
              class="min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-bold border border-[#D0DCD2] dark:border-[#2D3339] flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
              data-testid="toggle-shortcuts-btn"
              title="عرض أو إخفاء اختصارات لوحة المفاتيح"
            >
              <span>⌨️</span>
              <span class="hidden sm:inline">الاختصارات</span>
            </button>
          </div>
        </div>

        <!-- Collapsible Secondary Invoice Tools Drawer -->
        @if (isSecondaryToolsOpen()) {
          <div class="pt-2.5 mt-1 border-t border-[#D0DCD2] dark:border-[#2D3339] flex flex-wrap items-center justify-between gap-2.5 animate-fade-in" data-testid="secondary-tools-panel">
            <div class="flex flex-wrap items-center gap-2 flex-1">
              <!-- Customer Selection -->
              <div class="relative min-w-[200px] sm:w-64">
                <input
                  id="posCustomerSearchInput"
                  type="text"
                  [ngModel]="customerSearchQuery()"
                  (ngModelChange)="onCustomerSearchChange($event)"
                  placeholder="ربط عميل بالاسم أو الهاتف... (F3)"
                  class="min-h-[38px] rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] placeholder-[#737C75] px-3 py-1.5 text-xs w-full focus:outline-none focus:ring-2 focus:ring-[#E9FF78]"
                />
                @if (customerSearchResults().length > 0) {
                  <div class="absolute top-10 right-0 w-72 max-w-[calc(100vw-2rem)] bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] rounded-xl shadow-2xl p-1 z-50 space-y-1">
                    @for (c of customerSearchResults(); track c.id) {
                      <button
                        type="button"
                        (click)="selectCustomer(c)"
                        class="w-full text-right p-2 rounded-lg hover:bg-[#F3F5F3] dark:hover:bg-[#25292E] text-xs text-[#111315] dark:text-[#F3F5F3] flex items-center justify-between cursor-pointer"
                      >
                        <div class="min-w-0">
                          <p class="font-bold truncate">{{ c.name }}</p>
                          <p class="text-[10px] text-[#555E57] dark:text-[#9DA4A0] truncate">{{ c.phoneNumber }}</p>
                        </div>
                        <span class="text-[10px] text-amber-700 dark:text-[#E9FF78] font-mono flex-shrink-0 mr-2">رصيد: {{ c.outstandingBalance | number:'1.2-2' }}</span>
                      </button>
                    }
                  </div>
                }
              </div>

              @if (posMode() === 'Invoice') {
                <button
                  type="button"
                  (click)="switchToPriceLookup()"
                  class="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F3F5F3] text-xs font-bold border border-[#D0DCD2] dark:border-[#2D3339] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  title="التبديل إلى فحص الأسعار (F2)"
                >
                  <span>وضع فحص الأسعار (F2)</span>
                </button>
              }
            </div>

            <!-- Quick Reprint of Last Completed Invoice -->
            @if (lastCompletedInvoiceNumber()) {
              <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 text-xs">
                <span>آخر فاتورة مكتملة:</span>
                <strong class="font-mono font-bold">{{ lastCompletedInvoiceNumber() }}</strong>
                <button
                  type="button"
                  (click)="retryReceiptPrint()"
                  [disabled]="isRetryingPrint()"
                  class="underline font-bold hover:text-emerald-950 dark:hover:text-emerald-100 cursor-pointer"
                >
                  @if (isRetryingPrint()) { جاري الطباعة... } @else { إعادة طباعة }
                </button>
              </div>
            }
          </div>
        }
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
            class="px-3.5 py-1.5 rounded-lg bg-[#E9FF78] hover:bg-[#d8f060] text-[#111315] font-bold text-xs shrink-0 cursor-pointer shadow-sm transition-all"
          >
            تهيئة المتجر الآن
          </a>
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
                <div class="w-16 h-16 sm:w-20 sm:h-20 mx-auto rounded-2xl bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] flex items-center justify-center text-[#111315] dark:text-[#E9FF78] shadow-sm">
                  <svg class="w-8 h-8 sm:w-10 sm:h-10 text-amber-700 dark:text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                  </svg>
                </div>
                <div class="space-y-2">
                  <h2 class="text-xl font-black text-[#111315] dark:text-[#F3F5F3]">ماسح الأسعار جاهز للاستعلام</h2>
                  <p class="text-xs text-[#555E57] dark:text-[#9DA4A0] max-w-md mx-auto leading-relaxed">
                    وجه قارئ الباركود نحو أي منتج لمعاينة سعر البيع الرسمي واسم الصنف فوراً دون تسجيل فاتورة أو تغيير المخزون.
                  </p>
                </div>
                <div class="pt-3 border-t border-[#D0DCD2] dark:border-[#2D3339] flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    type="button"
                    (click)="startNewInvoice()"
                    class="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#E9FF78] hover:bg-[#d8f060] active:bg-[#c5dc4c] text-[#111315] text-xs font-black shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>بدء فاتورة جديدة</span>
                  </button>
                </div>
              </div>
            } @else {
              <!-- Scanned Product Luxury Price Card -->
              <div class="w-full max-w-xl p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#1C1F23] border-2 border-[#E9FF78]/60 dark:border-[#E9FF78]/40 shadow-xl space-y-5 animate-fade-in">
                <div class="flex items-center justify-between pb-3 border-b border-[#D0DCD2] dark:border-[#2D3339]">
                  <span class="px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5">
                    <svg class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                    <span>تم استعلام السعر بنجاح</span>
                  </span>
                  <span class="text-xs text-[#555E57] dark:text-[#9DA4A0] font-mono">وضع الاستعلام (لا يُخصم المخزون)</span>
                </div>

                <!-- Product Name -->
                <div class="space-y-1">
                  <p class="text-xs text-amber-700 dark:text-[#E9FF78] font-bold">اسم الصنف:</p>
                  <h3 class="text-2xl font-black text-[#111315] dark:text-[#F3F5F3] leading-tight">
                    {{ scannedLookupItem()?.productName }}
                  </h3>
                </div>

                <!-- Price Showcase Box -->
                <div class="p-5 rounded-xl bg-[#F8FAF8] dark:bg-[#16191D] border border-[#D0DCD2] dark:border-[#2D3339] text-center space-y-1 shadow-inner">
                  <p class="text-xs text-[#555E57] dark:text-[#9DA4A0] font-medium">سعر البيع المعتمد للمستهلك (Zero Tax)</p>
                  <div class="flex items-baseline justify-center gap-2">
                    <span class="text-4xl sm:text-5xl font-black text-[#111315] dark:text-[#E9FF78] font-mono tracking-tight drop-shadow-sm">
                      {{ scannedLookupItem()?.sellingPrice | number:'1.2-2' }}
                    </span>
                    <span class="text-lg font-bold text-amber-800 dark:text-[#E9FF78]">{{ '' | storeCurrency }}</span>
                  </div>
                </div>

                <!-- Metadata Grid -->
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div class="p-3 rounded-lg bg-[#F3F5F3] dark:bg-[#25292E]/60 border border-[#D0DCD2] dark:border-[#2D3339]">
                    <p class="text-[10px] text-[#555E57] dark:text-[#9DA4A0] mb-0.5">رقم الباركود</p>
                    <p class="font-mono font-bold text-[#111315] dark:text-[#F3F5F3] truncate">
                      {{ scannedLookupItem()?.barcodeNumber || 'بدون باركود' }}
                    </p>
                  </div>
                  <div class="p-3 rounded-lg bg-[#F3F5F3] dark:bg-[#25292E]/60 border border-[#D0DCD2] dark:border-[#2D3339]">
                    <p class="text-[10px] text-[#555E57] dark:text-[#9DA4A0] mb-0.5">التصنيف</p>
                    <p class="font-bold text-[#111315] dark:text-[#F3F5F3] truncate">
                      {{ scannedLookupItem()?.categoryName || 'عام' }}
                    </p>
                  </div>
                  <div class="p-3 rounded-lg bg-[#F3F5F3] dark:bg-[#25292E]/60 border border-[#D0DCD2] dark:border-[#2D3339]">
                    <p class="text-[10px] text-[#555E57] dark:text-[#9DA4A0] mb-0.5">المورّد</p>
                    <p class="font-bold text-[#111315] dark:text-[#F3F5F3] truncate">
                      {{ scannedLookupItem()?.supplierName || '-' }}
                    </p>
                  </div>
                </div>

                <!-- Actions -->
                <div class="pt-4 border-t border-[#D0DCD2] dark:border-[#2D3339] flex flex-col sm:flex-row items-center gap-3">
                  <button
                    type="button"
                    (click)="startNewInvoice(scannedLookupItem()!)"
                    class="w-full sm:flex-1 py-3 px-4 rounded-xl bg-[#E9FF78] hover:bg-[#d8f060] text-[#111315] text-xs font-black transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>بدء فاتورة بهذا الصنف</span>
                  </button>
                  <button
                    type="button"
                    (click)="scannedLookupItem.set(null); focusScannerInput()"
                    class="w-full sm:w-auto py-3 px-4 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#555E57] dark:text-[#9DA4A0] hover:text-[#111315] dark:hover:text-[#F3F5F3] text-xs font-bold border border-[#D0DCD2] dark:border-[#2D3339] transition-colors cursor-pointer"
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
            <!-- 1. RESTAURANT_CAFE: Touch-First Visual Grid from Real DB, Modifiers & KOT -->
            @if (isRestaurantMenu()) {
              <app-restaurant-touch-grid
                #restaurantTouchGridRef
                [currentOrderType]="selectedOrderType()"
                [tableNumber]="tableNumber()"
                [deliveryAddress]="deliveryAddress()"
                [catalogItems]="catalogProducts()"
                [catalogCategories]="catalogCategories()"
                [activeDrafts]="posService.activeDrafts()"
                [modifierGroups]="catalogModifierGroups()"
                [tables]="restaurantTables()"
                [selectedTableId]="selectedTableId()"
                (itemAdded)="onRestaurantItemAdded($event)"
                (itemCustomized)="onRestaurantItemCustomized($event)"
                (tableNumberChange)="tableNumber.set($event)"
                (selectedTableIdChange)="selectedTableId.set($event)"
                (deliveryDetailsChange)="onDeliveryDetailsChange($event)"
                (openKotModal)="isKotModalOpen.set(true)"
                (sendToKitchen)="dispatchCartToKds(true)"
                (resumeDraft)="resumeDraft($event)"
              />
            }

            <!-- 2. RETAIL_FOOD: Quick-Keys Strip, Direct Scale Weighing & Multi-Buy Promo -->
            @if (isRetailFood()) {
              <app-retail-food-toolbar
                [cartItems]="cart()"
                [catalogItems]="catalogProducts()"
                (quickItemAdded)="onQuickKeyItemAdded($event)"
                (scaleItemAdded)="onScaleItemAdded($event)"
              />
            }

            <!-- 3. RETAIL_FASHION: Touch Variant Matrix Modal Trigger Banner -->
            @if (isFashion()) {
              <div class="p-2.5 rounded-xl bg-pink-50/70 dark:bg-pink-950/40 border border-pink-200 dark:border-pink-800 flex items-center justify-between text-xs">
                <div class="flex items-center gap-2">
                  <span class="text-base">👔</span>
                  <span class="font-bold text-pink-950 dark:text-pink-200">وضع الملابس والأزياء: مصفوفة المقاس والألوان وباركود الـ SKU الفرعي</span>
                </div>
                <button
                  type="button"
                  (click)="openFashionVariantPicker()"
                  class="px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-700 text-white font-bold text-xs flex items-center gap-1 shadow-sm cursor-pointer"
                  data-testid="open-fashion-matrix-btn"
                >
                  <span>👗</span>
                  <span>اختيار مقاس ولون لموديل ({{ fashionCatalogModels().length }})</span>
                </button>
              </div>
            }

            <!-- 4. HEALTHCARE_PHARMACY: Blister Fractions, Expiry Hard Blocker & Generic Substitutes -->
            @if (isPharmacy()) {
              <app-pharmacy-tools
                #pharmacyToolsRef
                [catalogItems]="catalogProducts()"
                (medicineDispensed)="onPharmacyMedicineDispensed($event)"
              />
            }

            <!-- 5. ELECTRONICS: Mandatory Serial/IMEI Tracking & Warranty Certificate -->
            @if (isElectronics()) {
              <app-electronics-tools
                #electronicsToolsRef
                [catalogItems]="catalogProducts()"
                (deviceAdded)="onElectronicsDeviceAdded($event)"
              />
            }

            <!-- 6. GENERAL_RETAIL: Quick Services Toolbar (Printing, Photocopy, Wrapping) -->
            @if (isGeneralRetail()) {
              <app-general-retail-services
                [catalogItems]="catalogProducts()"
                (serviceAdded)="onGeneralRetailServiceAdded($event)"
              />
            }

            <!-- Unified Barcode Scanner & Product Search (Invoice Mode: Automatic Product Addition + *Qty Multiplier) -->
            <div class="p-2.5 sm:p-3 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm flex items-center gap-2 flex-shrink-0">
              <app-product-search
                #invoiceSearch
                [placeholder]="invoiceSearchPlaceholder()"
                [autoClearOnSelect]="true"
                [priceType]="'selling'"
                [enableGlobalScanner]="posMode() === 'Invoice'"
                (productSelectWithQty)="onProductSearchSelected($event)"
                (unknownBarcode)="onUnknownBarcode($event)"
              />
            </div>

            <!-- Cart Line Items Container Card -->
            <div class="flex-1 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm flex flex-col min-h-0 overflow-hidden">
              <div class="px-3 sm:px-4 py-2.5 border-b border-[#D0DCD2] dark:border-[#2D3339] bg-[#F8FAF8] dark:bg-[#25292E]/40 flex flex-wrap items-center justify-between gap-1.5 flex-shrink-0">
                <span class="text-xs font-bold text-[#111315] dark:text-[#F3F5F3] flex items-center gap-1.5">
                  <span class="hidden sm:inline">أصناف الفاتورة النشطة (تجميع آلي للأصناف المكررة - DEC-05)</span>
                  <span class="sm:hidden">أصناف الفاتورة النشطة</span>
                </span>
                <span class="text-xs text-[#555E57] dark:text-[#9DA4A0]">
                  البنود: <strong class="text-amber-700 dark:text-[#E9FF78] font-mono">{{ cart().length }}</strong> |
                  العبوات: <strong class="text-amber-700 dark:text-[#E9FF78] font-mono">{{ totalUnitsCount() }}</strong>
                </span>
              </div>

              <!-- Table Body / Mobile Cards Viewport -->
              <div class="flex-1 overflow-y-auto p-2 sm:p-2.5 max-h-[340px] sm:max-h-[420px] lg:max-h-none touch-scroll">
                @if (cart().length === 0) {
                  <div class="h-full min-h-[160px] flex flex-col items-center justify-center text-center p-6 sm:p-8 space-y-2 text-[#555E57] dark:text-[#9DA4A0]">
                    <p class="text-sm font-bold text-[#111315] dark:text-[#F3F5F3]">سلة الفاتورة فارغة حالياً</p>
                    <p class="text-xs max-w-sm">
                      مرر باركود الأصناف بالماسح الضوئي أو ابحث بالاسم لتضاف تلقائياً إلى الفاتورة بدون أي نقرات إضافية.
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
                        @for (item of cart(); track $index; let idx = $index) {
                          <tr class="hover:bg-[#F8FAF8] dark:hover:bg-[#25292E]/40 transition-colors">
                            <td class="px-3 py-2.5 text-center text-[#555E57] dark:text-[#9DA4A0] font-mono">{{ idx + 1 }}</td>
                            <td class="px-3 py-2.5">
                              <p class="text-sm sm:text-[15px] font-extrabold text-[#111315] dark:text-white leading-snug">{{ item.productName }}</p>
                              <div class="flex flex-wrap items-center gap-1.5 mt-0.5">
                                @if (item.barcodeNumber) {
                                  <span class="text-[11px] font-semibold text-amber-800 dark:text-[#E9FF78] font-mono">{{ item.barcodeNumber }}</span>
                                }
                                @if (item.isScaleItem) {
                                  <span class="px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 text-[11px] font-bold border border-amber-300 dark:border-amber-700">
                                    ميزان (وزن)
                                  </span>
                                }
                                @if (formatAttributes(item.attributesJson); as attrText) {
                                  <span class="px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950/80 text-indigo-800 dark:text-indigo-200 text-[11px] font-semibold border border-indigo-200 dark:border-indigo-800">
                                    {{ attrText }}
                                  </span>
                                }
                                @if (isRestaurantMenu()) {
                                  <button
                                    type="button"
                                    (click)="customizeCartLine(idx)"
                                    class="min-h-[36px] inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 text-[11px] font-bold hover:bg-amber-100 cursor-pointer"
                                    title="تخصيص الحجم / الإضافات / ملاحظة المطبخ"
                                  >
                                    ⚙️ تخصيص
                                  </button>
                                }
                              </div>

                              <!-- Pharmacy Inline Blister Fraction Selector (Phase 3.4) -->
                              @if (isPharmacy() && (item.stripsPerBox || 1) > 1) {
                                <div class="mt-1.5 flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    (click)="setCartItemPharmacyFraction(idx, 'box')"
                                    class="px-2 py-0.5 rounded bg-emerald-600 text-white font-bold text-[10px] hover:bg-emerald-700 cursor-pointer"
                                  >
                                    علبة كاملة
                                  </button>
                                  <button
                                    type="button"
                                    (click)="setCartItemPharmacyFraction(idx, 'strip')"
                                    class="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 font-bold text-[10px] hover:bg-emerald-100 cursor-pointer"
                                  >
                                    شريط (1/{{ item.stripsPerBox }})
                                  </button>
                                </div>
                              }

                              <!-- Real-Time Stock Status (hidden warning for DEC-11 MenuDish / Service) -->
                              @if (item.isStockExempt) {
                                <div class="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                  ✓ صنف بيع مباشر (معفى من خصم المخزون)
                                </div>
                              } @else {
                                <div class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] select-none">
                                  <span class="text-[#555E57] dark:text-[#9DA4A0]">
                                     المخزون الحالي: <strong class="font-mono text-[#111315] dark:text-[#F3F5F3]">{{ item.availableStock ?? 0 }}</strong>
                                  </span>
                                  <span class="text-[#D0DCD2] dark:text-[#2D3339] font-bold">|</span>
                                  <span class="text-[#555E57] dark:text-[#9DA4A0]">
                                     كمية البيع: <strong class="font-mono text-amber-700 dark:text-[#E9FF78]">{{ item.quantity }}</strong>
                                  </span>
                                  <span class="text-[#D0DCD2] dark:text-[#2D3339] font-bold">|</span>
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
                              }
                            </td>
                            <td class="px-3 py-2.5 text-center font-mono font-bold text-[#111315] dark:text-[#F3F5F3] whitespace-nowrap">
                              {{ item.sellingPrice | number:'1.2-2' }}
                            </td>
                            <!-- Quantity Increment / Decrement Controls -->
                            <td class="px-3 py-2.5 text-center whitespace-nowrap">
                              <div class="inline-flex items-center gap-1 bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] rounded-lg p-0.5">
                                <button
                                  type="button"
                                  (click)="decrementItemQuantity(idx)"
                                  class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] rounded bg-white dark:bg-[#1C1F23] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F3F5F3] font-bold flex items-center justify-center cursor-pointer transition-colors shadow-sm select-none"
                                  title="تقليل الكمية"
                                >
                                  -
                                </button>
                                <input
                                  type="number"
                                  [min]="isFashion() ? '1' : '0.001'"
                                  [step]="isFashion() ? '1' : 'any'"
                                  [value]="item.quantity"
                                  (input)="onQuantityInputChange(idx, $event)"
                                  (change)="onQuantityInputChange(idx, $event)"
                                  class="w-16 text-center bg-transparent text-amber-700 dark:text-[#E9FF78] font-bold font-mono text-xs focus:outline-none"
                                />
                                <button
                                  type="button"
                                  (click)="incrementItemQuantity(idx)"
                                  class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] rounded bg-white dark:bg-[#1C1F23] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F3F5F3] font-bold flex items-center justify-center cursor-pointer transition-colors shadow-sm select-none"
                                  title="زيادة الكمية"
                                >
                                  +
                                </button>
                              </div>
                            </td>
                            <td class="px-3 py-2.5 text-center font-mono font-bold text-amber-700 dark:text-[#E9FF78] whitespace-nowrap">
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
                    @for (item of cart(); track $index; let idx = $index) {
                      <div class="rounded-xl border border-[#D0DCD2] dark:border-[#2D3339] bg-white dark:bg-[#1C1F23] p-3 space-y-2.5 shadow-sm pos-mobile-card">
                        <!-- Card Header: Product Name + Barcode + Remove Button -->
                        <div class="flex items-start justify-between gap-2">
                          <div class="flex-1 min-w-0">
                            <div class="flex items-center gap-1.5">
                              <span class="text-[11px] font-mono font-bold text-[#111315] dark:text-[#E9FF78] px-1.5 py-0.5 rounded bg-[#F3F5F3] dark:bg-[#25292E] flex-shrink-0">
                                #{{ idx + 1 }}
                              </span>
                              <h4 class="font-extrabold text-[15px] text-[#111315] dark:text-white leading-snug truncate">
                                {{ item.productName }}
                              </h4>
                            </div>
                            <div class="flex flex-wrap items-center gap-1.5 mt-0.5">
                              @if (item.barcodeNumber) {
                                <span class="text-[11px] font-semibold text-amber-800 dark:text-[#E9FF78] font-mono">{{ item.barcodeNumber }}</span>
                              }
                              @if (item.isScaleItem) {
                                <span class="px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 text-[11px] font-bold border border-amber-300 dark:border-amber-700">
                                  ميزان (وزن)
                                </span>
                              }
                              @if (formatAttributes(item.attributesJson); as attrText) {
                                <span class="px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950/80 text-indigo-800 dark:text-indigo-200 text-[11px] font-semibold border border-indigo-200 dark:border-indigo-800">
                                  {{ attrText }}
                                </span>
                              }
                              @if (isRestaurantMenu()) {
                                <button
                                  type="button"
                                  (click)="customizeCartLine(idx)"
                                  class="min-h-[36px] inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 text-[11px] font-bold hover:bg-amber-100 cursor-pointer"
                                >
                                  ⚙️ تخصيص
                                </button>
                              }
                            </div>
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
                        @if (!item.isStockExempt) {
                          <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] p-2 rounded-lg bg-[#F8FAF8] dark:bg-[#16191D]/60 border border-[#D0DCD2] dark:border-[#2D3339]">
                            <span class="text-[#555E57] dark:text-[#9DA4A0]">
                              المخزون الحالي: <strong class="font-mono text-[#111315] dark:text-[#F3F5F3]">{{ item.availableStock ?? 0 }}</strong>
                            </span>
                            <span class="text-[#D0DCD2] dark:text-[#2D3339] font-bold">|</span>
                            <span class="text-[#555E57] dark:text-[#9DA4A0]">
                              كمية البيع: <strong class="font-mono text-amber-700 dark:text-[#E9FF78]">{{ item.quantity }}</strong>
                            </span>
                            <span class="text-[#D0DCD2] dark:text-[#2D3339] font-bold">|</span>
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

                          @if (getExpectedStock(item) < 0) {
                            <div class="flex items-center gap-1.5 p-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-700/60 text-red-700 dark:text-red-300 text-[11px] font-semibold">
                              <svg class="w-3.5 h-3.5 text-red-600 dark:text-red-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                              </svg>
                              <span>تحذير: الكمية المطلوبة أكبر من المخزون المتاح بـ {{ getShortageQuantity(item) }} قطع.</span>
                            </div>
                          }
                        }

                        <!-- Prices & Touch-Friendly Quantity Row -->
                        <div class="pt-2 border-t border-[#D0DCD2] dark:border-[#2D3339] flex items-center justify-between gap-2">
                          <div class="space-y-0.5">
                            <div class="text-[10px] text-[#555E57] dark:text-[#9DA4A0]">
                              سعر الوحدة: <span class="font-mono font-bold text-[#111315] dark:text-[#F3F5F3]">{{ item.sellingPrice | number:'1.2-2' }}</span> {{ '' | storeCurrency }}
                            </div>
                            <div class="text-xs">
                              الإجمالي: <strong class="font-mono font-black text-sm text-amber-700 dark:text-[#E9FF78]">{{ item.lineTotal | number:'1.2-2' }}</strong>
                              <span class="text-[10px] text-amber-800 dark:text-[#E9FF78] mr-0.5">{{ '' | storeCurrency }}</span>
                            </div>
                          </div>

                          <!-- Touch-Friendly Quantity Controls -->
                          <div class="inline-flex items-center bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] rounded-xl p-0.5 shadow-sm">
                            <button
                              type="button"
                              (click)="decrementItemQuantity(idx)"
                              class="min-w-[40px] min-h-[40px] rounded-lg bg-white dark:bg-[#1C1F23] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F3F5F3] text-lg font-bold flex items-center justify-center cursor-pointer transition-colors shadow-sm select-none mobile-qty-dec"
                              title="تقليل الكمية"
                              aria-label="تقليل الكمية"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              [min]="isFashion() ? '1' : '0.001'"
                              [step]="isFashion() ? '1' : 'any'"
                              [value]="item.quantity"
                              (input)="onQuantityInputChange(idx, $event)"
                              (change)="onQuantityInputChange(idx, $event)"
                              class="w-16 text-center bg-transparent text-amber-700 dark:text-[#E9FF78] font-black font-mono text-sm focus:outline-none mobile-qty-input"
                              aria-label="كمية البيع"
                            />
                            <button
                              type="button"
                              (click)="incrementItemQuantity(idx)"
                              class="min-w-[40px] min-h-[40px] rounded-lg bg-white dark:bg-[#1C1F23] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F3F5F3] text-lg font-bold flex items-center justify-center cursor-pointer transition-colors shadow-sm select-none mobile-qty-inc"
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
                  <p class="text-xs text-[#555E57] dark:text-[#9DA4A0] font-medium">المبلغ الإجمالي النهائي</p>
                  <div class="flex items-baseline justify-between mt-1">
                    <span class="text-3xl sm:text-4xl font-black text-[#111315] dark:text-[#E9FF78] font-mono tracking-tight">
                      {{ grandTotal() | number:'1.2-2' }}
                    </span>
                    <span class="text-sm font-bold text-amber-800 dark:text-[#E9FF78]">{{ '' | storeCurrency }}</span>
                  </div>
                  @if ((selectedCustomer()?.discountRate ?? 0) > 0) {
                    <p class="text-[11px] text-emerald-700 dark:text-[#86EFAC] font-bold mt-1">
                      شامل خصم التعاقد / التأمين ({{ selectedCustomer()?.discountRate }}%)
                    </p>
                  }
                  <p class="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold mt-0.5">ضريبة المبيعات: 0.00 {{ '' | storeCurrency }} (0% معتمد)</p>
                </div>

                <!-- Pharmacy Customer Medical & Insurance Alert -->
                @if (selectedCustomer(); as cust) {
                  @if (cust.allergies || cust.chronicConditions || cust.insuranceProvider || (cust.discountRate ?? 0) > 0) {
                    <div class="p-3 rounded-xl bg-red-50 dark:bg-[#7F1D1D]/40 border border-red-300 dark:border-[#EF4444]/50 space-y-1.5 text-xs animate-fade-in">
                      @if (cust.allergies) {
                        <div class="flex items-start gap-1.5 text-red-900 dark:text-[#FCA5A5] font-bold">
                          <span>⚠️</span>
                          <span>تنبيه حساسية دوائية: {{ cust.allergies }}</span>
                        </div>
                      }
                      @if (cust.chronicConditions) {
                        <div class="text-[11px] text-red-800 dark:text-[#FDE68A]">
                          أمراض مزمنة: {{ cust.chronicConditions }}
                        </div>
                      }
                      @if (cust.insuranceProvider || (cust.discountRate ?? 0) > 0) {
                        <div class="text-[11px] text-emerald-800 dark:text-[#86EFAC] font-semibold">
                          تعاقد/تأمين: {{ cust.insuranceProvider || 'مفعل' }} ({{ cust.discountRate ?? 0 }}% خصم)
                        </div>
                      }
                    </div>
                  }
                }

                <!-- Restaurant Order Type Selector & Collapsible Notes (Phase 07.4) -->
                @if (isRestaurant()) {
                  <div class="space-y-2 p-2.5 rounded-xl bg-amber-50/70 dark:bg-[#1E2226] border border-amber-200 dark:border-amber-800/60 animate-fade-in" data-testid="restaurant-order-panel">
                    <div class="flex items-center justify-between text-xs">
                      <span class="font-bold text-amber-950 dark:text-amber-200">نوع الطلب:</span>
                      <button
                        type="button"
                        (click)="isOrderNotesOpen.set(!isOrderNotesOpen())"
                        class="text-[11px] font-bold text-amber-800 dark:text-amber-300 hover:underline flex items-center gap-1 cursor-pointer"
                        data-testid="toggle-order-notes-btn"
                      >
                        <span>ملاحظات الطلب</span>
                        <span>{{ isOrderNotesOpen() ? '▲' : '▾' }}</span>
                      </button>
                    </div>

                    <!-- Order Type 3 Toggle Buttons -->
                    <div class="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        (click)="setOrderType('DineIn')"
                        [ngClass]="selectedOrderType() === 'DineIn' ? 'bg-amber-600 text-white font-bold shadow-sm' : 'bg-white dark:bg-[#25292E] text-[#111315] dark:text-[#F3F5F3] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] border border-[#D0DCD2] dark:border-[#2D3339] font-semibold'"
                        class="min-h-[36px] px-2 py-1 rounded-lg text-xs transition-all flex items-center justify-center cursor-pointer select-none"
                        data-testid="order-type-dine-in"
                      >
                        <span>صالة</span>
                      </button>

                      <button
                        type="button"
                        (click)="setOrderType('Takeaway')"
                        [ngClass]="selectedOrderType() === 'Takeaway' ? 'bg-amber-600 text-white font-bold shadow-sm' : 'bg-white dark:bg-[#25292E] text-[#111315] dark:text-[#F3F5F3] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] border border-[#D0DCD2] dark:border-[#2D3339] font-semibold'"
                        class="min-h-[36px] px-2 py-1 rounded-lg text-xs transition-all flex items-center justify-center cursor-pointer select-none"
                        data-testid="order-type-takeaway"
                      >
                        <span>تيك أواي</span>
                      </button>

                      <button
                        type="button"
                        (click)="setOrderType('Delivery')"
                        [ngClass]="selectedOrderType() === 'Delivery' ? 'bg-amber-600 text-white font-bold shadow-sm' : 'bg-white dark:bg-[#25292E] text-[#111315] dark:text-[#F3F5F3] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] border border-[#D0DCD2] dark:border-[#2D3339] font-semibold'"
                        class="min-h-[36px] px-2 py-1 rounded-lg text-xs transition-all flex items-center justify-center cursor-pointer select-none"
                        data-testid="order-type-delivery"
                      >
                        <span>توصيل</span>
                      </button>
                    </div>

                    <!-- Collapsible Order Notes Input -->
                    @if (isOrderNotesOpen() || orderNotes()) {
                      <div class="pt-1 animate-fade-in">
                        <input
                          type="text"
                          [value]="orderNotes()"
                          (input)="onOrderNotesChange($event)"
                          maxlength="500"
                          [placeholder]="selectedOrderType() === 'DineIn' ? 'رقم الطاولة أو ملاحظات التقديم...' : selectedOrderType() === 'Delivery' ? 'عنوان التوصيل أو رقم الهاتف...' : 'ملاحظات التحضير والتجهيز...'"
                          class="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                          data-testid="order-notes-input"
                        />
                      </div>
                    }
                  </div>
                }

                <!-- Payment Method Selector & Tender Splitting Form -->
                <div class="space-y-3 my-3">
                  <!-- Segmented Payment Method Selector -->
                  <div>
                    <label class="text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1.5 flex items-center justify-between">
                      <span>طريقة السداد:</span>
                      <span class="text-[10px] font-semibold text-amber-700 dark:text-[#E9FF78]">
                        {{ paymentMode() === 'Cash' ? 'سداد فوري نقداً' : paymentMode() === 'ElectronicWallet' ? 'سداد فوري محفظة' : 'دفع مجزأ' }}
                      </span>
                    </label>

                    <div class="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F3F5F3] dark:bg-[#16191D] border border-[#D0DCD2] dark:border-[#2D3339]">
                      <!-- Cash (نقداً) -->
                      <button
                        type="button"
                        (click)="selectPaymentMode('Cash')"
                        [ngClass]="paymentMode() === 'Cash' ? 'bg-[#E9FF78] text-[#111315] font-bold shadow-sm' : 'text-[#555E57] dark:text-[#9DA4A0] hover:text-[#111315] dark:hover:text-[#F3F5F3] hover:bg-white dark:hover:bg-[#25292E]'"
                        class="min-h-[44px] py-2 px-1 rounded-lg text-xs transition-all flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer select-none text-center"
                      >
                        <span class="truncate">نقداً (F4)</span>
                      </button>

                      <!-- Electronic Wallet (المحفظة الإلكترونية) -->
                      <button
                        type="button"
                        (click)="selectPaymentMode('ElectronicWallet')"
                        [ngClass]="paymentMode() === 'ElectronicWallet' ? 'bg-blue-600 text-white font-bold shadow-sm' : 'text-[#555E57] dark:text-[#9DA4A0] hover:text-[#111315] dark:hover:text-[#F3F5F3] hover:bg-white dark:hover:bg-[#25292E]'"
                        class="min-h-[44px] py-2 px-1 rounded-lg text-xs transition-all flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer select-none text-center"
                      >
                        <span class="text-[11px] sm:text-xs whitespace-nowrap">محفظة (F5)</span>
                      </button>

                      <!-- Split Payment (دفع مختلط) -->
                      <button
                        type="button"
                        (click)="selectPaymentMode('Split')"
                        [ngClass]="paymentMode() === 'Split' ? 'bg-purple-600 text-white font-bold shadow-sm' : 'text-[#555E57] dark:text-[#9DA4A0] hover:text-[#111315] dark:hover:text-[#F3F5F3] hover:bg-white dark:hover:bg-[#25292E]'"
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
                        <p class="font-bold text-emerald-900 dark:text-[#F3F5F3]">سداد نقدي كامل (تلقائي)</p>
                        <p class="text-[10px] text-emerald-700 dark:text-[#9DA4A0]">يُسجل كامل المبلغ نقداً عند الحفظ دون إدخال يدوي</p>
                      </div>
                      <div class="text-left font-mono font-bold text-emerald-700 dark:text-[#4ADE80] text-sm">
                        {{ grandTotal() | number:'1.2-2' }} {{ '' | storeCurrency }}
                      </div>
                    </div>
                  }

                  <!-- Single Payment Mode: Electronic Wallet (Automatic - No Manual Entry) -->
                  @if (paymentMode() === 'ElectronicWallet') {
                    <div class="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-300 dark:border-blue-700/50 flex items-center justify-between text-xs animate-fade-in">
                      <div>
                        <p class="font-bold text-blue-900 dark:text-[#F3F5F3]">سداد بالمحفظة الإلكترونية (تلقائي)</p>
                        <p class="text-[10px] text-blue-700 dark:text-[#9DA4A0]">يُسجل كامل المبلغ بالمحفظة دون إدخال يدوي</p>
                      </div>
                      <div class="text-left font-mono font-bold text-blue-700 dark:text-[#60A5FA] text-sm">
                        {{ grandTotal() | number:'1.2-2' }} {{ '' | storeCurrency }}
                      </div>
                    </div>
                  }

                  <!-- Split Payment Mode: Manual Amount Entry -->
                  @if (paymentMode() === 'Split') {
                    <div class="space-y-2.5 p-3 rounded-xl bg-[#F8FAF8] dark:bg-[#16191D]/70 border border-[#D0DCD2] dark:border-[#2D3339] animate-fade-in">
                      <!-- Cash Split Input -->
                      <div>
                        <label for="splitCashInput" class="block text-xs text-[#555E57] dark:text-[#9DA4A0] mb-1 font-medium">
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
                            class="w-full min-h-[42px] rounded-lg bg-white dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] pl-3 pr-9 py-2 text-sm font-bold font-mono focus:outline-none focus:ring-2 focus:ring-[#E9FF78]"
                          />
                          <span class="absolute right-2.5 text-xs text-amber-700 dark:text-[#E9FF78] font-semibold pointer-events-none">{{ '' | storeCurrency }}</span>
                        </div>
                      </div>

                      <!-- Electronic Wallet Split Input -->
                      <div>
                        <label for="splitWalletInput" class="block text-xs text-[#555E57] dark:text-[#9DA4A0] mb-1 font-medium">
                          المبلغ المدفوع بالمحفظة الإلكترونية (Wallet):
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
                            class="w-full min-h-[42px] rounded-lg bg-white dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] text-[#111315] dark:text-[#F3F5F3] pl-3 pr-9 py-2 text-sm font-bold font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          <span class="absolute right-2.5 text-xs text-blue-600 dark:text-[#60A5FA] font-semibold pointer-events-none">{{ '' | storeCurrency }}</span>
                        </div>
                      </div>
                    </div>
                  }

                  <!-- Real-time Dynamic Payment Summary -->
                  <div class="p-3 rounded-xl bg-[#F8FAF8] dark:bg-[#25292E]/60 border border-[#D0DCD2] dark:border-[#2D3339] space-y-2 text-xs">
                    <div class="flex items-center justify-between">
                      <span class="text-[#555E57] dark:text-[#9DA4A0]">إجمالي الفاتورة:</span>
                      <span class="font-bold font-mono text-[#111315] dark:text-[#F3F5F3]">{{ grandTotal() | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-[#555E57] dark:text-[#9DA4A0]">إجمالي المدفوع:</span>
                      <span class="font-bold font-mono text-[#111315] dark:text-[#F3F5F3]">{{ paidAmount() | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
                    </div>
                    <div class="flex items-center justify-between pt-1.5 border-t border-[#D0DCD2] dark:border-[#2D3339]">
                      <span class="text-[#555E57] dark:text-[#9DA4A0]">المتبقي (آجل):</span>
                      <span
                        [ngClass]="remainingAmount() > 0 ? 'text-amber-700 dark:text-[#F59E0B] font-bold' : 'text-emerald-700 dark:text-[#4ADE80] font-bold'"
                        class="font-mono text-sm"
                      >
                        {{ remainingAmount() | number:'1.2-2' }} {{ '' | storeCurrency }}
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
                    <div class="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-[#D0DCD2]/40 text-xs text-amber-800 dark:text-[#FCD34D] flex items-center gap-2">
                      <svg class="w-4 h-4 text-amber-600 dark:text-[#E9FF78] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
                  class="w-full min-h-[50px] py-3.5 px-4 rounded-xl text-sm sm:text-base font-black text-[#111315] bg-[#E9FF78] hover:bg-[#d8f060] active:bg-[#c5dc4c] disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer text-center"
                >
                  @if (!pwaService.isOnline()) {
                    <span class="inline-flex items-center gap-1.5 text-red-800">
                      <svg class="w-4 h-4 text-red-800" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      <span>غير متصل بالإنترنت - إتمام البيع معطل</span>
                    </span>
                  } @else if (isCompletingSale()) {
                    <span class="inline-block w-4 h-4 border-2 border-[#111315] border-t-transparent rounded-full animate-spin"></span>
                    <span>جاري إتمام البيع وخصم المخزون...</span>
                  } @else if (isSaleCompleted()) {
                    <span class="inline-flex items-center gap-1.5">
                      <svg class="w-4 h-4 text-[#111315]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
                    <div class="inline-flex items-center gap-1 font-mono text-amber-700 dark:text-[#E9FF78]">
                      <span>{{ lastCompletedInvoiceNumber() }}</span>
                      <app-copy-invoice-button [invoiceNumber]="lastCompletedInvoiceNumber()!" />
                    </div>
                  </div>
                }

                <div class="flex items-center justify-between text-[11px] text-[#555E57] dark:text-[#9DA4A0] px-1">
                  <span>يخصم المخزون ذرياً</span>
                  <span class="text-emerald-700 dark:text-emerald-400 font-semibold">إيصال حراري 80مم معتمد</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      }

      <!-- Collapsible Cashier Keyboard Shortcuts Status Bar (F1-F10 + Esc) -->
      @if (isShortcutsBarOpen()) {
        <div class="p-2 sm:px-3 sm:py-2 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm flex items-center justify-between gap-1 text-[11px] overflow-x-auto select-none flex-shrink-0 touch-scroll animate-fade-in" data-testid="pos-shortcuts-bar">
          <div class="flex items-center gap-2 sm:gap-3 flex-nowrap shrink-0 text-[#555E57] dark:text-[#9DA4A0]">
            <span class="inline-flex items-center gap-1">
              <kbd class="px-1.5 py-0.5 rounded bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] font-mono text-[10px] font-bold text-[#111315] dark:text-[#F3F5F3]">F1</kbd>
              <span>بحث/ماسح</span>
            </span>
            <span class="inline-flex items-center gap-1">
              <kbd class="px-1.5 py-0.5 rounded bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] font-mono text-[10px] font-bold text-[#111315] dark:text-[#F3F5F3]">F2</kbd>
              <span>فاتورة/فحص</span>
            </span>
            <span class="inline-flex items-center gap-1">
              <kbd class="px-1.5 py-0.5 rounded bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] font-mono text-[10px] font-bold text-[#111315] dark:text-[#F3F5F3]">F3</kbd>
              <span>ربط عميل</span>
            </span>
            <span class="inline-flex items-center gap-1">
              <kbd class="px-1.5 py-0.5 rounded bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] font-mono text-[10px] font-bold text-[#111315] dark:text-[#F3F5F3]">F4</kbd>
              <span>نقداً</span>
            </span>
            <span class="inline-flex items-center gap-1">
              <kbd class="px-1.5 py-0.5 rounded bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] font-mono text-[10px] font-bold text-[#111315] dark:text-[#F3F5F3]">F5</kbd>
              <span>محفظة</span>
            </span>
            <span class="inline-flex items-center gap-1">
              <kbd class="px-1.5 py-0.5 rounded bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] font-mono text-[10px] font-bold text-[#111315] dark:text-[#F3F5F3]">F6</kbd>
              <span>حفظ مسودة</span>
            </span>
            <span class="inline-flex items-center gap-1">
              <kbd class="px-1.5 py-0.5 rounded bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] font-mono text-[10px] font-bold text-[#111315] dark:text-[#F3F5F3]">F7</kbd>
              <span>المسودات</span>
            </span>
            <span class="inline-flex items-center gap-1">
              <kbd class="px-1.5 py-0.5 rounded bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] font-mono text-[10px] font-bold text-[#111315] dark:text-[#F3F5F3]">F8</kbd>
              <span>إفراغ</span>
            </span>
            <span class="inline-flex items-center gap-1">
              <kbd class="px-1.5 py-0.5 rounded bg-[#E9FF78] border border-[#d8f060] font-mono text-[10px] font-black text-[#111315]">F10</kbd>
              <span class="font-bold text-[#111315] dark:text-[#F3F5F3]">إتمام البيع</span>
            </span>
            <span class="inline-flex items-center gap-1">
              <kbd class="px-1.5 py-0.5 rounded bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] font-mono text-[10px] font-bold text-[#111315] dark:text-[#F3F5F3]">Esc</kbd>
              <span>إغلاق / تراجع</span>
            </span>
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
        [storeName]="activeStoreName()"
        [isCompletedSale]="isSaleCompleted()"
        (closed)="closeReceiptModal()"
        (newSale)="startNewSaleTransaction()"
      />

      <!-- Kitchen Order Ticket Modal (KOT) -->
      <app-kitchen-order-ticket-modal
        [isOpen]="isKotModalOpen()"
        [ticketData]="kotTicketData()"
        [storeName]="activeStoreName()"
        (closed)="isKotModalOpen.set(false)"
      />

      <!-- Fashion Variant Picker Modal -->
      <app-fashion-variant-modal
        [isOpen]="isFashionModalOpen()"
        [product]="activeFashionProduct()"
        (variantSelected)="onFashionVariantSelected($event)"
        (closed)="isFashionModalOpen.set(false)"
      />

      <!-- Fashion Model Catalog Picker Modal (Real DB Models) -->
      <app-modal
        [isOpen]="isFashionPickerListOpen()"
        title="اختر الموديل من كتالوج الملابس والأزياء"
        size="md"
        (closed)="isFashionPickerListOpen.set(false)"
      >
        <div class="space-y-3 text-xs select-none" dir="rtl">
          @if (fashionCatalogModels().length === 0) {
            <div class="p-6 text-center space-y-2 text-[#555E57] dark:text-[#9DA4A0]">
              <p class="font-bold text-sm text-[#111315] dark:text-[#F3F5F3]">لا توجد موديلات ملابس بمقاسات وألوان مسجلة حالياً</p>
              <p>أضف موديل جديد وحدد المقاسات والألوان من دليل المنتجات ليظهر هنا مباشرة.</p>
            </div>
          } @else {
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto">
              @for (fm of fashionCatalogModels(); track fm.id) {
                <button
                  type="button"
                  (click)="selectFashionModelFromCatalog(fm)"
                  class="p-3 rounded-xl bg-gray-50 dark:bg-[#25292E] hover:bg-pink-50 dark:hover:bg-pink-950/30 border border-gray-200 dark:border-gray-700 text-right transition-all cursor-pointer"
                >
                  <div class="font-extrabold text-sm text-[#111315] dark:text-white">{{ fm.name }}</div>
                  <div class="flex items-center justify-between mt-1 text-[11px] text-[#555E57] dark:text-[#9DA4A0]">
                    <span class="font-mono">{{ fm.baseSku }}</span>
                    <span class="font-mono font-bold text-pink-700 dark:text-pink-400">{{ fm.basePrice | number:'1.2-2' }} ج</span>
                  </div>
                </button>
              }
            </div>
          }
        </div>
      </app-modal>

      <!-- Open Price Entry Modal (GENERAL_RETAIL AllowOpenPrice = true) -->
      <app-modal
        [isOpen]="isOpenPriceModalOpen()"
        title="تحديد السعر المفتوح للصنف / الخدمة"
        size="sm"
        (closed)="cancelOpenPricePrompt()"
      >
        @if (pendingOpenPriceItem(); as pending) {
          <div class="space-y-4 text-xs select-none" dir="rtl">
            <div class="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800">
              <div class="font-bold text-sm text-[#111315] dark:text-white">{{ pending.name }}</div>
              <div class="text-[11px] text-[#555E57] dark:text-[#9DA4A0] mt-0.5">
                الكمية: <strong class="font-mono">{{ pending.quantity }}</strong>
              </div>
            </div>

            <div>
              <label class="block font-bold text-gray-800 dark:text-gray-200 mb-1.5">أدخل سعر الوحدة المطلوب ({{ '' | storeCurrency }}):</label>
              <input
                type="number"
                min="0"
                step="0.5"
                [ngModel]="openPriceValue()"
                (ngModelChange)="openPriceValue.set(+$event || 0)"
                class="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#1E2226] border border-indigo-400 text-lg font-mono font-black text-center focus:outline-none focus:ring-2 focus:ring-indigo-500"
                data-testid="open-price-input"
              />
            </div>

            <div class="flex items-center justify-end gap-2 pt-2 border-t border-gray-200 dark:border-gray-800">
              <app-button variant="outline" (btnClick)="cancelOpenPricePrompt()">إلغاء</app-button>
              <app-button variant="primary" (btnClick)="confirmOpenPricePrompt()">تأكيد السعر وإضافة للسلة</app-button>
            </div>
          </div>
        }
      </app-modal>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PosCashierRegisterComponent implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly tenantState = inject(TenantStateService, { optional: true });
  readonly posService = inject(PosService);
  private readonly productsService = inject(ProductsService);
  private readonly inventoryService = inject(InventoryService);
  private readonly toastService = inject(ToastService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly sessionRestoration = inject(SessionRestorationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly printManager = inject(PrintManagerService);
  private readonly specService = inject(IndustrySpecializationService, { optional: true });
  readonly pwaService = inject(PwaService);

  private readonly productStockCache = new Map<number, number>();

  private routeSubscription?: Subscription;
  readonly isLoadingDraft = signal<boolean>(false);

  readonly barcodeInputRef = viewChild<ElementRef<HTMLInputElement>>('barcodeInput');
  readonly lookupSearchRef = viewChild<ProductSearchComponent>('lookupSearch');
  readonly invoiceSearchRef = viewChild<ProductSearchComponent>('invoiceSearch');
  readonly receiptModalRef = viewChild<SimpleReceiptModalComponent>('receiptModalRef');
  readonly pharmacyToolsRef = viewChild<PharmacyToolsComponent>('pharmacyToolsRef');
  readonly electronicsToolsRef = viewChild<ElectronicsToolsComponent>('electronicsToolsRef');
  readonly restaurantTouchGridRef = viewChild<RestaurantTouchGridComponent>('restaurantTouchGridRef');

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

  // Store Industry Profile & Real DB POS Catalog
  readonly storeProfile = signal<StoreIndustryProfileDto | null>(null);
  readonly profileLoaded = signal<boolean>(false);
  readonly catalogProducts = computed<PosCatalogItemDto[]>(() => {
    const catSig = (this.posService as any).catalog;
    return typeof catSig === 'function' ? (catSig()?.products ?? []) : [];
  });
  readonly catalogCategories = computed<PosCatalogCategoryDto[]>(() => {
    const catSig = (this.posService as any).catalog;
    return typeof catSig === 'function' ? (catSig()?.categories ?? []) : [];
  });
  readonly catalogModifierGroups = computed<RestaurantModifierGroupDto[]>(() => {
    const catSig = (this.posService as any).catalog;
    return typeof catSig === 'function' ? (catSig()?.modifierGroups ?? []) : [];
  });
  readonly restaurantTables = signal<RestaurantTableDto[]>([]);
  readonly selectedTableId = signal<number | null>(null);
  readonly lastKdsSentSignature = signal<string>('');
  readonly activePromotions = signal<PromotionRuleDto[]>([]);

  readonly isRestaurant = computed(() => {
    const profile = this.storeProfile();
    if (!profile) return false;
    return profile.industryCode === 'RESTAURANT_CAFE' ||
      (profile.capabilities && profile.capabilities.some(c => c === 'KitchenOrders' || c === 'DeliveryOrders' || c === 'TableManagement'));
  });

  readonly isRestaurantMenu = computed(() => {
    const profile = this.storeProfile();
    return !!profile && profile.industryCode === 'RESTAURANT_CAFE';
  });

  // Collapsible UI State Signals (Declutter POS)
  readonly isSecondaryToolsOpen = signal<boolean>(false);
  readonly isShortcutsBarOpen = signal<boolean>(false);
  readonly isOrderNotesOpen = signal<boolean>(false);

  readonly isRetailFood = computed(() => {
    const profile = this.storeProfile();
    if (!profile) return false;
    return profile.industryCode === 'RETAIL_FOOD' || profile.industryCode === 'FOOD_GROCERY';
  });

  readonly isFashion = computed(() => {
    const profile = this.storeProfile();
    if (!profile) return false;
    return profile.industryCode === 'RETAIL_FASHION';
  });

  readonly isPharmacy = computed(() => {
    const profile = this.storeProfile();
    if (!profile) return false;
    return profile.industryCode === 'HEALTHCARE_PHARMACY';
  });

  readonly isElectronics = computed(() => {
    const profile = this.storeProfile();
    if (!profile) return false;
    return profile.industryCode === 'ELECTRONICS';
  });

  readonly isGeneralRetail = computed(() => {
    const profile = this.storeProfile();
    if (!profile) return false;
    return profile.industryCode === 'GENERAL_RETAIL';
  });

  readonly selectedOrderType = signal<RestaurantOrderType>('Takeaway');
  readonly orderNotes = signal<string>('');
  readonly tableNumber = signal<string>('');
  readonly deliveryAddress = signal<string>('');
  readonly deliveryCustomerName = signal<string>('');
  readonly deliveryCustomerPhone = signal<string>('');

  readonly isKotModalOpen = signal<boolean>(false);
  readonly isFashionModalOpen = signal<boolean>(false);
  readonly isFashionPickerListOpen = signal<boolean>(false);
  readonly activeFashionProduct = signal<FashionProductModel | null>(null);

  readonly isOpenPriceModalOpen = signal<boolean>(false);
  readonly openPriceValue = signal<number>(0);
  readonly pendingOpenPriceItem = signal<{
    id: number;
    name: string;
    barcode: string | null;
    quantity: number;
    attributesJson?: string | null;
    isStockExempt?: boolean;
  } | null>(null);

  readonly fashionCatalogModels = computed<FashionProductModel[]>(() => {
    return (this.catalogProducts() || [])
      .filter((item) => {
        const attrs = parseProductAttributes(item.attributesJson);
        return (
          (Array.isArray(attrs.availableSizes) && attrs.availableSizes.length > 0) ||
          (Array.isArray(attrs.availableColors) && attrs.availableColors.length > 0) ||
          this.isFashion()
        );
      })
      .map((item) => this.mapCatalogItemToFashionModel(item));
  });

  readonly hasMissingSerialItem = computed<boolean>(() => {
    return this.cart().some((item) => {
      if (!item.requiresSerial) return false;
      const attrs = parseProductAttributes(item.attributesJson) as Record<string, any>;
      return !attrs['serialNumber'] && !attrs['imei'];
    });
  });

  readonly kotTicketData = computed<KotTicketData>(() => ({
    storeName: this.resolveActiveStoreName(),
    orderNumber: this.currentDraftInvoiceNumber() || 'KOT-' + Math.floor(100 + Math.random() * 900),
    orderType: this.selectedOrderType(),
    tableNumber: this.tableNumber() || null,
    customerName: this.deliveryCustomerName() || this.selectedCustomer()?.name || null,
    customerPhone: this.deliveryCustomerPhone() || this.selectedCustomer()?.phoneNumber || null,
    deliveryAddress: this.deliveryAddress() || null,
    orderNotes: this.orderNotes() || null,
    dateTime: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    cashierName: (typeof this.auth?.fullName === 'function' ? this.auth.fullName() : (this.auth?.fullName as any)) || 'كاشير رئيسي',
    items: this.cart()
  }));

  readonly priceLookupPlaceholder = computed(() => {
    const profile = this.storeProfile();
    if (profile && profile.hasValidProfile) {
      return `امسح باركود المنتج بالماسح الضوئي أو اكتب اسمه (${profile.subtypeNameAr})...`;
    }
    return 'امسح باركود الصنف بالماسح الضوئي أو اكتب اسمه لمعاينة السعر والمواصفات...';
  });

  readonly invoiceSearchPlaceholder = computed(() => {
    const profile = this.storeProfile();
    if (profile && profile.hasValidProfile) {
      if (profile.industryCode === 'RESTAURANT_CAFE') {
        return `ابحث عن الوجبة أو المشروب أو امسح الباركود (${profile.subtypeNameAr})...`;
      }
      if (profile.industryCode === 'FOOD_GROCERY') {
        return `امسح باركود الصنف أو ابحث بالاسم (يدعم الوزن) (${profile.subtypeNameAr})...`;
      }
      if (profile.industryCode === 'RETAIL_FASHION') {
        return `امسح باركود الموديل أو ابحث بالاسم والمقاس (${profile.subtypeNameAr})...`;
      }
      if (profile.industryCode === 'HEALTHCARE_PHARMACY') {
        return `امسح باركود الدواء أو ابحث بالاسم التجاري/العلمي (${profile.subtypeNameAr})...`;
      }
      if (profile.industryCode === 'ELECTRONICS') {
        return `امسح باركود الجهاز أو ابحث بالاسم أو السيريال (${profile.subtypeNameAr})...`;
      }
      return `امسح باركود الصنف أو اكتب اسمه (${profile.subtypeNameAr})...`;
    }
    return 'امسح باركود الصنف بالماسح الضوئي أو ابحث باسمه (إضافة فورية للسلة)...';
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
    const subtotal = this.cart().reduce((acc, curr) => acc + curr.lineTotal, 0);
    const discountRate = this.selectedCustomer()?.discountRate ?? 0;
    const discounted = discountRate > 0 && discountRate <= 100
      ? subtotal * (1 - discountRate / 100)
      : subtotal;
    return Math.round(discounted * 100) / 100;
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
    this.loadPosCatalog();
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
        if (profile?.industryCode === 'RESTAURANT_CAFE') {
          this.loadRestaurantTables();
        }
        if (profile?.industryCode === 'RETAIL_FOOD' || profile?.industryCode === 'FOOD_GROCERY') {
          this.loadActivePromotions();
        }
      },
      error: () => {
        this.profileLoaded.set(true);
      }
    });
  }

  loadActivePromotions(): void {
    if (!this.specService) return;
    this.specService.getPromotions(true).subscribe({
      next: (promos) => this.activePromotions.set(promos || []),
      error: () => {}
    });
  }

  private applyPromotionsToLine(line: CartLineItem): CartLineItem {
    const promos = this.activePromotions();
    if (!promos.length) return line;

    const catalogMatch = this.catalogProducts().find((c) => c.id === line.productId);
    const basePrice = catalogMatch ? catalogMatch.sellingPrice : line.sellingPrice;
    const categoryId = catalogMatch?.categoryId ?? null;

    const rule =
      promos.find((r) => r.isActive && r.productId === line.productId && line.quantity >= r.requiredQuantity) ||
      promos.find((r) => r.isActive && !r.productId && categoryId && r.categoryId === categoryId && line.quantity >= r.requiredQuantity);

    if (!rule) {
      if (catalogMatch && line.sellingPrice !== basePrice) {
        return {
          ...line,
          sellingPrice: basePrice,
          lineTotal: Math.round(line.quantity * basePrice * 100) / 100
        };
      }
      return line;
    }

    let newLineTotal = Math.round(line.quantity * basePrice * 100) / 100;
    if (rule.ruleType === 'MultiBuy' && rule.requiredQuantity > 0 && rule.promoPrice >= 0) {
      const bundles = Math.floor(line.quantity / rule.requiredQuantity);
      const remainder = Math.round((line.quantity - bundles * rule.requiredQuantity) * 1000) / 1000;
      newLineTotal = Math.round((bundles * rule.promoPrice + remainder * basePrice) * 100) / 100;
    } else if (rule.ruleType === 'QuantityDiscount' && rule.discountPercentage > 0) {
      const discountedUnit = basePrice * (1 - rule.discountPercentage / 100);
      newLineTotal = Math.round(line.quantity * discountedUnit * 100) / 100;
    }

    const effectiveUnitPrice = line.quantity > 0
      ? Math.round((newLineTotal / line.quantity) * 10000) / 10000
      : basePrice;

    return {
      ...line,
      sellingPrice: effectiveUnitPrice,
      lineTotal: newLineTotal
    };
  }

  loadRestaurantTables(): void {
    if (!this.specService) return;
    this.specService.getTables().subscribe({
      next: (tables) => this.restaurantTables.set(tables || []),
      error: () => {}
    });
  }

  loadPosCatalog(): void {
    if (typeof (this.posService as any).getPosCatalog === 'function') {
      (this.posService as any).getPosCatalog().subscribe({
        next: (cat: any) => {
          if (cat && Array.isArray(cat.products)) {
            for (const p of cat.products) {
              this.productStockCache.set(p.id, Number(p.availableStock) || 0);
            }
          }
        },
        error: () => {
          // Non-blocking: cashier scanner & fallback search remain usable
        }
      });
    }
  }

  private mapCatalogItemToFashionModel(item: PosCatalogItemDto): FashionProductModel {
    const attrs = parseProductAttributes(item.attributesJson);
    const stock = Number(item.availableStock) || 0;
    const rawSizes = Array.isArray(attrs.availableSizes) && attrs.availableSizes.length > 0
      ? attrs.availableSizes
      : ['S', 'M', 'L', 'XL'];
    const rawColors = Array.isArray(attrs.availableColors) && attrs.availableColors.length > 0
      ? attrs.availableColors
      : [{ name: 'أسود', hex: '#111827' }];

    return {
      id: item.id,
      name: item.name,
      category: 'apparel',
      baseSku: attrs.styleCode || item.barcodeNumber || `MOD-${item.id}`,
      basePrice: item.sellingPrice,
      availableSizes: rawSizes.map((sz) => ({ size: sz, stock: stock > 0 ? stock : 1 })),
      availableColors: rawColors
    };
  }

  onRestaurantItemAdded(item: AddedRestaurantItem): void {
    this.addProductDetails(
      item.id,
      item.name,
      null,
      item.sellingPrice,
      item.quantity,
      item.attributesJson,
      false,
      true,
      true
    );
  }

  onRestaurantItemCustomized(ev: { index: number; item: AddedRestaurantItem }): void {
    this.cart.update((items) =>
      items.map((line, idx) =>
        idx === ev.index
          ? {
              ...line,
              sellingPrice: ev.item.sellingPrice,
              lineTotal: Math.round(line.quantity * ev.item.sellingPrice * 100) / 100,
              attributesJson: ev.item.attributesJson
            }
          : line
      )
    );
    this.toastService.showSuccess(`تم تحديث تخصيص "${ev.item.name}"`);
  }

  customizeCartLine(index: number): void {
    const line = this.cart()[index];
    if (!line) return;
    this.restaurantTouchGridRef()?.openCustomizeForCartLine(index, line);
  }

  dispatchCartToKds(showToast: boolean = true, salesInvoiceId?: number | null): void {
    const items = this.cart();
    if (!this.specService || items.length === 0) {
      if (showToast) this.toastService.showWarning('السلة فارغة — أضف وجبات أولاً للإرسال للمطبخ');
      return;
    }

    const signature = JSON.stringify(
      items.map((i) => ({ id: i.productId, qty: i.quantity, attrs: i.attributesJson || '' }))
    );
    if (!showToast && this.lastKdsSentSignature() === signature) {
      return;
    }

    const catalog = this.catalogProducts();
    const byStation = new Map<string, any[]>();
    for (const line of items) {
      const catItem = catalog.find((c) => c.id === line.productId);
      const prodAttrs = parseProductAttributes(catItem?.attributesJson);
      const station = prodAttrs.preparationStation || 'HotKitchen';
      const lineAttrs = parseProductAttributes(line.attributesJson) as Record<string, any>;

      const list = byStation.get(station) || [];
      list.push({
        productId: line.productId,
        name: line.productName,
        qty: line.quantity,
        size: lineAttrs['size'] || null,
        addOns: lineAttrs['addOns'] || [],
        kitchenNotes: lineAttrs['kitchenNotes'] || null
      });
      byStation.set(station, list);
    }

    const tableDisplay = this.tableNumber() ? `طاولة #${this.tableNumber()}` : null;
    const notesSummary = this.buildOrderNotesSummary() || null;

    byStation.forEach((stationItems, station) => {
      this.specService!.createKitchenOrder({
        itemsSnapshotJson: JSON.stringify(stationItems),
        station,
        salesInvoiceId: salesInvoiceId ?? this.currentDraftId(),
        restaurantTableId: this.selectedTableId(),
        tableName: tableDisplay,
        notes: notesSummary
      }).subscribe({
        error: () => {}
      });
    });

    this.lastKdsSentSignature.set(signature);
    if (showToast) {
      this.toastService.showSuccess(`تم إرسال الطلب إلى شاشة المطبخ (${byStation.size} محطة تحضير)`);
    }
  }

  onDeliveryDetailsChange(details: { name: string; phone: string; address: string }): void {
    this.deliveryCustomerName.set(details.name);
    this.deliveryCustomerPhone.set(details.phone);
    this.deliveryAddress.set(details.address);
    this.toastService.showInfo(`تم حفظ بيانات التوصيل للعميل: ${details.name}`);
  }

  onQuickKeyItemAdded(item: QuickKeyItem): void {
    this.addProductDetails(
      item.id,
      item.name,
      item.barcode || null,
      item.price,
      1,
      JSON.stringify({ quickKey: true, category: item.category })
    );
  }

  onScaleItemAdded(item: { productId: number; productName: string; sellingPrice: number; weightKg: number; attributesJson: string }): void {
    this.addProductDetails(
      item.productId,
      item.productName,
      null,
      item.sellingPrice,
      item.weightKg,
      item.attributesJson,
      true
    );
  }

  openFashionVariantPicker(prod?: FashionProductModel): void {
    if (prod) {
      this.activeFashionProduct.set(prod);
      this.isFashionModalOpen.set(true);
      return;
    }

    const models = this.fashionCatalogModels();
    if (models.length === 1) {
      this.activeFashionProduct.set(models[0]);
      this.isFashionModalOpen.set(true);
      return;
    }

    this.isFashionPickerListOpen.set(true);
  }

  selectFashionModelFromCatalog(prod: FashionProductModel): void {
    this.isFashionPickerListOpen.set(false);
    this.activeFashionProduct.set(prod);
    this.isFashionModalOpen.set(true);
  }

  onFashionVariantSelected(variant: AddedFashionVariant): void {
    this.addProductDetails(
      variant.productId,
      `${variant.productName} (${variant.size} - ${variant.color})`,
      variant.sku,
      variant.sellingPrice,
      variant.quantity,
      variant.attributesJson
    );
  }

  onPharmacyMedicineDispensed(item: { productId: number; productName: string; sellingPrice: number; quantity: number; attributesJson: string }): void {
    this.addProductDetails(
      item.productId,
      item.productName,
      null,
      item.sellingPrice,
      item.quantity,
      item.attributesJson
    );
  }

  onElectronicsDeviceAdded(device: AddedElectronicsDevice): void {
    this.addProductDetails(
      device.productId,
      `${device.productName} [${device.serialNumber}]`,
      device.serialNumber,
      device.sellingPrice,
      device.quantity,
      device.attributesJson
    );
  }

  onGeneralRetailServiceAdded(service: { productId: number; productName: string; sellingPrice: number; quantity: number; attributesJson: string }): void {
    this.addProductDetails(
      service.productId,
      service.productName,
      null,
      service.sellingPrice,
      service.quantity,
      service.attributesJson
    );
  }

  setOrderType(type: RestaurantOrderType): void {
    this.selectedOrderType.set(type);
  }

  onOrderNotesChange(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.orderNotes.set(value);
  }

  formatOrderType(type?: string | null): string {
    if (!type) return '';
    const map: Record<string, string> = {
      DineIn: 'صالة',
      Takeaway: 'تيك أواي',
      Delivery: 'توصيل'
    };
    return map[type] || type;
  }

  formatAttributes(json?: string | null): string {
    if (!json || !json.trim()) return '';
    try {
      const parsed = JSON.parse(json);
      if (typeof parsed === 'object' && parsed !== null) {
        if (Array.isArray(parsed)) {
          return parsed.join(', ');
        }
        const hiddenKeys = new Set([
          'returnEligibleDays', 'isScaleItem', 'warrantyTerms', 'productKind',
          'allowOpenPrice', 'isService', 'hasModifiers', 'requiresSerial',
          'requiresExpiry', 'stripsPerBox', 'expiryAlertDays', 'boxSize',
          'unitType', 'productVariantId', 'preparationStation', 'icon',
          'unitOfMeasure', 'requiresExpiryTracking', 'pluCode', 'defaultTareGrams',
          'quickKey', 'isQuickKey', 'isBestSeller', 'category', 'colorHex'
        ]);
        const labelMap: Record<string, string> = {
          size: 'المقاس',
          color: 'اللون',
          variantSku: 'SKU',
          serialNumber: 'السيريال',
          imei: 'IMEI',
          dispenseUnit: 'الوحدة',
          weightKg: 'الوزن (كجم)',
          tareGrams: 'العبوة (جم)',
          pricePerKg: 'سعر الكيلو',
          kitchenNotes: 'ملاحظات المطبخ',
          addOns: 'الإضافات'
        };
        return Object.entries(parsed)
          .filter(([k, v]) => !hiddenKeys.has(k) && v !== null && v !== undefined && v !== '' && v !== false && (!Array.isArray(v) || v.length > 0))
          .map(([k, v]) => `${labelMap[k] || k}: ${Array.isArray(v) ? v.join(', ') : v}`)
          .join(' | ');
      }
      return String(parsed);
    } catch {
      return json;
    }
  }

  // Global Keyboard Shortcuts (F1-F10 + Escape)
  @HostListener('window:keydown', ['$event'])
  handleGlobalShortcuts(event: KeyboardEvent): void {
    if (event.key === 'F1') {
      event.preventDefault();
      this.focusScannerInput();
    } else if (event.key === 'F2') {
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
    } else if (event.key === 'F3') {
      event.preventDefault();
      this.focusCustomerInput();
    } else if (event.key === 'F4') {
      event.preventDefault();
      this.selectPaymentMode('Cash');
    } else if (event.key === 'F5') {
      event.preventDefault();
      this.selectPaymentMode('ElectronicWallet');
    } else if (event.key === 'F6') {
      event.preventDefault();
      this.saveDraft();
    } else if (event.key === 'F7') {
      event.preventDefault();
      this.toggleDraftsDrawer();
    } else if (event.key === 'F8') {
      event.preventDefault();
      this.confirmClearCart();
    } else if (event.key === 'F10') {
      event.preventDefault();
      this.completeCheckout();
    } else if (event.key === 'Escape') {
      if (this.receiptModalOpen()) {
        event.preventDefault();
        this.closeReceiptModal();
      } else if (this.draftsDrawerOpen()) {
        event.preventDefault();
        this.closeDraftsDrawer();
      } else if (this.customerSearchResults().length > 0) {
        event.preventDefault();
        this.customerSearchResults.set([]);
      } else if (this.scannedLookupItem()) {
        event.preventDefault();
        this.scannedLookupItem.set(null);
        this.focusScannerInput();
      }
    }
  }

  focusCustomerInput(): void {
    this.isSecondaryToolsOpen.set(true);
    setTimeout(() => {
      const el = document.getElementById('posCustomerSearchInput');
      if (el) (el as HTMLInputElement).focus();
    }, 0);
  }

  toggleDraftsDrawer(): void {
    if (this.draftsDrawerOpen()) {
      this.closeDraftsDrawer();
    } else {
      this.openDraftsDrawer();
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
              this.toastService.showError(`لم يتم العثور على أي صنف يطابق "${query}"`);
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
              this.toastService.showError(`لم يتم العثور على أي صنف يطابق "${query}"`);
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
    this.selectedOrderType.set('Takeaway');
    this.orderNotes.set('');
    this.selectedTableId.set(null);
    this.tableNumber.set('');
    this.lastKdsSentSignature.set('');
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

  onProductSearchSelected(event: ProductSelectEvent): void {
    this.addProductToCart(event.product, event.quantity || 1);
  }

  addProductByBarcode(b: BarcodeLookupDto): void {
    const qty = b.scannedQuantity !== undefined && b.scannedQuantity > 0 ? b.scannedQuantity : 1;
    const catalogMatch = this.catalogProducts().find((c) => c.id === b.productId);
    const attrsJson = b.attributesJson ?? catalogMatch?.attributesJson ?? null;
    this.tryAddResolvedProduct({
      id: b.productId,
      name: b.productName,
      barcode: b.barcodeNumber,
      sellingPrice: b.sellingPrice,
      quantity: qty,
      attributesJson: attrsJson,
      isScaleItem: !!b.isScaleBarcode,
      isStockExempt: !!catalogMatch?.isStockExempt,
      allowOpenPrice: !!catalogMatch?.allowOpenPrice
    });
  }

  addProductToCart(product: ProductDto, quantity: number = 1): void {
    const catalogMatch = this.catalogProducts().find((c) => c.id === product.id);
    const attrsJson = product.attributesJson ?? catalogMatch?.attributesJson ?? null;
    this.tryAddResolvedProduct({
      id: product.id,
      name: product.name,
      barcode: product.barcodeNumber,
      sellingPrice: product.sellingPrice,
      quantity,
      attributesJson: attrsJson,
      isScaleItem: false,
      isStockExempt: !!(catalogMatch?.isStockExempt || product.productKind === 'MenuDish' || product.productKind === 'Service'),
      allowOpenPrice: !!(product.allowOpenPrice || catalogMatch?.allowOpenPrice)
    });
    this.scannerQuery.set('');
    this.productSearchResults.set([]);
  }

  private tryAddResolvedProduct(input: {
    id: number;
    name: string;
    barcode: string | null;
    sellingPrice: number;
    quantity: number;
    attributesJson?: string | null;
    isScaleItem?: boolean;
    isStockExempt?: boolean;
    allowOpenPrice?: boolean;
  }): void {
    const attrs = parseProductAttributes(input.attributesJson) as Record<string, any>;

    // 0. Restaurant Menu Dish Sizes & Modifiers Modal (Unified for Search/Barcode)
    if (
      this.isRestaurantMenu() &&
      !attrs['size'] &&
      !attrs['addOns'] &&
      ((Array.isArray(attrs['sizes']) && attrs['sizes'].length > 0) ||
        (Array.isArray(attrs['modifierGroups']) && attrs['modifierGroups'].length > 0))
    ) {
      const catMatch = this.catalogProducts().find((c) => c.id === input.id);
      const opened = this.restaurantTouchGridRef()?.openModifierModalForCatalogItem(
        catMatch || {
          id: input.id,
          name: input.name,
          categoryId: null,
          categoryName: null,
          sellingPrice: input.sellingPrice,
          defaultPurchasePrice: 0,
          barcodeNumber: input.barcode,
          availableStock: 0,
          isStockExempt: true,
          productKind: 'MenuDish',
          allowOpenPrice: false,
          attributesJson: input.attributesJson
        }
      );
      if (opened) return;
    }

    // 1. Pharmacy Expiry Hard Blocker (Phase 3.4)
    if (typeof attrs['expiryDate'] === 'string' && attrs['expiryDate'].trim()) {
      const todayIso = new Date().toISOString().split('T')[0];
      if (attrs['expiryDate'].slice(0, 10) <= todayIso) {
        this.pharmacyToolsRef()?.triggerExpiryBlock(input.name, attrs['expiryDate']);
        this.toastService.showError(`محظور صرف "${input.name}": الدواء منتهي الصلاحية (${attrs['expiryDate']})`);
        return;
      }
    }

    // 2. Fashion Direct Variant Scan or Picker Modal (Phase 3.3)
    const variants = Array.isArray(attrs['variants']) ? attrs['variants'] : [];
    const hasMatrix =
      (Array.isArray(attrs['availableSizes']) && attrs['availableSizes'].length > 0) ||
      (Array.isArray(attrs['availableColors']) && attrs['availableColors'].length > 0);
    if (!attrs['size'] && !attrs['color'] && (variants.length > 0 || hasMatrix)) {
      const directVariant = input.barcode
        ? variants.find((v: any) => v.sku === input.barcode)
        : null;
      if (directVariant) {
        const mergedAttrs = JSON.stringify({
          ...attrs,
          size: directVariant.size,
          color: directVariant.color,
          sku: directVariant.sku
        });
        this.addProductDetails(
          input.id,
          `${input.name} (${directVariant.size} - ${directVariant.color})`,
          directVariant.sku,
          input.sellingPrice,
          Math.max(1, Math.round(input.quantity)),
          mergedAttrs,
          false,
          false
        );
        return;
      }

      const fashionModel = this.mapCatalogItemToFashionModel({
        id: input.id,
        name: input.name,
        categoryId: null,
        categoryName: null,
        sellingPrice: input.sellingPrice,
        defaultPurchasePrice: 0,
        barcodeNumber: input.barcode,
        availableStock: this.productStockCache.get(input.id) ?? 0,
        isStockExempt: false,
        productKind: 'StockItem',
        allowOpenPrice: false,
        attributesJson: input.attributesJson
      });
      this.openFashionVariantPicker(fashionModel);
      return;
    }

    // 3. Electronics Mandatory Serial/IMEI Modal Prompt (Phase 3.5)
    if (attrs['requiresSerial'] === true && !attrs['serialNumber']) {
      const tools = this.electronicsToolsRef();
      if (tools) {
        tools.promptDeviceSerial({
          productId: input.id,
          productName: input.name,
          sellingPrice: input.sellingPrice,
          category: 'electronics',
          defaultWarrantyMonths: Number(attrs['warrantyMonths']) || 12,
          warrantyAgent: attrs['warrantyAgent'],
          warrantyTerms: attrs['warrantyTerms']
        });
        return;
      }
    }

    // 4. General Retail Open Price Modal Prompt (Phase 3.6)
    if (input.allowOpenPrice || attrs['allowOpenPrice'] === true) {
      this.pendingOpenPriceItem.set({
        id: input.id,
        name: input.name,
        barcode: input.barcode,
        quantity: input.quantity,
        attributesJson: input.attributesJson,
        isStockExempt: input.isStockExempt || attrs['productKind'] === 'Service' || attrs['isService'] === true
      });
      this.openPriceValue.set(input.sellingPrice);
      this.isOpenPriceModalOpen.set(true);
      return;
    }

    const effectiveQty = this.isFashion() ? Math.max(1, Math.round(input.quantity)) : input.quantity;
    const stockExempt =
      !!input.isStockExempt ||
      attrs['productKind'] === 'MenuDish' ||
      attrs['productKind'] === 'Service' ||
      attrs['isService'] === true;

    this.addProductDetails(
      input.id,
      input.name,
      input.barcode,
      input.sellingPrice,
      effectiveQty,
      input.attributesJson,
      !!(input.isScaleItem || attrs['isScaleItem']),
      stockExempt,
      false,
      Number(attrs['stripsPerBox']) || 1,
      !!attrs['requiresSerial']
    );
  }

  confirmOpenPricePrompt(): void {
    const pending = this.pendingOpenPriceItem();
    if (!pending) return;

    const price = Math.max(0, Number(this.openPriceValue()) || 0);
    this.isOpenPriceModalOpen.set(false);
    this.pendingOpenPriceItem.set(null);

    this.addProductDetails(
      pending.id,
      pending.name,
      pending.barcode,
      price,
      pending.quantity,
      pending.attributesJson,
      false,
      !!pending.isStockExempt
    );
  }

  cancelOpenPricePrompt(): void {
    this.isOpenPriceModalOpen.set(false);
    this.pendingOpenPriceItem.set(null);
  }

  setCartItemPharmacyFraction(index: number, fraction: 'box' | 'strip'): void {
    this.clearCompletedSaleStateIfAny();
    this.cart.update((items) => {
      const copy = [...items];
      const item = copy[index];
      if (!item) return items;
      const strips = Math.max(1, item.stripsPerBox || 1);
      const newQty = fraction === 'strip' ? Math.round((1 / strips) * 1000) / 1000 : 1;
      const attrs = parseProductAttributes(item.attributesJson) as Record<string, any>;
      attrs['dispenseUnit'] = fraction === 'strip' ? 'شريط' : 'علبة كاملة';
      copy[index] = {
        ...item,
        quantity: newQty,
        lineTotal: Math.round(newQty * item.sellingPrice * 100) / 100,
        attributesJson: JSON.stringify(attrs)
      };
      return copy;
    });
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

  private addProductDetails(
    id: number,
    name: string,
    barcode: string | null,
    price: number,
    quantity: number = 1,
    attributesJson?: string | null,
    isScaleItem: boolean = false,
    isStockExempt: boolean = false,
    allowSeparateLine: boolean = false,
    stripsPerBox: number = 1,
    requiresSerial: boolean = false
  ): void {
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

    const attrs = parseProductAttributes(attributesJson) as Record<string, any>;
    const resolvedExempt =
      isStockExempt ||
      attrs['productKind'] === 'MenuDish' ||
      attrs['productKind'] === 'Service' ||
      attrs['isService'] === true;
    const resolvedStrips = Math.max(1, stripsPerBox || Number(attrs['stripsPerBox']) || 1);
    const resolvedSerial = requiresSerial || attrs['requiresSerial'] === true;

    const existingIndex = allowSeparateLine
      ? -1
      : this.cart().findIndex(
          (i) => i.productId === id && (!attributesJson || i.attributesJson === attributesJson) && i.sellingPrice === price
        );

    if (existingIndex >= 0) {
      // Duplicate Line Item Aggregation (DEC-05 / REQ-POS-03)
      this.cart.update((items) => {
        const copy = [...items];
        const existing = copy[existingIndex];
        const updatedQty = Math.round((existing.quantity + quantity) * 1000) / 1000;
        copy[existingIndex] = this.applyPromotionsToLine({
          ...existing,
          quantity: updatedQty,
          lineTotal: Math.round(updatedQty * existing.sellingPrice * 100) / 100,
          attributesJson: attributesJson || existing.attributesJson,
          isScaleItem: isScaleItem || existing.isScaleItem,
          isStockExempt: existing.isStockExempt || resolvedExempt,
          stripsPerBox: existing.stripsPerBox || resolvedStrips,
          requiresSerial: existing.requiresSerial || resolvedSerial
        });
        return copy;
      });
      this.toastService.showInfo(`تمت زيادة كمية "${name}" في السلة (${this.cart()[existingIndex].quantity})`);
    } else {
      // Append new line with unit selling price and initial stock
      const initialStock = this.productStockCache.get(id);
      const roundedQty = Math.round(quantity * 1000) / 1000;
      const newLine: CartLineItem = this.applyPromotionsToLine({
        productId: id,
        productName: name,
        barcodeNumber: barcode,
        sellingPrice: price,
        quantity: roundedQty,
        lineTotal: Math.round(roundedQty * price * 100) / 100,
        availableStock: initialStock,
        attributesJson: attributesJson,
        isScaleItem: isScaleItem,
        isStockExempt: resolvedExempt,
        stripsPerBox: resolvedStrips,
        requiresSerial: resolvedSerial
      });
      this.cart.update((items) => [newLine, ...items]);
      this.toastService.showSuccess(`تمت إضافة "${name}" إلى السلة`);

      if (initialStock === undefined && !resolvedExempt) {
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
      const step = !this.isFashion() && item.quantity < 1 && item.quantity % 1 !== 0 ? 0.25 : 1;
      const rawNew = item.quantity + step;
      const newQty = this.isFashion() ? Math.max(1, Math.round(rawNew)) : Math.round(rawNew * 1000) / 1000;
      copy[index] = this.applyPromotionsToLine({ ...item, quantity: newQty, lineTotal: Math.round(newQty * item.sellingPrice * 100) / 100 });
      return copy;
    });
  }

  decrementItemQuantity(index: number): void {
    this.clearCompletedSaleStateIfAny();
    const item = this.cart()[index];
    const step = !this.isFashion() && item.quantity <= 1 && item.quantity > 0.25 && item.quantity % 1 !== 0 ? 0.25 : 1;
    if (item.quantity <= step) {
      this.removeCartItem(index);
    } else {
      this.cart.update((items) => {
        const copy = [...items];
        const rawNew = item.quantity - step;
        const newQty = this.isFashion()
          ? Math.max(1, Math.round(rawNew))
          : Math.max(0.001, Math.round(rawNew * 1000) / 1000);
        copy[index] = this.applyPromotionsToLine({ ...item, quantity: newQty, lineTotal: Math.round(newQty * item.sellingPrice * 100) / 100 });
        return copy;
      });
    }
  }

  onQuantityInputChange(index: number, event: Event): void {
    this.clearCompletedSaleStateIfAny();
    const input = event.target as HTMLInputElement;
    const qty = parseFloat(input.value);
    if (!isNaN(qty) && qty > 0) {
      const roundedQty = this.isFashion()
        ? Math.max(1, Math.round(qty))
        : Math.round(qty * 1000) / 1000;
      this.cart.update((items) => {
        const copy = [...items];
        const item = copy[index];
        copy[index] = this.applyPromotionsToLine({ ...item, quantity: roundedQty, lineTotal: Math.round(roundedQty * item.sellingPrice * 100) / 100 });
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
    this.selectedOrderType.set('Takeaway');
    this.orderNotes.set('');
    this.selectedTableId.set(null);
    this.tableNumber.set('');
    this.lastKdsSentSignature.set('');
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

  private toDraftItemInput(item: CartLineItem): DraftItemInput {
    const input: DraftItemInput = {
      productId: item.productId,
      quantitySold: item.quantity
    };
    if (item.attributesJson) {
      input.attributesJson = item.attributesJson;
    }
    const catalogMatch = this.catalogProducts().find((c) => c.id === item.productId);
    if (
      catalogMatch &&
      (catalogMatch.allowOpenPrice ||
        catalogMatch.productKind === 'MenuDish' ||
        catalogMatch.productKind === 'Service' ||
        this.isRestaurant() ||
        this.isRetailFood()) &&
      catalogMatch.sellingPrice !== item.sellingPrice
    ) {
      input.unitSellingPriceOverride = item.sellingPrice;
    }
    return input;
  }

  // Draft Operations (DEC-04)
  saveDraft(): void {
    if (this.cart().length === 0 || this.isSavingDraft()) return;

    this.isSavingDraft.set(true);
    const draftItems = this.cart().map((i) => this.toDraftItemInput(i));
    const draftId = this.currentDraftId();

    const draftPayload: SaveSalesDraftRequest = {
      customerId: this.selectedCustomer()?.id,
      items: draftItems
    };
    if (this.isRestaurant()) {
      draftPayload.orderType = this.selectedOrderType();
      if (this.selectedOrderType() === 'DineIn' && this.selectedTableId()) {
        draftPayload.restaurantTableId = this.selectedTableId();
      }
      const notesList: string[] = [];
      if (this.tableNumber()) {
        notesList.push(`طاولة #${this.tableNumber()}`);
      }
      if (this.deliveryAddress()) {
        notesList.push(`توصيل: ${this.deliveryAddress()} (${this.deliveryCustomerName()} - ${this.deliveryCustomerPhone()})`);
      }
      if (this.orderNotes()?.trim()) {
        notesList.push(this.orderNotes().trim());
      }
      if (notesList.length) {
        draftPayload.notes = notesList.join(' | ');
      }
    } else if (this.orderNotes()?.trim()) {
      draftPayload.notes = this.orderNotes().trim();
    }

    if (draftId) {
      this.posService.updateDraft(draftId, draftPayload).subscribe({
        next: (updated) => {
          this.isSavingDraft.set(false);
          this.currentDraftInvoiceNumber.set(updated.invoiceNumber);
          if (this.isRestaurant()) {
            this.loadRestaurantTables();
          }
          this.toastService.showSuccess(`تم تحديث المسودة (${updated.invoiceNumber}) في السيرفر`);
        },
        error: (err) => {
          this.isSavingDraft.set(false);
          this.toastService.showError(err.parsedError?.detail || 'فشل في تحديث المسودة');
        }
      });
    } else {
      this.posService.createDraft(draftPayload).subscribe({
        next: (created) => {
          this.isSavingDraft.set(false);
          this.currentDraftId.set(created.id);
          this.currentDraftInvoiceNumber.set(created.invoiceNumber);
          this.sessionRestoration.saveSnapshot('/pos', undefined, created.id);
          if (this.isRestaurant()) {
            this.loadRestaurantTables();
          }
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

        if (draft.orderType) {
          this.selectedOrderType.set(draft.orderType as RestaurantOrderType);
        } else {
          this.selectedOrderType.set('Takeaway');
        }
        this.orderNotes.set(draft.notes || '');

        const lines: CartLineItem[] = draft.items.map((i) => ({
          productId: i.productId,
          productName: i.productName,
          barcodeNumber: i.barcodeNumber || null,
          sellingPrice: i.sellingPricePerUnit,
          quantity: i.quantitySold,
          lineTotal: i.lineTotal,
          availableStock: this.productStockCache.get(i.productId),
          attributesJson: i.attributesJson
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
    if (this.hasMissingSerialItem()) {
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
      storeName: this.resolveActiveStoreName(),
      invoiceNumber: this.currentDraftInvoiceNumber() || (this.currentDraftId() ? `DFT-${this.currentDraftId()}` : 'إيصال مبدئي (غير معتمد)'),
      dateTimeLocal: this.getCairoNowFormatted(),
      items: this.cart().map((item) => ({
        productName: item.productName,
        quantity: item.quantity,
        unitSellingPrice: item.sellingPrice,
        attributesJson: item.attributesJson ?? null
      })),
      totalAmount: this.grandTotal(),
      paidAmount: this.paymentMode() === 'Cash' ? this.grandTotal() : this.paidAmount(),
      remainingAmount: this.remainingAmount(),
      orderType: this.isRestaurant() ? this.selectedOrderType() : undefined,
      notes: this.buildOrderNotesSummary()
    };

    this.completedReceipt.set(receipt);
    this.receiptModalOpen.set(true);

    this.triggerThermalPrint(
      `إيصال-مبدئي-${receipt.invoiceNumber}`,
      () => {
        // Safe callback when browser print dialog closes (printed or cancelled)
        if (!this.isSaleCompleted()) {
          this.receiptModalOpen.set(false);
          this.focusScannerInput();
        }
      }
    );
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

    // Prevent duplicate sale submissions if already completed; re-open & trigger reprint
    if (this.isSaleCompleted()) {
      const existingReceipt = this.completedReceipt();
      if (existingReceipt) {
        this.receiptModalOpen.set(true);
        this.triggerThermalPrint(`فاتورة-${existingReceipt.invoiceNumber}`);
      } else if (this.lastCompletedInvoiceId()) {
        this.retryReceiptPrint();
      }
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

    const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0);
    if (totalPaid + 0.005 < this.grandTotal() && !this.selectedCustomer()) {
      this.isSubmittingCheckout.set(false);
      this.toastService.showError('يرجى اختيار العميل أولاً لإتمام البيع الآجل أو السداد الجزئي.');
      return;
    }

    const draftItems = this.cart().map((i) => this.toDraftItemInput(i));
    const draftId = this.currentDraftId();

    const draftPayload: SaveSalesDraftRequest = {
      customerId: this.selectedCustomer()?.id,
      items: draftItems
    };
    if (this.isRestaurant()) {
      draftPayload.orderType = this.selectedOrderType();
      if (this.selectedOrderType() === 'DineIn' && this.selectedTableId()) {
        draftPayload.restaurantTableId = this.selectedTableId();
      }
      const notesList: string[] = [];
      if (this.tableNumber()) {
        notesList.push(`طاولة #${this.tableNumber()}`);
      }
      if (this.deliveryAddress()) {
        notesList.push(`توصيل: ${this.deliveryAddress()} (${this.deliveryCustomerName()} - ${this.deliveryCustomerPhone()})`);
      }
      if (this.orderNotes()?.trim()) {
        notesList.push(this.orderNotes().trim());
      }
      if (notesList.length) {
        draftPayload.notes = notesList.join(' | ');
      }
    } else if (this.orderNotes()?.trim()) {
      draftPayload.notes = this.orderNotes().trim();
    }

    if (draftId) {
      // Update draft items first then complete
      this.posService.updateDraft(draftId, draftPayload).subscribe({
        next: () => this.executeSaleCompletion(draftId, payments),
        error: (err) => {
          if (err?.status === 404) {
            // Stale/deleted draft: clear reference and create a fresh draft seamlessly
            this.currentDraftId.set(null);
            this.currentDraftInvoiceNumber.set(null);
            this.sessionRestoration.clearActiveDraft();
            this.posService.createDraft(draftPayload).subscribe({
              next: (created) => {
                this.currentDraftId.set(created.id);
                this.executeSaleCompletion(created.id, payments);
              },
              error: (createErr) => {
                this.isSubmittingCheckout.set(false);
                this.toastService.showError(createErr.parsedError?.detail || 'فشل في تسجيل عملية البيع');
              }
            });
            return;
          }
          this.isSubmittingCheckout.set(false);
          this.toastService.showError(err.parsedError?.detail || 'فشل في تحديث بيانات البيع');
        }
      });
    } else {
      // Create draft first then complete
      this.posService.createDraft(draftPayload).subscribe({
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
        if (this.isRestaurantMenu()) {
          this.dispatchCartToKds(false, completed.id);
          this.selectedTableId.set(null);
          this.tableNumber.set('');
          this.loadRestaurantTables();
        }
        this.currentDraftId.set(null);
        this.currentDraftInvoiceNumber.set(null);
        this.sessionRestoration.clearActiveDraft();
        this.sessionRestoration.clearTemporaryCart();

        // 2. Fetch 9-field simple receipt (DEC-07) and trigger thermal print after DOM mount
        this.posService.getSimpleReceipt(completed.id).subscribe({
          next: (receipt) => {
            this.isSubmittingCheckout.set(false);
            this.completedReceipt.set({
              ...receipt,
              storeName: this.resolveActiveStoreName(receipt.storeName)
            });
            this.receiptModalOpen.set(true);

            this.triggerThermalPrint(
              `فاتورة-${completed.invoiceNumber}`,
              () => this.focusScannerInput(),
              () => {
                this.receiptPrintError.set(`نجحت عملية البيع برقم (${completed.invoiceNumber})، ولكن تعذرت طباعة الإيصال.`);
                this.toastService.showWarning('نجحت عملية البيع ولكن تعذرت طباعة الإيصال');
              }
            );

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
        this.completedReceipt.set({
          ...receipt,
          storeName: this.resolveActiveStoreName(receipt.storeName)
        });
        this.receiptPrintError.set(null);
        this.receiptModalOpen.set(true);
        this.triggerThermalPrint(`فاتورة-${receipt.invoiceNumber}`);
        this.toastService.showSuccess('تمت إعادة إرسال الإيصال للطباعة');
      },
      error: () => {
        this.isRetryingPrint.set(false);
        this.toastService.showError('تعذرت إعادة طباعة الإيصال');
      }
    });
  }

  readonly activeStoreName = computed(() => this.resolveActiveStoreName());

  private resolveActiveStoreName(receiptStoreName?: string | null): string {
    const fromReceipt = receiptStoreName?.trim();
    if (fromReceipt && fromReceipt !== 'MONO') {
      return fromReceipt;
    }
    const active = this.auth.activeStore()?.storeName?.trim();
    if (active && active !== 'MONO') {
      return active;
    }
    return fromReceipt || active || 'نقطة البيع';
  }

  private buildOrderNotesSummary(): string | undefined {
    if (this.isRestaurant()) {
      const notesList: string[] = [];
      if (this.tableNumber()) {
        notesList.push(`طاولة #${this.tableNumber()}`);
      }
      if (this.deliveryAddress()) {
        notesList.push(`توصيل: ${this.deliveryAddress()} (${this.deliveryCustomerName()} - ${this.deliveryCustomerPhone()})`);
      }
      if (this.orderNotes()?.trim()) {
        notesList.push(this.orderNotes().trim());
      }
      return notesList.length ? notesList.join(' | ') : undefined;
    }
    const trimmed = this.orderNotes()?.trim();
    return trimmed || undefined;
  }

  private triggerThermalPrint(
    jobTitle: string,
    onAfterPrint?: () => void,
    onError?: () => void,
    retriesLeft = 8
  ): void {
    const runAttempt = (remaining: number) => {
      const container = typeof document !== 'undefined'
        ? document.getElementById('thermal-receipt-isolated-container')
        : null;

      if (!container && remaining > 0) {
        setTimeout(() => runAttempt(remaining - 1), 40);
        return;
      }

      try {
        const modalRef = this.receiptModalRef();
        if (modalRef) {
          modalRef.printReceipt(onAfterPrint, jobTitle);
        } else {
          this.printManager.printThermalReceipt('thermal-receipt-isolated-container', onAfterPrint, jobTitle);
        }
      } catch (err) {
        console.error('Thermal print error:', err);
        onError?.();
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => runAttempt(retriesLeft));
    } else {
      setTimeout(() => runAttempt(retriesLeft), 50);
    }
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
    this.selectedOrderType.set('Takeaway');
    this.orderNotes.set('');
    this.selectedTableId.set(null);
    this.tableNumber.set('');
    this.lastKdsSentSignature.set('');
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
        timeZone: this.tenantState?.timezone() || 'Africa/Cairo',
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
