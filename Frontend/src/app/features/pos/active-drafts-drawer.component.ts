import { Component, inject, input, output, effect, signal } from '@angular/core';
import { CommonModule, DecimalPipe, DatePipe } from '@angular/common';
import { PosService } from '../../core/services/pos.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { AuthService } from '../../core/services/auth.service';
import { SalesInvoiceDraftSummaryDto } from '../../core/models/pos.models';
import { DrawerComponent } from '../../shared/components/drawer/drawer.component';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { LoadingSpinnerComponent } from '../../shared/components/loading-spinner/loading-spinner.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { CopyInvoiceButtonComponent } from '../../shared/components/copy-invoice-button/copy-invoice-button.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Active Sales Drafts Drawer Component
 * Displays persistent open cashier drafts for FINZONE POS.
 * Facilitates 1-click continuation without creating duplicates (DEC-04).
 * Reference: Implementation-Plans/Frontend/08-SALES/SCREENS/POS-CASHIER-REGISTER-SCREEN.md
 */
@Component({
  selector: 'app-active-drafts-drawer',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    DatePipe,
    DrawerComponent,
    ButtonComponent,
    LoadingSpinnerComponent,
    EmptyStateComponent,
    CopyInvoiceButtonComponent, StoreCurrencyPipe],
  template: `
    <app-drawer
      [isOpen]="isOpen()"
      [title]="'المسودات المفتوحة بنقطة البيع (DEC-04)'"
      [width]="'md'"
      (closed)="onClose()"
    >
      <div class="space-y-4 select-none" dir="rtl">
        <!-- Invariant Notice Banner -->
        <div class="p-3 rounded-xl bg-indigo-50 dark:bg-[#1E1B4B]/60 border border-indigo-200 dark:border-[#4338CA]/60 text-xs text-indigo-900 dark:text-[#C7D2FE]">
          <span class="font-bold text-indigo-700 dark:text-[#A5B4FC]">مسودات السيرفر المؤقتة (DEC-04):</span>
          <p class="text-[11px] text-indigo-800 dark:text-[#E0E7FF] mt-0.5">
            لا تخصم المسودات من المخزون ولا تؤثر على إجماليات المبيعات حتى يتم إتمام البيع.
          </p>
        </div>

        @if (isLoading()) {
          <div class="flex flex-col items-center justify-center p-12">
            <app-loading-spinner size="md" message="جاري استرجاع المسودات المفتوحة..." />
          </div>
        } @else if (drafts().length === 0) {
          <app-empty-state
            title="لا توجد مسودات مبيعات معلقة"
            description="جميع عمليات البيع مكتملة، أو لم يتم حفظ مسودات سابقة في هذا الجهاز."
          />
        } @else {
          <div class="space-y-3">
            @for (draft of drafts(); track draft.id) {
              <div class="p-4 rounded-xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm hover:border-[#E9FF78] dark:hover:border-[#E9FF78]/60 transition-all space-y-3">
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-2">
                    <span class="text-xs px-2 py-0.5 rounded-md bg-amber-100 dark:bg-[#78350F] text-amber-900 dark:text-[#FCD34D] font-mono font-bold">
                      مسودة
                    </span>
                    @if (draft.orderType) {
                      <span class="text-[10px] px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300 font-bold border border-blue-200 dark:border-blue-800">
                        {{ draft.orderType === 'DineIn' ? 'صالة' : draft.orderType === 'Delivery' ? 'توصيل' : 'تيك أواي' }}
                      </span>
                    }
                    <div class="inline-flex items-center gap-1.5">
                      <span class="font-mono font-bold text-amber-700 dark:text-[#E9FF78] text-sm">
                        {{ draft.invoiceNumber }}
                      </span>
                      <app-copy-invoice-button [invoiceNumber]="draft.invoiceNumber" />
                    </div>
                  </div>

                  <span class="text-[11px] text-[#555E57] dark:text-[#B9AFC2]">
                    {{ draft.createdAtUtc | date:'yyyy/MM/dd HH:mm' }}
                  </span>
                </div>

                <div class="grid grid-cols-2 gap-2 text-xs border-y border-[#D0DCD2] dark:border-[#2D3339] py-2">
                  <div>
                    <span class="text-[#555E57] dark:text-[#B9AFC2] text-[11px]">العميل: </span>
                    <span class="font-medium text-[#111315] dark:text-[#F4EFF8]">{{ draft.customerName || 'عميل نقدي عام' }}</span>
                  </div>
                  <div>
                    <span class="text-[#555E57] dark:text-[#B9AFC2] text-[11px]">عدد الأصناف: </span>
                    <span class="font-mono font-bold text-[#111315] dark:text-[#F4EFF8]">{{ draft.totalItems }} صنفاً</span>
                  </div>
                </div>

                <div class="flex items-center justify-between pt-1">
                  <div>
                    <span class="text-[11px] text-[#555E57] dark:text-[#B9AFC2]">إجمالي المسودة: </span>
                    <span class="font-mono font-bold text-amber-700 dark:text-[#E9FF78] text-sm">
                      {{ draft.totalAmount | number:'1.2-2' }} {{ '' | storeCurrency }}
                    </span>
                  </div>

                  <div class="flex items-center gap-2">
                    <!-- Discard / Cancel Draft Action (Red) -->
                    <button
                      type="button"
                      (click)="deleteDraft(draft)"
                      [disabled]="deletingDraftId() === draft.id"
                      class="btn-cancel-invoice px-2.5 py-1.5 rounded-lg text-xs font-bold"
                      title="إلغاء الفاتورة المسودة"
                      aria-label="إلغاء الفاتورة المسودة"
                    >
                      @if (deletingDraftId() === draft.id) {
                        <span class="inline-block w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin"></span>
                      } @else {
                        <svg class="w-3.5 h-3.5 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                      }
                    </button>

                    <!-- Resume Draft Action -->
                    <button
                      type="button"
                      (click)="onSelectDraft(draft.id)"
                      class="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#E9FF78] hover:bg-[#d8f060] text-[#111315] text-xs font-bold transition-colors shadow-sm cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span>استئناف البيع</span>
                      <svg class="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            }
          </div>
        }
      </div>

      <div drawer-footer class="flex items-center justify-between w-full">
        <app-button
          variant="secondary"
          size="sm"
          (btnClick)="loadDrafts()"
        >
          <svg class="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          <span>تحديث القائمة</span>
        </app-button>

        <app-button
          variant="secondary"
          size="sm"
          (btnClick)="onClose()"
        >
          <span>إغلاق</span>
        </app-button>
      </div>
    </app-drawer>
  `
})
export class ActiveDraftsDrawerComponent {
  private readonly posService = inject(PosService);
  private readonly toastService = inject(ToastService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly authService = inject(AuthService);

  readonly isOpen = input<boolean>(false);
  readonly closed = output<void>();
  readonly selectDraft = output<number>();

  readonly drafts = signal<SalesInvoiceDraftSummaryDto[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly deletingDraftId = signal<number | null>(null);

  constructor() {
    // Only load drafts when the drawer is actually opened AND the user has Sales permission
    effect(() => {
      if (this.isOpen() && this.authService.hasSection('Sales')) {
        this.loadDrafts();
      }
    });
  }

  loadDrafts(): void {
    if (!this.authService.hasSection('Sales')) {
      return;
    }

    this.isLoading.set(true);
    this.posService.getActiveDrafts().subscribe({
      next: (data) => {
        this.isLoading.set(false);
        this.drafts.set(data);
      },
      error: (err) => {
        this.isLoading.set(false);
        // Suppress notification if request was rejected due to lack of permission (HTTP 403)
        if (err?.status !== 403) {
          this.toastService.showError('فشل في استرجاع قائمة المسودات');
        }
      }
    });
  }

  onClose(): void {
    this.closed.emit();
  }

  onSelectDraft(draftId: number): void {
    this.selectDraft.emit(draftId);
    this.onClose();
  }

  async deleteDraft(draft: SalesInvoiceDraftSummaryDto): Promise<void> {
    const confirmed = await this.confirmationService.confirm({
      title: 'تأكيد حذف مسودة الفاتورة',
      message: `هل أنت متأكد من حذف مسودة الفاتورة ${draft.invoiceNumber}؟`,
      confirmText: 'نعم، احذف',
      cancelText: 'إلغاء',
      variant: 'danger'
    });

    if (!confirmed) {
      return;
    }

    this.deletingDraftId.set(draft.id);
    this.posService.deleteDraft(draft.id).subscribe({
      next: () => {
        this.deletingDraftId.set(null);
        this.toastService.showSuccess(`تم حذف المسودة ${draft.invoiceNumber} بنجاح`);
        this.loadDrafts();
      },
      error: (err) => {
        this.deletingDraftId.set(null);
        const detail = err.parsedError?.detail || 'فشل في حذف المسودة';
        this.toastService.showError(detail);
      }
    });
  }
}
