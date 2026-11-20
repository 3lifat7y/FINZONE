import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { UserCreateComponent } from './user-create.component';
import { UsersService } from '../../core/services/users.service';
import { ToastService } from '../../core/services/toast.service';
import { SectionMetadataDto, UserSummaryDto } from '../../core/models/users.models';

describe('UserCreateComponent', () => {
  let component: UserCreateComponent;
  let fixture: ComponentFixture<UserCreateComponent>;
  let usersServiceSpy: jasmine.SpyObj<UsersService>;
  let toastSpy: jasmine.SpyObj<ToastService>;
  let router: Router;

  const mockSections: SectionMetadataDto[] = [
    { key: 'Dashboard', title: 'لوحة التحكم', description: 'المؤشرات' },
    { key: 'Sales', title: 'المبيعات', description: 'نقاط البيع' },
    { key: 'Products', title: 'دليل المنتجات', description: 'الكتالوج' },
    { key: 'Inventory', title: 'مراقبة المخزون', description: 'المخزون' }
  ];

  beforeEach(async () => {
    usersServiceSpy = jasmine.createSpyObj('UsersService', ['getSections', 'createUser']);
    usersServiceSpy.getSections.and.returnValue(of(mockSections));

    toastSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError', 'success', 'error']);

    await TestBed.configureTestingModule({
      imports: [UserCreateComponent],
      providers: [
        provideRouter([]),
        { provide: UsersService, useValue: usersServiceSpy },
        { provide: ToastService, useValue: toastSpy }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    fixture = TestBed.createComponent(UserCreateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the component and load available sections', () => {
    expect(component).toBeTruthy();
    expect(usersServiceSpy.getSections).toHaveBeenCalled();
    expect(component.sections().length).toBe(4);
  });

  it('should default role to User and have Sales as the initial default selected section', () => {
    expect(component.form.get('role')?.value).toBe('User');
    expect(component.selectedSections()).toContain('Sales');
    expect(component.isSectionSelected('Sales')).toBeTrue();
  });

  it('should allow toggling multiple sections on and off', () => {
    // Add Products
    component.toggleSection('Products');
    expect(component.selectedSections()).toContain('Products');
    expect(component.selectedSections().length).toBe(2);

    // Toggle Sales off
    component.toggleSection('Sales');
    expect(component.selectedSections()).not.toContain('Sales');
    expect(component.selectedSections()).toContain('Products');
  });

  it('should support selectAllSections and deselectAllSections', () => {
    component.selectAllSections();
    expect(component.selectedSections().length).toBe(4);
    expect(component.selectedSections()).toEqual(['Dashboard', 'Sales', 'Products', 'Inventory']);

    component.deselectAllSections();
    expect(component.selectedSections().length).toBe(0);
  });

  it('should validate Egyptian phone numbers correctly', () => {
    const phoneCtrl = component.form.get('phoneNumber');

    phoneCtrl?.setValue('12345');
    expect(phoneCtrl?.invalid).toBeTrue();

    phoneCtrl?.setValue('01012345678');
    expect(phoneCtrl?.valid).toBeTrue();

    phoneCtrl?.setValue('+201198765432');
    expect(phoneCtrl?.valid).toBeTrue();
  });

  it('should submit valid form and navigate to /settings/users on success', () => {
    const createdUser: UserSummaryDto = {
      id: 10,
      fullName: 'علي حسن',
      phoneNumber: '01012345678',
      role: 'User',
      isActive: true,
      assignedSections: ['Sales', 'Products'],
      createdAtUtc: new Date().toISOString()
    };
    usersServiceSpy.createUser.and.returnValue(of(createdUser));

    component.form.patchValue({
      fullName: 'علي حسن',
      phoneNumber: '01012345678',
      password: 'StrongPassword123',
      role: 'User'
    });
    component.selectedSections.set(['Sales', 'Products']);

    component.onSubmit();

    expect(usersServiceSpy.createUser).toHaveBeenCalledWith({
      fullName: 'علي حسن',
      phoneNumber: '01012345678',
      password: 'StrongPassword123',
      role: 'User',
      assignedSections: ['Sales', 'Products']
    });
    expect(toastSpy.showSuccess).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/settings/users']);
  });

  it('should display error when createUser fails', () => {
    usersServiceSpy.createUser.and.returnValue(throwError(() => ({
      error: { detail: 'رقم الهاتف مستخدم بالفعل' }
    })));

    component.form.patchValue({
      fullName: 'علي حسن',
      phoneNumber: '01012345678',
      password: 'StrongPassword123',
      role: 'User'
    });

    component.onSubmit();

    expect(component.errorMessage()).toBe('رقم الهاتف مستخدم بالفعل');
    expect(component.isSubmitting()).toBeFalse();
  });
});
