import { Component, ElementRef, OnDestroy, OnInit, ViewChild, effect, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { ProductsService } from '../../core/services/products.service';
import { BarcodeScannerService } from '../../core/services/barcode-scanner.service';
import { ToastService } from '../../core/services/toast.service';
import { BarcodeDto, RegisterManualBarcodeRequest } from '../../core/models/product.models';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { CameraBarcodeScannerModalComponent } from '../../shared/components/camera-barcode-scanner/camera-barcode-scanner-modal.component';

/**
 * Manual Barcode Registration Modal Component
 * Enables registering an existing manufacturer/package barcode to a product via
 * physical barcode scanner, mobile camera scanner, or manual typing.
 * Preserves exact digits (including leading zeros) and enforces unique assignment rules.
 */
@Component({
  selector: 'app-manual-barcode-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, ModalComponent, ButtonComponent, CameraBarcodeScannerModalComponent],
  template: `
    <app-modal
      [isOpen]="isOpen()"
      title="إضافة باركود يدوي / مصنعي للمنتج"
      size="md"
      [hasFooter]="true"
      (closed)="onClose()"
    >
      <div class="space-y-4 select-none" dir="rtl">
        <!-- Target Product Info Banner -->
        <div class="p-3.5 rounded-xl bg-[#1C1426] border border-[#453157] flex items-center justify-between">
          <div>
            <p class="text-[11px] text-[#B9AFC2]">المنتج المستهدف:</p>
            <p class="text-sm font-bold text-[#F4EFF8]">{{ productName() }}</p>
          </div>
          @if (currentBarcode()) {
            <div class="text-left">
              <p class="text-[10px] text-[#B9AFC2]">الباركود الحالي (سيُؤرشف):</p>
              <span class="inline-block px-2.5 py-1 rounded bg-[#7F1D1D]/30 border border-[#EF4444]/60 text-[#FCA5A5] font-mono text-xs font-bold line-through">
                {{ currentBarcode() }}
              </span>
            </div>
          }
        </div>

        @if (currentBarcode()) {
          <!-- Notice when replacing an active barcode -->
          <div class="p-3 rounded-xl bg-[#78350F]/30 border border-[#F59E0B]/70 text-xs text-[#FCD34D] space-y-1">
            <div class="flex items-center gap-1.5 font-bold">
              <svg class="w-4 h-4 text-[#F59E0B] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
              <span>تنبيه أرشفة الباركود الحالي:</span>
            </div>
            <p class="text-[11px] text-[#FDE68A] leading-relaxed">
              هذا المنتج لديه باركود حالي نشط. تسجيل باركود جديد سينقل الرمز القديم تلقائياً إلى الأرشيف التاريخي الدائم ويجعل الباركود الجديد هو المعتمد.
            </p>
          </div>
        }

        <!-- Barcode Input Section -->
        <div class="space-y-1.5">
          <label class="block text-xs font-bold text-[#F4EFF8]">
            رقم الباركود (امسح بالماسح أو اكتب يدوياً):
            <span class="text-[#EF4444]">*</span>
          </label>
          <div class="flex items-center gap-2">
            <div class="relative flex-1">
              <input
                #barcodeInput
                type="text"
                [value]="barcodeNumber()"
                (input)="onInputChange($event)"
                (keydown.enter)="onSubmit()"
                placeholder="امسح الباركود بجهاز المسح أو اكتب الرمز هنا..."
                [disabled]="isSubmitting()"
                autocomplete="off"
                spellcheck="false"
                class="w-full rounded-xl bg-[#1C1426] border border-[#453157] focus:border-[#F2BE45] focus:ring-2 focus:ring-[#F2BE45]/30 text-[#F4EFF8] placeholder-[#8E829B] px-4 py-3 text-sm font-mono tracking-widest text-center transition-all"
              />
              <div class="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-[#B9AFC2] pointer-events-none font-sans hidden sm:block">
                ↵ Enter للحفظ
              </div>
            </div>

            <!-- Camera Scanner Button (Mobile Only) -->
            <button
              type="button"
              (click)="openCameraScanner()"
              class="camera-scanner-btn inline-flex md:hidden items-center justify-center p-3 rounded-xl bg-[#1C1426] border border-[#F2BE45]/60 hover:border-[#F2BE45] text-[#F2BE45] hover:text-[#F6D075] hover:bg-[#453157]/50 active:scale-95 transition-all flex-shrink-0 cursor-pointer shadow-sm"
              title="مسح الباركود بكاميرا الهاتف"
              aria-label="مسح الباركود بكاميرا الهاتف"
              [disabled]="isSubmitting()"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </button>
          </div>
          <p class="text-[11px] text-[#B9AFC2]">
            يدعم باركود المصنع القياسي (EAN-13, UPC-A, EAN-8, Code 128) مع الحفاظ التام على الأصفار في البداية.
          </p>
        </div>

        @if (currentBarcode()) {
          <!-- Replacement Reason Input -->
          <div class="space-y-1.5">
            <label class="block text-xs font-medium text-[#B9AFC2]">
              سبب الاستبدال (اختياري للأرشيف):
            </label>
            <input
              type="text"
              [value]="replacementReason()"
              (input)="replacementReason.set($any($event.target).value)"
              placeholder="مثال: تسجيل باركود كرتونة المصنع الأصلية..."
              [disabled]="isSubmitting()"
              class="w-full rounded-xl bg-[#1C1426] border border-[#453157] text-[#F4EFF8] placeholder-[#8E829B] px-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
            />
          </div>
        }

        <!-- Conflict or Validation Alert -->
        @if (errorMessage()) {
          <div class="p-3.5 rounded-xl bg-[#7F1D1D]/40 border border-[#EF4444] text-[#FCA5A5] text-xs flex items-start gap-2 animate-shake">
            <svg class="w-4 h-4 text-[#EF4444] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
            <div class="leading-relaxed">
              <p class="font-bold">تعذر تسجيل الباركود:</p>
              <p class="mt-0.5 text-[11px]">{{ errorMessage() }}</p>
            </div>
          </div>
        }

        <!-- Same Product Informational Notice -->
        @if (isSameBarcodeWarning()) {
          <div class="p-3.5 rounded-xl bg-[#78350F]/40 border border-[#F59E0B] text-[#FDE68A] text-xs flex items-start gap-2">
            <svg class="w-4 h-4 text-[#F59E0B] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
            <div class="leading-relaxed">
              <p class="font-bold">تنبيه:</p>
              <p class="mt-0.5 text-[11px]">هذا الباركود مسجل بالفعل لهذا المنتج الحالي ولا حاجة لإعادة تسجيله.</p>
            </div>
          </div>
        }
      </div>

      <div modal-footer class="flex items-center justify-end gap-3 w-full" dir="rtl">
        <app-button
          variant="secondary"
          size="md"
          [disabled]="isSubmitting()"
          (btnClick)="onClose()"
        >
          تراجع وإلغاء
        </app-button>

        <app-button
          variant="primary"
          size="md"
          [loading]="isSubmitting()"
          [disabled]="isSubmitting() || !barcodeNumber().trim()"
          (btnClick)="onSubmit()"
        >
          <div class="flex items-center gap-1.5 font-bold text-xs sm:text-sm">
            <span>تسجيل وحفظ الباركود</span>
          </div>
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
  `
})
export class ManualBarcodeModalComponent implements OnInit, OnDestroy {
  @ViewChild('barcodeInput') barcodeInputRef?: ElementRef<HTMLInputElement>;

  readonly isOpen = input<boolean>(false);
  readonly productId = input<number | null>(null);
  readonly productName = input<string>('');
  readonly currentBarcode = input<string | null>(null);

  readonly closed = output<void>();
  readonly barcodeRegistered = output<BarcodeDto>();

  private readonly productsService = inject(ProductsService);
  private readonly barcodeScanner = inject(BarcodeScannerService);
  private readonly toast = inject(ToastService);

  readonly barcodeNumber = signal<string>('');
  readonly replacementReason = signal<string>('');
  readonly errorMessage = signal<string | null>(null);
  readonly isSameBarcodeWarning = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly isCameraScannerOpen = signal<boolean>(false);

  private scannerSubscription?: Subscription;

  constructor() {
    // When modal opens, focus input and reset local state
    effect(() => {
      if (this.isOpen()) {
        this.barcodeNumber.set('');
        this.replacementReason.set('');
        this.errorMessage.set(null);
        this.isSameBarcodeWarning.set(false);
        this.isSubmitting.set(false);
        this.isCameraScannerOpen.set(false);

        setTimeout(() => {
          this.barcodeInputRef?.nativeElement?.focus();
        }, 150);
      }
    });
  }

  ngOnInit(): void {
    // Listen to hardware barcode scanner events when modal is open
    this.scannerSubscription = this.barcodeScanner.scannedBarcode$.subscribe((code) => {
      if (this.isOpen() && !this.isSubmitting()) {
        const trimmed = code.trim();
        if (trimmed) {
          this.barcodeNumber.set(trimmed);
          this.onSubmit();
        }
      }
    });
  }

  ngOnDestroy(): void {
    this.isCameraScannerOpen.set(false);
    this.scannerSubscription?.unsubscribe();
  }

  openCameraScanner(): void {
    this.isCameraScannerOpen.set(true);
  }

  closeCameraScanner(): void {
    this.isCameraScannerOpen.set(false);
  }

  /**
   * Called when a barcode is detected by the mobile camera scanner.
   * Preserves exact string (including leading zeros) and leaves the value
   * in the input for manual inspection/editing before explicit submission.
   */
  onCameraBarcodeDetected(barcode: string): void {
    this.closeCameraScanner();
    const rawBarcode = barcode ? barcode.trim() : '';
    if (!rawBarcode) return;

    this.barcodeNumber.set(rawBarcode);
    this.errorMessage.set(null);
    this.isSameBarcodeWarning.set(false);

    setTimeout(() => {
      this.barcodeInputRef?.nativeElement?.focus();
    }, 150);
  }

  onInputChange(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.barcodeNumber.set(val);
    this.errorMessage.set(null);
    this.isSameBarcodeWarning.set(false);
  }

  onClose(): void {
    if (this.isSubmitting()) return;
    this.isCameraScannerOpen.set(false);
    this.errorMessage.set(null);
    this.isSameBarcodeWarning.set(false);
    this.closed.emit();
  }

  onSubmit(): void {
    const pId = this.productId();
    const rawCode = this.barcodeNumber();
    const trimmed = rawCode.trim();

    if (!pId) return;

    if (!trimmed) {
      this.errorMessage.set('يرجى مسح أو إدخال رقم الباركود أولاً.');
      return;
    }

    // Check if same barcode as currently active on this product
    const current = this.currentBarcode()?.trim();
    if (current && current.toLowerCase() === trimmed.toLowerCase()) {
      this.isSameBarcodeWarning.set(true);
      this.errorMessage.set(null);
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    this.isSameBarcodeWarning.set(false);

    const req: RegisterManualBarcodeRequest = {
      barcodeNumber: trimmed,
      replacementReason: this.replacementReason().trim() || null
    };

    this.productsService.registerManualBarcode(pId, req).subscribe({
      next: (barcodeDto) => {
        this.isSubmitting.set(false);
        this.toast.showSuccess(`تم تسجيل الباركود اليدوي بنجاح: ${barcodeDto.barcodeNumber}`);
        this.barcodeRegistered.emit(barcodeDto);
        this.closed.emit();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        const detail = err.parsedError?.detail || err.error?.detail || 'تعذر تسجيل الباركود، يرجى التحقق من صحة الرمز والرمز غير المكرر';

        if (detail.includes('BARCODE_ALREADY_ASSIGNED_TO_THIS_PRODUCT') || detail.includes('مسجل بالفعل لهذا المنتج')) {
          this.isSameBarcodeWarning.set(true);
        } else {
          this.errorMessage.set(detail);
        }
      }
    });
  }
}
