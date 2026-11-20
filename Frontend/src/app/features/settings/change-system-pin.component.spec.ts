import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ChangeSystemPinComponent } from './change-system-pin.component';
import { SettingsService } from '../../core/services/settings.service';
import { ToastService } from '../../core/services/toast.service';

describe('ChangeSystemPinComponent', () => {
  let component: ChangeSystemPinComponent;
  let fixture: ComponentFixture<ChangeSystemPinComponent>;
  let settingsServiceSpy: jasmine.SpyObj<SettingsService>;
  let toastSpy: jasmine.SpyObj<ToastService>;

  beforeEach(async () => {
    settingsServiceSpy = jasmine.createSpyObj('SettingsService', ['changePin']);
    toastSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);

    await TestBed.configureTestingModule({
      imports: [ChangeSystemPinComponent],
      providers: [
        { provide: SettingsService, useValue: settingsServiceSpy },
        { provide: ToastService, useValue: toastSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ChangeSystemPinComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the change system PIN component', () => {
    expect(component).toBeTruthy();
    expect(component.pinForm.valid).toBeFalse();
  });

  it('should validate 6-8 numeric digits for all PIN fields', () => {
    const currentControl = component.pinForm.get('currentPin');
    const newControl = component.pinForm.get('newPin');
    const confirmControl = component.pinForm.get('confirmNewPin');

    // Empty
    expect(currentControl?.valid).toBeFalse();
    expect(newControl?.valid).toBeFalse();
    expect(confirmControl?.valid).toBeFalse();

    // Too short (5 digits)
    currentControl?.setValue('12345');
    expect(currentControl?.valid).toBeFalse();

    // 6 digits (valid)
    currentControl?.setValue('123456');
    expect(currentControl?.valid).toBeTrue();

    // 8 digits (valid)
    newControl?.setValue('65432100');
    expect(newControl?.valid).toBeTrue();

    // 9 digits (too long)
    newControl?.setValue('123456789');
    expect(newControl?.valid).toBeFalse();

    // Non-numeric
    confirmControl?.setValue('abcdef');
    expect(confirmControl?.valid).toBeFalse();
  });

  it('should invalidate when confirmNewPin does not match newPin', () => {
    component.pinForm.patchValue({
      currentPin: '123456',
      newPin: '654321',
      confirmNewPin: '999999'
    });

    expect(component.pinForm.errors?.['pinMismatch']).toBeTrue();
    expect(component.pinForm.valid).toBeFalse();
  });

  it('should invalidate when newPin is identical to currentPin', () => {
    component.pinForm.patchValue({
      currentPin: '123456',
      newPin: '123456',
      confirmNewPin: '123456'
    });

    expect(component.pinForm.errors?.['samePin']).toBeTrue();
    expect(component.pinForm.valid).toBeFalse();
  });

  it('should be valid when all fields conform to rules', () => {
    component.pinForm.patchValue({
      currentPin: '123456',
      newPin: '654321',
      confirmNewPin: '654321'
    });

    expect(component.pinForm.valid).toBeTrue();
  });

  it('should filter non-numeric keystrokes and allow control keys', () => {
    const preventSpy = jasmine.createSpy('preventDefault');

    // Letters blocked
    component.filterNumericInput({ key: 'b', preventDefault: preventSpy } as unknown as KeyboardEvent);
    expect(preventSpy).toHaveBeenCalled();

    // Digits allowed
    preventSpy.calls.reset();
    component.filterNumericInput({ key: '8', preventDefault: preventSpy } as unknown as KeyboardEvent);
    expect(preventSpy).not.toHaveBeenCalled();

    // Backspace allowed
    preventSpy.calls.reset();
    component.filterNumericInput({ key: 'Backspace', preventDefault: preventSpy } as unknown as KeyboardEvent);
    expect(preventSpy).not.toHaveBeenCalled();
  });

  it('should toggle visibility signals', () => {
    expect(component.showCurrentPin()).toBeFalse();
    component.showCurrentPin.set(true);
    expect(component.showCurrentPin()).toBeTrue();

    expect(component.showNewPin()).toBeFalse();
    component.showNewPin.set(true);
    expect(component.showNewPin()).toBeTrue();

    expect(component.showConfirmPin()).toBeFalse();
    component.showConfirmPin.set(true);
    expect(component.showConfirmPin()).toBeTrue();
  });

  it('should submit change request, show success toast, and reset form on success', fakeAsync(() => {
    settingsServiceSpy.changePin.and.returnValue(of(undefined));

    component.pinForm.patchValue({
      currentPin: '123456',
      newPin: '654321',
      confirmNewPin: '654321'
    });

    component.onSubmit();
    tick();

    expect(settingsServiceSpy.changePin).toHaveBeenCalledWith('123456', '654321');
    expect(toastSpy.showSuccess).toHaveBeenCalledWith(jasmine.stringMatching(/تم تحديث رمز PIN/));
    expect(component.pinForm.get('currentPin')?.value).toBeNull();
  }));

  it('should handle error from settings service and display error message', fakeAsync(() => {
    settingsServiceSpy.changePin.and.returnValue(throwError(() => ({
      status: 400,
      parsedError: { detail: 'رمز PIN الحالي غير صحيح.' }
    })));

    component.pinForm.patchValue({
      currentPin: '000000',
      newPin: '654321',
      confirmNewPin: '654321'
    });

    component.onSubmit();
    tick();

    expect(component.errorMessage()).toContain('رمز PIN الحالي غير صحيح');
    expect(component.isSubmitting()).toBeFalse();
  }));
});
