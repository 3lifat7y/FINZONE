import {
  Component,
  inject,
  input,
  output,
  signal,
  effect
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CustomersService } from '../../core/services/customers.service';
import { ToastService } from '../../core/services/toast.service';
import { CustomerDto } from '../../core/models/customer.models';

/**
 * Customer Create & Edit Modal Component
 * Handles registering new clients and updating existing contact information.
 * Enforces phone number uniqueness (409 conflict handling).
 * Reference: Implementation-Plans/Frontend/12-CUSTOMERS/SCREENS/CUSTOMER-CREATE-EDIT-SCREEN.md
 */
@Component({
  selector: 'app-customer-create-edit-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    @if (isOpen()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto bg-black/70 backdrop-blur-xs animate-fade-in"
        dir="rtl"
        role="dialog"
        aria-modal="true"
      >
        <div
          class="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto touch-scroll rounded-2xl bg-[#1C1426] border border-[#453157] shadow-2xl p-5 sm:p-6 space-y-5 animate-scale-up my-auto"
          (click)="$event.stopPropagation()"
        >
          <!-- Modal Header -->
          <div class="flex items-center justify-between border-b border-[#453157] pb-3">
            <h2 class="text-base font-bold text-[#F4EFF8] flex items-center gap-2">
              
              <span>{{ customer() ? 'تعديل بيانات العميل' : 'تسجيل عميل جديد' }}</span>
            </h2>
            <button
              type="button"
              (click)="close()"
              class="text-[#B9AFC2] hover:text-white text-base font-bold cursor-pointer transition-colors"
            >
              ✕
            </button>
          </div>

          <!-- Error Alert Banner -->
          @if (errorMessage()) {
            <div class="p-3 rounded-lg bg-[#7F1D1D]/50 border border-[#EF4444] text-xs text-[#FCA5A5] flex items-center gap-2">
              <span>⚠️</span>
              <span>{{ errorMessage() }}</span>
            </div>
          }

          <!-- Form Fields -->
          <form (submit)="onSubmit($event)" class="space-y-4 text-xs">
            <!-- Customer Name -->
            <div class="space-y-1">
              <label for="cstNameInput" class="block font-medium text-[#B9AFC2]">
                اسم العميل <span class="text-[#EF4444]">*</span>
              </label>
              <input
                id="cstNameInput"
                type="text"
                [ngModel]="name()"
                (ngModelChange)="name.set($event)"
                name="customerName"
                placeholder="أدخل الاسم ثلاثي أو ثنائي..."
                class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
                required
                minlength="2"
                maxlength="150"
              />
            </div>

            <!-- Phone Number -->
            <div class="space-y-1">
              <label for="cstPhoneInput" class="block font-medium text-[#B9AFC2]">
                رقم الهاتف المحمول <span class="text-[#EF4444]">*</span>
              </label>
              <input
                id="cstPhoneInput"
                type="tel"
                [ngModel]="phoneNumber()"
                (ngModelChange)="phoneNumber.set($event)"
                name="customerPhone"
                placeholder="مثال: 01012345678"
                class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
                required
                minlength="3"
                maxlength="20"
              />
              <p class="text-[10px] text-[#B9AFC2]">يُستخدم للبحث السريع في نقطة البيع وربط الفواتير (DEC-08).</p>
            </div>

            <!-- Initial Balance (Only visible in Create Mode) -->
            @if (!customer()) {
              <div class="space-y-1 pt-1">
                <label for="cstInitialBalance" class="block font-medium text-[#B9AFC2]">
                  الرصيد الافتتاحي المستقل (اختياري - ج.م)
                </label>
                <input
                  id="cstInitialBalance"
                  type="number"
                  step="0.01"
                  [ngModel]="initialBalance()"
                  (ngModelChange)="initialBalance.set(+$event)"
                  name="initialBalance"
                  placeholder="0.00"
                  class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
                />
                <p class="text-[10px] text-[#D99B32]">
                  موجب: العميل مدين للمتجر | سالب: المتجر مدين للعميل (رصيد دائن).
                </p>
              </div>
            }

            <!-- Action Buttons -->
            <div class="flex items-center justify-end gap-2.5 pt-4 border-t border-[#453157]">
              <button
                type="button"
                (click)="close()"
                class="px-4 py-2 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] font-semibold transition-colors cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                [disabled]="isFormInvalid() || isSubmitting()"
                class="px-5 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
              >
                @if (isSubmitting()) {
                  <span class="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                }
                <span>{{ customer() ? 'حفظ التعديلات' : 'تسجيل العميل' }}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    }
  `
})
export class CustomerCreateEditModalComponent {
  private readonly customersService = inject(CustomersService);
  private readonly toastService = inject(ToastService);

  readonly isOpen = input<boolean>(false);
  readonly customer = input<CustomerDto | null>(null);

  readonly closed = output<void>();
  readonly saved = output<CustomerDto>();

  readonly name = signal<string>('');
  readonly phoneNumber = signal<string>('');
  readonly initialBalance = signal<number>(0);
  readonly errorMessage = signal<string | null>(null);
  readonly isSubmitting = this.customersService.isSubmitting;

  constructor() {
    effect(() => {
      const c = this.customer();
      if (c) {
        this.name.set(c.name);
        this.phoneNumber.set(c.phoneNumber);
        this.initialBalance.set(0);
      } else {
        this.name.set('');
        this.phoneNumber.set('');
        this.initialBalance.set(0);
      }
      this.errorMessage.set(null);
    });
  }

  isFormInvalid(): boolean {
    const n = this.name().trim();
    const p = this.phoneNumber().trim();
    return n.length < 2 || p.length < 3;
  }

  close(): void {
    this.errorMessage.set(null);
    this.closed.emit();
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    if (this.isFormInvalid() || this.isSubmitting()) return;

    this.errorMessage.set(null);
    const existing = this.customer();

    if (existing) {
      this.customersService.updateCustomer(existing.id, {
        name: this.name().trim(),
        phoneNumber: this.phoneNumber().trim()
      }).subscribe({
        next: (updated) => {
          this.toastService.showSuccess(`تم تحديث بيانات العميل "${updated.name}"`);
          this.saved.emit(updated);
          this.close();
        },
        error: (err) => {
          if (err.status === 409) {
            this.errorMessage.set('رقم الهاتف مسجل بالفعل لعميل آخر');
          } else {
            this.errorMessage.set(err.error?.detail || err.error?.message || 'فشل في تحديث بيانات العميل');
          }
        }
      });
    } else {
      this.customersService.createCustomer({
        name: this.name().trim(),
        phoneNumber: this.phoneNumber().trim(),
        initialBalance: this.initialBalance() || 0
      }).subscribe({
        next: (created) => {
          this.toastService.showSuccess(`تم تسجيل العميل "${created.name}" بنجاح`);
          this.saved.emit(created);
          this.close();
        },
        error: (err) => {
          if (err.status === 409) {
            this.errorMessage.set('رقم الهاتف مسجل بالفعل لعميل آخر');
          } else {
            this.errorMessage.set(err.error?.detail || err.error?.message || 'فشل في تسجيل العميل');
          }
        }
      });
    }
  }
}
