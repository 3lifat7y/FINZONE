import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CategoriesService } from '../../core/services/categories.service';
import { ToastService } from '../../core/services/toast.service';
import { IndustryContextService } from '../../core/services/industry-context.service';
import { CategoryDto } from '../../core/models/category.models';
import { DataTableComponent } from '../../shared/components/data-table/data-table.component';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { LoadingSpinnerComponent } from '../../shared/components/loading-spinner/loading-spinner.component';
import { CategoryCreateEditModalComponent } from './category-create-edit-modal.component';

/**
 * Categories List Component
 * Management of product categories in FINZONE POS.
 * Reference: Implementation-Plans/Frontend/14-CATEGORIES/SCREENS/CATEGORIES-LIST-SCREEN.md
 */
@Component({
  selector: 'app-categories-list',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    FormsModule,
    DataTableComponent,
    ButtonComponent,
    ModalComponent,
    EmptyStateComponent,
    LoadingSpinnerComponent,
    CategoryCreateEditModalComponent
  ],
  template: `
    <div class="space-y-6 select-none" dir="rtl">
      <!-- Page Header -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
        <div>
          <div class="flex items-center gap-2.5">
            
            <h1 class="text-lg md:text-xl font-bold text-[#F4EFF8] tracking-wide">
              {{ industryContext?.categoriesTitle() || 'تصنيفات المنتجات والأصناف' }}
            </h1>
          </div>
          <p class="text-xs text-[#B9AFC2] mt-1">
            إدارة التصنيفات لتنظيم {{ industryContext?.catalogTitle() || 'دليل المنتجات' }} والمخزون وحركات التوريد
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
            <span class="font-bold">إضافة تصنيف جديد</span>
          </div>
        </app-button>
      </div>

      <!-- Search & Filters Bar -->
      <div class="p-4 rounded-xl bg-[#1C1426] border border-[#453157] flex items-center gap-4">
        <div class="relative flex-1">
          <input
            type="text"
            [ngModel]="searchQuery()"
            (ngModelChange)="onSearchChange($event)"
            placeholder="بحث سريع باسم التصنيف أو الكلمات المفتاحية..."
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

      <!-- Categories Data View -->
      @if (isLoading() && categories().length === 0) {
        <div class="flex flex-col items-center justify-center p-16">
          <app-loading-spinner size="lg" message="جاري تحميل تصنيفات المنتجات..." />
        </div>
      } @else if (categories().length === 0) {
        <app-empty-state
          title="لا توجد تصنيفات حالياً"
          [description]="searchQuery() ? 'لم يتم العثور على أي نتائج مطابقة لكلمة البحث الحالية.' : 'لم يتم تسجيل أي تصنيفات للمنتجات حتى الآن.'"
        >
          <app-button
            variant="primary"
            size="md"
            (btnClick)="openCreateModal()"
          >
            + إضافة أول تصنيف
          </app-button>
        </app-empty-state>
      } @else {
        <app-data-table [hasMobileCards]="true">
          <tr table-header>
            <th class="px-5 py-3.5 text-right w-16">#</th>
            <th class="px-5 py-3.5 text-right">اسم التصنيف</th>
            <th class="px-5 py-3.5 text-right">الوصف والملاحظات</th>
            <th class="px-5 py-3.5 text-right w-36">تاريخ الإضافة</th>
            <th class="px-5 py-3.5 text-center w-28">إجراءات</th>
          </tr>

          <ng-container table-body>
            @for (cat of categories(); track cat.id; let idx = $index) {
              <tr class="hover:bg-[#30213D]/40 transition-colors duration-150">
                <td class="px-5 py-3.5 text-xs text-[#B9AFC2] font-mono">
                  {{ idx + 1 }}
                </td>
                <td class="px-5 py-3.5 font-semibold text-[#F4EFF8]">
                  {{ cat.name }}
                </td>
                <td class="px-5 py-3.5 text-xs text-[#B9AFC2] max-w-md truncate">
                  {{ cat.description || '—' }}
                </td>
                <td class="px-5 py-3.5 text-xs text-[#B9AFC2]">
                  {{ cat.createdAtUtc | date: 'yyyy/MM/dd' }}
                </td>
                <td class="px-5 py-3.5 text-center">
                  <div class="flex items-center justify-center gap-2">
                    <!-- Edit Action Button -->
                    <button
                      type="button"
                      (click)="openEditModal(cat)"
                      class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer"
                      title="تعديل التصنيف"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>

                    <!-- Delete Action Button -->
                    <button
                      type="button"
                      (click)="confirmDelete(cat)"
                      class="min-w-[36px] min-h-[36px] sm:min-w-[38px] sm:min-h-[38px] inline-flex items-center justify-center p-1.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white transition-colors cursor-pointer"
                      title="حذف التصنيف"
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
            @for (cat of categories(); track cat.id; let idx = $index) {
              <div class="rounded-xl border border-[#453157] bg-[#1C1426] p-4 shadow-sm space-y-3 transition-colors">
                <!-- Top Row: Name & Date -->
                <div class="flex items-start justify-between gap-2 border-b border-[#453157]/50 pb-2.5">
                  <div>
                    <span class="text-xs text-[#B9AFC2] font-mono block mb-0.5">#{{ idx + 1 }}</span>
                    <h3 class="font-bold text-sm text-[#F4EFF8]">{{ cat.name }}</h3>
                  </div>
                  <span class="text-[11px] text-[#B9AFC2] font-mono">
                    {{ cat.createdAtUtc | date: 'yyyy/MM/dd' }}
                  </span>
                </div>

                <!-- Description -->
                @if (cat.description) {
                  <p class="text-xs text-[#B9AFC2] leading-relaxed">
                    {{ cat.description }}
                  </p>
                } @else {
                  <p class="text-xs text-[#6B5A7D] italic">
                    لا يوجد وصف مسجل لهذا التصنيف.
                  </p>
                }

                <!-- Actions: Touch-friendly -->
                <div class="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    (click)="openEditModal(cat)"
                    class="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                    <span>تعديل التصنيف</span>
                  </button>

                  <button
                    type="button"
                    (click)="confirmDelete(cat)"
                    class="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer"
                    title="حذف التصنيف"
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
    <app-category-create-edit-modal
      [isOpen]="isModalOpen()"
      [categoryToEdit]="selectedCategory()"
      (closed)="closeModal()"
      (saved)="onCategorySaved()"
    />

    <!-- Delete Confirmation Modal -->
    <app-modal
      [isOpen]="isDeleteModalOpen()"
      title="تأكيد حذف التصنيف"
      size="sm"
      [hasFooter]="true"
      (closed)="closeDeleteModal()"
    >
      <div class="space-y-3" dir="rtl">
        <p class="text-sm text-[#F4EFF8]">
          هل أنت متأكد من رغبتك في حذف التصنيف
          <strong class="text-[#F2BE45] font-bold">"{{ categoryToDelete()?.name }}"</strong>؟
        </p>
        <div class="p-3 rounded-lg bg-[#30213D] border border-[#453157] text-xs text-[#B9AFC2] flex items-start gap-2">
          <svg class="w-4 h-4 text-[#F2BE45] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
          <div>
            <strong class="text-[#F4EFF8]">تنبيه الأمان (Soft Delete):</strong> سيتم إخفاء هذا التصنيف من القوائم مع الحفاظ الكامل على سلامة المنتجات وسجلات المبيعات المرتبطة به تاريخياً في قاعدة البيانات.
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
          نعم، احذف التصنيف
        </app-button>
      </div>
    </app-modal>
  `
})
export class CategoriesListComponent implements OnInit {
  private readonly categoriesService = inject(CategoriesService);
  readonly industryContext = inject(IndustryContextService, { optional: true });
  private readonly toast = inject(ToastService);

  readonly categories = this.categoriesService.categories;
  readonly isLoading = this.categoriesService.isLoading;

  readonly searchQuery = signal<string>('');
  readonly isModalOpen = signal<boolean>(false);
  readonly selectedCategory = signal<CategoryDto | null>(null);

  readonly isDeleteModalOpen = signal<boolean>(false);
  readonly categoryToDelete = signal<CategoryDto | null>(null);
  readonly isDeleting = signal<boolean>(false);

  private searchDebounceTimer: number | null = null;

  ngOnInit(): void {
    this.loadCategories();
  }

  loadCategories(query?: string): void {
    this.categoriesService.getCategories(query).subscribe();
  }

  onSearchChange(value: string): void {
    this.searchQuery.set(value);
    if (this.searchDebounceTimer !== null) {
      window.clearTimeout(this.searchDebounceTimer);
    }
    this.searchDebounceTimer = window.setTimeout(() => {
      this.loadCategories(value);
    }, 300);
  }

  clearSearch(): void {
    this.searchQuery.set('');
    this.loadCategories();
  }

  openCreateModal(): void {
    this.selectedCategory.set(null);
    this.isModalOpen.set(true);
  }

  openEditModal(category: CategoryDto): void {
    this.selectedCategory.set(category);
    this.isModalOpen.set(true);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
    this.selectedCategory.set(null);
  }

  onCategorySaved(): void {
    this.closeModal();
    this.loadCategories(this.searchQuery());
  }

  confirmDelete(category: CategoryDto): void {
    this.categoryToDelete.set(category);
    this.isDeleteModalOpen.set(true);
  }

  closeDeleteModal(): void {
    this.isDeleteModalOpen.set(false);
    this.categoryToDelete.set(null);
  }

  executeDelete(): void {
    const toDelete = this.categoryToDelete();
    if (!toDelete) return;

    this.isDeleting.set(true);
    this.categoriesService.deleteCategory(toDelete.id).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.toast.showSuccess(`تم حذف التصنيف "${toDelete.name}" بنجاح`);
        this.closeDeleteModal();
      },
      error: (err) => {
        this.isDeleting.set(false);
        const errorMsg = err.parsedError?.detail || 'تعذر حذف التصنيف، يرجى المحاولة لاحقاً';
        this.toast.showError(errorMsg);
      }
    });
  }
}
