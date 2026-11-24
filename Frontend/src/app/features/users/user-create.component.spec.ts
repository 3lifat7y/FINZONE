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
      assignedSections: ['Sales', 'Products'],
      salesVisibilityScope: 'OwnSalesOnly'
    });
    expect(toastSpy.showSuccess).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/settings/users']);
  });

  describe('Sales Visibility Scope', () => {
    it('should default salesVisibilityScope to OwnSalesOnly (least privilege)', () => {
      expect(component.form.get('salesVisibilityScope')?.value).toBe('OwnSalesOnly');
      const ownSalesRadio = fixture.nativeElement.querySelector('#scope-create-own-sales') as HTMLInputElement;
      expect(ownSalesRadio).toBeTruthy();
      expect(ownSalesRadio.checked).toBeTrue();
    });

    it('should allow changing salesVisibilityScope to AllSales and submit it', () => {
      const createdUser: UserSummaryDto = {
        id: 11,
        fullName: 'سامي عبد الله',
        phoneNumber: '01011223344',
        role: 'User',
        isActive: true,
        assignedSections: ['Sales'],
        createdAtUtc: new Date().toISOString(),
        salesVisibilityScope: 'AllSales'
      };
      usersServiceSpy.createUser.and.returnValue(of(createdUser));

      component.form.patchValue({
        fullName: 'سامي عبد الله',
        phoneNumber: '01011223344',
        password: 'Password123!',
        role: 'User',
        salesVisibilityScope: 'AllSales'
      });

      component.onSubmit();

      expect(usersServiceSpy.createUser).toHaveBeenCalledWith({
        fullName: 'سامي عبد الله',
        phoneNumber: '01011223344',
        password: 'Password123!',
        role: 'User',
        assignedSections: ['Sales'],
        salesVisibilityScope: 'AllSales'
      });
    });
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

  describe('Password Visibility Toggle', () => {
    it('should have password masked by default', () => {
      expect(component.showPassword()).toBeFalse();
      const input = fixture.nativeElement.querySelector('#userCreatePasswordInput') as HTMLInputElement;
      expect(input).toBeTruthy();
      expect(input.type).toBe('password');
    });

    it('should switch input type to text when toggle button is clicked', () => {
      const toggleBtn = fixture.nativeElement.querySelector('[data-testid="toggle-password-visibility"]') as HTMLButtonElement;
      expect(toggleBtn).toBeTruthy();
      expect(toggleBtn.getAttribute('type')).toBe('button');
      expect(toggleBtn.getAttribute('aria-label')).toBe('إظهار كلمة المرور');

      toggleBtn.click();
      fixture.detectChanges();

      expect(component.showPassword()).toBeTrue();
      const input = fixture.nativeElement.querySelector('#userCreatePasswordInput') as HTMLInputElement;
      expect(input.type).toBe('text');
      expect(toggleBtn.getAttribute('aria-label')).toBe('إخفاء كلمة المرور');
    });

    it('should switch back to password when toggle button is clicked again', () => {
      const toggleBtn = fixture.nativeElement.querySelector('[data-testid="toggle-password-visibility"]') as HTMLButtonElement;
      toggleBtn.click();
      fixture.detectChanges();
      expect(component.showPassword()).toBeTrue();

      toggleBtn.click();
      fixture.detectChanges();
      expect(component.showPassword()).toBeFalse();
      const input = fixture.nativeElement.querySelector('#userCreatePasswordInput') as HTMLInputElement;
      expect(input.type).toBe('password');
    });

    it('should preserve entered password value during toggling', () => {
      component.form.get('password')?.setValue('Secret@2026');
      fixture.detectChanges();

      const toggleBtn = fixture.nativeElement.querySelector('[data-testid="toggle-password-visibility"]') as HTMLButtonElement;
      toggleBtn.click();
      fixture.detectChanges();

      const input = fixture.nativeElement.querySelector('#userCreatePasswordInput') as HTMLInputElement;
      expect(input.value).toBe('Secret@2026');
      expect(component.form.get('password')?.value).toBe('Secret@2026');

      toggleBtn.click();
      fixture.detectChanges();

      expect(input.value).toBe('Secret@2026');
      expect(component.form.get('password')?.value).toBe('Secret@2026');
    });

    it('should not submit form when eye button is clicked', () => {
      spyOn(component, 'onSubmit');
      const toggleBtn = fixture.nativeElement.querySelector('[data-testid="toggle-password-visibility"]') as HTMLButtonElement;
      toggleBtn.click();
      expect(component.onSubmit).not.toHaveBeenCalled();
    });
  });

  describe('Form Cleanup & Autofill Prevention', () => {
    it('should have empty personal fields on initial load', () => {
      expect(component.form.get('fullName')?.value).toBe('');
      expect(component.form.get('phoneNumber')?.value).toBe('');
      expect(component.form.get('password')?.value).toBe('');

      const nameInput = fixture.nativeElement.querySelector('#new_user_fullname') as HTMLInputElement;
      const phoneInput = fixture.nativeElement.querySelector('#new_user_phone') as HTMLInputElement;
      const passInput = fixture.nativeElement.querySelector('#userCreatePasswordInput') as HTMLInputElement;

      expect(nameInput.value).toBe('');
      expect(phoneInput.value).toBe('');
      expect(passInput.value).toBe('');
    });

    it('should configure anti-autofill attributes on form and input elements', () => {
      const formEl = fixture.nativeElement.querySelector('form') as HTMLFormElement;
      expect(formEl.getAttribute('autocomplete')).toBe('off');

      const passInput = fixture.nativeElement.querySelector('#userCreatePasswordInput') as HTMLInputElement;
      expect(passInput.getAttribute('autocomplete')).toBe('new-password');

      const phoneInput = fixture.nativeElement.querySelector('#new_user_phone') as HTMLInputElement;
      expect(phoneInput.getAttribute('autocomplete')).toBe('off');
    });

    it('should display selected badge for selected permissions and hide for unselected', () => {
      fixture.detectChanges();
      const compiled = fixture.nativeElement as HTMLElement;

      // Sales is selected by default
      const salesLabel = compiled.querySelector('label[for="section-checkbox-Sales"]');
      expect(salesLabel?.textContent).toContain('مُفعل');

      // Dashboard is not selected by default
      const dashboardLabel = compiled.querySelector('label[for="section-checkbox-Dashboard"]');
      expect(dashboardLabel?.textContent).not.toContain('مُفعل');
    });
  });
});
