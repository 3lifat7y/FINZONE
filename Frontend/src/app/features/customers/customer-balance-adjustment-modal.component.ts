import {
  Component,
  inject,
  input,
  output,
  signal,
  computed,
  effect
} from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CustomersService } from '../../core/services/customers.service';
import { TenantStateService } from '../../core/services/tenant-state.service';
import { ToastService } from '../../core/services/toast.service';
import { CustomerDto, CustomerBalanceAdjustmentDto } from '../../core/models/customer.models';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Customer Balance Adjustment Modal Component
 * Strictly implements Decision 08: Independent manual balance adjustments.
 * Requires a mandatory operational reason string and provides real-time balance projection.
 * Reference: Implementation-Plans/Frontend/12-CUSTOMERS/SCREENS/CUSTOMER-BALANCE-ADJUSTMENT-MODAL.md
 */
@Component({
  selector: 'app-customer-balance-adjustment-modal',
  standalone: true,
  imports: [CommonModule, DecimalPipe, FormsModule, StoreCurrencyPipe],
  template: `
    @if (isOpen() && customer()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto bg-black/70"
        dir="rtl"
        role="dialog"
        aria-modal="true"
      >
        <div
          class="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto touch-scroll rounded-2xl bg-[#1C1426] border-2 border-[#D99B32]/70 shadow-md p-5 sm:p-6 space-y-5 my-auto"
          (click)="$event.stopPropagation()"
        >
          <!-- Header -->
          <div class="flex items-center justify-between border-b border-[#453157] pb-3">
            <h2 class="text-base font-bold text-[#F4EFF8] flex items-center gap-2">
              <span>تسوية وتعديل رصيد العميل يدوياً</span>
            </h2>
            <button
              type="button"
              (click)="close()"
              class="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-lg hover:bg-[#30213D] text-[#B9AFC2] hover:text-white transition-colors cursor-pointer"
              title="إغلاق"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
          </div>

          <!-- Customer Info & Live Balance Projection Card -->
          <div class="p-4 rounded-xl bg-[#30213D] border border-[#453157] space-y-3 text-xs">
            <div class="flex items-center justify-between">
              <div>
                <span class="text-[#B9AFC2]">العميل:</span>
                <p class="text-sm font-bold text-[#F4EFF8]">{{ customer()?.name }}</p>
              </div>
              <div class="text-left font-mono">
                <span class="text-[#B9AFC2]">الهاتف:</span>
                <p class="text-xs text-[#F2BE45]">{{ customer()?.phoneNumber }}</p>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2 pt-2 border-t border-[#453157]/60">
              <div class="p-2.5 rounded-lg bg-[#1C1426]">
                <span class="text-[#B9AFC2]">الرصيد الحالي:</span>
                <p class="text-sm font-bold font-mono text-[#F4EFF8] mt-0.5">
                  {{ customer()?.outstandingBalance | number:'1.2-2' }} {{ '' | storeCurrency }}
                </p>
              </div>
              <div class="p-2.5 rounded-lg bg-[#1C1426] border border-[#F2BE45]/40">
                <span class="text-[#D99B32] font-semibold">الرصيد المتوقع بعد التسوية:</span>
                <p class="text-base font-black font-mono text-[#F2BE45] mt-0.5">
                  {{ projectedBalance() | number:'1.2-2' }} {{ '' | storeCurrency }}
                </p>
              </div>
            </div>
          </div>

          <!-- Error Alert Banner -->
          @if (errorMessage()) {
            <div class="p-3 rounded-lg bg-[#7F1D1D]/50 border border-[#EF4444] text-xs text-[#FCA5A5] flex items-center gap-2">
              <svg class="w-4 h-4 text-[#EF4444] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
              <span>{{ errorMessage() }}</span>
            </div>
          }

          <!-- Adjustment Form -->
          <form (submit)="onSubmit($event)" class="space-y-4 text-xs">
            <!-- Adjustment Direction Toggle -->
            <div class="space-y-1.5">
              <span class="font-bold text-[#F4EFF8] block">نوع التسوية المالية:</span>
              <div class="grid grid-cols-2 gap-3">
                <label
                  class="flex items-center justify-center gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors"
                  [ngClass]="direction() === 'decrease' ? 'bg-[#14532D]/40 border-[#22C55E] text-[#4ADE80] font-bold shadow' : 'bg-[#30213D] border-[#453157] text-[#B9AFC2]'"
                >
                  <input
                    type="radio"
                    name="adjDirection"
                    value="decrease"
                    [ngModel]="direction()"
                    (ngModelChange)="direction.set('decrease')"
                    class="hidden"
                  />
                  
                  <span>سداد / تخفيض مديونية (-)</span>
                </label>

                <label
                  class="flex items-center justify-center gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors"
                  [ngClass]="direction() === 'increase' ? 'bg-[#78350F]/40 border-[#F59E0B] text-[#FCD34D] font-bold shadow' : 'bg-[#30213D] border-[#453157] text-[#B9AFC2]'"
                >
                  <input
                    type="radio"
                    name="adjDirection"
                    value="increase"
                    [ngModel]="direction()"
                    (ngModelChange)="direction.set('increase')"
                    class="hidden"
                  />
                  
                  <span>إضافة مديونية جديدة (+)</span>
                </label>
              </div>
            </div>

            <!-- Amount Input -->
            <div class="space-y-1">
              <label for="adjAmountInput" class="block font-medium text-[#B9AFC2]">
                مبلغ التسوية ({{ '' | storeCurrency }}) <span class="text-[#EF4444]">*</span>
              </label>
              <div class="relative flex items-center">
                <input
                  id="adjAmountInput"
                  type="number"
                  min="0.01"
                  step="0.01"
                  [ngModel]="amount()"
                  (ngModelChange)="amount.set(+$event)"
                  name="adjustmentAmount"
                  placeholder="0.00"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] pl-3 pr-10 py-2.5 text-sm font-bold font-mono focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
                  required
                />
                <span class="absolute right-3 text-xs text-[#D99B32] font-bold pointer-events-none">
                  {{ '' | storeCurrency }}
                </span>
              </div>
            </div>

            <!-- Mandatory Audit Reason Input (DEC-08) -->
            <div class="space-y-1">
              <label for="adjReasonInput" class="block font-medium text-[#B9AFC2]">
                سبب التسوية والمبرر الإداري (إلزامي للرقابة) <span class="text-[#EF4444]">*</span>
              </label>
              <textarea
                id="adjReasonInput"
                [ngModel]="reason()"
                (ngModelChange)="reason.set($event)"
                name="adjustmentReason"
                rows="2"
                maxlength="250"
                placeholder="مثال: استلام دفعة نقدية لتسوية الحساب المباشر..."
                class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] p-3 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
                required
              ></textarea>
              <div class="flex items-center justify-between text-[10px] text-[#B9AFC2]">
                <span>التسوية اليدوية تُسجل في سجل تدقيق دائم باسم المستخدم الحالي.</span>
                <span>{{ reason().length }}/250</span>
              </div>
            </div>

            <!-- Action Buttons -->
            <div class="flex items-center justify-end gap-2.5 pt-3 border-t border-[#453157]">
              <button
                type="button"
                (click)="close()"
                class="min-h-[40px] px-4 py-2 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] text-xs sm:text-sm font-semibold transition-colors cursor-pointer border border-[#453157]"
              >
                إلغاء
              </button>
              <button
                type="submit"
                [disabled]="isFormInvalid() || isSubmitting()"
                class="min-h-[40px] px-5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs sm:text-sm font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer shadow-sm"
              >
                @if (isSubmitting()) {
                  <span class="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                }
                <span>تأكيد وحفظ التسوية المالية</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    }
  `
})
export class CustomerBalanceAdjustmentModalComponent {
  private readonly customersService = inject(CustomersService);
  private readonly toastService = inject(ToastService);
  private readonly tenantState = inject(TenantStateService, { optional: true });

  readonly isOpen = input<boolean>(false);
  readonly customer = input<CustomerDto | null>(null);

  readonly closed = output<void>();
  readonly adjusted = output<CustomerBalanceAdjustmentDto>();

  readonly direction = signal<'decrease' | 'increase'>('decrease');
  readonly amount = signal<number>(0);
  readonly reason = signal<string>('');
  readonly errorMessage = signal<string | null>(null);
  readonly isSubmitting = this.customersService.isSubmitting;

  readonly effectiveAdjustmentAmount = computed(() => {
    const raw = Math.abs(this.amount() || 0);
    return this.direction() === 'decrease' ? -raw : raw;
  });

  readonly projectedBalance = computed(() => {
    const current = this.customer()?.outstandingBalance || 0;
    return current + this.effectiveAdjustmentAmount();
  });

  constructor() {
    effect(() => {
      if (this.isOpen()) {
        this.direction.set('decrease');
        this.amount.set(0);
        this.reason.set('');
        this.errorMessage.set(null);
      }
    });
  }

  isFormInvalid(): boolean {
    const amt = this.amount();
    const rsn = this.reason().trim();
    return !amt || amt <= 0 || rsn.length < 2;
  }

  close(): void {
    this.errorMessage.set(null);
    this.closed.emit();
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    if (this.isFormInvalid() || this.isSubmitting()) return;

    const c = this.customer();
    if (!c) return;

    const netAmount = this.effectiveAdjustmentAmount();
    const cleanReason = this.reason().trim();

    this.customersService.adjustBalance(c.id, {
      adjustmentAmount: netAmount,
      reason: cleanReason
    }).subscribe({
      next: (result) => {
        this.toastService.showSuccess(
          `تمت تسوية رصيد "${c.name}" بنجاح - الرصيد الجديد: ${result.balanceAfter.toFixed(2)} ${this.tenantState?.currencyLabel() || 'ج.م'}`
        );
        this.adjusted.emit(result);
        this.close();
      },
      error: (err) => {
        this.errorMessage.set(err.error?.detail || err.error?.message || 'فشل في تسوية رصيد العميل');
      }
    });
  }
}
