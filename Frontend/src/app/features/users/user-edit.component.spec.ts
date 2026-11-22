import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute } from '@angular/router';
import { of, throwError } from 'rxjs';
import { UserEditComponent } from './user-edit.component';
import { UsersService } from '../../core/services/users.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { UserSummaryDto, SectionMetadataDto } from '../../core/models/users.models';

describe('UserEditComponent', () => {
  let component: UserEditComponent;
  let fixture: ComponentFixture<UserEditComponent>;
  let usersServiceSpy: jasmine.SpyObj<UsersService>;
  let toastSpy: jasmine.SpyObj<ToastService>;
  let router: Router;

  const mockUser: UserSummaryDto = {
    id: 5,
    fullName: 'يوسف جمال',
    phoneNumber: '01099887766',
    role: 'User',
    isActive: true,
    assignedSections: ['Sales', 'Products'],
    createdAtUtc: '2026-11-01T10:00:00Z'
  };

  const mockSections: SectionMetadataDto[] = [
    { key: 'Sales', title: 'المبيعات', description: 'إدارة عمليات البيع' },
    { key: 'Products', title: 'المنتجات', description: 'كتالوج الأصناف' },
    { key: 'Inventory', title: 'المخزون', description: 'أرصدة المخزن' }
  ];

  beforeEach(async () => {
    usersServiceSpy = jasmine.createSpyObj('UsersService', ['getUserById', 'getSections', 'updateUser']);
    usersServiceSpy.getUserById.and.returnValue(of(mockUser));
    usersServiceSpy.getSections.and.returnValue(of(mockSections));

    toastSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError', 'success', 'error']);

    const authServiceSpy = jasmine.createSpyObj('AuthService', ['updateCurrentUserProfile'], {
      userId: () => 1,
      fullName: () => 'المدير العام'
    });

    await TestBed.configureTestingModule({
      imports: [UserEditComponent],
      providers: [
        provideRouter([]),
        { provide: UsersService, useValue: usersServiceSpy },
        { provide: ToastService, useValue: toastSpy },
        { provide: AuthService, useValue: authServiceSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (key: string) => (key === 'id' ? '5' : null)
              }
            }
          }
        }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    fixture = TestBed.createComponent(UserEditComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the component and load existing user data and sections', () => {
    expect(component).toBeTruthy();
    expect(usersServiceSpy.getUserById).toHaveBeenCalledWith(5);
    expect(usersServiceSpy.getSections).toHaveBeenCalled();
    expect(component.userId).toBe(5);
    expect(component.user()?.fullName).toBe('يوسف جمال');
    expect(component.form.get('fullName')?.value).toBe('يوسف جمال');
    expect(component.form.get('phoneNumber')?.value).toBe('01099887766');
    expect(component.form.get('isActive')?.value).toBeTrue();
    expect(component.selectedSections()).toEqual(['Sales', 'Products']);
  });

  it('should validate full name and phone number on edit', () => {
    const nameCtrl = component.form.get('fullName');
    const phoneCtrl = component.form.get('phoneNumber');

    nameCtrl?.setValue('');
    expect(nameCtrl?.invalid).toBeTrue();

    phoneCtrl?.setValue('not-valid-phone');
    expect(phoneCtrl?.invalid).toBeTrue();

    nameCtrl?.setValue('يوسف جمال محمود');
    phoneCtrl?.setValue('01122334455');
    expect(component.form.valid).toBeTrue();
  });

  it('should validate optional password minimum length when provided', () => {
    const passCtrl = component.form.get('password');
    passCtrl?.setValue('short');
    expect(passCtrl?.invalid).toBeTrue();

    passCtrl?.setValue('ValidPass@123');
    expect(passCtrl?.valid).toBeTrue();

    passCtrl?.setValue('');
    expect(passCtrl?.valid).toBeTrue();
  });

  it('should toggle sections and handle select all / deselect all', () => {
    expect(component.isSectionSelected('Sales')).toBeTrue();
    expect(component.isSectionSelected('Inventory')).toBeFalse();

    component.toggleSection('Inventory');
    expect(component.isSectionSelected('Inventory')).toBeTrue();

    component.toggleSection('Sales');
    expect(component.isSectionSelected('Sales')).toBeFalse();

    component.selectAllSections();
    expect(component.selectedSections().length).toBe(3);

    component.deselectAllSections();
    expect(component.selectedSections().length).toBe(0);
  });

  it('should submit updated data with optional password and sections and navigate on success', () => {
    usersServiceSpy.updateUser.and.returnValue(of({
      ...mockUser,
      fullName: 'يوسف جمال محمود',
      phoneNumber: '01122334455'
    }));

    component.form.patchValue({
      fullName: 'يوسف جمال محمود',
      phoneNumber: '01122334455',
      password: 'NewPassword@456',
      isActive: true
    });
    component.selectedSections.set(['Sales', 'Inventory']);

    component.onSubmit();

    expect(usersServiceSpy.updateUser).toHaveBeenCalledWith(5, {
      fullName: 'يوسف جمال محمود',
      phoneNumber: '01122334455',
      newPassword: 'NewPassword@456',
      assignedSections: ['Sales', 'Inventory'],
      isActive: true,
      salesVisibilityScope: 'OwnSalesOnly'
    });
    expect(toastSpy.showSuccess).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/settings/users']);
  });

  it('should omit newPassword from payload when password field is empty', () => {
    usersServiceSpy.updateUser.and.returnValue(of(mockUser));

    component.form.patchValue({
      fullName: 'يوسف جمال محمود',
      phoneNumber: '01122334455',
      password: '',
      isActive: false
    });

    component.onSubmit();

    expect(usersServiceSpy.updateUser).toHaveBeenCalledWith(5, {
      fullName: 'يوسف جمال محمود',
      phoneNumber: '01122334455',
      assignedSections: ['Sales', 'Products'],
      isActive: false,
      salesVisibilityScope: 'OwnSalesOnly'
    });
  });

  describe('Sales Visibility Scope', () => {
    it('should default to OwnSalesOnly when user has no explicit scope or OwnSalesOnly', () => {
      expect(component.form.get('salesVisibilityScope')?.value).toBe('OwnSalesOnly');
      const ownRadio = fixture.nativeElement.querySelector('#scope-edit-own-sales') as HTMLInputElement;
      expect(ownRadio).toBeTruthy();
      expect(ownRadio.checked).toBeTrue();
    });

    it('should submit updated salesVisibilityScope when modified', () => {
      usersServiceSpy.updateUser.and.returnValue(of({
        ...mockUser,
        salesVisibilityScope: 'AllSales'
      }));

      component.form.patchValue({
        fullName: 'يوسف جمال محمود',
        phoneNumber: '01122334455',
        salesVisibilityScope: 'AllSales'
      });

      component.onSubmit();

      expect(usersServiceSpy.updateUser).toHaveBeenCalledWith(5, jasmine.objectContaining({
        salesVisibilityScope: 'AllSales'
      }));
    });
  });

  it('should display error when updateUser fails', () => {
    usersServiceSpy.updateUser.and.returnValue(throwError(() => ({
      error: { detail: 'رقم الهاتف مستخدم بالفعل لمستخدم آخر' }
    })));

    component.form.patchValue({
      fullName: 'يوسف جمال محمود',
      phoneNumber: '01122334455'
    });

    component.onSubmit();

    expect(component.errorMessage()).toBe('رقم الهاتف مستخدم بالفعل لمستخدم آخر');
    expect(component.isSubmitting()).toBeFalse();
  });

  describe('Password Visibility Toggle', () => {
    it('should have optional password masked by default', () => {
      expect(component.showPassword()).toBeFalse();
      const input = fixture.nativeElement.querySelector('#userEditPasswordInput') as HTMLInputElement;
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
      const input = fixture.nativeElement.querySelector('#userEditPasswordInput') as HTMLInputElement;
      expect(input.type).toBe('text');
      expect(toggleBtn.getAttribute('aria-label')).toBe('إخفاء كلمة المرور');
    });

    it('should preserve entered password value during toggling', () => {
      component.form.get('password')?.setValue('NewSecretPass@1');
      fixture.detectChanges();

      const toggleBtn = fixture.nativeElement.querySelector('[data-testid="toggle-password-visibility"]') as HTMLButtonElement;
      toggleBtn.click();
      fixture.detectChanges();

      const input = fixture.nativeElement.querySelector('#userEditPasswordInput') as HTMLInputElement;
      expect(input.value).toBe('NewSecretPass@1');

      toggleBtn.click();
      fixture.detectChanges();

      expect(input.value).toBe('NewSecretPass@1');
    });
  });
});
