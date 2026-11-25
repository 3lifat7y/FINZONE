import {
  Component,
  inject,
  OnInit,
  signal,
  computed
} from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CustomersService } from '../../core/services/customers.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { CustomerDto } from '../../core/models/customer.models';
import { CustomerCreateEditModalComponent } from './customer-create-edit-modal.component';
import { CustomerBalanceAdjustmentModalComponent } from './customer-balance-adjustment-modal.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Customers Registry & Accounts Screen
 * Displays client list, independent balances, quick search by name/phone,
 * and launches customer creation, editing, and manual balance adjustment modals (DEC-08).
 * Reference: Implementation-Plans/Frontend/12-CUSTOMERS/SCREENS/CUSTOMERS-LIST-SCREEN.md
 */
@Component({
  selector: 'app-customers-list',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    FormsModule,
    RouterLink,
    CustomerCreateEditModalComponent,
    CustomerBalanceAdjustmentModalComponent, StoreCurrencyPipe],
  template: `
    <div class="space-y-4" dir="rtl">
      <!-- Screen Header -->
      <div class="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-[#1C1426] border border-[#453157] shadow-md">
        <div>
          <h1 class="text-xl font-bold text-[#F4EFF8] flex items-center gap-2">
            
            <span>سجل العملاء والحسابات</span>
          </h1>
          <p class="text-xs text-[#B9AFC2] mt-1">
            إدارة بيانات العملاء ومتابعة الأرصدة المستحقة وسجل التسويات المالية وفواتير الآجل
          </p>
        </div>

        <button
          type="button"
          (click)="openCreateModal()"
          class="min-h-[40px] px-4 py-2 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] text-[#1C1426] text-xs sm:text-sm font-bold transition-colors shadow-sm flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
          <span>تسجيل عميل جديد</span>
        </button>
      </div>

      <!-- Financial Metrics Summary Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div class="p-4 rounded-xl bg-[#1C1426] border border-[#453157] shadow-sm flex items-center justify-between">
          <div>
            <span class="text-[#B9AFC2]">إجمالي العملاء المسجلين:</span>
            <p class="text-xl font-black text-[#F4EFF8] font-mono mt-1">{{ totalCustomersCount() }}</p>
          </div>
          
        </div>

        <div class="p-4 rounded-xl bg-[#1C1426] border border-[#F59E0B]/50 shadow-sm flex items-center justify-between">
          <div>
            <span class="text-[#FCD34D] font-medium">إجمالي ديون العملاء (مدين للمتجر):</span>
            <p class="text-xl font-black text-[#FCD34D] font-mono mt-1">
              {{ totalDebitBalance() | number:'1.2-2' }} <span class="text-xs">{{ '' | storeCurrency }}</span>
            </p>
          </div>
          
        </div>

        <div class="p-4 rounded-xl bg-[#1C1426] border border-[#22C55E]/40 shadow-sm flex items-center justify-between">
          <div>
            <span class="text-[#4ADE80] font-medium">أرصدة العملاء الدائنة (دائن للمتجر):</span>
            <p class="text-xl font-black text-[#4ADE80] font-mono mt-1">
              {{ totalCreditBalance() | number:'1.2-2' }} <span class="text-xs">{{ '' | storeCurrency }}</span>
            </p>
          </div>
          
        </div>
      </div>

      <!-- Filter & Search Console -->
      <div class="p-3.5 rounded-xl bg-[#1C1426] border border-[#453157] shadow-md flex items-center justify-between gap-3 text-xs">
        <div class="relative flex-1 max-w-md">
          <input
            type="text"
            [ngModel]="searchTerm()"
            (ngModelChange)="onSearchTermChange($event)"
            placeholder="بحث باسم العميل أو رقم الهاتف المحمول..."
            class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] placeholder-[#8E829B] px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#F2BE45]"
          />
        </div>

        <button
          type="button"
          (click)="loadCustomers()"
          class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] text-xs font-semibold transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap border border-[#453157]"
        >
          <svg class="w-4 h-4 text-[#A69AA8]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
          <span>تحديث</span>
        </button>
      </div>

      <!-- Customers Data Table -->
      <div class="rounded-xl bg-[#1C1426] border border-[#453157] shadow-md overflow-hidden">
        <!-- Error State -->
        @if (error()) {
          <div class="p-4 bg-[#7F1D1D]/30 border-b border-[#EF4444]/40 text-xs text-[#FCA5A5] flex items-center justify-between">
            <div class="flex items-center gap-2">
              <svg class="w-4 h-4 text-[#EF4444] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
              <span>{{ error() }}</span>
            </div>
            <button
              type="button"
              (click)="loadCustomers()"
              class="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#EF4444] text-white text-xs font-semibold hover:bg-[#DC2626] transition-colors cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        }

        <!-- Loading State -->
        @if (isLoading() && customers().length === 0) {
          <div class="p-12 flex flex-col items-center justify-center text-center space-y-3">
            <div class="w-8 h-8 border-4 border-[#F2BE45] border-t-transparent rounded-full animate-spin"></div>
            <p class="text-xs text-[#B9AFC2]">جاري تحميل سجل العملاء والأرصدة...</p>
          </div>
        } @else if (customers().length === 0) {
          <!-- Empty State -->
          <div class="p-12 flex flex-col items-center justify-center text-center space-y-3 text-[#B9AFC2]">
            
            <p class="text-sm font-bold text-[#F4EFF8]">لم يتم العثور على أي عملاء</p>
            <p class="text-xs max-w-sm">
              لم يُسجل أي عميل يطابق معايير البحث الحالية. يمكنك إضافة عميل جديد لبدء حفظ الحسابات.
            </p>
            <button
              type="button"
              (click)="openCreateModal()"
              class="px-4 py-2 rounded-lg bg-[#F2BE45] hover:bg-[#D99B32] text-[#1C1426] text-xs font-bold transition-all shadow-sm cursor-pointer"
            >
              تسجيل أول عميل
            </button>
          </div>
        } @else {
          <!-- Desktop Table -->
          <div class="hidden md:block overflow-x-auto touch-scroll hide-scrollbar">
            <table class="w-full text-right text-xs min-w-[550px]">
              <thead class="bg-[#30213D] text-[#B9AFC2] font-semibold border-b border-[#453157]">
                <tr>
                  <th class="px-4 py-3 w-12 text-center">#</th>
                  <th class="px-4 py-3">اسم العميل</th>
                  <th class="px-4 py-3">رقم الهاتف المحمول</th>
                  <th class="px-4 py-3 text-center">رصيد الحساب / المديونية</th>
                  <th class="px-4 py-3 text-center w-36">إجراءات</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#453157]/40 bg-[#1C1426]">
                @for (c of customers(); track c.id; let idx = $index) {
                  <tr class="hover:bg-[#30213D]/40 transition-colors">
                    <td class="px-4 py-3.5 text-center text-[#B9AFC2] font-mono">{{ idx + 1 }}</td>
                    <td class="px-4 py-3.5 font-bold text-[#F4EFF8]">
                      <div>{{ c.name }}</div>
                      @if (c.allergies || c.insuranceProvider || (c.discountRate ?? 0) > 0) {
                        <div class="flex flex-wrap gap-1.5 mt-1 font-normal">
                          @if (c.allergies) {
                            <span class="text-[10px] px-2 py-0.5 rounded-full bg-[#7F1D1D]/40 text-[#FCA5A5] font-semibold">
                              حساسية: {{ c.allergies }}
                            </span>
                          }
                          @if (c.insuranceProvider) {
                            <span class="text-[10px] px-2 py-0.5 rounded-full bg-[#30213D] text-[#E5DEEC]">
                              {{ c.insuranceProvider }}
                            </span>
                          }
                          @if ((c.discountRate ?? 0) > 0) {
                            <span class="text-[10px] px-2 py-0.5 rounded-full bg-[#14532D]/40 text-[#86EFAC] font-mono font-bold">
                              خصم {{ c.discountRate }}%
                            </span>
                          }
                        </div>
                      }
                    </td>
                    <td class="px-4 py-3.5 font-mono text-[#F2BE45]">
                      {{ c.phoneNumber }}
                    </td>
                    <!-- Independent Balance Styling -->
                    <td class="px-4 py-3.5 text-center font-mono font-bold">
                      @if (c.outstandingBalance > 0) {
                        <span class="text-[#FCD34D] text-sm">
                          +{{ c.outstandingBalance | number:'1.2-2' }} {{ '' | storeCurrency }}
                          <span class="text-[10px] text-[#B9AFC2] font-normal">(مدين)</span>
                        </span>
                      } @else if (c.outstandingBalance < 0) {
                        <span class="text-[#4ADE80] text-sm">
                          {{ c.outstandingBalance | number:'1.2-2' }} {{ '' | storeCurrency }}
                          <span class="text-[10px] text-[#B9AFC2] font-normal">(دائن)</span>
                        </span>
                      } @else {
                        <span class="text-[#B9AFC2]">0.00 {{ '' | storeCurrency }}</span>
                      }
                    </td>
                    <!-- Action Buttons -->
                    <td class="px-4 py-3.5 text-center">
                      <div class="inline-flex items-center gap-1.5">
                        <!-- Profile Details Link -->
                        <a
                          [routerLink]="['/customers', c.id]"
                          class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] hover:text-[#F2BE45] transition-colors cursor-pointer border border-[#453157]"
                          title="عرض ملف العميل وسجل التدقيق المالي"
                        >
                          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                        </a>

                        <!-- Edit Contact Modal Button -->
                        <button
                          type="button"
                          (click)="openEditModal(c)"
                          class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer"
                          title="تعديل بيانات الاتصال"
                        >
                          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                        </button>

                        <!-- Adjust Balance Modal Button -->
                        <button
                          type="button"
                          (click)="openAdjustModal(c)"
                          class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white transition-colors cursor-pointer"
                          title="تسوية وتعديل الرصيد يدوياً"
                        >
                          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                        </button>

                        <!-- Soft Delete Button -->
                        <button
                          type="button"
                          (click)="deleteCustomer(c)"
                          class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white transition-colors cursor-pointer"
                          title="حذف العميل"
                        >
                          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Mobile Cards View (< 768px) -->
          <div class="block md:hidden p-3 space-y-3">
            @for (c of customers(); track c.id; let idx = $index) {
              <div class="rounded-xl border border-[#453157] bg-[#1C1426] p-4 shadow-sm space-y-3 transition-colors">
                <!-- Top Row: Customer Name & Phone -->
                <div class="flex items-start justify-between gap-2 border-b border-[#453157]/50 pb-2.5">
                  <div class="flex-1 min-w-0">
                    <span class="text-xs text-[#B9AFC2] font-mono block mb-0.5">#{{ idx + 1 }}</span>
                    <a [routerLink]="['/customers', c.id]" class="font-bold text-sm text-[#F4EFF8] hover:text-[#F2BE45] transition-colors truncate block">
                      {{ c.name }}
                    </a>
                  </div>
                  <div>
                    <a
                      [href]="'tel:' + c.phoneNumber"
                      class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-mono text-xs bg-[#30213D] border border-[#453157] text-[#F2BE45] hover:border-[#F2BE45] transition-colors"
                    >
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"/></svg>
                      <span>{{ c.phoneNumber }}</span>
                    </a>
                  </div>
                </div>

                <!-- Balance Status Box -->
                <div class="p-3 rounded-lg bg-[#30213D]/50 border border-[#453157]/40 flex items-center justify-between">
                  <span class="text-[#B9AFC2] text-xs">رصيد الحساب المستقل:</span>
                  <div class="font-mono font-bold text-sm">
                    @if (c.outstandingBalance > 0) {
                      <span class="text-[#FCD34D]">
                        +{{ c.outstandingBalance | number:'1.2-2' }} {{ '' | storeCurrency }}
                        <span class="text-[10px] text-[#B9AFC2] font-normal block text-left">(مدين للمتجر)</span>
                      </span>
                    } @else if (c.outstandingBalance < 0) {
                      <span class="text-[#4ADE80]">
                        {{ c.outstandingBalance | number:'1.2-2' }} {{ '' | storeCurrency }}
                        <span class="text-[10px] text-[#B9AFC2] font-normal block text-left">(دائن للعميل)</span>
                      </span>
                    } @else {
                      <span class="text-[#B9AFC2]">0.00 {{ '' | storeCurrency }}</span>
                    }
                  </div>
                </div>

                <!-- Action Buttons: Touch-friendly -->
                <div class="flex items-center gap-2 pt-1">
                  <a
                    [routerLink]="['/customers', c.id]"
                    class="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] hover:text-[#F2BE45] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 border border-[#453157]"
                  >
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                    <span>الملف المالي</span>
                  </a>

                  <button
                    type="button"
                    (click)="openAdjustModal(c)"
                    class="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                  >
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                    <span>تسوية الرصيد</span>
                  </button>

                  <button
                    type="button"
                    (click)="openEditModal(c)"
                    class="min-w-[40px] min-h-[40px] inline-flex items-center justify-center p-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors cursor-pointer"
                    title="تعديل بيانات العميل"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                  </button>

                  <button
                    type="button"
                    (click)="deleteCustomer(c)"
                    class="min-w-[40px] min-h-[40px] inline-flex items-center justify-center p-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white transition-colors cursor-pointer"
                    title="حذف العميل"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                  </button>
                </div>
              </div>
            }
          </div>
        }
      </div>

      <!-- Customer Create/Edit Modal -->
      <app-customer-create-edit-modal
        [isOpen]="createEditModalOpen()"
        [customer]="selectedCustomerForEdit()"
        (closed)="closeCreateEditModal()"
        (saved)="onCustomerSaved()"
      />

      <!-- Customer Balance Adjustment Modal (DEC-08) -->
      <app-customer-balance-adjustment-modal
        [isOpen]="adjustModalOpen()"
        [customer]="selectedCustomerForAdjust()"
        (closed)="closeAdjustModal()"
        (adjusted)="onBalanceAdjusted()"
      />
    </div>
  `
})
export class CustomersListComponent implements OnInit {
  private readonly customersService = inject(CustomersService);
  private readonly toastService = inject(ToastService);
  private readonly confirmationService = inject(ConfirmationService);

  readonly customers = this.customersService.customers;
  readonly isLoading = this.customersService.isLoading;
  readonly error = this.customersService.error;

  readonly searchTerm = signal<string>('');

  // Modals state
  readonly createEditModalOpen = signal<boolean>(false);
  readonly selectedCustomerForEdit = signal<CustomerDto | null>(null);

  readonly adjustModalOpen = signal<boolean>(false);
  readonly selectedCustomerForAdjust = signal<CustomerDto | null>(null);

  // Computed Financial Metrics
  readonly totalCustomersCount = computed(() => this.customers().length);

  readonly totalDebitBalance = computed(() => {
    return this.customers().reduce((sum, c) => (c.outstandingBalance > 0 ? sum + c.outstandingBalance : sum), 0);
  });

  readonly totalCreditBalance = computed(() => {
    return this.customers().reduce((sum, c) => (c.outstandingBalance < 0 ? sum + Math.abs(c.outstandingBalance) : sum), 0);
  });

  ngOnInit(): void {
    this.loadCustomers();
  }

  onSearchTermChange(val: string): void {
    this.searchTerm.set(val);
    this.loadCustomers();
  }

  loadCustomers(): void {
    this.customersService.getCustomers(this.searchTerm()).subscribe();
  }

  openCreateModal(): void {
    this.selectedCustomerForEdit.set(null);
    this.createEditModalOpen.set(true);
  }

  openEditModal(customer: CustomerDto): void {
    this.selectedCustomerForEdit.set(customer);
    this.createEditModalOpen.set(true);
  }

  closeCreateEditModal(): void {
    this.createEditModalOpen.set(false);
    this.selectedCustomerForEdit.set(null);
  }

  onCustomerSaved(): void {
    this.loadCustomers();
  }

  openAdjustModal(customer: CustomerDto): void {
    this.selectedCustomerForAdjust.set(customer);
    this.adjustModalOpen.set(true);
  }

  closeAdjustModal(): void {
    this.adjustModalOpen.set(false);
    this.selectedCustomerForAdjust.set(null);
  }

  onBalanceAdjusted(): void {
    this.loadCustomers();
  }

  async deleteCustomer(customer: CustomerDto): Promise<void> {
    const confirmed = await this.confirmationService.confirm({
      title: 'تأكيد حذف العميل',
      message: `هل أنت متأكد من حذف العميل "${customer.name}"؟`,
      confirmText: 'نعم، احذف',
      cancelText: 'إلغاء',
      variant: 'danger'
    });

    if (!confirmed) return;

    this.customersService.deleteCustomer(customer.id).subscribe({
      next: () => this.toastService.showSuccess(`تم حذف العميل "${customer.name}" بنجاح`),
      error: () => this.toastService.showError('فشل في حذف العميل')
    });
  }
}
