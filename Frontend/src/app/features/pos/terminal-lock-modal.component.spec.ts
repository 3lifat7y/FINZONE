import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { TerminalLockModalComponent } from './terminal-lock-modal.component';
import { AuthService } from '../../core/services/auth.service';
import { LockService } from '../../core/services/lock.service';
import { ToastService } from '../../core/services/toast.service';
import { Router } from '@angular/router';

describe('TerminalLockModalComponent', () => {
  let component: TerminalLockModalComponent;
  let fixture: ComponentFixture<TerminalLockModalComponent>;
  let authSpy: jasmine.SpyObj<AuthService>;
  let lockServiceSpy: jasmine.SpyObj<LockService>;
  let toastSpy: jasmine.SpyObj<ToastService>;
  let routerSpy: jasmine.SpyObj<Router>;

  beforeEach(async () => {
    toastSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError', 'showInfo']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate', 'navigateByUrl']);
    authSpy = jasmine.createSpyObj('AuthService', ['unlockTerminal', 'setLocked', 'logout', 'hasSection'], {
      isLocked: signal(false),
      fullName: signal('أحمد كاشير'),
      username: signal('ahmed'),
      userRole: signal('Cashier'),
      activeStore: signal({
        tenantId: '11111111-1111-1111-1111-111111111111',
        storeName: 'الفرع الرئيسي',
        role: 'Cashier',
        isActive: true,
        isCurrent: true
      })
    });
    authSpy.hasSection.and.returnValue(true);

    lockServiceSpy = jasmine.createSpyObj('LockService', ['unlockTerminal'], {
      isLocked: signal(true)
    });

    await TestBed.configureTestingModule({
      imports: [TerminalLockModalComponent],
      providers: [
        { provide: AuthService, useValue: authSpy },
        { provide: LockService, useValue: lockServiceSpy },
        { provide: ToastService, useValue: toastSpy },
        { provide: Router, useValue: routerSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(TerminalLockModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create terminal lock modal component', () => {
    expect(component).toBeTruthy();
  });

  it('should be visible when lockService.isLocked is true', () => {
    expect(component.isVisible()).toBeTrue();
    const dialog = fixture.nativeElement.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
  });

  it('should display cashier name and store details in header', () => {
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('أحمد كاشير');
    expect(text).toContain('الفرع الرئيسي');
  });

  it('should update enteredPin signal when digits are pressed', () => {
    component.onPressDigit('1');
    component.onPressDigit('2');
    component.onPressDigit('3');
    expect(component.enteredPin()).toBe('123');
  });

  it('should remove last digit on backspace', () => {
    component.onPressDigit('1');
    component.onPressDigit('2');
    component.onBackspace();
    expect(component.enteredPin()).toBe('1');
  });

  it('should clear all digits on clear', () => {
    component.onPressDigit('1');
    component.onPressDigit('2');
    component.onClearPin();
    expect(component.enteredPin()).toBe('');
  });

  it('should call auth.unlockTerminal when 4 digits are entered and navigate to dashboard', () => {
    authSpy.unlockTerminal.and.returnValue(of(void 0));

    component.onPressDigit('1');
    component.onPressDigit('2');
    component.onPressDigit('3');
    component.onPressDigit('4');

    expect(authSpy.unlockTerminal).toHaveBeenCalledWith('1234');
    expect(lockServiceSpy.unlockTerminal).toHaveBeenCalled();
    expect(authSpy.setLocked).toHaveBeenCalledWith(false);
    expect(toastSpy.showSuccess).toHaveBeenCalled();
    expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('/dashboard');
  });

  it('should handle failed PIN unlock and increment failed attempts without navigating', () => {
    authSpy.unlockTerminal.and.returnValue(throwError(() => ({
      parsedError: { detail: 'رمز PIN غير صحيح.' }
    })));

    component.submitPin('123456');
    expect(component.failedAttempts()).toBe(1);
    expect(component.errorMessage()).toBe('رمز PIN غير صحيح.');
    expect(routerSpy.navigateByUrl).not.toHaveBeenCalled();
  });

  it('should trigger lockout state after 5 failed attempts', () => {
    authSpy.unlockTerminal.and.returnValue(throwError(() => ({
      parsedError: { detail: 'رمز PIN غير صحيح.' }
    })));

    component.failedAttempts.set(4);
    component.submitPin('123456');

    expect(component.isLockedOut()).toBeTrue();
    expect(component.lockoutSecondsRemaining()).toBeGreaterThan(0);
  });

  it('should navigate to login on password fallback', () => {
    component.onFallbackToPassword();
    expect(lockServiceSpy.unlockTerminal).toHaveBeenCalled();
    expect(authSpy.setLocked).toHaveBeenCalledWith(false);
    expect(authSpy.logout).toHaveBeenCalled();
  });
});
