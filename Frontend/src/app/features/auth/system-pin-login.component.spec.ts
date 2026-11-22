import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { SystemPinLoginComponent } from './system-pin-login.component';
import { AuthService } from '../../core/services/auth.service';
import { LockService } from '../../core/services/lock.service';
import { SessionRestorationService } from '../../core/services/session-restoration.service';
import { ToastService } from '../../core/services/toast.service';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { InactivityLockService } from '../../core/services/inactivity-lock.service';
import { LoginResponseDto } from '../../core/models/auth.models';

describe('SystemPinLoginComponent', () => {
  let component: SystemPinLoginComponent;
  let fixture: ComponentFixture<SystemPinLoginComponent>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let lockServiceSpy: jasmine.SpyObj<LockService>;
  let restorationSpy: jasmine.SpyObj<SessionRestorationService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;
  let routerSpy: jasmine.SpyObj<Router>;

  const mockAuthResponse: LoginResponseDto = {
    token: 'jwt-pos-token-12345',
    userId: 1,
    fullName: 'مدير النظام',
    phoneNumber: '01004799796',
    role: 'Admin',
    assignedSections: ['Sales', 'Dashboard', 'Products'],
    expiresAtUtc: '2026-11-05T20:00:00Z'
  };

  beforeEach(async () => {
    authServiceSpy = jasmine.createSpyObj('AuthService', ['isAuthenticated', 'loginWithPhone', 'hasSection', 'isAdmin']);
    lockServiceSpy = jasmine.createSpyObj('LockService', ['isLocked', 'lockReason', 'lockedAtCairo', 'unlockTerminal']);
    restorationSpy = jasmine.createSpyObj('SessionRestorationService', ['getSnapshot', 'clearSnapshot']);
    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);
    routerSpy = jasmine.createSpyObj('Router', ['navigateByUrl']);

    authServiceSpy.isAuthenticated.and.returnValue(false);
    authServiceSpy.hasSection.and.returnValue(true);
    authServiceSpy.isAdmin.and.returnValue(true);
    lockServiceSpy.isLocked.and.returnValue(false);
    lockServiceSpy.lockReason.and.returnValue(null);
    lockServiceSpy.lockedAtCairo.and.returnValue(null);
    restorationSpy.getSnapshot.and.returnValue(null);

    await TestBed.configureTestingModule({
      imports: [SystemPinLoginComponent],
      providers: [
        { provide: AuthService, useValue: authServiceSpy },
        { provide: LockService, useValue: lockServiceSpy },
        { provide: SessionRestorationService, useValue: restorationSpy },
        { provide: ToastService, useValue: toastServiceSpy },
        { provide: Router, useValue: routerSpy },
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: InactivityLockService, useValue: { timeoutMinutes: signal(10) } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({})
            }
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SystemPinLoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the login component', () => {
    expect(component).toBeTruthy();
    expect(component.loginForm.valid).toBeFalse();
  });

  it('should validate Egyptian phone format in form', () => {
    const phoneCtrl = component.loginForm.get('phoneNumber');

    phoneCtrl?.setValue('123');
    expect(phoneCtrl?.invalid).toBeTrue();

    phoneCtrl?.setValue('01004799796');
    expect(phoneCtrl?.valid).toBeTrue();

    phoneCtrl?.setValue('+201144556677');
    expect(phoneCtrl?.valid).toBeTrue();
  });

  it('should toggle password visibility', () => {
    expect(component.showPassword()).toBeFalse();
    component.toggleShowPassword();
    expect(component.showPassword()).toBeTrue();
    component.toggleShowPassword();
    expect(component.showPassword()).toBeFalse();
  });

  it('should authenticate successfully with phone and password and navigate to /dashboard', () => {
    authServiceSpy.loginWithPhone.and.returnValue(of(mockAuthResponse));

    component.loginForm.patchValue({
      phoneNumber: '01004799796',
      password: 'Admin@123456'
    });

    component.submitLogin();

    expect(authServiceSpy.loginWithPhone).toHaveBeenCalledWith('01004799796', 'Admin@123456');
    expect(lockServiceSpy.unlockTerminal).toHaveBeenCalled();
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
    expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('/dashboard');
  });

  it('should navigate to /dashboard after login even if previous snapshot was /pos', () => {
    restorationSpy.getSnapshot.and.returnValue({
      previousRoute: '/pos',
      savedAtUtc: new Date().toISOString()
    });

    authServiceSpy.loginWithPhone.and.returnValue(of(mockAuthResponse));

    component.loginForm.patchValue({
      phoneNumber: '01004799796',
      password: 'Admin@123456'
    });

    component.submitLogin();

    expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('/dashboard');
    expect(restorationSpy.clearSnapshot).toHaveBeenCalled();
  });

  it('should preserve intentional non-POS return destination after login', () => {
    restorationSpy.getSnapshot.and.returnValue({
      previousRoute: '/products',
      savedAtUtc: new Date().toISOString()
    });

    authServiceSpy.loginWithPhone.and.returnValue(of(mockAuthResponse));

    component.loginForm.patchValue({
      phoneNumber: '01004799796',
      password: 'Admin@123456'
    });

    component.submitLogin();

    expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('/products');
    expect(restorationSpy.clearSnapshot).toHaveBeenCalled();
  });

  it('should handle invalid credentials with error message', () => {
    authServiceSpy.loginWithPhone.and.returnValue(throwError(() => ({
      status: 401,
      error: { detail: 'رقم الهاتف أو كلمة المرور غير صحيحة.' }
    })));

    component.loginForm.patchValue({
      phoneNumber: '01004799796',
      password: 'WrongPassword'
    });

    component.submitLogin();

    expect(component.errorMessage()).toContain('رقم الهاتف أو كلمة المرور');
    expect(component.isLoading()).toBeFalse();
  });

  it('should render official MONO brand logo component', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const brandLogo = compiled.querySelector('app-brand-logo');
    expect(brandLogo).toBeTruthy();

    const logoImg = compiled.querySelector('app-brand-logo img') as HTMLImageElement;
    expect(logoImg).toBeTruthy();
    expect(logoImg.getAttribute('data-size')).toBe('xl');
  });

  it('should render fixed global theme toggle and toggle theme on click', () => {
    spyOn(component.theme, 'toggleTheme').and.callThrough();

    const toggleBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('[data-testid="global-theme-toggle"]');
    expect(toggleBtn).toBeTruthy();
    toggleBtn?.click();

    expect(component.theme.toggleTheme).toHaveBeenCalled();
  });
});
