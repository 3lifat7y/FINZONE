import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnInit,
  OnDestroy,
  ElementRef,
  ViewChild,
  HostListener,
  inject,
  signal,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, Observable, debounceTime, distinctUntilChanged, switchMap, of, catchError, map } from 'rxjs';
import { ProductsService } from '../../../core/services/products.service';
import { BarcodeScannerService } from '../../../core/services/barcode-scanner.service';
import { ToastService } from '../../../core/services/toast.service';
import { ProductDto } from '../../../core/models/product.models';
import { BarcodeLookupDto } from '../../../core/models/pos.models';
import { CameraBarcodeScannerModalComponent } from '../camera-barcode-scanner/camera-barcode-scanner-modal.component';

import { StoreCurrencyPipe } from '../../pipes/store-currency.pipe';
/**
 * Convert BarcodeLookupDto to standard ProductDto
 */
export function barcodeLookupToProductDto(lookup: BarcodeLookupDto): ProductDto & { scannedQuantity?: number; isScaleBarcode?: boolean } {
  return {
    id: lookup.productId,
    name: lookup.productName,
    categoryId: lookup.categoryId,
    categoryName: lookup.categoryName,
    supplierId: lookup.supplierId,
    supplierName: lookup.supplierName,
    sellingPrice: lookup.sellingPrice,
    defaultPurchasePrice: lookup.defaultPurchasePrice,
    barcodeNumber: lookup.barcodeNumber,
    createdAtUtc: new Date().toISOString(),
    lastModifiedAtUtc: null,
    attributesJson: lookup.attributesJson ?? null,
    scannedQuantity: lookup.scannedQuantity,
    isScaleBarcode: lookup.isScaleBarcode
  };
}

export interface ProductSelectEvent {
  product: ProductDto;
  source: 'barcode' | 'manual';
  quantity?: number;
}

/**
 * Unified Product Search & Barcode Scanning Component
 * Provides seamless, high-speed product selection via:
 * 1. Hardware/CCD laser barcode scanning with keyboard-wedge emulation.
 * 2. Debounced real-time autocomplete product name search (partial & exact).
 * 3. Keyboard navigation (Up/Down/Enter/Escape).
 * 4. Automatic consecutive scanning without requiring manual mouse clicks.
 * 5. Strict rejection of unknown barcodes (never creates products automatically).
 */
@Component({
  selector: 'app-product-search',
  standalone: true,
  imports: [CommonModule, FormsModule, DecimalPipe, CameraBarcodeScannerModalComponent, StoreCurrencyPipe],
  template: `
    <div class="relative w-full select-none" dir="rtl" #containerRef>
      <!-- Unified Input Container -->
      <div
        class="relative flex items-center w-full rounded-full bg-[#FFFFFF] dark:bg-[#1C1F23] border transition-all duration-200 shadow-sm"
        [ngClass]="{
          'border-[#17191C] dark:border-[#E9FF78] ring-2 ring-[#E9FF78]/30': isFocused() || isOpen(),
          'border-[#EF4444] ring-2 ring-[#EF4444]/30': unknownBarcodeError(),
          'border-[#D0DCD2] dark:border-[#2D3339] hover:border-[#17191C]/60 dark:hover:border-[#E9FF78]/60': !isFocused() && !isOpen() && !unknownBarcodeError()
        }"
      >
        <!-- Barcode / Search Leading Icon -->
        <div class="pr-3.5 pl-2 flex items-center justify-center pointer-events-none text-[#17191C] dark:text-[#E9FF78] flex-shrink-0">
          @if (isLoading()) {
            <svg class="animate-spin w-4 h-4 text-[#17191C] dark:text-[#E9FF78]" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          } @else {
            <svg class="w-5 h-5 text-[#17191C] dark:text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M3 4h3m12 0h3M3 20h3m12 0h3M7 8v8m3-8v8m2-8v8m3-8v8m2-8v8" />
            </svg>
          }
        </div>

        <!-- Text / Barcode Input -->
        <input
          #searchInput
          type="text"
          [value]="searchQuery()"
          (input)="onInputChange($event)"
          (keydown)="onKeydown($event)"
          (focus)="onInputFocus()"
          (blur)="onInputBlur()"
          [placeholder]="placeholder"
          [disabled]="disabled"
          class="w-full bg-transparent text-[#111315] dark:text-[#F3F5F3] placeholder-[#8B9690] py-2.5 pr-2 pl-3 text-xs sm:text-sm focus:outline-none font-sans"
          [ngClass]="{ 'font-mono': isNumericQuery() }"
          autocomplete="off"
          spellcheck="false"
        />

        <!-- Active *Qty Multiplier Badge -->
        @if (pendingMultiplier() > 1) {
          <button
            type="button"
            (click)="pendingMultiplier.set(1)"
            class="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 font-mono font-black text-[11px] flex-shrink-0 cursor-pointer border border-amber-300 dark:border-amber-700"
            title="اضغط لإلغاء مضاعف الكمية"
            data-testid="qty-multiplier-badge"
          >
            ×{{ pendingMultiplier() }} ✕
          </button>
        }

        <!-- Clear Button -->
        @if (searchQuery().length > 0) {
          <button
            type="button"
            (click)="clearSearch()"
            class="min-w-[32px] min-h-[32px] inline-flex items-center justify-center p-1 text-[#5A6860] dark:text-[#9BAAA0] hover:text-[#EF4444] transition-colors focus:outline-none flex-shrink-0 cursor-pointer"
            title="مسح البحث"
            aria-label="مسح البحث"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        }

        <!-- Camera Scanner Button (Mobile Only) -->
        @if (enableMobileCamera) {
          <button
            type="button"
            (click)="openCameraScanner($event)"
            class="camera-scanner-btn inline-flex md:hidden items-center justify-center min-w-[36px] min-h-[36px] p-2 text-[#111315] dark:text-[#E9FF78] hover:bg-[#E9EFEB] dark:hover:bg-[#2C3036] active:scale-95 rounded-full transition-all flex-shrink-0 cursor-pointer ml-1.5"
            title="مسح الباركود بكاميرا الهاتف"
            aria-label="مسح الباركود بكاميرا الهاتف"
            [disabled]="disabled"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>
        }
      </div>

      <!-- Dedicated Mobile Camera Barcode Scanner Modal -->
      @if (isCameraScannerOpen()) {
        <app-camera-barcode-scanner-modal
          (barcodeDetected)="onCameraBarcodeDetected($event)"
          (closed)="closeCameraScanner()"
        />
      }

      <!-- Unknown Barcode Error Notification Banner -->
      @if (unknownBarcodeError(); as errCode) {
        <div class="absolute top-full right-0 left-0 mt-1.5 p-2.5 rounded-xl bg-[#FEF2F2] dark:bg-[#7F1D1D]/90 border border-[#EF4444] text-xs text-[#991B1B] dark:text-[#FCA5A5] shadow-xl z-50 flex items-center justify-between animate-fade-in">
          <div class="flex items-center gap-2">
            <svg class="w-4 h-4 text-[#EF4444] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <span>الباركود <strong class="font-mono text-[#111315] dark:text-white">[{{ errCode }}]</strong> غير مسجل في النظام.</span>
          </div>
          <button
            type="button"
            (click)="unknownBarcodeError.set(null)"
            class="min-h-[28px] text-[11px] text-[#5A6860] dark:text-white/80 hover:text-[#111315] dark:hover:text-white px-2.5 py-1 rounded-full bg-[#E9EFEB] dark:bg-black/20 hover:bg-[#D0DCD2] dark:hover:bg-black/30 transition-colors cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      }

      <!-- Autocomplete Results Dropdown -->
      @if (isOpen() && !unknownBarcodeError()) {
        <div
          class="absolute top-full right-0 left-0 mt-1.5 bg-[#FFFFFF] dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] rounded-[24px] shadow-2xl z-50 overflow-hidden max-h-72 flex flex-col animate-fade-in"
        >
          <!-- Results Header -->
          <div class="px-4 py-2 bg-[#F3F5F3] dark:bg-[#17191C] border-b border-[#E2E8E3] dark:border-[#2D3339] flex items-center justify-between text-[11px] text-[#5A6860] dark:text-[#9BAAA0] flex-shrink-0">
            <span>نتائج البحث ({{ searchResults().length }} صنف)</span>
            <span class="text-[10px] text-[#8B9690]">استخدم [↑ / ↓] للتنقل و [Enter] للاختيار</span>
          </div>

          <!-- Results List -->
          @if (searchResults().length > 0) {
            <div class="overflow-y-auto divide-y divide-[#E2E8E3] dark:divide-[#2D3339] flex-1 hide-scrollbar">
              @for (item of searchResults(); track item.id; let idx = $index) {
                <div
                  (click)="selectProduct(item, 'manual')"
                  (mouseenter)="activeIndex.set(idx)"
                  class="p-3 flex items-center justify-between transition-colors cursor-pointer"
                  [ngClass]="{
                    'bg-[#E9EFEB] dark:bg-[#24272C] border-r-4 border-[#17191C] dark:border-[#E9FF78] text-[#111315] dark:text-[#F3F5F3]': activeIndex() === idx,
                    'hover:bg-[#F3F5F3] dark:hover:bg-[#24272C]/70 text-[#111315] dark:text-[#F3F5F3]': activeIndex() !== idx
                  }"
                >
                  <!-- Product Identity Info -->
                  <div class="flex flex-col gap-0.5 overflow-hidden pr-1">
                    <div class="flex items-center gap-2">
                      <span class="font-bold text-xs sm:text-sm truncate">{{ item.name }}</span>
                      @if (item.barcodeNumber) {
                        <span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#E9EFEB] dark:bg-[#2C3036] border border-[#D0DCD2] dark:border-[#3E454E] text-[#111315] dark:text-[#E9FF78] flex-shrink-0">
                          {{ item.barcodeNumber }}
                        </span>
                      }
                    </div>
                    <div class="flex items-center gap-2 text-[10px] text-[#5A6860] dark:text-[#9BAAA0]">
                      @if (item.categoryName) {
                        <span>التصنيف: <strong class="text-[#111315] dark:text-[#E9FF78]">{{ item.categoryName }}</strong></span>
                      }
                      @if (item.supplierName) {
                        <span>• المورد: <strong>{{ item.supplierName }}</strong></span>
                      }
                    </div>
                  </div>

                  <!-- Price Display -->
                  <div class="text-left flex-shrink-0 pl-1">
                    @if (priceType === 'purchase') {
                      <div class="text-xs font-mono font-bold text-[#5A6860] dark:text-[#9BAAA0]">
                        {{ item.defaultPurchasePrice | number:'1.2-2' }} <span class="text-[10px]">{{ '' | storeCurrency }}</span>
                      </div>
                      <span class="text-[9px] text-[#8B9690]">سعر الشراء</span>
                    } @else if (priceType === 'selling') {
                      <div class="text-xs sm:text-sm font-mono font-black text-[#111315] dark:text-[#E9FF78]">
                        {{ item.sellingPrice | number:'1.2-2' }} <span class="text-[10px] font-normal">{{ '' | storeCurrency }}</span>
                      </div>
                      <span class="text-[9px] text-[#8B9690]">سعر البيع</span>
                    }
                  </div>
                </div>
              }
            </div>
          } @else if (!isLoading() && hasSearched()) {
            <!-- Empty Results State -->
            <div class="p-6 text-center space-y-1.5 text-xs text-[#B9AFC2]">
              
              <p class="font-bold text-[#F4EFF8]">لم يتم العثور على أي صنف يطابق "{{ searchQuery() }}"</p>
              <p class="text-[11px] text-[#8E829B]">
                تأكد من كتابة اسم الصنف أو مسح رمز الباركود المعتمد بشكل صحيح.
              </p>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
    }
  `]
})
export class ProductSearchComponent implements OnInit, OnDestroy {
  @Input() placeholder: string = 'امسح باركود الصنف أو اكتب اسمه للبحث والإضافة الفورية...';
  @Input() autoClearOnSelect: boolean = true;
  @Input() priceType: 'selling' | 'purchase' | 'none' = 'selling';
  @Input() enableGlobalScanner: boolean = true;
  @Input() playAudioFeedback: boolean = true;
  @Input() autofocus: boolean = false;
  @Input() disabled: boolean = false;
  @Input() enableMobileCamera: boolean = true;
  @Input() refocusOnSelect: boolean = true;
  @Input() refocusOnBarcodeScan: boolean = true;

  @Output() productSelect = new EventEmitter<ProductDto>();
  @Output() productSelectEvent = new EventEmitter<ProductSelectEvent>();
  @Output() productSelectWithQty = new EventEmitter<{ product: ProductDto; source: 'barcode' | 'manual'; quantity: number }>();
  @Output() unknownBarcode = new EventEmitter<string>();
  @Output() searchQueryChange = new EventEmitter<string>();
  @Output() searchCleared = new EventEmitter<void>();
  @Output() cameraScanStarted = new EventEmitter<void>();
  @Output() cameraScanCompleted = new EventEmitter<string>();

  @ViewChild('searchInput') searchInputRef?: ElementRef<HTMLInputElement>;
  @ViewChild('containerRef') containerRef?: ElementRef<HTMLDivElement>;

  private readonly productsService = inject(ProductsService, { optional: true });
  private readonly barcodeScannerService = inject(BarcodeScannerService, { optional: true });
  private readonly toastService = inject(ToastService, { optional: true });

  readonly searchQuery = signal<string>('');
  readonly searchResults = signal<ProductDto[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly isOpen = signal<boolean>(false);
  readonly isFocused = signal<boolean>(false);
  readonly activeIndex = signal<number>(-1);
  readonly hasSearched = signal<boolean>(false);
  readonly unknownBarcodeError = signal<string | null>(null);
  readonly isCameraScannerOpen = signal<boolean>(false);
  readonly pendingMultiplier = signal<number>(1);

  private readonly searchSubject = new Subject<string>();
  private searchSubscription?: Subscription;
  private scannerSubscription?: Subscription;

  ngOnInit(): void {
    // Setup debounced real-time autocomplete search pipeline
    this.searchSubscription = this.searchSubject.pipe(
      debounceTime(220),
      distinctUntilChanged(),
      switchMap((term) => {
        const trimmed = term.trim();
        if (trimmed.length < 2) {
          this.searchResults.set([]);
          this.isOpen.set(false);
          this.isLoading.set(false);
          this.hasSearched.set(false);
          return of([]);
        }

        this.isLoading.set(true);
        this.unknownBarcodeError.set(null);

        if (!this.productsService) return of([]);
        return this.productsService.getProducts(trimmed).pipe(
          catchError(() => {
            this.isLoading.set(false);
            return of([]);
          })
        );
      })
    ).subscribe((products) => {
      this.searchResults.set(products);
      this.isLoading.set(false);
      this.hasSearched.set(true);
      this.activeIndex.set(products.length > 0 ? 0 : -1);
      this.isOpen.set(this.searchQuery().trim().length >= 2);
    });

    // Listen to hardware barcode scanner events globally if enabled
    if (this.enableGlobalScanner && this.barcodeScannerService) {
      this.scannerSubscription = this.barcodeScannerService.scannedBarcode$.subscribe((barcode) => {
        this.handleHardwareBarcodeScan(barcode);
      });
    }

    if (this.autofocus) {
      setTimeout(() => this.focusInput(), 100);
    }
  }

  ngOnDestroy(): void {
    this.searchSubscription?.unsubscribe();
    this.scannerSubscription?.unsubscribe();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.isOpen() && !this.isFocused()) {
      return;
    }
    if (this.containerRef && !this.containerRef.nativeElement.contains(event.target as Node)) {
      this.closeDropdown();
    }
  }

  onInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = input.value;
    this.searchQuery.set(value);
    this.searchQueryChange.emit(value);
    this.unknownBarcodeError.set(null);
    this.searchSubject.next(value);
  }

  onInputFocus(): void {
    this.isFocused.set(true);
    if (this.searchQuery().trim().length >= 2 && this.searchResults().length > 0) {
      this.isOpen.set(true);
    }
  }

  onInputBlur(): void {
    this.isFocused.set(false);
  }

  isNumericQuery(): boolean {
    const q = this.searchQuery().trim();
    return q.length > 0 && /^[0-9]+$/.test(q);
  }

  onKeydown(event: KeyboardEvent): void {
    const key = event.key;

    if (key === 'ArrowDown') {
      event.preventDefault();
      const results = this.searchResults();
      if (results.length > 0) {
        this.isOpen.set(true);
        const nextIdx = (this.activeIndex() + 1) % results.length;
        this.activeIndex.set(nextIdx);
      }
      return;
    }

    if (key === 'ArrowUp') {
      event.preventDefault();
      const results = this.searchResults();
      if (results.length > 0) {
        this.isOpen.set(true);
        const prevIdx = (this.activeIndex() - 1 + results.length) % results.length;
        this.activeIndex.set(prevIdx);
      }
      return;
    }

    if (key === 'Enter') {
      event.preventDefault();
      this.handleEnterSubmit();
      return;
    }

    if (key === 'Escape') {
      event.preventDefault();
      this.closeDropdown();
      return;
    }
  }

  /**
   * Handle Enter key pressed in search input
   */
  handleEnterSubmit(): void {
    if (this.disabled || this.isLoading()) return;

    const results = this.searchResults();
    const idx = this.activeIndex();

    // 1. If an item in dropdown is actively highlighted, select it
    if (this.isOpen() && idx >= 0 && idx < results.length) {
      this.selectProduct(results[idx], 'manual');
      return;
    }

    // 2. If results have exactly 1 item and user didn't enter numeric barcode
    if (results.length === 1 && !this.isNumericQuery()) {
      this.selectProduct(results[0], 'manual');
      return;
    }

    const query = this.searchQuery().trim();
    if (!query) return;

    // 2.5 Check standalone *Qty multiplier command (e.g. *10 + Enter)
    const standaloneMultMatch = query.match(/^\*(\d+)$/);
    if (standaloneMultMatch) {
      const mult = Math.max(1, Math.min(9999, Number(standaloneMultMatch[1]) || 1));
      this.pendingMultiplier.set(mult);
      this.searchQuery.set('');
      this.searchResults.set([]);
      this.isOpen.set(false);
      this.hasSearched.set(false);
      this.focusInput();
      return;
    }

    // 2.6 Check inline *Qty prefix/infix syntax (*10 CODE or 10*CODE)
    let effectiveCode = query;
    const prefixMultMatch = query.match(/^\*(\d+)\s+(.+)$/);
    const xMultMatch = query.match(/^(\d+)\*(.+)$/);
    if (prefixMultMatch) {
      const mult = Math.max(1, Math.min(9999, Number(prefixMultMatch[1]) || 1));
      this.pendingMultiplier.set(mult);
      effectiveCode = prefixMultMatch[2].trim();
    } else if (xMultMatch) {
      const mult = Math.max(1, Math.min(9999, Number(xMultMatch[1]) || 1));
      this.pendingMultiplier.set(mult);
      effectiveCode = xMultMatch[2].trim();
    }

    // 3. Lookup barcode or exact product match (treated as barcode scan)
    this.isLoading.set(true);
    this.lookupBarcodeOrExact(effectiveCode).subscribe({
      next: (product) => {
        this.selectProduct(product, 'barcode');
      },
      error: () => {
        this.handleUnknownBarcode(effectiveCode);
      }
    });
  }

  /**
   * Handle hardware barcode scan from BarcodeScannerService
   */
  handleHardwareBarcodeScan(barcode: string): void {
    if (this.disabled) return;
    const trimmed = barcode.trim();
    if (!trimmed || this.isLoading()) return;

    this.isLoading.set(true);
    this.unknownBarcodeError.set(null);

    this.lookupBarcodeOrExact(trimmed).subscribe({
      next: (product) => {
        this.selectProduct(product, 'barcode');
      },
      error: () => {
        this.handleUnknownBarcode(trimmed);
      }
    });
  }

  private lookupBarcodeOrExact(code: string): Observable<ProductDto> {
    if (!this.productsService) {
      return of({
        id: 0,
        name: code,
        categoryId: null,
        categoryName: null,
        supplierId: null,
        supplierName: null,
        sellingPrice: 0,
        defaultPurchasePrice: 0,
        barcodeNumber: code,
        createdAtUtc: new Date().toISOString(),
        lastModifiedAtUtc: null
      });
    }

    if (typeof this.productsService.lookupBarcode === 'function') {
      return this.productsService.lookupBarcode(code).pipe(
        map((b) => barcodeLookupToProductDto(b)),
        catchError(() => {
          return this.productsService!.getProducts(code).pipe(
            map((products) => {
              const exact = products.find((p) => p.barcodeNumber === code) || (products.length === 1 ? products[0] : null);
              if (exact) return exact;
              throw new Error('NOT_FOUND');
            })
          );
        })
      );
    }

    return this.productsService.getProducts(code).pipe(
      map((products) => {
        const exact = products.find((p) => p.barcodeNumber === code) || (products.length === 1 ? products[0] : null);
        if (exact) return exact;
        throw new Error('NOT_FOUND');
      })
    );
  }

  /**
   * Selected product action: emits event with active *Qty multiplier and resets for consecutive scans
   */
  selectProduct(product: ProductDto, source: 'barcode' | 'manual' = 'manual'): void {
    const multiplier = Math.max(1, this.pendingMultiplier() || 1);
    const scannedQty = (product as ProductDto & { scannedQuantity?: number }).scannedQuantity;
    const effectiveQty = scannedQty !== undefined && scannedQty > 0
      ? Math.round(scannedQty * multiplier * 1000) / 1000
      : multiplier;
    this.pendingMultiplier.set(1);

    this.isLoading.set(false);
    this.playAudioCue();
    this.productSelect.emit(product);
    this.productSelectEvent.emit({ product, source, quantity: effectiveQty });
    this.productSelectWithQty.emit({ product, source, quantity: effectiveQty });

    const shouldRefocus = source === 'barcode' ? this.refocusOnBarcodeScan : this.refocusOnSelect;

    if (this.autoClearOnSelect) {
      this.clearSearch(false);
    } else {
      this.searchQuery.set(product.name);
      this.closeDropdown();
    }

    if (shouldRefocus) {
      this.focusInput();
    } else {
      this.searchInputRef?.nativeElement.blur();
    }
  }

  /**
   * Unknown barcode encountered: strictly reject and notify user (never create product)
   */
  private handleUnknownBarcode(code: string): void {
    this.isLoading.set(false);
    this.pendingMultiplier.set(1);
    this.unknownBarcodeError.set(code);
    this.unknownBarcode.emit(code);
    this.toastService?.showError(`الباركود [${code}] غير مسجل في دليل المنتجات`);

    if (this.autoClearOnSelect) {
      setTimeout(() => {
        this.clearSearch();
        this.focusInput();
      }, 1500);
    }
  }

  clearSearch(refocus: boolean = true): void {
    this.searchQuery.set('');
    this.searchResults.set([]);
    this.isOpen.set(false);
    this.hasSearched.set(false);
    this.activeIndex.set(-1);
    this.unknownBarcodeError.set(null);
    this.searchCleared.emit();
    if (refocus) {
      this.pendingMultiplier.set(1);
      this.focusInput();
    }
  }

  closeDropdown(): void {
    this.isOpen.set(false);
    this.activeIndex.set(-1);
  }

  /**
   * Open dedicated camera barcode scanner modal (mobile only)
   */
  openCameraScanner(event?: Event): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (this.disabled) return;
    this.isCameraScannerOpen.set(true);
    this.cameraScanStarted.emit();
  }

  /**
   * Close camera scanner modal
   */
  closeCameraScanner(): void {
    this.isCameraScannerOpen.set(false);
  }

  /**
   * Handle barcode value detected by mobile camera scanner:
   * 1. Preserves exact barcode value including leading zeros.
   * 2. Closes scanner interface.
   * 3. Populates existing barcode input with detected value.
   * 4. Automatically triggers the existing barcode search workflow.
   */
  onCameraBarcodeDetected(barcode: string): void {
    this.closeCameraScanner();
    const rawBarcode = barcode ? barcode.trim() : '';
    if (!rawBarcode) return;

    this.cameraScanCompleted.emit(rawBarcode);

    // 1. Populate existing input
    this.searchQuery.set(rawBarcode);
    this.searchQueryChange.emit(rawBarcode);

    // 2. Trigger existing barcode search workflow automatically
    this.handleHardwareBarcodeScan(rawBarcode);
  }

  focusInput(): void {
    if (this.searchInputRef) {
      this.searchInputRef.nativeElement.focus();
      this.searchInputRef.nativeElement.select();
    }
    setTimeout(() => {
      if (this.searchInputRef) {
        this.searchInputRef.nativeElement.focus();
        this.searchInputRef.nativeElement.select();
      }
    }, 0);
  }

  private playAudioCue(): void {
    if (!this.playAudioFeedback || typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1760, ctx.currentTime);
      gain.gain.setValueAtTime(0.04, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    } catch {
      // Audio not supported or autoplay restricted
    }
  }
}
