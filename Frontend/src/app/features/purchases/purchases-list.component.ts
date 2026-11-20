import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule, DecimalPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PurchasesService } from '../../core/services/purchases.service';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ToastService } from '../../core/services/toast.service';
import { PurchaseInvoiceSummaryDto, PurchaseInvoiceDto, PurchaseStatus } from '../../core/models/purchase.models';
import { LookupDto } from '../../core/models/lookup.model';
import { DataTableComponent } from '../../shared/components/data-table/data-table.component';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { BadgeComponent } from '../../shared/components/badge/badge.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { LoadingSpinnerComponent } from '../../shared/components/loading-spinner/loading-spinner.component';
import { PurchaseCancelModalComponent } from './purchase-cancel-modal.component';

/**
 * Purchases List Component
 * Management of supplier purchase invoices and goods intake ledger.
 * Reference: Implementation-Plans/Frontend/15-PURCHASES/SCREENS/PURCHASES-LIST-SCREEN.md
 * Enforces Decisions 05, 06, 09, and 11.
 */
@Component({
  selector: 'app-purchases-list',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    DatePipe,
    FormsModule,
    RouterLink,
    DataTableComponent,
    ButtonComponent,
    BadgeComponent,
    EmptyStateComponent,
    LoadingSpinnerComponent,
    PurchaseCancelModalComponent
  ],
  template: `
    <div class="space-y-6 select-none" dir="rtl">
      <!-- Screen Header -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
        <div>
          <div class="flex items-center gap-2.5">
            
            <h1 class="text-lg md:text-xl font-bold text-[#F4EFF8] tracking-wide">
              فواتير المشتريات والتوريد
            </h1>
          </div>
          <p class="text-xs text-[#B9AFC2] mt-1">
            تسجيل فواتير الموردين وتأكيد استلام البضائع للمخزن وإدارة التوريدات
          </p>
        </div>

        <app-button
          variant="primary"
          size="md"
          routerLink="/purchases/create"
        >
          <div class="flex items-center gap-2">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
            </svg>
            <span>تسجيل فاتورة مشتريات جديدة</span>
          </div>
        </app-button>
      </div>

      <!-- Multi-Criteria Filter Bar -->
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-3 p-4 rounded-xl bg-[#1C1426] border border-[#453157] shadow-md">
        <!-- Invoice Number Search -->
        <div class="sm:col-span-3">
          <div class="relative">
            <span class="absolute inset-y-0 right-3 flex items-center text-[#B9AFC2] pointer-events-none">
              
            </span>
            <input
              type="text"
              [ngModel]="invoiceNumberQuery()"
              (ngModelChange)="onInvoiceNumberChange($event)"
              placeholder="بحث برقم الفاتورة..."
              class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] placeholder-[#8E829B] pr-9 pl-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
            />
          </div>
        </div>

        <!-- Supplier Dropdown Filter -->
        <div class="sm:col-span-3">
          <select
            [ngModel]="selectedSupplierId()"
            (ngModelChange)="onSupplierChange($event)"
            class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
          >
            <option [ngValue]="null">كل الموردين</option>
            @for (sup of suppliersLookup(); track sup.id) {
              <option [ngValue]="sup.id">{{ sup.name }}</option>
            }
          </select>
        </div>

        <!-- Status Filter -->
        <div class="sm:col-span-2">
          <select
            [ngModel]="selectedStatus()"
            (ngModelChange)="onStatusChange($event)"
            class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
          >
            <option value="">كل الحالات</option>
            <option value="Draft">مسودة (Draft)</option>
            <option value="Received">مستلمة (Received)</option>
            <option value="Cancelled">ملغاة (Cancelled)</option>
          </select>
        </div>

        <!-- From Date -->
        <div class="sm:col-span-2">
          <input
            type="date"
            [ngModel]="fromDate()"
            (ngModelChange)="onFromDateChange($event)"
            title="من تاريخ"
            class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
          />
        </div>

        <!-- To Date -->
        <div class="sm:col-span-2 flex items-center gap-2">
          <input
            type="date"
            [ngModel]="toDate()"
            (ngModelChange)="onToDateChange($event)"
            title="إلى تاريخ"
            class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#F2BE45]"
          />
          @if (hasActiveFilters()) {
            <button
              type="button"
              (click)="clearFilters()"
              class="p-2 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#B9AFC2] hover:text-[#F4EFF8] transition-colors focus:outline-none"
              title="مسح الفلاتر"
            >
              ✕
            </button>
          }
        </div>
      </div>

      <!-- Purchases Data View -->
      @if (isLoading() && purchases().length === 0) {
        <div class="flex flex-col items-center justify-center p-16">
          <app-loading-spinner size="lg" message="جاري تحميل فواتير المشتريات..." />
        </div>
      } @else if (purchases().length === 0) {
        <app-empty-state
          title="لم يتم العثور على أي فواتير مشتريات"
          description="يمكنك مسح التصفية أو البدء بتسجيل فاتورة توريد جديدة للمخزن."
        >
          <div class="flex items-center gap-3">
            @if (hasActiveFilters()) {
              <app-button
                variant="secondary"
                size="sm"
                (btnClick)="clearFilters()"
              >
                مسح التصفية والبحث
              </app-button>
            }
            <app-button
              variant="primary"
              size="sm"
              routerLink="/purchases/create"
            >
              + تسجيل أول فاتورة
            </app-button>
          </div>
        </app-empty-state>
      } @else {
        <app-data-table [hasMobileCards]="true">
          <tr table-header>
            <th class="px-4 py-3">رقم الفاتورة</th>
            <th class="px-4 py-3">المورد</th>
            <th class="px-4 py-3">تاريخ الفاتورة</th>
            <th class="px-4 py-3">إجمالي الفاتورة</th>
            <th class="px-4 py-3">عدد الأصناف</th>
            <th class="px-4 py-3">الحالة</th>
            <th class="px-4 py-3 text-center">إجراءات</th>
          </tr>

          <ng-container table-body>
            @for (invoice of purchases(); track invoice.id) {
              <tr class="hover:bg-[#30213D]/40 transition-colors">
                <!-- Invoice Number -->
                <td class="px-4 py-3 font-mono font-bold text-[#F2BE45]">
                  <a [routerLink]="['/purchases', invoice.id]" class="hover:underline">
                    {{ invoice.invoiceNumber }}
                  </a>
                </td>

                <!-- Supplier Name -->
                <td class="px-4 py-3 text-xs text-[#F4EFF8] font-medium">
                  {{ invoice.supplierName }}
                </td>

                <!-- Invoice Date -->
                <td class="px-4 py-3 text-xs text-[#B9AFC2]">
                  {{ invoice.invoiceDate | date:'yyyy/MM/dd' }}
                </td>

                <!-- Total Amount -->
                <td class="px-4 py-3 text-xs font-bold text-[#F4EFF8]">
                  {{ invoice.totalAmount | number:'1.2-2' }} ج.م
                </td>

                <!-- Total Items Count -->
                <td class="px-4 py-3 text-xs text-[#B9AFC2]">
                  {{ invoice.totalItemsCount }} صنفاً
                </td>

                <!-- Status Badge -->
                <td class="px-4 py-3">
                  @switch (invoice.status) {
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
                </td>

                <!-- Contextual Actions -->
                <td class="px-4 py-3">
                  <div class="flex items-center justify-center gap-1.5">
                    <!-- Actions for Draft Invoices -->
                    @if (invoice.status === 'Draft') {
                      <!-- Confirm Receiving Action (DEC-11) -->
                      <button
                        type="button"
                        (click)="confirmReceiving(invoice)"
                        [disabled]="confirmingInvoiceId() === invoice.id"
                        class="p-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white transition-colors focus:outline-none"
                        title="تأكيد الاستلام الفعلي وإدخال البضاعة للمخزن (DEC-11)"
                      >
                        @if (confirmingInvoiceId() === invoice.id) {
                          <span class="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                        } @else {
                          <svg class="w-4 h-4 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                        }
                      </button>

                      <!-- Edit Draft Action -->
                      <a
                        [routerLink]="['/purchases', invoice.id, 'edit']"
                        class="p-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors"
                        title="تعديل المسودة"
                      >
                        <svg class="w-3.5 h-3.5 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                      </a>

                      <!-- Delete Draft Action (DEC-06) (Cancel Draft Invoice - Red) -->
                      <button
                        type="button"
                        (click)="deleteDraft(invoice)"
                        [disabled]="deletingInvoiceId() === invoice.id"
                        class="btn-cancel-invoice p-2 rounded-lg text-xs focus:outline-none"
                        title="إلغاء الفاتورة المسودة"
                        aria-label="إلغاء الفاتورة المسودة"
                      >
                        @if (deletingInvoiceId() === invoice.id) {
                          <span class="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></span>
                        } @else {
                          <svg class="w-4 h-4 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        }
                      </button>
                    }

                    <!-- Actions for Received Invoices -->
                    @if (invoice.status === 'Received') {
                      <!-- View Details -->
                      <a
                        [routerLink]="['/purchases', invoice.id]"
                        class="p-2 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#B9AFC2] hover:text-[#F4EFF8] transition-colors"
                        title="عرض تفاصيل الفاتورة"
                      >
                        <svg class="w-4 h-4 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                      </a>

                      <!-- Edit Received Invoice (DEC-09 Admin Role) -->
                      <a
                        [routerLink]="['/purchases', invoice.id, 'edit']"
                        class="p-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors"
                        title="تعديل الفاتورة المستلمة (صلاحية الإدارة)"
                      >
                        <svg class="w-4 h-4 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                      </a>

                      <!-- Cancel Invoice Button (Red) -->
                      <button
                        type="button"
                        (click)="openCancelModal(invoice)"
                        class="btn-cancel-invoice p-2 rounded-lg text-xs"
                        title="إلغاء الفاتورة"
                        aria-label="إلغاء الفاتورة"
                      >
                        <svg class="w-4 h-4 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </button>

                      <!-- Reverse Stock Button (Orange) -->
                      <button
                        type="button"
                        (click)="openCancelModal(invoice)"
                        class="btn-reverse-stock p-2 rounded-lg text-xs"
                        title="عكس المخزون واسترجاع الكميات"
                        aria-label="عكس المخزون واسترجاع الكميات"
                      >
                        <svg class="w-4 h-4 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                      </button>

                      <!-- Prohibited Delete on Received (DEC-06) -->
                      <span
                        class="p-2 text-xs text-[#6B5A7D] cursor-not-allowed select-none opacity-40"
                        title="لا يمكن حذف الفواتير المستلمة؛ استخدم خيار الإلغاء بدلاً من ذلك (DEC-06)"
                      >
                      </span>
                    }

                    <!-- Actions for Cancelled Invoices -->
                    @if (invoice.status === 'Cancelled') {
                      <!-- View Details View-only -->
                      <a
                        [routerLink]="['/purchases', invoice.id]"
                        class="p-1.5 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#B9AFC2] hover:text-[#F4EFF8] transition-colors"
                        title="عرض تفاصيل الفاتورة الملغاة"
                      >
                        <svg class="w-3.5 h-3.5 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                      </a>
                    }
                  </div>
                </td>
              </tr>
            }
          </ng-container>
          <!-- Mobile Cards View (< 768px) -->
          <div table-mobile-cards class="space-y-3">
            @for (invoice of purchases(); track invoice.id) {
              <div class="rounded-xl border border-[#453157] bg-[#1C1426] p-4 shadow-sm space-y-3 transition-colors">
                <!-- Top row: Invoice Number & Status Badge -->
                <div class="flex items-center justify-between gap-2 border-b border-[#453157]/50 pb-2.5">
                  <a
                    [routerLink]="['/purchases', invoice.id]"
                    class="font-mono font-bold text-sm text-[#F2BE45] hover:underline"
                  >
                    {{ invoice.invoiceNumber }}
                  </a>
                  <div>
                    @switch (invoice.status) {
                      @case ('Draft') {
                        <app-badge variant="warning">مسودة</app-badge>
                      }
                      @case ('Received') {
                        <app-badge variant="success">مستلمة</app-badge>
                      }
                      @case ('Cancelled') {
                        <app-badge variant="danger">ملغاة</app-badge>
                      }
                    }
                  </div>
                </div>

                <!-- Supplier and Date -->
                <div class="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span class="text-[#B9AFC2] block text-[11px] mb-0.5">المورد</span>
                    <span class="text-[#F4EFF8] font-medium">{{ invoice.supplierName }}</span>
                  </div>
                  <div>
                    <span class="text-[#B9AFC2] block text-[11px] mb-0.5">تاريخ الفاتورة</span>
                    <span class="text-[#F4EFF8] font-mono text-[11px]">{{ invoice.invoiceDate | date:'yyyy/MM/dd' }}</span>
                  </div>
                </div>

                <!-- Financials & Items Count -->
                <div class="flex items-center justify-between p-2.5 rounded-lg bg-[#30213D]/50 border border-[#453157]/40 text-xs">
                  <div>
                    <span class="text-[#B9AFC2] block text-[10px] mb-0.5">عدد الأصناف</span>
                    <span class="font-mono text-[#F4EFF8] font-semibold">{{ invoice.totalItemsCount }} صنفاً</span>
                  </div>
                  <div class="text-left">
                    <span class="text-[#B9AFC2] block text-[10px] mb-0.5">إجمالي الفاتورة</span>
                    <span class="font-mono font-black text-sm text-[#F2BE45]">{{ invoice.totalAmount | number:'1.2-2' }} ج.م</span>
                  </div>
                </div>

                <!-- Action Buttons: Touch-friendly -->
                <div class="flex items-center gap-1.5 pt-1">
                  <!-- Details Button -->
                  <a
                    [routerLink]="['/purchases', invoice.id]"
                    class="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#30213D] hover:bg-[#453157] text-[#F4EFF8] hover:text-[#F2BE45] text-xs font-semibold transition-colors flex items-center justify-center gap-1 border border-[#453157]"
                  >
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                    <span>تفاصيل</span>
                  </a>

                  <!-- Draft specific actions -->
                  @if (invoice.status === 'Draft') {
                    <button
                      type="button"
                      (click)="confirmReceiving(invoice)"
                      [disabled]="confirmingInvoiceId() === invoice.id"
                      class="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold transition-colors flex items-center justify-center gap-1"
                    >
                      @if (confirmingInvoiceId() === invoice.id) {
                        <span class="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                      } @else {
                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                        <span>استلام</span>
                      }
                    </button>
                    <a
                      [routerLink]="['/purchases', invoice.id, 'edit']"
                      class="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1"
                      title="تعديل"
                    >
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                    </a>
                    <button
                      type="button"
                      (click)="deleteDraft(invoice)"
                      [disabled]="deletingInvoiceId() === invoice.id"
                      class="btn-cancel-invoice min-h-[38px] px-3 py-1.5 rounded-lg text-xs"
                      title="إلغاء الفاتورة المسودة"
                    >
                      @if (deletingInvoiceId() === invoice.id) {
                        <span class="inline-block w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin"></span>
                      } @else {
                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        <span>إلغاء</span>
                      }
                    </button>
                  }

                  <!-- Received specific actions -->
                  @if (invoice.status === 'Received') {
                    <a
                      [routerLink]="['/purchases', invoice.id, 'edit']"
                      class="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1"
                      title="تعديل الفاتورة"
                    >
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                      <span>تعديل</span>
                    </a>
                    <!-- Cancel Invoice Button (Red) -->
                    <button
                      type="button"
                      (click)="openCancelModal(invoice)"
                      class="btn-cancel-invoice flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs"
                      title="إلغاء الفاتورة"
                    >
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <span>إلغاء الفاتورة</span>
                    </button>
                    <!-- Reverse Stock Button (Orange) -->
                    <button
                      type="button"
                      (click)="openCancelModal(invoice)"
                      class="btn-reverse-stock flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs"
                      title="عكس المخزون واسترجاع الكميات"
                    >
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                      <span>عكس المخزون</span>
                    </button>
                  }
                </div>
              </div>
            }
          </div>
        </app-data-table>
      }

      <!-- Reversible Cancellation Modal (DEC-06 & DEC-09) -->
      <app-purchase-cancel-modal
        [isOpen]="cancelModalOpen()"
        [invoice]="selectedInvoiceForCancel()"
        (closed)="closeCancelModal()"
        (cancelled)="onInvoiceCancelled($event)"
      />
    </div>
  `
})
export class PurchasesListComponent implements OnInit {
  private readonly purchasesService = inject(PurchasesService);
  private readonly suppliersService = inject(SuppliersService);
  private readonly toastService = inject(ToastService);

  readonly purchases = this.purchasesService.purchases;
  readonly isLoading = this.purchasesService.isLoading;
  readonly error = this.purchasesService.error;

  readonly suppliersLookup = signal<LookupDto[]>([]);

  // Filter Signals
  readonly invoiceNumberQuery = signal<string>('');
  readonly selectedSupplierId = signal<number | null>(null);
  readonly selectedStatus = signal<string>('');
  readonly fromDate = signal<string>('');
  readonly toDate = signal<string>('');

  // Row Processing Signals
  readonly confirmingInvoiceId = signal<number | null>(null);
  readonly deletingInvoiceId = signal<number | null>(null);

  // Cancellation Modal Signals
  readonly cancelModalOpen = signal<boolean>(false);
  readonly selectedInvoiceForCancel = signal<PurchaseInvoiceSummaryDto | null>(null);

  ngOnInit(): void {
    this.loadSuppliers();
    this.loadPurchases();
  }

  loadSuppliers(): void {
    this.suppliersService.getLookup().subscribe({
      next: (data) => this.suppliersLookup.set(data),
      error: () => this.toastService.showError('فشل في تحميل قائمة الموردين')
    });
  }

  loadPurchases(): void {
    this.purchasesService.getPurchases({
      invoiceNumber: this.invoiceNumberQuery(),
      supplierId: this.selectedSupplierId(),
      status: this.selectedStatus(),
      fromDate: this.fromDate() || undefined,
      toDate: this.toDate() || undefined
    }).subscribe({
      error: (err) => {
        const msg = err.parsedError?.detail || 'تعذر تحميل فواتير المشتريات';
        this.toastService.showError(msg);
      }
    });
  }

  onInvoiceNumberChange(value: string): void {
    this.invoiceNumberQuery.set(value);
    this.loadPurchases();
  }

  onSupplierChange(supplierId: number | null): void {
    this.selectedSupplierId.set(supplierId);
    this.loadPurchases();
  }

  onStatusChange(status: string): void {
    this.selectedStatus.set(status);
    this.loadPurchases();
  }

  onFromDateChange(date: string): void {
    this.fromDate.set(date);
    this.loadPurchases();
  }

  onToDateChange(date: string): void {
    this.toDate.set(date);
    this.loadPurchases();
  }

  hasActiveFilters(): boolean {
    return (
      this.invoiceNumberQuery().trim().length > 0 ||
      this.selectedSupplierId() !== null ||
      this.selectedStatus().length > 0 ||
      this.fromDate().length > 0 ||
      this.toDate().length > 0
    );
  }

  clearFilters(): void {
    this.invoiceNumberQuery.set('');
    this.selectedSupplierId.set(null);
    this.selectedStatus.set('');
    this.fromDate.set('');
    this.toDate.set('');
    this.loadPurchases();
  }

  confirmReceiving(invoice: PurchaseInvoiceSummaryDto): void {
    if (!confirm(`هل أنت متأكد من تأكيد استلام الفاتورة ${invoice.invoiceNumber} وإدخال كمياتها للمخزن؟`)) {
      return;
    }

    this.confirmingInvoiceId.set(invoice.id);
    this.purchasesService.confirmReceiving(invoice.id).subscribe({
      next: () => {
        this.confirmingInvoiceId.set(null);
        this.toastService.showSuccess(`تم تأكيد استلام الفاتورة ${invoice.invoiceNumber} وإيداع البضاعة في المخزن بنجاح`);
      },
      error: (err) => {
        this.confirmingInvoiceId.set(null);
        const detail = err.parsedError?.detail || 'فشل في تأكيد استلام الفاتورة';
        this.toastService.showError(detail);
      }
    });
  }

  deleteDraft(invoice: PurchaseInvoiceSummaryDto): void {
    if (!confirm(`هل أنت متأكد من حذف مسودة الفاتورة ${invoice.invoiceNumber} نهائياً؟`)) {
      return;
    }

    this.deletingInvoiceId.set(invoice.id);
    this.purchasesService.deletePurchase(invoice.id).subscribe({
      next: () => {
        this.deletingInvoiceId.set(null);
        this.toastService.showSuccess(`تم حذف مسودة الفاتورة ${invoice.invoiceNumber} بنجاح`);
      },
      error: (err) => {
        this.deletingInvoiceId.set(null);
        const detail = err.parsedError?.detail || 'فشل في حذف المسودة';
        this.toastService.showError(detail);
      }
    });
  }

  openCancelModal(invoice: PurchaseInvoiceSummaryDto): void {
    this.selectedInvoiceForCancel.set(invoice);
    this.cancelModalOpen.set(true);
  }

  closeCancelModal(): void {
    this.cancelModalOpen.set(false);
    this.selectedInvoiceForCancel.set(null);
  }

  onInvoiceCancelled(updated: PurchaseInvoiceDto): void {
    this.closeCancelModal();
    this.loadPurchases();
  }
}
