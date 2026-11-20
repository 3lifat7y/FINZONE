import { Component, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ProductsService } from '../../core/services/products.service';
import { ToastService } from '../../core/services/toast.service';
import { BarcodeDto } from '../../core/models/product.models';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ButtonComponent } from '../../shared/components/button/button.component';

/**
 * Barcode Replacement Confirmation Modal Component
 * Protects historical barcode integrity by enforcing explicit confirmation and archiving before replacement.
 * Enforces Decisions 03 & 10 (Sequential Code 128 & Permanent Reservation / Archiving).
 * Reference: Implementation-Plans/Frontend/10-PRODUCTS/SCREENS/BARCODE-REPLACEMENT-CONFIRMATION-MODAL.md
 */
@Component({
  selector: 'app-barcode-replacement-confirmation-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, ModalComponent, ButtonComponent],
  template: `
    <app-modal
      [isOpen]="isOpen()"
      title="تأكيد استبدال وأرشفة باركود المنتج"
      size="md"
      [hasFooter]="true"
      (closed)="onClose()"
    >
      <div class="space-y-4 select-none" dir="rtl">
        <!-- Product & Old Barcode Info Banner -->
        <div class="p-3.5 rounded-xl bg-[#1C1426] border border-[#453157] flex items-center justify-between">
          <div>
            <p class="text-xs text-[#B9AFC2]">المنتج المستهدف:</p>
            <p class="text-sm font-bold text-[#F4EFF8]">{{ productName() }}</p>
          </div>
          <div class="text-left">
            <p class="text-[10px] text-[#B9AFC2]">الباركود الحالي (سيتم أرشفته):</p>
            <span class="inline-block px-2.5 py-1 rounded bg-[#7F1D1D]/30 border border-[#EF4444] text-[#FCA5A5] font-mono text-xs font-bold line-through">
              {{ currentBarcode() || 'غير محدد' }}
            </span>
          </div>
        </div>

        <!-- Strict Invariant Warning Box (DEC-10) -->
        <div class="p-4 rounded-xl bg-[#78350F]/30 border border-[#F59E0B] text-xs text-[#FCD34D] space-y-2">
          <div class="flex items-center gap-2 font-bold text-sm">
            <svg class="w-4 h-4 text-[#F59E0B] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
            <span>تحذير أمني وقاعدة نظام صارمة (DEC-10):</span>
          </div>
          <ul class="list-disc list-inside space-y-1 text-[11px] text-[#FDE68A] pr-1">
            <li>سيتم توليد وحجز رقم باركود تسلسلي جديد فوراً للمنتج.</li>
            <li>سيتم نقل الرمز الحالي نهائياً إلى سجل الأرشيف التاريخي (BarcodeHistories).</li>
            <li><strong>الرمز المؤرشف يظل محجوزاً بصورة دائمة ولن يُعاد استخدامه إطلاقاً لأي منتج آخر في النظام.</strong></li>
          </ul>
        </div>

        <!-- Replacement Reason Input -->
        <div>
          <label class="block text-xs font-medium text-[#B9AFC2] mb-1.5">
            سبب استبدال الباركود (اختياري للأرشيف):
          </label>
          <input
            type="text"
            [(ngModel)]="replacementReason"
            placeholder="مثال: تلف الملصقات المطبوعة، تغيير تصميم العبوة..."
            class="w-full rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8] placeholder-[#8E829B] px-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
          />
        </div>

        <!-- Mandatory Acknowledgment Checkbox -->
        <div class="p-3 rounded-lg bg-[#1C1426]/70 border border-[#453157] flex items-start gap-3 cursor-pointer" (click)="toggleAcknowledge()">
          <input
            type="checkbox"
            [checked]="isAcknowledged()"
            (change)="toggleAcknowledge()"
            class="mt-0.5 rounded text-[#F2BE45] focus:ring-[#F2BE45] bg-[#30213D] border-[#453157] cursor-pointer"
          />
          <label class="text-xs text-[#F4EFF8] leading-snug cursor-pointer select-none">
            أقر بأنني على علم بأن الباركود الحالي سيتم إيقافه نهائياً، وسيتم تعيين رقم باركود تسلسلي جديد يتطلب طباعة ملصقات جديدة.
          </label>
        </div>

        @if (errorMessage()) {
          <div class="p-3 rounded-lg bg-[#7F1D1D]/30 border border-[#EF4444] text-[#FCA5A5] text-xs">
            {{ errorMessage() }}
          </div>
        }
      </div>

      <div modal-footer class="flex items-center justify-end gap-3 w-full">
        <app-button
          variant="secondary"
          size="md"
          [disabled]="isSubmitting()"
          (btnClick)="onClose()"
        >
          تراجع وإلغاء
        </app-button>

        <app-button
          variant="success"
          size="md"
          [disabled]="!isAcknowledged() || isSubmitting()"
          [loading]="isSubmitting()"
          (btnClick)="confirmReplacement()"
        >
          <div class="flex items-center gap-2">
            <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
            <span>تأكيد الاستبدال وحجز باركود جديد</span>
          </div>
        </app-button>
      </div>
    </app-modal>
  `
})
export class BarcodeReplacementConfirmationModalComponent {
  private readonly productsService = inject(ProductsService);
  private readonly toast = inject(ToastService);

  readonly isOpen = input<boolean>(false);
  readonly productId = input<number | null>(null);
  readonly productName = input<string>('');
  readonly currentBarcode = input<string | null>(null);

  readonly closed = output<void>();
  readonly barcodeReplaced = output<BarcodeDto>();

  replacementReason: string = '';
  readonly isAcknowledged = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  toggleAcknowledge(): void {
    this.isAcknowledged.update(v => !v);
  }

  onClose(): void {
    this.isAcknowledged.set(false);
    this.replacementReason = '';
    this.errorMessage.set(null);
    this.closed.emit();
  }

  confirmReplacement(): void {
    const id = this.productId();
    if (!id || !this.isAcknowledged()) return;

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    this.productsService.generateBarcode(id, {
      confirmReplacement: true,
      replacementReason: this.replacementReason ? this.replacementReason.trim() : null
    }).subscribe({
      next: (newBarcode) => {
        this.isSubmitting.set(false);
        this.toast.showSuccess(`تم استبدال الباركود بنجاح. الباركود الجديد: ${newBarcode.barcodeNumber}`);
        this.barcodeReplaced.emit(newBarcode);
        this.onClose();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        const detail = err.parsedError?.detail || 'تعذر استبدال الباركود، يرجى المحاولة لاحقاً';
        this.errorMessage.set(detail);
      }
    });
  }
}
