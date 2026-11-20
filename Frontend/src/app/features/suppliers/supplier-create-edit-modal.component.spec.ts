import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { SupplierCreateEditModalComponent } from './supplier-create-edit-modal.component';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ToastService } from '../../core/services/toast.service';
import { SupplierDto } from '../../core/models/supplier.models';

describe('SupplierCreateEditModalComponent', () => {
  let component: SupplierCreateEditModalComponent;
  let fixture: ComponentFixture<SupplierCreateEditModalComponent>;
  let suppliersServiceSpy: jasmine.SpyObj<SuppliersService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;

  beforeEach(async () => {
    suppliersServiceSpy = jasmine.createSpyObj('SuppliersService', ['createSupplier', 'updateSupplier']);
    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);

    await TestBed.configureTestingModule({
      imports: [SupplierCreateEditModalComponent],
      providers: [
        { provide: SuppliersService, useValue: suppliersServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SupplierCreateEditModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the supplier modal component', () => {
    expect(component).toBeTruthy();
    expect(component.isEditMode()).toBeFalse();
    expect(component.form.valid).toBeFalse();
  });

  it('should validate supplier name is required', () => {
    const nameCtrl = component.form.get('name');
    nameCtrl?.setValue('');
    expect(nameCtrl?.hasError('required')).toBeTrue();

    nameCtrl?.setValue('شركة النبيل');
    expect(nameCtrl?.valid).toBeTrue();
  });

  it('should submit new supplier and emit saved on success', () => {
    const mockCreated: SupplierDto = {
      id: 20,
      name: 'شركة لافندر',
      contactPerson: 'سامي',
      phoneNumber: '01099887766',
      address: 'الموسكي',
      createdAtUtc: '2026-11-05T12:00:00Z',
      lastModifiedAtUtc: null
    };

    suppliersServiceSpy.createSupplier.and.returnValue(of(mockCreated));
    spyOn(component.saved, 'emit');
    spyOn(component.closed, 'emit');

    component.form.setValue({
      name: 'شركة لافندر',
      contactPerson: 'سامي',
      phoneNumber: '01099887766',
      address: 'الموسكي'
    });

    component.onSubmit();

    expect(suppliersServiceSpy.createSupplier).toHaveBeenCalled();
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
    expect(component.saved.emit).toHaveBeenCalledWith(mockCreated);
    expect(component.closed.emit).toHaveBeenCalled();
  });

  it('should handle 409 Conflict with uniqueness error message', () => {
    suppliersServiceSpy.createSupplier.and.returnValue(
      throwError(() => ({ status: 409, parsedError: { detail: 'Supplier already exists' } }))
    );

    component.form.setValue({
      name: 'مورد مكرر',
      contactPerson: null,
      phoneNumber: null,
      address: null
    });

    component.onSubmit();

    expect(component.nameConflictError()).toContain('اسم المورد مسجل بالفعل');
    expect(component.getNameErrorMessage()).toContain('اسم المورد مسجل بالفعل');
  });
});
