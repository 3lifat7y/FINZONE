import { Component, inject, input, output, effect, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CategoriesService } from '../../core/services/categories.service';
import { ToastService } from '../../core/services/toast.service';
import { IndustryContextService } from '../../core/services/industry-context.service';
import { CategoryDto } from '../../core/models/category.models';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { InputComponent } from '../../shared/components/input/input.component';

/**
 * Category Create / Edit Modal Component
 * Dialog for adding or updating product taxonomy classifications with live 409 conflict checks.
 * Reference: Implementation-Plans/Frontend/14-CATEGORIES/SCREENS/CATEGORY-CREATE-EDIT-MODAL.md
 */
@Component({
  selector: 'app-category-create-edit-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ModalComponent, ButtonComponent, InputComponent],
  template: `
    <app-modal
      [isOpen]="isOpen()"
      [title]="isEditMode() ? 'تعديل بيانات التصنيف' : 'إضافة تصنيف منتجات جديد'"
      size="md"
      [hasFooter]="true"
      (closed)="onCancel()"
    >
      <form [formGroup]="form" class="space-y-4" dir="rtl">
        <!-- Category Name Input -->
        <app-input
          label="اسم التصنيف"
          [placeholder]="industryContext?.categoryExamplePlaceholder() || 'مثال: التصنيف الرئيسي للمنتجات...'"
          [required]="true"
          formControlName="name"
          [hasError]="isFieldInvalid('name') || !!nameConflictError()"
          [errorMessage]="getNameErrorMessage()"
        />

        <!-- Category Description Textarea -->
        <div>
          <label class="block text-xs font-medium text-[#B9AFC2] mb-1.5">
            الوصف والملاحظات (اختياري)
          </label>
          <textarea
            formControlName="description"
            rows="3"
            maxlength="500"
            placeholder="أدخل وصفاً تفصيلياً لطبيعة منتجات هذا التصنيف لتسهيل الفرز..."
            class="w-full rounded-lg bg-[#1C1426] border border-[#453157] text-[#F4EFF8] placeholder-[#8E829B] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#F2BE45] focus:border-transparent transition-colors duration-150 resize-none"
          ></textarea>
          @if (isFieldInvalid('description')) {
            <p class="mt-1 text-xs text-[#EF4444]">
              لا يمكن أن يتجاوز الوصف 500 حرف.
            </p>
          }
        </div>

        @if (generalError()) {
          <div class="p-3 rounded-lg bg-[#7F1D1D]/30 border border-[#EF4444] text-[#FCA5A5] text-xs">
            {{ generalError() }}
          </div>
        }
      </form>

      <!-- Modal Footer -->
      <div modal-footer class="flex items-center justify-end gap-3 w-full">
        <app-button
          variant="secondary"
          size="md"
          [disabled]="isSubmitting()"
          (btnClick)="onCancel()"
        >
          إلغاء
        </app-button>

        <app-button
          variant="success"
          size="md"
          [loading]="isSubmitting()"
          [disabled]="form.invalid || isSubmitting()"
          (btnClick)="onSubmit()"
        >
          {{ isEditMode() ? 'تحديث التصنيف' : 'حفظ التصنيف' }}
        </app-button>
      </div>
    </app-modal>
  `
})
export class CategoryCreateEditModalComponent {
  private readonly fb = inject(FormBuilder);
  private readonly categoriesService = inject(CategoriesService);
  private readonly toast = inject(ToastService);
  readonly industryContext = inject(IndustryContextService, { optional: true });

  readonly isOpen = input<boolean>(false);
  readonly categoryToEdit = input<CategoryDto | null>(null);

  readonly closed = output<void>();
  readonly saved = output<CategoryDto>();

  readonly form: FormGroup = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    description: ['', [Validators.maxLength(500)]]
  });

  readonly isSubmitting = signal<boolean>(false);
  readonly nameConflictError = signal<string | null>(null);
  readonly generalError = signal<string | null>(null);

  constructor() {
    effect(() => {
      const cat = this.categoryToEdit();
      if (cat) {
        this.form.patchValue({
          name: cat.name,
          description: cat.description || ''
        });
      } else {
        this.form.reset({
          name: '',
          description: ''
        });
      }
      this.nameConflictError.set(null);
      this.generalError.set(null);
    });
  }

  isEditMode(): boolean {
    return !!this.categoryToEdit();
  }

  isFieldInvalid(fieldName: string): boolean {
    const control = this.form.get(fieldName);
    return !!(control && control.invalid && (control.dirty || control.touched));
  }

  getNameErrorMessage(): string {
    if (this.nameConflictError()) {
      return this.nameConflictError()!;
    }
    if (!this.isFieldInvalid('name')) {
      return '';
    }
    const control = this.form.get('name');
    if (control?.hasError('required')) {
      return 'اسم التصنيف مطلوب.';
    }
    if (control?.hasError('minlength')) {
      return 'يجب ألا يقل اسم التصنيف عن حرفين.';
    }
    if (control?.hasError('maxlength')) {
      return 'لا يمكن أن يتجاوز اسم التصنيف 100 حرف.';
    }
    return '';
  }

  onCancel(): void {
    this.nameConflictError.set(null);
    this.generalError.set(null);
    this.form.reset();
    this.closed.emit();
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    this.nameConflictError.set(null);
    this.generalError.set(null);

    const formValues = this.form.value;
    const request = {
      name: formValues.name.trim(),
      description: formValues.description ? formValues.description.trim() : null
    };

    const toEdit = this.categoryToEdit();
    const action$ = toEdit
      ? this.categoriesService.updateCategory(toEdit.id, request)
      : this.categoriesService.createCategory(request);

    action$.subscribe({
      next: (result) => {
        this.isSubmitting.set(false);
        this.toast.showSuccess(
          toEdit ? 'تم تحديث بيانات التصنيف بنجاح' : 'تم إضافة التصنيف الجديد بنجاح'
        );
        this.saved.emit(result);
        this.onCancel();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        if (err.status === 409) {
          this.nameConflictError.set('اسم التصنيف مستخدم بالفعل — يرجى اختيار اسم فريد.');
        } else if (err.status === 400) {
          const detail = err.parsedError?.detail || 'يرجى مراجعة صحة البيانات المدخلة.';
          this.generalError.set(detail);
        } else {
          this.generalError.set('حدث خطأ أثناء حفظ التصنيف، يرجى المحاولة مرة أخرى.');
        }
      }
    });
  }
}
