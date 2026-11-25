import { Component, inject, input, output, signal, effect } from '@angular/core';
import { CommonModule, DecimalPipe, DatePipe } from '@angular/common';
import { PurchasesService } from '../../core/services/purchases.service';
import { PurchaseDraftService } from '../../core/services/purchase-draft.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { PurchaseInvoiceSummaryDto } from '../../core/models/purchase.models';
import { DrawerComponent } from '../../shared/components/drawer/drawer.component';
import { LoadingSpinnerComponent } from '../../shared/components/loading-spinner/loading-spinner.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { CopyInvoiceButtonComponent } from '../../shared/components/copy-invoice-button/copy-invoice-button.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Active Purchase Drafts Drawer Component
 * Displays persistent open purchase invoices for FINZONE POS.
 * Facilitates 1-click continuation without creating duplicates.
 */
@Component({
  selector: 'app-purchase-drafts-drawer',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    DatePipe,
    DrawerComponent,
    LoadingSpinnerComponent,
    EmptyStateComponent,
    CopyInvoiceButtonComponent, StoreCurrencyPipe],
  template: `
    <app-drawer
      [isOpen]="isOpen()"
      [title]="'استكمال فواتير المشتريات (المسودات المعلقة)'"
      [width]="'lg'"
      (closed)="onClose()"
    >
      <div class="space-y-4 select-none" dir="rtl">
        <!-- Invariant Notice Banner -->
        <div class="p-3.5 rounded-xl bg-[#1E1B4B]/60 border border-[#4338CA]/60 text-xs text-[#C7D2FE]">
          <span class="font-bold text-[#A5B4FC]">مسودات المشتريات المعلقة:</span>
          <p class="text-[11px] text-[#E0E7FF] mt-0.5">
            حفظ أو استكمال المسودة لا يغير أرصدة المخزون ولا يسجل مدفوعات، وتبقى الفاتورة قابلة للتعديل حتى تأكيد الاستلام الفعلي.
          </p>
        </div>

        @if (isLoading()) {
          <div class="flex flex-col items-center justify-center p-12">
            <app-loading-spinner size="md" message="جاري استرجاع مسودات فواتير المشتريات..." />
          </div>
        } @else if (drafts().length === 0) {
          <app-empty-state
            title="لا توجد مسودات فواتير مشتريات معلقة"
            description="جميع فواتير المشتريات مكتملة ومستلمة، أو لم يتم حفظ مسودات سابقة."
          />
        } @else {
          <div class="space-y-3">
            @for (draft of drafts(); track draft.id) {
              <div class="p-4 rounded-xl bg-[#30213D] border border-[#453157] shadow-md hover:border-[#F2BE45]/60 transition-all space-y-3">
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-2">
                    <span class="text-xs px-2.5 py-0.5 rounded-md bg-[#78350F] text-[#FCD34D] font-mono font-bold">
                      مسودة
                    </span>
                    <div class="inline-flex items-center gap-1.5">
                      <span class="font-mono font-bold text-[#F2BE45] text-sm">
                        {{ draft.invoiceNumber }}
                      </span>
                      <app-copy-invoice-button [invoiceNumber]="draft.invoiceNumber" />
                    </div>
                  </div>

                  <div class="text-right">
                    <span class="text-[10px] text-[#B9AFC2] block">آخر تعديل:</span>
                    <span class="text-xs font-mono text-[#F4EFF8]">
                      {{ (draft.lastModifiedAtUtc || draft.createdAtUtc) | date:'yyyy/MM/dd HH:mm:ss' }}
                    </span>
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs border-y border-[#453157]/60 py-2.5 bg-[#1C1426]/40 px-3 rounded-lg">
                  <div>
                    <span class="text-[#B9AFC2] text-[11px] block">الشركة الموردة:</span>
                    <span class="font-medium text-[#F4EFF8] truncate block" [title]="draft.supplierName">
                      {{ draft.supplierName || 'غير محدد' }}
                    </span>
                  </div>
                  <div>
                    <span class="text-[#B9AFC2] text-[11px] block">تاريخ الفاتورة:</span>
                    <span class="font-mono text-[#F4EFF8] block">
                      {{ draft.invoiceDate | date:'yyyy/MM/dd' }}
                    </span>
                  </div>
                  <div>
                    <span class="text-[#B9AFC2] text-[11px] block">عدد المنتجات:</span>
                    <span class="font-mono font-bold text-[#F2BE45] block">
                      {{ draft.totalItemsCount }} صنفاً
                    </span>
                  </div>
                </div>

                <div class="flex items-center justify-between pt-1">
                  <div>
                    <span class="text-[11px] text-[#B9AFC2] block">إجمالي المسودة:</span>
                    <span class="font-mono font-bold text-[#F2BE45] text-base">
                      {{ draft.totalAmount | number:'1.2-2' }} {{ '' | storeCurrency }}
                    </span>
                  </div>

                  <div class="flex items-center gap-2">
                    <!-- Discard / Delete Draft Action -->
                    <button
                      type="button"
                      (click)="deleteDraft(draft)"
                      [disabled]="deletingDraftId() === draft.id"
                      class="btn-cancel-invoice px-3 py-2 rounded-xl text-xs font-bold"
                      title="إلغاء وحذف الفاتورة المسودة"
                      aria-label="إلغاء وحذف الفاتورة المسودة"
                    >
                      @if (deletingDraftId() === draft.id) {
                        <span class="inline-block w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin"></span>
                      } @else {
                        <svg class="w-4 h-4 inline-block ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        <span>حذف</span>
                      }
                    </button>

                    <!-- Resume Draft Action -->
                    <button
                      type="button"
                      (click)="onSelectDraft(draft.id)"
                      class="px-4 py-2 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] active:bg-[#B88226] text-[#1C1426] text-xs font-bold transition-all shadow-md cursor-pointer flex items-center gap-1.5"
                    >
                      <span>استكمال الفاتورة</span>
                      <span>←</span>
                    </button>
                  </div>
                </div>
              </div>
            }
          </div>
        }
      </div>
    </app-drawer>
  `
})
export class PurchaseDraftsDrawerComponent {
  private readonly purchasesService = inject(PurchasesService);
  private readonly purchaseDraftService = inject(PurchaseDraftService);
  private readonly toastService = inject(ToastService);
  private readonly confirmationService = inject(ConfirmationService);

  readonly isOpen = input<boolean>(false);
  readonly closed = output<void>();
  readonly selectDraft = output<number>();

  readonly drafts = signal<PurchaseInvoiceSummaryDto[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly deletingDraftId = signal<number | null>(null);

  constructor() {
    effect(() => {
      if (this.isOpen()) {
        this.loadDrafts();
      }
    });
  }

  loadDrafts(): void {
    this.isLoading.set(true);
    const fetch$ = typeof this.purchasesService.getPendingDrafts === 'function'
      ? this.purchasesService.getPendingDrafts()
      : this.purchasesService.getPurchases({ status: 'Draft' });

    fetch$.subscribe({
      next: (data) => {
        this.drafts.set(data);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.toastService.showError('فشل في تحميل مسودات المشتريات المعلقة');
      }
    });
  }

  onSelectDraft(id: number): void {
    this.selectDraft.emit(id);
    this.onClose();
  }

  async deleteDraft(draft: PurchaseInvoiceSummaryDto): Promise<void> {
    const confirmed = await this.confirmationService.confirm({
      title: 'تأكيد حذف مسودة الفاتورة',
      message: `هل أنت متأكد من حذف مسودة الفاتورة "${draft.invoiceNumber}"؟`,
      confirmText: 'نعم، احذف',
      cancelText: 'إلغاء',
      variant: 'danger'
    });

    if (!confirmed) {
      return;
    }

    this.deletingDraftId.set(draft.id);
    this.purchasesService.deletePurchase(draft.id).subscribe({
      next: () => {
        this.deletingDraftId.set(null);
        this.toastService.showSuccess(`تم حذف مسودة الفاتورة "${draft.invoiceNumber}" بنجاح`);
        this.drafts.update((prev) => prev.filter((d) => d.id !== draft.id));

        // If the deleted draft was the active working draft, clear it
        if (this.purchaseDraftService.activeDraftId() === draft.id) {
          this.purchaseDraftService.clearWorkingDraft();
        }
      },
      error: (err) => {
        this.deletingDraftId.set(null);
        const msg = err.parsedError?.detail || 'فشل في حذف مسودة الفاتورة';
        this.toastService.showError(msg);
      }
    });
  }

  onClose(): void {
    this.closed.emit();
  }
}
