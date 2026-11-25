import {
  Component,
  inject,
  OnInit,
  signal
} from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CustomersService } from '../../core/services/customers.service';
import { CustomerDto, CustomerBalanceAdjustmentDto } from '../../core/models/customer.models';
import { CustomerCreateEditModalComponent } from './customer-create-edit-modal.component';
import { CustomerBalanceAdjustmentModalComponent } from './customer-balance-adjustment-modal.component';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
/**
 * Customer Profile & Balance Audit History Screen
 * Exposes customer contact details, real-time independent account balance,
 * and immutable historical balance adjustment audit trail (DEC-08).
 * Reference: Implementation-Plans/Frontend/12-CUSTOMERS/SCREENS/CUSTOMER-DETAILS-SCREEN.md
 */
@Component({
  selector: 'app-customer-details',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    RouterLink,
    CustomerCreateEditModalComponent,
    CustomerBalanceAdjustmentModalComponent, StoreCurrencyPipe],
  template: `
    <div class="space-y-4 max-w-5xl mx-auto" dir="rtl">
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="p-16 flex flex-col items-center justify-center text-center space-y-3 rounded-xl bg-[#1C1426] border border-[#453157]">
          <div class="w-10 h-10 border-4 border-[#F2BE45] border-t-transparent rounded-full animate-spin"></div>
          <p class="text-xs text-[#B9AFC2]">جاري تحميل ملف العميل وسجل التدقيق المالي...</p>
        </div>
      } @else if (errorMessage()) {
        <!-- Error State (404 Not Found) -->
        <div class="p-8 rounded-xl bg-[#1C1426] border border-[#EF4444]/50 text-center space-y-4">
          <div class="w-12 h-12 mx-auto rounded-full bg-[#EF4444]/20 flex items-center justify-center text-[#EF4444]">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
          </div>
          <h2 class="text-base font-bold text-[#F4EFF8]">{{ errorMessage() }}</h2>
          <p class="text-xs text-[#B9AFC2]">العميل المطلوب غير موجود أو تم حذفه من سجل العملاء.</p>
          <a
            routerLink="/customers"
            class="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#30213D] hover:bg-[#453157] text-[#F2BE45] text-xs sm:text-sm font-bold transition-colors cursor-pointer border border-[#453157]"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
            <span>العودة إلى سجل العملاء</span>
          </a>
        </div>
      } @else if (customer()) {
        <!-- Header & Action Controls Bar -->
        <div class="p-4 rounded-xl bg-[#1C1426] border border-[#453157] shadow-md flex flex-wrap items-center justify-between gap-4">
          <div class="space-y-1">
            <div class="flex items-center flex-wrap gap-2">
              <a
                routerLink="/customers"
                class="text-xs text-[#B9AFC2] hover:text-[#F2BE45] transition-colors flex items-center gap-1.5"
              >
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
                <span>العودة لسجل العملاء</span>
              </a>
              <span class="text-[#453157]">|</span>
              <span class="text-xs font-mono font-bold text-[#F2BE45]">
                {{ customer()?.phoneNumber }}
              </span>
            </div>
            <h1 class="text-xl font-bold text-[#F4EFF8] flex items-center gap-2">
              <span>ملف العميل: {{ customer()?.name }}</span>
            </h1>
          </div>

          <div class="flex items-center flex-wrap gap-2">
            <!-- Adjust Balance Modal Button (DEC-08) -->
            <button
              type="button"
              (click)="openAdjustModal()"
              class="min-h-[40px] px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs sm:text-sm font-bold transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-sm"
              title="تسوية وتعديل الرصيد يدوياً"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
              <span>تسوية / تعديل الرصيد</span>
            </button>

            <!-- Edit Contact Details Button -->
            <button
              type="button"
              (click)="openEditModal()"
              class="min-h-[40px] px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-bold transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-sm"
              title="تعديل بيانات العميل"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
              <span>تعديل البيانات</span>
            </button>
          </div>
        </div>

        <!-- Customer Profile Summary Card -->
        <div class="p-5 rounded-xl bg-[#1C1426] border border-[#453157] shadow-md space-y-4 text-xs">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pb-3 border-b border-[#453157]">
            <div class="space-y-1">
              <span class="text-[#B9AFC2]">رقم الهاتف المحمول:</span>
              <p class="font-mono font-bold text-[#F4EFF8] text-sm">{{ customer()?.phoneNumber }}</p>
            </div>
            <div class="space-y-1">
              <span class="text-[#B9AFC2]">تاريخ التسجيل:</span>
              <p class="font-mono text-[#F4EFF8] text-xs">
                {{ customer()?.createdAtUtc | date:'dd/MM/yyyy, hh:mm a' }}
              </p>
            </div>
          </div>

          <!-- Current Balance Highlight -->
          <div class="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#30213D]/50 border border-[#453157]">
            <div>
              <span class="text-xs text-[#B9AFC2] font-medium">رصيد حساب العميل الحالي (المديونية):</span>
              <div class="flex items-baseline gap-2 mt-1">
                <span
                  class="text-3xl font-black font-mono tracking-tight"
                  [ngClass]="(customer()?.outstandingBalance ?? 0) > 0 ? 'text-[#FCD34D]' : (customer()?.outstandingBalance ?? 0) < 0 ? 'text-[#4ADE80]' : 'text-[#F4EFF8]'"
                >
                  {{ customer()?.outstandingBalance | number:'1.2-2' }}
                </span>
                <span class="text-sm font-bold text-[#D99B32]">{{ '' | storeCurrency }}</span>
                @if ((customer()?.outstandingBalance ?? 0) > 0) {
                  <span class="text-xs text-[#FCD34D] font-bold">(مدين)</span>
                } @else if ((customer()?.outstandingBalance ?? 0) < 0) {
                  <span class="text-xs text-[#4ADE80] font-bold">(دائن)</span>
                } @else {
                  <span class="text-xs text-[#B9AFC2]">(خالص / بدون مديونية)</span>
                }
              </div>
            </div>

            <button
              type="button"
              (click)="openAdjustModal()"
              class="min-h-[40px] px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors shadow-sm whitespace-nowrap"
            >
              تسجيل تسوية مالية
            </button>
          </div>

          <!-- Medical & Insurance Profile (Pharmacy) -->
          @if (customer()?.allergies || customer()?.chronicConditions || customer()?.insuranceProvider || (customer()?.discountRate ?? 0) > 0) {
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div class="p-3 rounded-xl bg-[#7F1D1D]/30 border border-[#EF4444]/40 space-y-1">
                <span class="text-[11px] text-[#FCA5A5] font-semibold">الحساسية الدوائية</span>
                <p class="font-bold text-[#F4EFF8] text-xs">{{ customer()?.allergies || 'لا توجد' }}</p>
              </div>
              <div class="p-3 rounded-xl bg-[#30213D]/40 border border-[#453157] space-y-1">
                <span class="text-[11px] text-[#B9AFC2]">الأمراض المزمنة</span>
                <p class="font-bold text-[#F4EFF8] text-xs">{{ customer()?.chronicConditions || 'لا توجد' }}</p>
              </div>
              <div class="p-3 rounded-xl bg-[#30213D]/40 border border-[#453157] space-y-1">
                <span class="text-[11px] text-[#B9AFC2]">شركة التأمين / التعاقد</span>
                <p class="font-bold text-[#F4EFF8] text-xs">{{ customer()?.insuranceProvider || 'نقدي (بدون تأمين)' }}</p>
              </div>
              <div class="p-3 rounded-xl bg-[#14532D]/40 border border-[#22C55E]/40 space-y-1">
                <span class="text-[11px] text-[#86EFAC] font-semibold">نسبة خصم التعاقد</span>
                <p class="font-bold font-mono text-[#86EFAC] text-sm">{{ customer()?.discountRate ?? 0 }}%</p>
              </div>
            </div>
          }

          <!-- System Invariant Banner -->
          <div class="p-3.5 rounded-xl bg-[#78350F]/20 border border-[#F59E0B]/40 text-xs text-[#FCD34D] flex items-start gap-2.5">
            <svg class="w-4 h-4 text-[#F59E0B] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
            <div>
              <strong>قاعدة النظام المعتمدة:</strong>
              <p class="text-[11px] text-[#B9AFC2] mt-0.5 leading-relaxed">
                يتم تحديث رصيد العميل آلياً بناءً على المبالغ الآجلة المتبقية من فواتير المبيعات المكتملة، والدفعات المسددة، والمردودات، بالإضافة إلى التسويات اليدوية المسجلة.
              </p>
            </div>
          </div>
        </div>

        <!-- Immutable Balance Adjustment Audit History Table -->
        <div class="rounded-xl bg-[#1C1426] border border-[#453157] shadow-md overflow-hidden">
          <div class="px-4 py-3 bg-[#30213D]/50 border-b border-[#453157] flex items-center justify-between">
            <span class="text-xs font-bold text-[#F4EFF8] flex items-center gap-1.5">
              
              <span>سجل تدقيق التسويات المالية اليدوية (سجل دائم غير قابل للتعديل)</span>
            </span>
            <span class="text-xs text-[#B9AFC2]">
              عدد الحركات: <strong class="text-[#F2BE45] font-mono">{{ balanceHistory().length }}</strong>
            </span>
          </div>

          @if (balanceHistory().length === 0) {
            <div class="p-8 text-center text-xs text-[#B9AFC2] space-y-2">
              
              <p class="font-bold text-[#F4EFF8]">لا توجد حركات تسوية مالية سابقة لهذا العميل</p>
              <p class="text-[11px]">يتم تسجيل كافة التسويات اليدوية هنا فور إجرائها بشكل دائم.</p>
            </div>
          } @else {
            <!-- Desktop Table View -->
            <div class="hidden md:block overflow-x-auto">
              <table class="w-full text-right text-xs">
                <thead class="bg-[#30213D] text-[#B9AFC2] font-semibold">
                  <tr>
                    <th class="px-4 py-3 w-12 text-center">#</th>
                    <th class="px-4 py-3">تاريخ ووقت التسوية</th>
                    <th class="px-4 py-3 text-center">الرصيد السابق</th>
                    <th class="px-4 py-3 text-center">قيمة التسوية</th>
                    <th class="px-4 py-3 text-center">الرصيد الجديد</th>
                    <th class="px-4 py-3">السبب والمبرر الإداري</th>
                    <th class="px-4 py-3 text-center w-24">المستخدم</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#453157]/40 bg-[#1C1426]">
                  @for (adj of balanceHistory(); track adj.id; let idx = $index) {
                    <tr class="hover:bg-[#30213D]/30 transition-colors">
                      <td class="px-4 py-3 text-center text-[#B9AFC2] font-mono">{{ idx + 1 }}</td>
                      <td class="px-4 py-3 font-mono text-[#F4EFF8] text-[11px]">
                        {{ adj.adjustedAtUtc | date:'dd/MM/yyyy, hh:mm a' }}
                      </td>
                      <td class="px-4 py-3 text-center font-mono text-[#B9AFC2]">
                        {{ adj.balanceBefore | number:'1.2-2' }} {{ '' | storeCurrency }}
                      </td>
                      <!-- Adjustment Value with Sign -->
                      <td class="px-4 py-3 text-center font-mono font-bold">
                        @if (adj.adjustmentAmount > 0) {
                          <span class="text-[#FCD34D]">+{{ adj.adjustmentAmount | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
                        } @else {
                          <span class="text-[#4ADE80]">{{ adj.adjustmentAmount | number:'1.2-2' }} {{ '' | storeCurrency }}</span>
                        }
                      </td>
                      <td class="px-4 py-3 text-center font-mono font-black text-[#F2BE45]">
                        {{ adj.balanceAfter | number:'1.2-2' }} {{ '' | storeCurrency }}
                      </td>
                      <td class="px-4 py-3 text-[#F4EFF8]">
                        {{ adj.reason }}
                      </td>
                      <td class="px-4 py-3 text-center font-mono text-[11px] text-[#B9AFC2]">
                        مستخدم #{{ adj.adjustedByUserId }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <!-- Mobile Cards View (< 768px) -->
            <div class="block md:hidden p-3 space-y-3">
              @for (adj of balanceHistory(); track adj.id; let idx = $index) {
                <div class="rounded-xl border border-[#453157] bg-[#1C1426] p-4 shadow-sm space-y-3 transition-colors">
                  <div class="flex items-center justify-between border-b border-[#453157]/50 pb-2 text-xs">
                    <span class="text-xs text-[#B9AFC2] font-mono">حركة تسوية #{{ idx + 1 }}</span>
                    <span class="font-mono text-[11px] text-[#F4EFF8]">
                      {{ adj.adjustedAtUtc | date:'yyyy/MM/dd, hh:mm a' }}
                    </span>
                  </div>

                  <!-- Financial Transition Grid -->
                  <div class="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-[#30213D]/50 border border-[#453157]/40 text-center text-xs">
                    <div>
                      <span class="text-[#B9AFC2] block text-[10px] mb-0.5">الرصيد السابق</span>
                      <span class="font-mono font-semibold text-[#B9AFC2]">{{ adj.balanceBefore | number:'1.2-2' }}</span>
                    </div>
                    <div>
                      <span class="text-[#B9AFC2] block text-[10px] mb-0.5">قيمة التسوية</span>
                      <span class="font-mono font-bold" [ngClass]="adj.adjustmentAmount > 0 ? 'text-[#FCD34D]' : 'text-[#4ADE80]'">
                        {{ adj.adjustmentAmount > 0 ? '+' : '' }}{{ adj.adjustmentAmount | number:'1.2-2' }}
                      </span>
                    </div>
                    <div>
                      <span class="text-[#F2BE45] block text-[10px] font-bold mb-0.5">الرصيد الجديد</span>
                      <span class="font-mono font-black text-[#F2BE45]">{{ adj.balanceAfter | number:'1.2-2' }}</span>
                    </div>
                  </div>

                  <!-- Reason & User note -->
                  <div class="text-xs space-y-1">
                    <div class="text-[#F4EFF8]">
                      <span class="text-[#B9AFC2] text-[11px]">السبب والمبرر: </span>
                      <span>{{ adj.reason }}</span>
                    </div>
                    <div class="text-[11px] text-[#B9AFC2] font-mono">
                      بواسطة: مستخدم #{{ adj.adjustedByUserId }}
                    </div>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      }

      <!-- Edit Contact Modal -->
      <app-customer-create-edit-modal
        [isOpen]="editModalOpen()"
        [customer]="customer()"
        (closed)="closeEditModal()"
        (saved)="onCustomerUpdated($event)"
      />

      <!-- Balance Adjustment Modal (DEC-08) -->
      <app-customer-balance-adjustment-modal
        [isOpen]="adjustModalOpen()"
        [customer]="customer()"
        (closed)="closeAdjustModal()"
        (adjusted)="onBalanceAdjusted($event)"
      />
    </div>
  `
})
export class CustomerDetailsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly customersService = inject(CustomersService);

  readonly customer = this.customersService.selectedCustomer;
  readonly balanceHistory = this.customersService.balanceHistory;
  readonly isLoading = this.customersService.isLoading;
  readonly errorMessage = signal<string | null>(null);

  readonly editModalOpen = signal<boolean>(false);
  readonly adjustModalOpen = signal<boolean>(false);

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    const customerId = Number(idParam);

    if (!idParam || isNaN(customerId) || customerId <= 0) {
      this.errorMessage.set('معرّف العميل غير صحيح');
      return;
    }

    this.loadCustomerProfile(customerId);
  }

  loadCustomerProfile(id: number): void {
    this.errorMessage.set(null);

    this.customersService.getCustomerById(id).subscribe({
      next: () => {
        this.customersService.getBalanceHistory(id).subscribe();
      },
      error: (err) => {
        if (err.status === 404) {
          this.errorMessage.set('العميل المطلوب غير موجود');
        } else {
          this.errorMessage.set(err.error?.detail || err.error?.message || 'فشل في تحميل بيانات العميل');
        }
      }
    });
  }

  openEditModal(): void {
    this.editModalOpen.set(true);
  }

  closeEditModal(): void {
    this.editModalOpen.set(false);
  }

  onCustomerUpdated(updated: CustomerDto): void {
    this.customersService.selectedCustomer.set(updated);
  }

  openAdjustModal(): void {
    this.adjustModalOpen.set(true);
  }

  closeAdjustModal(): void {
    this.adjustModalOpen.set(false);
  }

  onBalanceAdjusted(adj: CustomerBalanceAdjustmentDto): void {
    const c = this.customer();
    if (c) {
      this.customersService.selectedCustomer.update((current) =>
        current ? { ...current, outstandingBalance: adj.balanceAfter } : null
      );
    }
  }
}
