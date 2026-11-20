import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { CategoryCreateEditModalComponent } from './category-create-edit-modal.component';
import { CategoriesService } from '../../core/services/categories.service';
import { ToastService } from '../../core/services/toast.service';
import { CategoryDto } from '../../core/models/category.models';

describe('CategoryCreateEditModalComponent', () => {
  let component: CategoryCreateEditModalComponent;
  let fixture: ComponentFixture<CategoryCreateEditModalComponent>;
  let categoriesServiceSpy: jasmine.SpyObj<CategoriesService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;

  beforeEach(async () => {
    categoriesServiceSpy = jasmine.createSpyObj('CategoriesService', ['createCategory', 'updateCategory']);
    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);

    await TestBed.configureTestingModule({
      imports: [CategoryCreateEditModalComponent],
      providers: [
        { provide: CategoriesService, useValue: categoriesServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CategoryCreateEditModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the modal component in create mode by default', () => {
    expect(component).toBeTruthy();
    expect(component.isEditMode()).toBeFalse();
    expect(component.form.valid).toBeFalse();
  });

  it('should validate category name required and length constraints', () => {
    const nameControl = component.form.get('name');

    nameControl?.setValue('');
    expect(nameControl?.hasError('required')).toBeTrue();

    nameControl?.setValue('A');
    expect(nameControl?.hasError('minlength')).toBeTrue();

    nameControl?.setValue('عطور شرقية');
    expect(nameControl?.valid).toBeTrue();
  });

  it('should submit new category and emit saved on success', () => {
    const mockCreated: CategoryDto = {
      id: 10,
      name: 'عطور شرقية جديدة',
      description: 'وصف تجريبي',
      createdAtUtc: '2026-11-05T12:00:00Z',
      lastModifiedAtUtc: null
    };

    categoriesServiceSpy.createCategory.and.returnValue(of(mockCreated));
    spyOn(component.saved, 'emit');
    spyOn(component.closed, 'emit');

    component.form.setValue({
      name: 'عطور شرقية جديدة',
      description: 'وصف تجريبي'
    });

    component.onSubmit();

    expect(categoriesServiceSpy.createCategory).toHaveBeenCalledWith({
      name: 'عطور شرقية جديدة',
      description: 'وصف تجريبي'
    });
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
    expect(component.saved.emit).toHaveBeenCalledWith(mockCreated);
    expect(component.closed.emit).toHaveBeenCalled();
  });

  it('should handle 409 Conflict with name uniqueness error message', () => {
    categoriesServiceSpy.createCategory.and.returnValue(
      throwError(() => ({ status: 409, parsedError: { detail: 'Category exists' } }))
    );

    component.form.setValue({
      name: 'عطور مكررة',
      description: null
    });

    component.onSubmit();

    expect(component.nameConflictError()).toContain('اسم التصنيف مستخدم بالفعل');
    expect(component.getNameErrorMessage()).toContain('اسم التصنيف مستخدم بالفعل');
  });
});
