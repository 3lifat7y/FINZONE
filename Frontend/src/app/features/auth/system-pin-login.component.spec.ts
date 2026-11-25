import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { SystemPinLoginComponent } from './system-pin-login.component';
import { AuthService } from '../../core/services/auth.service';
import { LockService } from '../../core/services/lock.service';
import { SessionRestorationService } from '../../core/services/session-restoration.service';
import { ToastService } from '../../core/services/toast.service';
import { signal, WritableSignal } from '@angular/core';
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
  let isAuthSignal: WritableSignal<boolean>;
  let authLockedSignal: WritableSignal<boolean>;
  let lockServiceLockedSignal: WritableSignal<boolean>;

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
    sessionStorage.clear();
    localStorage.clear();
    isAuthSignal = signal(false);
    authLockedSignal = signal(false);
    lockServiceLockedSignal = signal(false);

    authServiceSpy = jasmine.createSpyObj('AuthService', [
      'loginWithPhone', 'hasSection', 'isAdmin',
      'unlockTerminal', 'setLocked', 'logout', 'restoreTerminalSession',
      'fullName', 'userRole', 'activeStore'
    ]);
    (authServiceSpy as any).isAuthenticated = isAuthSignal;
    (authServiceSpy as any).isLocked = authLockedSignal;
    (authServiceSpy as any).terminalStatus = signal(null);
    (authServiceSpy as any).pinLength = signal(4);

    lockServiceSpy = jasmine.createSpyObj('LockService', ['lockReason', 'lockedAtCairo', 'unlockTerminal']);
    (lockServiceSpy as any).isLocked = lockServiceLockedSignal;

    restorationSpy = jasmine.createSpyObj('SessionRestorationService', ['getSnapshot', 'clearSnapshot']);
    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);
    routerSpy = jasmine.createSpyObj('Router', ['navigateByUrl']);

    authServiceSpy.hasSection.and.returnValue(true);
    authServiceSpy.isAdmin.and.returnValue(true);
    authServiceSpy.fullName.and.returnValue('أحمد محمد');
    authServiceSpy.userRole.and.returnValue('Cashier');
    authServiceSpy.activeStore.and.returnValue({ storeName: 'متجر الأمل' } as any);
    authServiceSpy.unlockTerminal.and.returnValue(of(void 0));
    authServiceSpy.restoreTerminalSession.and.returnValue(of({ success: true, requiresLogin: false, isLocked: true }));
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

  it('should map generic English 500 server error to clear Arabic message', () => {
    authServiceSpy.loginWithPhone.and.returnValue(throwError(() => ({
      status: 500,
      parsedError: { detail: 'An unexpected error occurred. Please contact system administrator.' },
      error: { detail: 'An unexpected error occurred. Please contact system administrator.' }
    })));

    component.loginForm.patchValue({
      phoneNumber: '01004799796',
      password: 'SomePassword123'
    });

    component.submitLogin();

    expect(component.errorMessage()).toBe('حدث خطأ غير متوقع في الخادم. يرجى المحاولة لاحقاً أو التواصل مع مسؤول النظام.');
    expect(component.isLoading()).toBeFalse();
  });

  it('should map network error status 0 to clear Arabic message', () => {
    authServiceSpy.loginWithPhone.and.returnValue(throwError(() => ({
      status: 0,
      error: null
    })));

    component.loginForm.patchValue({
      phoneNumber: '01004799796',
      password: 'SomePassword123'
    });

    component.submitLogin();

    expect(component.errorMessage()).toBe('تعذر الاتصال بخادم النظام. يرجى التأكد من تشغيل السيرفر أو فحص الشبكة.');
    expect(component.isLoading()).toBeFalse();
  });

  it('should preserve Arabic business exception message from backend', () => {
    authServiceSpy.loginWithPhone.and.returnValue(throwError(() => ({
      status: 401,
      parsedError: { detail: 'تم تعطيل هذا الحساب. يرجى التواصل مع إدارة النظام.' }
    })));

    component.loginForm.patchValue({
      phoneNumber: '01004799796',
      password: 'ValidPassword123'
    });

    component.submitLogin();

    expect(component.errorMessage()).toBe('تم تعطيل هذا الحساب. يرجى التواصل مع إدارة النظام.');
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

  describe('Terminal PIN Unlock Mode (Mode A)', () => {
    it('should be in Mode B (Phone & Password) by default when no session exists', () => {
      expect(component.isTerminalUnlockMode()).toBeFalse();
      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.querySelector('input[type="tel"]')).toBeTruthy();
      expect(compiled.querySelector('[data-testid="terminal-pin-keypad"]')).toBeFalsy();
    });

    it('should activate Mode A when persistent session exists and terminal is locked', () => {
      isAuthSignal.set(true);
      lockServiceLockedSignal.set(true);

      fixture.detectChanges();

      expect(component.isTerminalUnlockMode()).toBeTrue();
      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.querySelector('[data-testid="terminal-pin-keypad"]')).toBeTruthy();
      expect(compiled.querySelector('input[type="tel"]')).toBeFalsy();
    });

    it('should append digits on onPressDigit and automatically trigger unlock on 4th digit', () => {
      isAuthSignal.set(true);
      lockServiceLockedSignal.set(true);
      authServiceSpy.unlockTerminal.and.returnValue(of(void 0));
      fixture.detectChanges();

      component.onPressDigit('1');
      expect(component.enteredPin()).toBe('1');

      component.onPressDigit('2');
      component.onPressDigit('3');
      expect(component.enteredPin()).toBe('123');

      component.onPressDigit('4');
      // 4th digit triggers submitPin
      expect(authServiceSpy.unlockTerminal).toHaveBeenCalledWith('1234');
      expect(lockServiceSpy.unlockTerminal).toHaveBeenCalled();
      expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
      expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('/dashboard');
    });

    it('should handle backspace and clear pin correctly', () => {
      component.onPressDigit('5');
      component.onPressDigit('8');
      expect(component.enteredPin()).toBe('58');

      component.onBackspace();
      expect(component.enteredPin()).toBe('5');

      component.onClearPin();
      expect(component.enteredPin()).toBe('');
    });

    it('should handle invalid PIN error with shake feedback', () => {
      isAuthSignal.set(true);
      lockServiceLockedSignal.set(true);
      authServiceSpy.unlockTerminal.and.returnValue(throwError(() => ({
        status: 400,
        parsedError: { detail: 'رمز PIN غير صحيح. يرجى المحاولة مجدداً.' }
      })));
      fixture.detectChanges();

      component.onPressDigit('9');
      component.onPressDigit('9');
      component.onPressDigit('9');
      component.onPressDigit('9');

      expect(component.errorMessage()).toBe('رمز PIN غير صحيح. يرجى المحاولة مجدداً.');
      expect(component.shakeError()).toBeTrue();
      expect(component.enteredPin()).toBe('');
    });

    it('should fallback to Phone + Password and logout when user clicks switch account button', () => {
      isAuthSignal.set(true);
      lockServiceLockedSignal.set(true);
      fixture.detectChanges();

      component.onFallbackToPassword();

      expect(component.showPasswordFallback()).toBeTrue();
      expect(component.isTerminalUnlockMode()).toBeFalse();
      expect(authServiceSpy.logout).toHaveBeenCalled();
    });

    it('should have keypad container with dir="ltr" and buttons in exact order: 1-9, Backspace, 0, Clear', () => {
      isAuthSignal.set(true);
      lockServiceLockedSignal.set(true);
      fixture.detectChanges();

      const keypadEl = fixture.nativeElement.querySelector('[data-testid="terminal-pin-keypad"]');
      expect(keypadEl).toBeTruthy();
      expect(keypadEl.getAttribute('dir')).toBe('ltr');

      const buttons = keypadEl.querySelectorAll('button');
      expect(buttons.length).toBe(12);

      const expectedLabels = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
      for (let i = 0; i < 9; i++) {
        expect(buttons[i].textContent.trim()).toBe(expectedLabels[i]);
      }

      // 10th button (index 9): Backspace
      expect(buttons[9].getAttribute('title')).toBe('حذف آخر رقم');
      expect(buttons[9].querySelector('svg')).toBeTruthy();

      // 11th button (index 10): Digit 0
      expect(buttons[10].textContent.trim()).toBe('0');

      // 12th button (index 11): Clear
      expect(buttons[11].textContent.trim()).toBe('مسح');
    });

    it('should restore original route (e.g. /pos) upon successful PIN unlock', () => {
      isAuthSignal.set(true);
      lockServiceLockedSignal.set(true);
      restorationSpy.getSnapshot.and.returnValue({
        previousRoute: '/pos',
        savedAtUtc: new Date().toISOString()
      });
      authServiceSpy.unlockTerminal.and.returnValue(of(void 0));
      fixture.detectChanges();

      component.onPressDigit('1');
      component.onPressDigit('2');
      component.onPressDigit('3');
      component.onPressDigit('4');

      expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('/pos');
    });
  });
});
