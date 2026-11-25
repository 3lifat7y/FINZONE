import { Component, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { PurchasesService } from '../../core/services/purchases.service';
import { ToastService } from '../../core/services/toast.service';
import { PurchaseInvoiceDto, PurchaseInvoiceSummaryDto } from '../../core/models/purchase.models';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ButtonComponent } from '../../shared/components/button/button.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Purchase Cancellation & Stock Reversal Modal Component
 * Strictly enforces Decisions 06 & 09: enables authenticated operators (Admin)
 * to cancel a received purchase invoice with atomic inventory reversal.
 * Displays warning regarding negative inventory prevention.
 * Reference: Implementation-Plans/Frontend/15-PURCHASES/SCREENS/PURCHASE-CANCEL-MODAL.md
 */
@Component({
  selector: 'app-purchase-cancel-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ModalComponent, ButtonComponent, StoreCurrencyPipe],
  template: `
    <app-modal
      [isOpen]="isOpen()"
      [title]="'إلغاء فاتورة مشتريات مستلمة وعكس المخزون (DEC-06)'"
      [size]="'lg'"
      (closed)="onClose()"
    >
      <div class="space-y-5" dir="rtl">
        <!-- Invoice Identification & Summary Panel -->
        @if (invoice()) {
          <div class="p-4 rounded-xl bg-[#1C1426] border border-[#453157] text-xs space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[#B9AFC2]">رقم الفاتورة:</span>
              <span class="font-mono font-bold text-[#F2BE45] text-sm">{{ invoice()?.invoiceNumber }}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-[#B9AFC2]">المورد:</span>
              <span class="font-medium text-[#F4EFF8]">{{ invoice()?.supplierName }}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-[#B9AFC2]">إجمالي قيمة الفاتورة:</span>
              <span class="font-bold text-[#F4EFF8]">{{ invoice()?.totalAmount | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
            </div>
          </div>
        }

        <!-- Strict Inventory & Security Invariant Warning Panel (DEC-06 & DEC-09) -->
        <div class="p-4 rounded-xl bg-[#7F1D1D]/30 border border-[#EF4444] text-xs text-[#FCA5A5] space-y-2">
          <div class="flex items-center gap-2 font-bold text-[#F87171] text-sm">
            <svg class="w-4 h-4 text-[#F87171] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
            <span>تحذير أمني ومخزني صارم (Decisions 06 & 09)</span>
          </div>
          <ul class="list-disc list-inside space-y-1 leading-relaxed text-[#FECACA]">
            <li>تتطلب هذه العملية جلسة نظام نشطة ومصادق عليها بصلاحية الإدارة (Admin).</li>
            <li>عند التأكيد، سيقوم النظام بعكس وخصم كميات البضاعة المستلمة من المخزون الفعلي ذرياً.</li>
            <li>إذا تم بيع جزء من هذه الأصناف في نقطة البيع وكان الرصيد المتوفر حالياً أقل من الكمية المستلمة، <strong>سيرفض النظام الإلغاء فوراً لمنع المخزون السالب</strong>.</li>
          </ul>
        </div>

        <!-- Error Alert (e.g. Negative Inventory 400 Bad Request) -->
        @if (errorMessage()) {
          <div class="p-3.5 rounded-xl bg-[#7F1D1D]/50 border border-[#DC2626] text-xs text-[#FCA5A5] flex items-start gap-2 animate-fade-in">
            <svg class="w-5 h-5 text-[#EF4444] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"/></svg>
            <div class="leading-relaxed">
              <p class="font-bold">تعذر إلغاء الفاتورة:</p>
              <p>{{ errorMessage() }}</p>
            </div>
          </div>
        }

        <!-- Cancellation Form -->
        <form [formGroup]="cancelForm" class="space-y-4">
          <div>
            <label for="cancellationReason" class="block text-xs font-medium text-[#B9AFC2] mb-1.5">
              سبب ومبرر إلغاء الفاتورة <span class="text-[#EF4444]">* (إلزامي للتدقيق والرقابة)</span>
            </label>
            <textarea
              id="cancellationReason"
              formControlName="cancellationReason"
              rows="3"
              maxlength="250"
              placeholder="مثال: تم توريد شحنة عطور معيبة وتمت إعادتها للمورد بالكامل..."
              class="w-full rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8] placeholder-[#8E829B] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#EF4444]"
            ></textarea>
            @if (cancelForm.get('cancellationReason')?.touched && cancelForm.get('cancellationReason')?.invalid) {
              <p class="text-[11px] text-[#EF4444] mt-1">
                سبب الإلغاء مطلوب بحد أقصى 250 حرفاً.
              </p>
            }
          </div>

          <!-- Mandatory Acknowledgment Checkbox -->
          <div class="flex items-start gap-2.5 p-3 rounded-lg bg-[#1C1426]/60 border border-[#453157]">
            <input
              type="checkbox"
              id="acknowledged"
              formControlName="acknowledged"
              class="mt-0.5 rounded border-[#453157] text-[#DC2626] focus:ring-[#EF4444] bg-[#30213D] w-4 h-4 cursor-pointer"
            />
            <label for="acknowledged" class="text-xs text-[#F4EFF8] cursor-pointer select-none">
              أقر بكامل المسؤولية عن عكس وإلغاء الكميات المستلمة وخصمها من المخزون الفعلي.
            </label>
          </div>
        </form>
      </div>

      <div modal-footer class="flex items-center justify-end gap-3">
        <app-button
          variant="secondary"
          size="md"
          (btnClick)="onClose()"
          [disabled]="isSubmitting()"
        >
          تراجع
        </app-button>

        <button
          type="button"
          (click)="confirmCancellation()"
          [disabled]="cancelForm.invalid || isSubmitting()"
          class="btn-cancel-invoice min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          title="تأكيد إلغاء الفاتورة وعكس المخزون نهائياً"
        >
          @if (isSubmitting()) {
            <span class="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></span>
            <span>جاري إلغاء الفاتورة وعكس المخزون...</span>
          } @else {
            <svg class="w-4 h-4 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>تأكيد إلغاء الفاتورة وعكس المخزون</span>
          }
        </button>
      </div>
    </app-modal>
  `
})
export class PurchaseCancelModalComponent {
  private readonly purchasesService = inject(PurchasesService);
  private readonly toastService = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  readonly isOpen = input<boolean>(false);
  readonly invoice = input<PurchaseInvoiceSummaryDto | PurchaseInvoiceDto | null>(null);

  readonly closed = output<void>();
  readonly cancelled = output<PurchaseInvoiceDto>();

  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  readonly cancelForm: FormGroup = this.fb.group({
    cancellationReason: ['', [Validators.required, Validators.maxLength(250)]],
    acknowledged: [false, [Validators.requiredTrue]]
  });

  onClose(): void {
    this.cancelForm.reset({ cancellationReason: '', acknowledged: false });
    this.errorMessage.set(null);
    this.closed.emit();
  }

  confirmCancellation(): void {
    if (this.cancelForm.invalid || !this.invoice()) return;

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const invoiceId = this.invoice()!.id;
    const reason = this.cancelForm.value.cancellationReason?.trim() || null;

    this.purchasesService.cancelPurchase(invoiceId, { cancellationReason: reason }).subscribe({
      next: (updatedInvoice) => {
        this.isSubmitting.set(false);
        this.toastService.showSuccess(
          `تم إلغاء فاتورة المشتريات ${updatedInvoice.invoiceNumber} وعكس كمياتها من المخزون بنجاح`
        );
        this.cancelled.emit(updatedInvoice);
        this.onClose();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        const detail = err.parsedError?.detail || err.error?.detail || 'فشل في إلغاء فاتورة المشتريات';
        this.errorMessage.set(detail);
      }
    });
  }
}
