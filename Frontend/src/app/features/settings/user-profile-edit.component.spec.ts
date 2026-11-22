import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { provideRouter, Router } from '@angular/router';
import { signal } from '@angular/core';
import { UserProfileEditComponent } from './user-profile-edit.component';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { UserProfileDto } from '../../core/models/auth.models';

describe('UserProfileEditComponent', () => {
  let component: UserProfileEditComponent;
  let fixture: ComponentFixture<UserProfileEditComponent>;

  let mockAuthService: {
    userId: ReturnType<typeof signal<number | null>>;
    userRole: ReturnType<typeof signal<string | null>>;
    fullName: ReturnType<typeof signal<string | null>>;
    phoneNumber: ReturnType<typeof signal<string | null>>;
    isAdmin: ReturnType<typeof signal<boolean>>;
    getCurrentUser: jasmine.Spy;
    updateProfile: jasmine.Spy;
    changePersonalPin: jasmine.Spy;
  };

  let mockToastService: {
    showSuccess: jasmine.Spy;
    showError: jasmine.Spy;
  };

  let router: Router;

  const sampleProfile: UserProfileDto = {
    id: 42,
    fullName: 'كاشير أحمد',
    phoneNumber: '01001234567',
    role: 'User',
    isActive: true,
    assignedSections: ['Sales', 'Settings'],
    createdAtUtc: '2026-11-10T10:00:00Z',
    username: 'cashier_ahmed'
  };

  beforeEach(async () => {
    mockAuthService = {
      userId: signal<number | null>(42),
      userRole: signal<string | null>('User'),
      fullName: signal<string | null>('كاشير أحمد'),
      phoneNumber: signal<string | null>('01001234567'),
      isAdmin: signal<boolean>(false),
      getCurrentUser: jasmine.createSpy('getCurrentUser').and.returnValue(of(sampleProfile)),
      updateProfile: jasmine.createSpy('updateProfile').and.returnValue(of({
        ...sampleProfile,
        fullName: 'أحمد محمود المحدث',
        phoneNumber: '01009876543'
      })),
      changePersonalPin: jasmine.createSpy('changePersonalPin').and.returnValue(of(void 0))
    };

    mockToastService = {
      showSuccess: jasmine.createSpy('showSuccess'),
      showError: jasmine.createSpy('showError')
    };

    await TestBed.configureTestingModule({
      imports: [UserProfileEditComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: mockAuthService },
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    fixture = TestBed.createComponent(UserProfileEditComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should initialize and populate form with current user profile data', () => {
    expect(component).toBeTruthy();
    expect(mockAuthService.getCurrentUser).toHaveBeenCalled();
    expect(component.form.get('fullName')?.value).toBe('كاشير أحمد');
    expect(component.form.get('phoneNumber')?.value).toBe('01001234567');
    expect(component.isLoading()).toBeFalse();
  });

  it('should invalidate empty or short full name', () => {
    component.form.get('fullName')?.setValue('');
    expect(component.form.get('fullName')?.valid).toBeFalse();

    component.form.get('fullName')?.setValue('أ');
    expect(component.form.get('fullName')?.valid).toBeFalse();

    component.form.get('fullName')?.setValue('أحمد علي');
    expect(component.form.get('fullName')?.valid).toBeTrue();
  });

  it('should validate Egyptian phone format', () => {
    component.form.get('phoneNumber')?.setValue('12345');
    expect(component.form.get('phoneNumber')?.valid).toBeFalse();

    component.form.get('phoneNumber')?.setValue('01001234567');
    expect(component.form.get('phoneNumber')?.valid).toBeTrue();

    component.form.get('phoneNumber')?.setValue('+201123456789');
    expect(component.form.get('phoneNumber')?.valid).toBeTrue();
  });

  it('should validate optional password minimum length (8 characters)', () => {
    component.form.get('password')?.setValue('12345');
    expect(component.form.get('password')?.valid).toBeFalse();

    component.form.get('password')?.setValue('Pass@1234');
    expect(component.form.get('password')?.valid).toBeTrue();

    component.form.get('password')?.setValue('');
    expect(component.form.get('password')?.valid).toBeTrue();
  });

  it('should successfully submit profile updates and navigate to /settings', () => {
    component.form.patchValue({
      fullName: 'أحمد محمود المحدث',
      phoneNumber: '01009876543',
      password: 'NewStrongPassword@2026'
    });

    component.onSubmit();

    expect(mockAuthService.updateProfile).toHaveBeenCalledWith({
      fullName: 'أحمد محمود المحدث',
      phoneNumber: '01009876543',
      newPassword: 'NewStrongPassword@2026'
    });
    expect(mockToastService.showSuccess).toHaveBeenCalledWith('تم حفظ بيانات الملف الشخصي بنجاح');
    expect(router.navigate).toHaveBeenCalledWith(['/settings']);
    expect(component.isSubmitting()).toBeFalse();
  });

  it('should handle update error gracefully and display error message', () => {
    mockAuthService.updateProfile.and.returnValue(throwError(() => ({
      error: { detail: 'رقم الهاتف المحمول مسجل بالفعل لمستخدم آخر.' }
    })));

    component.form.patchValue({
      fullName: 'أحمد محمود',
      phoneNumber: '01001234567'
    });

    component.onSubmit();

    expect(component.errorMessage()).toBe('رقم الهاتف المحمول مسجل بالفعل لمستخدم آخر.');
    expect(mockToastService.showError).toHaveBeenCalledWith('رقم الهاتف المحمول مسجل بالفعل لمستخدم آخر.');
    expect(component.isSubmitting()).toBeFalse();
  });

  it('should navigate back to /settings on cancel', () => {
    component.onCancel();
    expect(router.navigate).toHaveBeenCalledWith(['/settings']);
  });

  describe('Personal PIN Management', () => {
    it('should validate PIN form required fields and 4-digit numeric pattern', () => {
      expect(component.pinForm).toBeDefined();
      expect(component.pinForm.valid).toBeFalse();

      component.pinForm.patchValue({
        currentPin: '12',
        newPin: 'abc',
        confirmNewPin: '123'
      });
      expect(component.pinForm.valid).toBeFalse();

      component.pinForm.patchValue({
        currentPin: '1357',
        newPin: '2468',
        confirmNewPin: '2468'
      });
      expect(component.pinForm.valid).toBeTrue();
    });

    it('should invalidate mismatched new PIN and confirmation', () => {
      component.pinForm.patchValue({
        currentPin: '1357',
        newPin: '2468',
        confirmNewPin: '2469'
      });
      expect(component.pinForm.errors?.['pinMismatch']).toBeTrue();
      expect(component.pinForm.valid).toBeFalse();
    });

    it('should accept repeating PIN digits like 1111 or 0000', () => {
      component.pinForm.patchValue({
        currentPin: '1357',
        newPin: '1111',
        confirmNewPin: '1111'
      });
      expect(component.pinForm.valid).toBeTrue();
    });

    it('should accept sequential PIN digits like 1234', () => {
      component.pinForm.patchValue({
        currentPin: '1357',
        newPin: '1234',
        confirmNewPin: '1234'
      });
      expect(component.pinForm.valid).toBeTrue();
    });

    it('should successfully submit changePersonalPin and reset pin form', () => {
      component.pinForm.patchValue({
        currentPin: '1357',
        newPin: '9517',
        confirmNewPin: '9517'
      });

      component.onPinSubmit();

      expect(mockAuthService.changePersonalPin).toHaveBeenCalledWith({
        currentPin: '1357',
        newPin: '9517',
        confirmNewPin: '9517'
      });
      expect(component.pinSuccessMessage()).toBe('تم تغيير رمز PIN الشخصي بنجاح.');
      expect(mockToastService.showSuccess).toHaveBeenCalledWith('تم تغيير رمز PIN بنجاح');
      expect(component.isPinSubmitting()).toBeFalse();
      expect(component.pinForm.get('currentPin')?.value).toBeNull();
    });

    it('should handle changePersonalPin error gracefully and display error message', () => {
      mockAuthService.changePersonalPin.and.returnValue(throwError(() => ({
        error: { detail: 'رمز PIN الحالي غير صحيح. تبقى لك محاولتان قبل قفل الحساب.' }
      })));

      component.pinForm.patchValue({
        currentPin: '1357',
        newPin: '9517',
        confirmNewPin: '9517'
      });

      component.onPinSubmit();

      expect(component.pinErrorMessage()).toBe('رمز PIN الحالي غير صحيح. تبقى لك محاولتان قبل قفل الحساب.');
      expect(mockToastService.showError).toHaveBeenCalledWith('رمز PIN الحالي غير صحيح. تبقى لك محاولتان قبل قفل الحساب.');
      expect(component.isPinSubmitting()).toBeFalse();
    });
  });
});
