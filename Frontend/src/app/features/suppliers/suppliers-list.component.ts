import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ToastService } from '../../core/services/toast.service';
import { SupplierDto } from '../../core/models/supplier.models';
import { DataTableComponent } from '../../shared/components/data-table/data-table.component';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { LoadingSpinnerComponent } from '../../shared/components/loading-spinner/loading-spinner.component';
import { SupplierCreateEditModalComponent } from './supplier-create-edit-modal.component';

/**
 * Suppliers List Component
 * Management of vendors and suppliers for FINZONE POS.
 * Reference: Implementation-Plans/Frontend/17-API-INTEGRATION/FRONTEND-BACKEND-API-MAPPING.md
 */
@Component({
  selector: 'app-suppliers-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    DataTableComponent,
    ButtonComponent,
    ModalComponent,
    EmptyStateComponent,
    LoadingSpinnerComponent,
    SupplierCreateEditModalComponent
  ],
  template: `
    <div class="space-y-6 select-none" dir="rtl">
      <!-- Page Header -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
        <div>
          <div class="flex items-center gap-2.5">
            
            <h1 class="text-lg md:text-xl font-bold text-[#F4EFF8] tracking-wide">
              سجل الموردين والشركات الموردة
            </h1>
          </div>
          <p class="text-xs text-[#B9AFC2] mt-1">
            إدارة بيانات الموردين وأرقام التواصل لتسهيل عمليات التوريد وفواتير الشراء
          </p>
        </div>

        <app-button
          variant="primary"
          size="md"
          (btnClick)="openCreateModal()"
        >
          <div class="flex items-center gap-2">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
            </svg>
            <span class="font-bold">إضافة مورد جديد</span>
          </div>
        </app-button>
      </div>

      <!-- Search Bar -->
      <div class="p-4 rounded-xl bg-[#1C1426] border border-[#453157] flex items-center gap-4">
        <div class="relative flex-1">
          <input
            type="text"
            [ngModel]="searchQuery()"
            (ngModelChange)="onSearchChange($event)"
            placeholder="بحث باسم المورد أو رقم الهاتف أو العنوان..."
            class="w-full rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8] placeholder-[#8E829B] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F2BE45] transition-colors"
          />
        </div>

        @if (searchQuery()) {
          <app-button
            variant="ghost"
            size="md"
            (btnClick)="clearSearch()"
          >
            مسح التصفية
          </app-button>
        }
      </div>

      <!-- Suppliers Data View -->
      @if (isLoading() && suppliers().length === 0) {
        <div class="flex flex-col items-center justify-center p-16">
          <app-loading-spinner size="lg" message="جاري تحميل سجل الموردين..." />
        </div>
      } @else if (suppliers().length === 0) {
        <app-empty-state
          title="لا يوجد موردون مسجلون"
          [description]="searchQuery() ? 'لم يتم العثور على أي موردين مطابقين لكلمة البحث.' : 'لم يتم تسجيل أي موردين للسلع والعطور حتى الآن.'"
        >
          <app-button
            variant="primary"
            size="md"
            (btnClick)="openCreateModal()"
          >
            <div class="flex items-center gap-1.5">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
              <span>إضافة أول مورد</span>
            </div>
          </app-button>
        </app-empty-state>
      } @else {
        <app-data-table [hasMobileCards]="true">
          <tr table-header>
            <th class="px-5 py-3.5 text-right w-16">#</th>
            <th class="px-5 py-3.5 text-right">اسم المورد / الشركة</th>
            <th class="px-5 py-3.5 text-right">مسؤول الاتصال</th>
            <th class="px-5 py-3.5 text-right">رقم الهاتف</th>
            <th class="px-5 py-3.5 text-right">العنوان</th>
            <th class="px-5 py-3.5 text-center w-28">إجراءات</th>
          </tr>

          <ng-container table-body>
            @for (sup of suppliers(); track sup.id; let idx = $index) {
              <tr class="hover:bg-[#30213D]/40 transition-colors duration-150">
                <td class="px-5 py-3.5 text-xs text-[#B9AFC2] font-mono">
                  {{ idx + 1 }}
                </td>
                <td class="px-5 py-3.5 font-semibold text-[#F4EFF8]">
                  {{ sup.name }}
                </td>
                <td class="px-5 py-3.5 text-xs text-[#B9AFC2]">
                  {{ sup.contactPerson || '—' }}
                </td>
                <td class="px-5 py-3.5 text-xs text-[#F2BE45] font-mono" dir="ltr">
                  {{ sup.phoneNumber || '—' }}
                </td>
                <td class="px-5 py-3.5 text-xs text-[#B9AFC2] max-w-xs truncate">
                  {{ sup.address || '—' }}
                </td>
                <td class="px-5 py-3.5 text-center">
                  <div class="flex items-center justify-center gap-2">
                    <!-- Edit Action Button -->
                    <button
                      type="button"
                      (click)="openEditModal(sup)"
                      class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer"
                      title="تعديل المورد"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>

                    <!-- Delete Action Button -->
                    <button
                      type="button"
                      (click)="confirmDelete(sup)"
                      class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white transition-colors cursor-pointer"
                      title="حذف المورد"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </td>
              </tr>
            }
          </ng-container>
          <!-- Mobile Cards View (< 768px) -->
          <div table-mobile-cards class="space-y-3">
            @for (sup of suppliers(); track sup.id; let idx = $index) {
              <div class="rounded-xl border border-[#453157] bg-[#1C1426] p-4 shadow-sm space-y-3 transition-colors">
                <!-- Header: Name & Index -->
                <div class="flex items-start justify-between gap-2 border-b border-[#453157]/50 pb-2.5">
                  <div>
                    <span class="text-xs text-[#B9AFC2] font-mono block mb-0.5">#{{ idx + 1 }}</span>
                    <h3 class="font-bold text-sm text-[#F4EFF8]">{{ sup.name }}</h3>
                  </div>
                  <div>
                    @if (sup.phoneNumber) {
                      <a
                        [href]="'tel:' + sup.phoneNumber"
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-mono text-xs bg-[#30213D] border border-[#453157] text-[#F2BE45] hover:border-[#F2BE45] transition-colors"
                        dir="ltr"
                      >
                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"/></svg>
                        <span>{{ sup.phoneNumber }}</span>
                      </a>
                    }
                  </div>
                </div>

                <!-- Contact & Address -->
                <div class="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span class="text-[#B9AFC2] block text-[11px] mb-0.5">مسؤول الاتصال</span>
                    <span class="text-[#F4EFF8] font-medium">{{ sup.contactPerson || '—' }}</span>
                  </div>
                  <div>
                    <span class="text-[#B9AFC2] block text-[11px] mb-0.5">العنوان</span>
                    <span class="text-[#F4EFF8] truncate block">{{ sup.address || '—' }}</span>
                  </div>
                </div>

                <!-- Actions: Touch-friendly -->
                <div class="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    (click)="openEditModal(sup)"
                    class="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                    <span>تعديل المورد</span>
                  </button>

                  <button
                    type="button"
                    (click)="confirmDelete(sup)"
                    class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer"
                    title="حذف المورد"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                    <span>حذف</span>
                  </button>
                </div>
              </div>
            }
          </div>
        </app-data-table>
      }
    </div>

    <!-- Create / Edit Modal -->
    <app-supplier-create-edit-modal
      [isOpen]="isModalOpen()"
      [supplierToEdit]="selectedSupplier()"
      (closed)="closeModal()"
      (saved)="onSupplierSaved()"
    />

    <!-- Delete Confirmation Modal -->
    <app-modal
      [isOpen]="isDeleteModalOpen()"
      title="تأكيد حذف المورد"
      size="sm"
      [hasFooter]="true"
      (closed)="closeDeleteModal()"
    >
      <div class="space-y-3" dir="rtl">
        <p class="text-sm text-[#F4EFF8]">
          هل أنت متأكد من رغبتك في حذف المورد
          <strong class="text-[#F2BE45] font-bold">"{{ supplierToDelete()?.name }}"</strong>؟
        </p>
        <div class="p-3 rounded-lg bg-[#30213D] border border-[#453157] text-xs text-[#B9AFC2] flex items-start gap-2">
          <svg class="w-4 h-4 text-[#F2BE45] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
          <div>
            <strong class="text-[#F4EFF8]">تنبيه الأمان (Soft Delete):</strong> سيتم إخفاء هذا المورد من قوائم الاختيار مع الحفاظ التام على سلامة فواتير المشتريات والمنتجات المسجلة باسمه في قاعدة البيانات.
          </div>
        </div>
      </div>

      <div modal-footer class="flex items-center justify-end gap-3 w-full">
        <app-button
          variant="secondary"
          size="md"
          [disabled]="isDeleting()"
          (btnClick)="closeDeleteModal()"
        >
          إلغاء
        </app-button>

        <app-button
          variant="danger"
          size="md"
          [loading]="isDeleting()"
          (btnClick)="executeDelete()"
        >
          نعم، احذف المورد
        </app-button>
      </div>
    </app-modal>
  `
})
export class SuppliersListComponent implements OnInit {
  private readonly suppliersService = inject(SuppliersService);
  private readonly toast = inject(ToastService);

  readonly suppliers = this.suppliersService.suppliers;
  readonly isLoading = this.suppliersService.isLoading;

  readonly searchQuery = signal<string>('');
  readonly isModalOpen = signal<boolean>(false);
  readonly selectedSupplier = signal<SupplierDto | null>(null);

  readonly isDeleteModalOpen = signal<boolean>(false);
  readonly supplierToDelete = signal<SupplierDto | null>(null);
  readonly isDeleting = signal<boolean>(false);

  private searchDebounceTimer: number | null = null;

  ngOnInit(): void {
    this.loadSuppliers();
  }

  loadSuppliers(query?: string): void {
    this.suppliersService.getSuppliers(query).subscribe();
  }

  onSearchChange(value: string): void {
    this.searchQuery.set(value);
    if (this.searchDebounceTimer !== null) {
      window.clearTimeout(this.searchDebounceTimer);
    }
    this.searchDebounceTimer = window.setTimeout(() => {
      this.loadSuppliers(value);
    }, 300);
  }

  clearSearch(): void {
    this.searchQuery.set('');
    this.loadSuppliers();
  }

  openCreateModal(): void {
    this.selectedSupplier.set(null);
    this.isModalOpen.set(true);
  }

  openEditModal(supplier: SupplierDto): void {
    this.selectedSupplier.set(supplier);
    this.isModalOpen.set(true);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
    this.selectedSupplier.set(null);
  }

  onSupplierSaved(): void {
    this.closeModal();
    this.loadSuppliers(this.searchQuery());
  }

  confirmDelete(supplier: SupplierDto): void {
    this.supplierToDelete.set(supplier);
    this.isDeleteModalOpen.set(true);
  }

  closeDeleteModal(): void {
    this.isDeleteModalOpen.set(false);
    this.supplierToDelete.set(null);
  }

  executeDelete(): void {
    const toDelete = this.supplierToDelete();
    if (!toDelete) return;

    this.isDeleting.set(true);
    this.suppliersService.deleteSupplier(toDelete.id).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.toast.showSuccess(`تم حذف المورد "${toDelete.name}" بنجاح`);
        this.closeDeleteModal();
      },
      error: (err) => {
        this.isDeleting.set(false);
        const errorMsg = err.parsedError?.detail || 'تعذر حذف المورد، يرجى المحاولة لاحقاً';
        this.toast.showError(errorMsg);
      }
    });
  }
}
