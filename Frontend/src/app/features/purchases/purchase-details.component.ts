import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule, DecimalPipe, DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PurchasesService } from '../../core/services/purchases.service';
import { CairoDateService } from '../../core/services/cairo-date.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { PurchaseInvoiceDto } from '../../core/models/purchase.models';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { BadgeComponent } from '../../shared/components/badge/badge.component';
import { LoadingSpinnerComponent } from '../../shared/components/loading-spinner/loading-spinner.component';
import { PurchaseCancelModalComponent } from './purchase-cancel-modal.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Purchase Invoice Details & Audit View Component
 * Displays the complete frozen snapshot of a supplier purchase invoice.
 * Exposes line items, received timestamps, supplier details, and cancellation audit trails.
 * Enforces Decisions 06, 09, 11, and REQ-PUR-03.
 * Reference: Implementation-Plans/Frontend/15-PURCHASES/SCREENS/PURCHASE-DETAILS-SCREEN.md
 */
@Component({
  selector: 'app-purchase-details',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    DatePipe,
    RouterLink,
    ButtonComponent,
    BadgeComponent,
    LoadingSpinnerComponent,
    PurchaseCancelModalComponent, StoreCurrencyPipe],
  template: `
    <div class="max-w-5xl mx-auto space-y-6 select-none" dir="rtl">
      <!-- Breadcrumb / Header Bar -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
        <div>
          <div class="flex items-center flex-wrap gap-2">
            <a routerLink="/purchases" class="text-xs text-[#B9AFC2] hover:text-[#F2BE45] transition-colors">
              فواتير المشتريات
            </a>
            <span class="text-xs text-[#453157]">/</span>
            <span class="text-xs text-[#F2BE45] font-semibold">تفاصيل الفاتورة</span>
          </div>
          <div class="flex items-center gap-3 mt-1.5">
            <h1 class="text-lg md:text-xl font-bold text-[#F4EFF8] tracking-wide">
              فاتورة توريد: <span class="font-mono text-[#F2BE45]">{{ invoice()?.invoiceNumber }}</span>
            </h1>
            @if (invoice()) {
              @switch (invoice()?.status) {
                @case ('Draft') {
                  <app-badge variant="warning">مسودة</app-badge>
                }
                @case ('Received') {
                  <app-badge variant="success">مستلمة (في المخزن)</app-badge>
                }
                @case ('Cancelled') {
                  <app-badge variant="danger">ملغاة</app-badge>
                }
              }
            }
          </div>
        </div>

        <div class="flex items-center flex-wrap gap-2">
          <app-button
            variant="secondary"
            size="md"
            routerLink="/purchases"
          >
            العودة للقائمة
          </app-button>

          <!-- Contextual Action Buttons depending on Invoice Status -->
          @if (invoice()?.status === 'Draft') {
            <!-- Confirm Receiving (DEC-11) -->
            <button
              type="button"
              (click)="confirmReceiving()"
              [disabled]="isProcessingAction()"
              class="min-h-[40px] px-4 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs sm:text-sm font-bold transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm"
              title="تأكيد الاستلام الفعلي وإيداع الكميات في المخزن (DEC-11)"
            >
              @if (isProcessingAction()) {
                <span class="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
              } @else {
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
              }
              <span>تأكيد الاستلام للمخزن</span>
            </button>

            <!-- Edit Draft -->
            <app-button
              variant="edit"
              size="md"
              [routerLink]="['/purchases', invoice()?.id, 'edit']"
            >
              تعديل المسودة
            </app-button>

            <!-- Delete / Cancel Draft (DEC-06) (Red) -->
            <button
              type="button"
              (click)="deleteDraft()"
              [disabled]="isProcessingAction()"
              class="btn-cancel-invoice min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm flex items-center gap-1.5 cursor-pointer"
              title="إلغاء الفاتورة المسودة"
            >
              <svg class="w-4 h-4 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
              <span>إلغاء الفاتورة</span>
            </button>
          }

          @if (invoice()?.status === 'Received') {
            <!-- Edit Received Invoice (DEC-09 Admin Role) -->
            <app-button
              variant="edit"
              size="md"
              [routerLink]="['/purchases', invoice()?.id, 'edit']"
            >
              تعديل الفاتورة
            </app-button>

            <!-- Cancel Received Invoice (DEC-06 & DEC-09) (Red) -->
            <button
              type="button"
              (click)="openCancelModal()"
              class="btn-cancel-invoice min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm flex items-center gap-1.5 cursor-pointer"
              title="إلغاء الفاتورة (DEC-06 & DEC-09)"
            >
              <svg class="w-4 h-4 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>إلغاء الفاتورة</span>
            </button>

            <!-- Reverse Stock Action (DEC-06 & DEC-09) (Orange) -->
            <button
              type="button"
              (click)="openCancelModal()"
              class="btn-reverse-stock min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm flex items-center gap-1.5 cursor-pointer"
              title="عكس المخزون واسترجاع الكميات (DEC-06 & DEC-09)"
            >
              <svg class="w-4 h-4 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              <span>عكس المخزون</span>
            </button>
          }
        </div>
      </div>

      <!-- Loading State -->
      @if (isLoading()) {
        <div class="flex flex-col items-center justify-center p-16">
          <app-loading-spinner size="lg" message="جاري تحميل تفاصيل الفاتورة..." />
        </div>
      } @else if (invoice()) {
        <!-- Cancellation Banner if Cancelled (DEC-06 Audit trail) -->
        @if (invoice()?.status === 'Cancelled') {
          <div class="p-4 rounded-xl bg-[#7F1D1D]/40 border border-[#EF4444] text-xs text-[#FCA5A5] space-y-1.5 shadow-md">
            <div class="flex items-center gap-2 font-bold text-[#F87171] text-sm">
              <span>تم إلغاء هذه الفاتورة وعكس كمياتها من المخزون الفعلي (DEC-06)</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[#FECACA] pt-1">
              <p>
                <span class="text-[#B9AFC2]">تاريخ الإلغاء: </span>
                {{ formatDateTime(invoice()?.cancelledAtUtc) }}
              </p>
              @if (invoice()?.cancelledByUserName) {
                <p>
                  <span class="text-[#B9AFC2]">المسؤول عن الإلغاء: </span>
                  <strong class="text-[#FCA5A5]">{{ invoice()?.cancelledByUserName }}</strong>
                </p>
              }
              @if (invoice()?.cancellationReason) {
                <p>
                  <span class="text-[#B9AFC2]">سبب ومبرر الإلغاء: </span>
                  <strong>{{ invoice()?.cancellationReason }}</strong>
                </p>
              }
            </div>
          </div>
        }

        <!-- Invoice Metadata Grid Card -->
        <div class="rounded-2xl bg-[#1C1426] border border-[#453157] p-6 shadow-xl space-y-4">
          <h2 class="text-sm font-bold text-[#F4EFF8] flex items-center gap-2 border-b border-[#453157] pb-3">
            <span>بيانات ومعلومات التوريد والتسجيل</span>
          </h2>

          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <!-- Supplier -->
            <div class="p-3.5 rounded-xl bg-[#30213D]/40 border border-[#453157]/60 space-y-1">
              <span class="text-[#B9AFC2] text-[11px]">الشركة الموردة:</span>
              <p class="font-bold text-[#F4EFF8] text-sm truncate">{{ invoice()?.supplierName }}</p>
            </div>

            <!-- Invoice Date -->
            <div class="p-3.5 rounded-xl bg-[#30213D]/40 border border-[#453157]/60 space-y-1">
              <span class="text-[#B9AFC2] text-[11px]">تاريخ الفاتورة:</span>
              <p class="font-bold text-[#F4EFF8] text-sm font-mono">
                {{ invoice()?.invoiceDate | date:'yyyy/MM/dd' }}
              </p>
            </div>

            <!-- Total Amount -->
            <div class="p-3.5 rounded-xl bg-[#30213D]/40 border border-[#453157]/60 space-y-1">
              <span class="text-[#B9AFC2] text-[11px]">إجمالي القيمة:</span>
              <p class="font-bold text-[#F2BE45] text-sm font-mono">
                {{ invoice()?.totalAmount | number:'1.2-2' }} {{ '' | storeCurrency }}
              </p>
            </div>

            <!-- Recorded By -->
            <div class="p-3.5 rounded-xl bg-[#30213D]/40 border border-[#453157]/60 space-y-1">
              <span class="text-[#B9AFC2] text-[11px]">مسجل المسودة:</span>
              <p class="font-bold text-[#F4EFF8] text-sm truncate flex items-center gap-1.5">
                <svg class="w-3.5 h-3.5 text-[#B9AFC2]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                <span>{{ invoice()?.recordedByUserName || 'غير معروف' }}</span>
              </p>
            </div>

            <!-- Received By -->
            <div class="p-3.5 rounded-xl bg-[#30213D]/40 border border-[#453157]/60 space-y-1">
              <span class="text-[#B9AFC2] text-[11px]">مستلم المخزن:</span>
              <p class="font-bold text-[#4ADE80] text-sm truncate flex items-center gap-1.5">
                <svg class="w-3.5 h-3.5 text-[#4ADE80]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>
                <span>{{ invoice()?.receivedByUserName || (invoice()?.receivedAtUtc ? 'غير معروف' : 'في انتظار الاستلام') }}</span>
              </p>
            </div>

            <!-- Receiving Date / Timestamp -->
            <div class="p-3.5 rounded-xl bg-[#30213D]/40 border border-[#453157]/60 space-y-1">
              <span class="text-[#B9AFC2] text-[11px]">تاريخ الاستلام الفعلي:</span>
              <p class="font-bold text-[#4ADE80] text-xs font-mono">
                {{ invoice()?.receivedAtUtc ? formatDateTime(invoice()?.receivedAtUtc) : 'لم تستلم بعد' }}
              </p>
            </div>
          </div>
        </div>

        <!-- Line Items Table -->
        <div class="rounded-2xl bg-[#1C1426] border border-[#453157] p-6 shadow-xl space-y-4">
          <div class="flex items-center justify-between border-b border-[#453157] pb-3">
            <h2 class="text-sm font-bold text-[#F4EFF8] flex items-center gap-2">
              <span>أصناف الفاتورة والأسعار والتشغيلات</span>
            </h2>
            <span class="text-xs text-[#B9AFC2]">
              إجمالي الأصناف: <strong class="text-[#F2BE45]">{{ invoice()?.items?.length || 0 }}</strong>
            </span>
          </div>

          <div class="overflow-x-auto rounded-xl border border-[#453157]">
            <table class="w-full text-right text-xs">
              <thead class="bg-[#30213D] text-[#B9AFC2] font-semibold">
                <tr>
                  <th class="px-4 py-3">#</th>
                  <th class="px-4 py-3">اسم الصنف</th>
                  <th class="px-4 py-3 text-center">الكمية المستلمة</th>
                  <th class="px-4 py-3">رقم التشغيلة</th>
                  <th class="px-4 py-3">تاريخ الانتهاء</th>
                  <th class="px-4 py-3">سعر الشراء للوحدة</th>
                  <th class="px-4 py-3">إجمالي البند</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#453157]/50 bg-[#1C1426]">
                @for (item of invoice()?.items; track item.id; let idx = $index) {
                  <tr class="hover:bg-[#30213D]/30 transition-colors">
                    <td class="px-4 py-3 text-[#B9AFC2] font-mono">{{ idx + 1 }}</td>
                    <td class="px-4 py-3 font-bold text-[#F4EFF8]">{{ item.productName }}</td>
                    <td class="px-4 py-3 text-center font-bold text-[#F2BE45] font-mono">
                      {{ item.quantity }} عبوة
                    </td>
                    <td class="px-4 py-3 font-mono text-[#E5DEEC]">
                      {{ item.batchNumber || '—' }}
                    </td>
                    <td class="px-4 py-3 font-mono text-[#E5DEEC]">
                      {{ item.expiryDate ? (item.expiryDate | date:'yyyy/MM/dd') : '—' }}
                    </td>
                    <td class="px-4 py-3 font-mono text-[#D99B32]">
                      {{ item.actualPurchasePricePerUnit | number:'1.2-2' }} {{ '' | storeCurrency }}
                    </td>
                    <td class="px-4 py-3 font-bold text-[#F4EFF8] font-mono">
                      {{ item.lineTotal | number:'1.2-2' }} {{ '' | storeCurrency }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Total Footer -->
          <div class="flex items-center justify-between p-4 rounded-xl bg-[#30213D]/40 border border-[#453157] text-xs">
            <span class="text-[#B9AFC2]">إجمالي القيمة المسددة للمورد عن هذه الفاتورة:</span>
            <span class="text-lg font-bold text-[#F2BE45] font-mono">
              {{ invoice()?.totalAmount | number:'1.2-2' }} {{ '' | storeCurrency }}
            </span>
          </div>
        </div>
      }

      <!-- Reversible Cancellation Modal -->
      <app-purchase-cancel-modal
        [isOpen]="cancelModalOpen()"
        [invoice]="invoice()"
        (closed)="closeCancelModal()"
        (cancelled)="onInvoiceCancelled($event)"
      />
    </div>
  `
})
export class PurchaseDetailsComponent implements OnInit {
  private readonly purchasesService = inject(PurchasesService);
  private readonly cairoDateService = inject(CairoDateService);
  private readonly toastService = inject(ToastService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly invoice = signal<PurchaseInvoiceDto | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly isProcessingAction = signal<boolean>(false);

  // Cancellation Modal Signals
  readonly cancelModalOpen = signal<boolean>(false);

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      const id = parseInt(idParam, 10);
      if (!isNaN(id)) {
        this.loadInvoice(id);
      }
    }
  }

  loadInvoice(id: number): void {
    this.isLoading.set(true);
    this.purchasesService.getPurchaseById(id).subscribe({
      next: (data) => {
        this.isLoading.set(false);
        this.invoice.set(data);
      },
      error: (err) => {
        this.isLoading.set(false);
        const msg = err.parsedError?.detail || 'فشل في تحميل تفاصيل الفاتورة';
        this.toastService.showError(msg);
        this.router.navigate(['/purchases']);
      }
    });
  }

  formatDateTime(dateStr?: string | null): string {
    if (!dateStr) return '—';
    try {
      const date = new Date(dateStr);
      return this.cairoDateService.formatCurrentTime(date);
    } catch {
      return dateStr;
    }
  }

  async confirmReceiving(): Promise<void> {
    const inv = this.invoice();
    if (!inv) return;

    const confirmed = await this.confirmationService.confirm({
      title: 'تأكيد استلام الفاتورة',
      message: `هل أنت متأكد من تأكيد استلام الفاتورة ${inv.invoiceNumber} وإيداع الكميات في المخزن؟`,
      confirmText: 'نعم، استلم وأودع',
      cancelText: 'إلغاء',
      variant: 'primary'
    });

    if (!confirmed) {
      return;
    }

    this.isProcessingAction.set(true);
    this.purchasesService.confirmReceiving(inv.id).subscribe({
      next: (received) => {
        this.isProcessingAction.set(false);
        this.invoice.set(received);
        this.toastService.showSuccess(`تم تأكيد استلام الفاتورة ${inv.invoiceNumber} وإيداع بضاعتها بالمخزن بنجاح`);
      },
      error: (err) => {
        this.isProcessingAction.set(false);
        const detail = err.parsedError?.detail || 'فشل في تأكيد استلام الفاتورة';
        this.toastService.showError(detail);
      }
    });
  }

  async deleteDraft(): Promise<void> {
    const inv = this.invoice();
    if (!inv) return;

    const confirmed = await this.confirmationService.confirm({
      title: 'تأكيد حذف مسودة الفاتورة',
      message: `هل أنت متأكد من حذف مسودة الفاتورة ${inv.invoiceNumber} نهائياً؟`,
      confirmText: 'نعم، احذف',
      cancelText: 'إلغاء',
      variant: 'danger'
    });

    if (!confirmed) {
      return;
    }

    this.isProcessingAction.set(true);
    this.purchasesService.deletePurchase(inv.id).subscribe({
      next: () => {
        this.isProcessingAction.set(false);
        this.toastService.showSuccess(`تم حذف مسودة الفاتورة ${inv.invoiceNumber} بنجاح`);
        this.router.navigate(['/purchases']);
      },
      error: (err) => {
        this.isProcessingAction.set(false);
        const detail = err.parsedError?.detail || 'فشل في حذف المسودة';
        this.toastService.showError(detail);
      }
    });
  }

  openCancelModal(): void {
    this.cancelModalOpen.set(true);
  }

  closeCancelModal(): void {
    this.cancelModalOpen.set(false);
  }

  onInvoiceCancelled(updated: PurchaseInvoiceDto): void {
    this.closeCancelModal();
    this.invoice.set(updated);
  }
}
