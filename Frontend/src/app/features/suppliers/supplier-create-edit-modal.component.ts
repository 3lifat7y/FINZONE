import { Component, inject, input, output, effect, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ToastService } from '../../core/services/toast.service';
import { SupplierDto } from '../../core/models/supplier.models';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { InputComponent } from '../../shared/components/input/input.component';

/**
 * Supplier Create / Edit Modal Component
 * Dialog for creating or modifying vendor records with live 409 uniqueness checks.
 * Reference: Implementation-Plans/Frontend/17-API-INTEGRATION/FRONTEND-BACKEND-API-MAPPING.md
 */
@Component({
  selector: 'app-supplier-create-edit-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ModalComponent, ButtonComponent, InputComponent],
  template: `
    <app-modal
      [isOpen]="isOpen()"
      [title]="isEditMode() ? 'تعديل بيانات المورد' : 'إضافة مورد جديد للسلع والعطور'"
      size="md"
      [hasFooter]="true"
      (closed)="onCancel()"
    >
      <form [formGroup]="form" class="space-y-4" dir="rtl">
        <!-- Supplier Name Input -->
        <app-input
          label="اسم المورد أو الشركة"
          placeholder="مثال: شركة النبيل للعطور، مصنع لافندر الزيوت..."
          [required]="true"
          formControlName="name"
          [hasError]="isFieldInvalid('name') || !!nameConflictError()"
          [errorMessage]="getNameErrorMessage()"
        />

        <!-- Contact Person -->
        <app-input
          label="اسم مسؤول الاتصال (اختياري)"
          placeholder="مثال: أ. محمد عبد الله..."
          formControlName="contactPerson"
          [hasError]="isFieldInvalid('contactPerson')"
          errorMessage="لا يمكن أن يتجاوز الاسم 100 حرف."
        />

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <!-- Phone Number -->
          <app-input
            label="رقم الهاتف للتواصل (اختياري)"
            placeholder="مثال: 01012345678"
            type="tel"
            formControlName="phoneNumber"
            [hasError]="isFieldInvalid('phoneNumber')"
            errorMessage="لا يمكن أن يتجاوز الرقم 20 حرفاً."
          />

          <!-- Address -->
          <app-input
            label="العنوان أو المقر الرئيسي (اختياري)"
            placeholder="مثال: القاهرة - الموسكي"
            formControlName="address"
            [hasError]="isFieldInvalid('address')"
            errorMessage="لا يمكن أن يتجاوز العنوان 250 حرفاً."
          />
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
          {{ isEditMode() ? 'تحديث المورد' : 'حفظ المورد' }}
        </app-button>
      </div>
    </app-modal>
  `
})
export class SupplierCreateEditModalComponent {
  private readonly fb = inject(FormBuilder);
  private readonly suppliersService = inject(SuppliersService);
  private readonly toast = inject(ToastService);

  readonly isOpen = input<boolean>(false);
  readonly supplierToEdit = input<SupplierDto | null>(null);

  readonly closed = output<void>();
  readonly saved = output<SupplierDto>();

  readonly form: FormGroup = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    contactPerson: ['', [Validators.maxLength(100)]],
    phoneNumber: ['', [Validators.maxLength(20)]],
    address: ['', [Validators.maxLength(250)]]
  });

  readonly isSubmitting = signal<boolean>(false);
  readonly nameConflictError = signal<string | null>(null);
  readonly generalError = signal<string | null>(null);

  constructor() {
    effect(() => {
      const sup = this.supplierToEdit();
      if (sup) {
        this.form.patchValue({
          name: sup.name,
          contactPerson: sup.contactPerson || '',
          phoneNumber: sup.phoneNumber || '',
          address: sup.address || ''
        });
      } else {
        this.form.reset({
          name: '',
          contactPerson: '',
          phoneNumber: '',
          address: ''
        });
      }
      this.nameConflictError.set(null);
      this.generalError.set(null);
    });
  }

  isEditMode(): boolean {
    return !!this.supplierToEdit();
  }

  isFieldInvalid(fieldName: string): boolean {
    const control = this.form.get(fieldName);
    return !!(control && control.invalid && (control.dirty || control.touched));
  }

  getNameErrorMessage(): string {
    if (this.nameConflictError()) {
      return this.nameConflictError()!;
    }
    const control = this.form.get('name');
    if (control?.hasError('required')) {
      return 'اسم المورد مطلوب.';
    }
    if (control?.hasError('minlength')) {
      return 'يجب ألا يقل اسم المورد عن حرفين.';
    }
    if (control?.hasError('maxlength')) {
      return 'لا يمكن أن يتجاوز اسم المورد 150 حرفاً.';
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

    const values = this.form.value;
    const request = {
      name: values.name.trim(),
      contactPerson: values.contactPerson ? values.contactPerson.trim() : null,
      phoneNumber: values.phoneNumber ? values.phoneNumber.trim() : null,
      address: values.address ? values.address.trim() : null
    };

    const toEdit = this.supplierToEdit();
    const action$ = toEdit
      ? this.suppliersService.updateSupplier(toEdit.id, request)
      : this.suppliersService.createSupplier(request);

    action$.subscribe({
      next: (result) => {
        this.isSubmitting.set(false);
        this.toast.showSuccess(
          toEdit ? 'تم تحديث بيانات المورد بنجاح' : 'تم إضافة المورد الجديد بنجاح'
        );
        this.saved.emit(result);
        this.onCancel();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        if (err.status === 409) {
          this.nameConflictError.set('اسم المورد مسجل بالفعل — يرجى اختيار اسم فريد.');
        } else if (err.status === 400) {
          const detail = err.parsedError?.detail || 'يرجى التحقق من صحة بيانات المورد.';
          this.generalError.set(detail);
        } else {
          this.generalError.set('حدث خطأ أثناء حفظ بيانات المورد، يرجى المحاولة لاحقاً.');
        }
      }
    });
  }
}
