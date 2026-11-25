import {
  Component,
  inject,
  OnInit,
  signal,
  computed
} from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink, Router } from '@angular/router';
import { SalesCreditService } from '../../core/services/sales-credit.service';
import { ToastService } from '../../core/services/toast.service';
import { TenantStateService } from '../../core/services/tenant-state.service';
import { SalesInvoiceDetailsDto } from '../../core/models/sales.models';
import { SimpleSalesReceiptDto } from '../../core/models/pos.models';
import { SimpleReceiptModalComponent } from '../pos/simple-receipt-modal.component';
import { CopyInvoiceButtonComponent } from '../../shared/components/copy-invoice-button/copy-invoice-button.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Subsequent Payment Collection Screen
 * Collects subsequent payments against existing completed sales invoices (DEC-04 & DEC-08).
 * Rejects overpayments, preserves independent customer balances, and generates updated thermal receipts (DEC-07).
 * Reference: Implementation-Plans/Frontend/09-SALES-CREDIT/SCREENS/OUTSTANDING-PAYMENT-COLLECTION-SCREEN.md
 */
@Component({
  selector: 'app-outstanding-payment-collection',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    FormsModule,
    RouterLink,
    SimpleReceiptModalComponent,
    CopyInvoiceButtonComponent, StoreCurrencyPipe],
  template: `
    <div class="space-y-4 max-w-2xl mx-auto" dir="rtl">
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="p-16 flex flex-col items-center justify-center text-center space-y-3 rounded-xl bg-[#1C1426] border border-[#453157]">
          <div class="w-10 h-10 border-4 border-[#F2BE45] border-t-transparent rounded-full animate-spin"></div>
          <p class="text-xs text-[#B9AFC2]">جاري تحميل بيانات الفاتورة الآجلة...</p>
        </div>
      } @else if (errorMessage()) {
        <!-- Error State -->
        <div class="p-8 rounded-xl bg-[#1C1426] border border-[#EF4444]/50 text-center space-y-4">
          <div class="w-12 h-12 mx-auto rounded-full bg-[#EF4444]/20 flex items-center justify-center text-[#EF4444]">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
          </div>
          <h2 class="text-base font-bold text-[#F4EFF8]">{{ errorMessage() }}</h2>
          <p class="text-xs text-[#B9AFC2]">
            تعذر تحميل الفاتورة المطلوبة، قد تكون الفاتورة غير موجودة أو مسددة بالكامل مسبقاً.
          </p>
          <a
            routerLink="/sales/credit"
            class="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F2BE45] text-xs sm:text-sm font-bold transition-colors cursor-pointer"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
            <span>العودة لقائمة الفواتير الآجلة</span>
          </a>
        </div>
      } @else if (invoice()) {
        <!-- Screen Header -->
        <div class="p-4 rounded-xl bg-[#1C1426] border border-[#453157] shadow-md flex flex-wrap items-center justify-between gap-4">
          <div class="space-y-1">
            <div class="flex items-center gap-2">
              <a
                routerLink="/sales/credit"
                class="text-xs text-[#B9AFC2] hover:text-[#F2BE45] transition-colors flex items-center gap-1"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
                <span>العودة لقائمة الآجل</span>
              </a>
              <span class="text-[#453157]">|</span>
              <div class="inline-flex items-center gap-1.5">
                <span class="text-xs font-mono font-bold text-[#F2BE45]">
                  {{ invoice()?.invoiceNumber }}
                </span>
                <app-copy-invoice-button [invoiceNumber]="invoice()!.invoiceNumber" />
              </div>
            </div>
            <h1 class="text-lg font-bold text-[#F4EFF8] flex items-center gap-2">
              
              <span>تحصيل دفعة لاحقة على فاتورة مبيعات</span>
            </h1>
          </div>

          <div>
            @if (invoice()?.remainingAmount === 0) {
              <span class="px-3 py-1 rounded-full bg-[#14532D] text-[#4ADE80] text-xs font-bold border border-[#22C55E]/40">
                مسددة بالكامل (100% Paid)
              </span>
            } @else {
              <span class="px-3 py-1 rounded-full bg-[#78350F] text-[#FCD34D] text-xs font-bold border border-[#F59E0B]/40">
                فاتورة آجلة (مستحقة السداد)
              </span>
            }
          </div>
        </div>

        <!-- Invoice Financial Status Card -->
        <div class="p-5 rounded-xl bg-[#1C1426] border border-[#453157] shadow-md space-y-4 text-xs">
          <div class="flex items-center justify-between border-b border-[#453157] pb-3">
            <div>
              <span class="text-[#B9AFC2]">العميل المرتبط بالفاتورة:</span>
              <p class="text-sm font-bold text-[#F4EFF8] mt-0.5">
                {{ invoice()?.customerName || 'عميل نقدي (معلق)' }}
              </p>
            </div>
            <div class="text-left font-mono">
              <span class="text-[#B9AFC2]">تاريخ الفاتورة:</span>
              <p class="text-xs text-[#F4EFF8] mt-0.5">{{ invoice()?.invoiceDateTimeLocal }}</p>
            </div>
          </div>

          <div class="grid grid-cols-3 gap-3 text-center">
            <div class="p-3 rounded-lg bg-[#30213D]/50 border border-[#453157]">
              <span class="text-[#B9AFC2]">إجمالي الفاتورة:</span>
              <p class="text-sm font-black text-[#F4EFF8] font-mono mt-1">
                {{ invoice()?.totalAmount | number:'1.2-2' }} <span class="text-[10px]">{{ '' | storeCurrency }}</span>
              </p>
            </div>

            <div class="p-3 rounded-lg bg-[#30213D]/50 border border-[#453157]">
              <span class="text-[#B9AFC2]">المدفوع سابقاً:</span>
              <p class="text-sm font-black text-[#4ADE80] font-mono mt-1">
                {{ invoice()?.paidAmount | number:'1.2-2' }} <span class="text-[10px]">{{ '' | storeCurrency }}</span>
              </p>
            </div>

            <!-- Highlighted Remaining Amount -->
            <div class="p-3 rounded-lg bg-[#78350F]/40 border border-[#F59E0B]/50">
              <span class="text-[#FCD34D] font-bold">المتبقي للتحصيل:</span>
              <p class="text-base font-black text-[#F2BE45] font-mono mt-1">
                {{ invoice()?.remainingAmount | number:'1.2-2' }} <span class="text-[10px]">{{ '' | storeCurrency }}</span>
              </p>
            </div>
          </div>
        </div>

        <!-- Integrated Customer Balance Alert -->
        <div class="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 dark:bg-[#1E3A8A]/30 dark:border-[#3B82F6]/50 dark:text-[#93C5FD] flex items-start gap-2.5">
          <span class="text-base">ℹ️</span>
          <div class="space-y-0.5">
            <p class="font-bold">تنبيه مالي معتمد:</p>
            <p class="text-[11px] leading-relaxed">
              تحصيل هذه الدفعة يخفض المبلغ المتبقي على الفاتورة مباشرة، ويُخصم تلقائياً من رصيد مديونية العميل في سجل الحسابات.
            </p>
          </div>
        </div>

        <!-- Already Fully Paid Banner -->
        @if (invoice()?.remainingAmount === 0) {
          <div class="p-5 rounded-xl bg-emerald-50 border border-emerald-200 dark:bg-[#14532D]/30 dark:border-[#22C55E]/50 text-center space-y-3">
            
            <p class="text-sm font-bold text-emerald-700 dark:text-[#4ADE80]">هذه الفاتورة مسددة بالكامل (100% Paid)</p>
            <p class="text-xs text-[#B9AFC2]">لا توجد مبالغ متبقية للتحصيل على هذه الفاتورة.</p>
            <div class="pt-2 flex items-center justify-center gap-2">
              <button
                type="button"
                (click)="reprintReceipt()"
                class="px-3.5 py-2 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#F2BE45] text-xs font-bold border border-[#D99B32] cursor-pointer"
              >
                إعادة طباعة الإيصال البسيط
              </button>
              <a
                routerLink="/sales/credit"
                class="px-3.5 py-2 rounded-lg bg-[#F2BE45] hover:bg-[#D99B32] text-[#1C1426] text-xs font-bold cursor-pointer"
              >
                العودة لقائمة الآجل
              </a>
            </div>
          </div>
        } @else {
          <!-- Payment Entry Form -->
          <form (submit)="onSubmitPayment($event)" class="p-5 rounded-xl bg-[#1C1426] border border-[#453157] shadow-lg space-y-4 text-xs">
            <!-- Payment Amount Field -->
            <div class="space-y-1.5">
              <div class="flex items-center justify-between text-[#B9AFC2]">
                <label for="paymentAmountInput" class="font-bold text-[#F4EFF8]">
                  المبلغ المراد تحصيله الآن ({{ '' | storeCurrency }}):
                </label>
                <button
                  type="button"
                  (click)="setFullRemaining()"
                  class="px-2 py-0.5 rounded bg-[#30213D] hover:bg-[#453157] text-[#F2BE45] border border-[#D99B32]/60 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  سداد كامل المبلغ المتبقي ({{ invoice()?.remainingAmount | number:'1.2-2' }} {{ '' | storeCurrency }})
                </button>
              </div>

              <div class="relative flex items-center">
                <input
                  id="paymentAmountInput"
                  type="number"
                  min="0.01"
                  [max]="invoice()?.remainingAmount || 0"
                  step="0.01"
                  [ngModel]="paymentAmount()"
                  (ngModelChange)="onPaymentAmountChange($event)"
                  name="paymentAmount"
                  placeholder="أدخل المبلغ بالجنيه..."
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] pl-3 pr-10 py-2.5 text-base font-black font-mono focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
                  required
                />
                <span class="absolute right-3 text-xs text-[#D99B32] font-bold pointer-events-none">
                  {{ '' | storeCurrency }}
                </span>
              </div>

              <!-- Overpayment or Invalid Amount Alert -->
              @if (isOverpayment()) {
                <p class="text-xs text-[#EF4444] font-semibold flex items-center gap-1.5 mt-1">
                  <svg class="w-4 h-4 text-[#EF4444] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
                  <span>المبلغ المراد تحصيله يتجاوز المبلغ المتبقي على الفاتورة ({{ invoice()?.remainingAmount | number:'1.2-2' }} {{ '' | storeCurrency }})!</span>
                </p>
              }
            </div>

            <!-- Payment Method Field -->
            <div class="space-y-2 pt-2 border-t border-[#453157]">
              <span class="font-bold text-[#F4EFF8] block">طريقة التحصيل:</span>
              <div class="grid grid-cols-2 gap-3">
                <label
                  class="flex items-center justify-center gap-2 p-3 rounded-lg border cursor-pointer transition-colors"
                  [ngClass]="paymentMethod() === 'Cash' ? 'bg-[#30213D] border-[#F2BE45] text-[#F2BE45] font-bold shadow' : 'bg-[#1C1426] border-[#453157] text-[#B9AFC2] hover:bg-[#30213D]'"
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="Cash"
                    [ngModel]="paymentMethod()"
                    (ngModelChange)="paymentMethod.set('Cash')"
                    class="hidden"
                  />
                  
                  <span>نقداً (Cash)</span>
                </label>

                <label
                  class="flex items-center justify-center gap-2 p-3 rounded-lg border cursor-pointer transition-colors"
                  [ngClass]="paymentMethod() === 'ElectronicWallet' ? 'bg-[#30213D] border-[#60A5FA] text-[#60A5FA] font-bold shadow' : 'bg-[#1C1426] border-[#453157] text-[#B9AFC2] hover:bg-[#30213D]'"
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="ElectronicWallet"
                    [ngModel]="paymentMethod()"
                    (ngModelChange)="paymentMethod.set('ElectronicWallet')"
                    class="hidden"
                  />
                  
                  <span>محفظة / InstaPay</span>
                </label>
              </div>
            </div>

            <!-- Submit Action Button -->
            <div class="pt-3">
              <button
                type="submit"
                [disabled]="isSubmitDisabled()"
                class="w-full min-h-[44px] py-2.5 rounded-xl font-bold text-sm text-white bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                @if (isSubmitting()) {
                  <span class="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                  <span>جاري تسجيل الدفعة وتحديث الفاتورة...</span>
                } @else {
                  <span>تأكيد تحصيل الدفعة وطباعة الإيصال المحدّث</span>
                }
              </button>
            </div>
          </form>
        }
      }

      <!-- Simple Thermal Receipt Modal (DEC-07) -->
      <app-simple-receipt-modal
        [isOpen]="receiptModalOpen()"
        [receipt]="activeReceipt()"
        [isCompletedSale]="true"
        [completedBannerText]="'تم تحصيل الدفعة وتحديث الفاتورة ورصيد العميل بنجاح'"
        [completedActionLabel]="'العودة لقائمة الآجل'"
        (closed)="closeReceiptModal()"
        (newSale)="goBackToCreditList()"
      />
    </div>
  `
})
export class OutstandingPaymentCollectionComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly creditService = inject(SalesCreditService);
  private readonly toastService = inject(ToastService);
  private readonly tenantState = inject(TenantStateService, { optional: true });

  readonly invoice = signal<SalesInvoiceDetailsDto | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly isSubmitting = this.creditService.isSubmittingPayment;

  // Form State
  readonly paymentAmount = signal<number>(0);
  readonly paymentMethod = signal<'Cash' | 'ElectronicWallet'>('Cash');

  // Receipt Modal State
  readonly receiptModalOpen = signal<boolean>(false);
  readonly activeReceipt = signal<SimpleSalesReceiptDto | null>(null);

  readonly isOverpayment = computed(() => {
    const remaining = this.invoice()?.remainingAmount ?? 0;
    const amount = this.paymentAmount();
    return amount > remaining;
  });

  readonly isSubmitDisabled = computed(() => {
    const remaining = this.invoice()?.remainingAmount ?? 0;
    const amount = this.paymentAmount();
    return (
      amount <= 0 ||
      amount > remaining ||
      this.isSubmitting() ||
      remaining <= 0
    );
  });

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    const invoiceId = Number(idParam);

    if (!idParam || isNaN(invoiceId) || invoiceId <= 0) {
      this.errorMessage.set('معرّف الفاتورة غير صحيح');
      this.isLoading.set(false);
      return;
    }

    this.loadInvoice(invoiceId);
  }

  loadInvoice(id: number): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.creditService.getInvoiceDetails(id).subscribe({
      next: (inv) => {
        this.invoice.set(inv);
        this.paymentAmount.set(inv.remainingAmount);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        if (err.status === 404) {
          this.errorMessage.set('الفاتورة المطلوبة غير موجودة');
        } else {
          this.errorMessage.set(err.error?.detail || err.error?.message || 'فشل في تحميل بيانات الفاتورة');
        }
      }
    });
  }

  setFullRemaining(): void {
    const remaining = this.invoice()?.remainingAmount ?? 0;
    this.paymentAmount.set(remaining);
  }

  onPaymentAmountChange(val: number | string): void {
    const num = Number(val);
    this.paymentAmount.set(isNaN(num) || num < 0 ? 0 : num);
  }

  onSubmitPayment(event: Event): void {
    event.preventDefault();
    if (this.isSubmitDisabled()) return;

    const inv = this.invoice();
    if (!inv) return;

    const amount = this.paymentAmount();
    const method = this.paymentMethod();

    this.creditService.addPayment(inv.id, { amount, paymentMethod: method }).subscribe({
      next: (result) => {
        const currency = this.tenantState?.currencyLabel() || 'ج.م';
        this.toastService.showSuccess(
          `تم تسجيل الدفعة بنجاح (${amount.toFixed(2)} ${currency}) - المتبقي الجديد: ${result.remainingAmount.toFixed(2)} ${currency}`
        );

        // Update local invoice state
        this.invoice.update((current) => {
          if (!current) return null;
          return {
            ...current,
            paidAmount: result.paidAmount,
            remainingAmount: result.remainingAmount,
            paymentStatus: result.paymentStatus
          };
        });

        // Automatically fetch updated 9-field thermal receipt (DEC-07)
        this.creditService.getSimpleReceipt(inv.id).subscribe({
          next: (receipt) => {
            this.activeReceipt.set(receipt);
            this.receiptModalOpen.set(true);
          },
          error: () => {
            // Receipt fetch failed, but payment succeeded
          }
        });
      },
      error: (err) => {
        const detail = err.error?.detail || err.error?.message || 'فشل في تسجيل الدفعة على الفاتورة';
        this.toastService.showError(detail);
      }
    });
  }

  reprintReceipt(): void {
    const inv = this.invoice();
    if (!inv) return;

    this.creditService.getSimpleReceipt(inv.id).subscribe({
      next: (receipt) => {
        this.activeReceipt.set(receipt);
        this.receiptModalOpen.set(true);
      },
      error: () => this.toastService.showError('فشل في جلب بيانات الإيصال لإعادة الطباعة')
    });
  }

  closeReceiptModal(): void {
    this.receiptModalOpen.set(false);
    this.activeReceipt.set(null);
  }

  goBackToCreditList(): void {
    this.closeReceiptModal();
    this.router.navigate(['/sales/credit']);
  }
}
